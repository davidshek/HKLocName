#!/usr/bin/env python3
"""
Unified relative-path open-data importer for 港名誌 HKLocName v4.
Fetches verified HKSAR Government open datasets from data.gov.hk / CSDI / AFCD
and compiles them into 7 compact, lazy-loaded JSON packs under data/packs/.
"""

import csv
import io
import json
import math
import re
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT_DIR / "data" / "packs"

UA_HEADERS = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) HKLocName/4.0"}

DISTRICT_NORMALIZE = {
    "central and western": "中西區",
    "central & western": "中西區",
    "中西區": "中西區",
    "wan chai": "灣仔區",
    "灣仔區": "灣仔區",
    "灣仔": "灣仔區",
    "eastern": "東區",
    "東區": "東區",
    "southern": "南區",
    "南區": "南區",
    "yau tsim mong": "油尖旺區",
    "油尖旺區": "油尖旺區",
    "油尖旺": "油尖旺區",
    "sham shui po": "深水埗區",
    "深水埗區": "深水埗區",
    "深水埗": "深水埗區",
    "kowloon city": "九龍城區",
    "九龍城區": "九龍城區",
    "九龍城": "九龍城區",
    "wong tai sin": "黃大仙區",
    "黃大仙區": "黃大仙區",
    "黃大仙": "黃大仙區",
    "kwun tong": "觀塘區",
    "觀塘區": "觀塘區",
    "觀塘": "觀塘區",
    "kwai tsing": "葵青區",
    "葵青區": "葵青區",
    "葵青": "葵青區",
    "tsuen wan": "荃灣區",
    "荃灣區": "荃灣區",
    "荃灣": "荃灣區",
    "tuen mun": "屯門區",
    "屯門區": "屯門區",
    "屯門": "屯門區",
    "yuen long": "元朗區",
    "元朗區": "元朗區",
    "元朗": "元朗區",
    "north": "北區",
    "北區": "北區",
    "tai po": "大埔區",
    "大埔區": "大埔區",
    "大埔": "大埔區",
    "sha tin": "沙田區",
    "沙田區": "沙田區",
    "沙田": "沙田區",
    "sai kung": "西貢區",
    "西貢區": "西貢區",
    "西貢": "西貢區",
    "islands": "離島區",
    "離島區": "離島區",
    "離島": "離島區",
}


def normalize_district(val: str | None) -> str:
    if not val:
        return ""
    s = str(val).strip()
    if s in DISTRICT_NORMALIZE:
        return DISTRICT_NORMALIZE[s]
    low = s.lower().replace(" district", "").strip()
    if low in DISTRICT_NORMALIZE:
        return DISTRICT_NORMALIZE[low]
    for k, v in DISTRICT_NORMALIZE.items():
        if k in s or k in low:
            return v
    return s


def fetch_bytes(url: str, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, headers=UA_HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def decode_text(raw: bytes) -> str:
    for enc in ("utf-8-sig", "utf-8", "cp950", "big5hkscs"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", errors="ignore")


def fetch_csv_dicts(url: str) -> list[dict[str, str]]:
    text = decode_text(fetch_bytes(url))
    reader = csv.reader(io.StringIO(text))
    raw_headers = next(reader, [])
    headers = []
    seen = {}
    for h in raw_headers:
        clean_h = re.sub(r"\s+", " ", (h or "").strip())
        if clean_h in seen:
            seen[clean_h] += 1
            headers.append(f"{clean_h}__{seen[clean_h]}")
        else:
            seen[clean_h] = 1
            headers.append(clean_h)
    rows = []
    for raw_row in reader:
        if not any((c or "").strip() for c in raw_row):
            continue
        cleaned = {}
        for i, h in enumerate(headers):
            if not h:
                continue
            cleaned[h] = (raw_row[i] if i < len(raw_row) else "").strip()
        rows.append(cleaned)
    return rows


def discover_wfs_typenames(dataset_id: str) -> list[str]:
    base = f"https://portal.csdi.gov.hk/server/services/common/{dataset_id}/MapServer/WFSServer"
    xml = decode_text(fetch_bytes(f"{base}?service=WFS&version=2.0.0&request=GetCapabilities"))
    return [n.split(":")[-1] for n in re.findall(r"<wfs:Name>([^<]+)</wfs:Name>", xml)]


def fetch_wfs_all(dataset_id: str, type_name: str, page_size: int = 1500) -> list[dict]:
    base = f"https://portal.csdi.gov.hk/server/services/common/{dataset_id}/MapServer/WFSServer"
    features: list[dict] = []
    start = 0
    while True:
        url = (
            f"{base}?service=WFS&version=2.0.0&request=GetFeature"
            f"&typeNames={urllib.parse.quote(type_name)}"
            f"&outputFormat=GeoJSON&srsName=EPSG:4326"
            f"&count={page_size}&startIndex={start}"
        )
        data = json.loads(decode_text(fetch_bytes(url, timeout=45)))
        batch = data.get("features") or []
        features.extend(batch)
        if len(batch) < page_size:
            break
        start += len(batch)
    return features


def fetch_mapserver_all(dataset_id: str, layer_id: int = 0, page_size: int = 1000) -> list[dict]:
    base = f"https://portal.csdi.gov.hk/server/rest/services/common/{dataset_id}/MapServer/{layer_id}/query"
    features: list[dict] = []
    offset = 0
    while True:
        params = urllib.parse.urlencode(
            {
                "where": "1=1",
                "outFields": "*",
                "outSR": "4326",
                "f": "geojson",
                "resultRecordCount": str(page_size),
                "resultOffset": str(offset),
            }
        )
        data = json.loads(decode_text(fetch_bytes(f"{base}?{params}", timeout=45)))
        batch = data.get("features") or []
        features.extend(batch)
        if len(batch) < page_size:
            break
        offset += len(batch)
    return features


def is_valid_hk_coord(lat: float | None, lng: float | None) -> bool:
    return (
        lat is not None
        and lng is not None
        and 22.12 <= lat <= 22.60
        and 113.80 <= lng <= 114.50
    )


def parse_float(val) -> float | None:
    if val is None:
        return None
    s = str(val).strip()
    if not s:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def flatten_coords(obj) -> list[tuple[float, float]]:
    if not isinstance(obj, list) or not obj:
        return []
    if isinstance(obj[0], (int, float)) and len(obj) >= 2:
        return [(float(obj[0]), float(obj[1]))]
    out = []
    for item in obj:
        out.extend(flatten_coords(item))
    return out


def geometry_centroid(geom: dict | None) -> tuple[float | None, float | None]:
    if not geom:
        return None, None
    pts = flatten_coords(geom.get("coordinates"))
    if not pts:
        return None, None
    avg_lng = sum(p[0] for p in pts) / len(pts)
    avg_lat = sum(p[1] for p in pts) / len(pts)
    return round(avg_lat, 5), round(avg_lng, 5)


def dp_simplify(points: list[list[float]], tol: float) -> list[list[float]]:
    if len(points) <= 2:
        return points
    x1, y1 = points[0]
    x2, y2 = points[-1]
    dx, dy = x2 - x1, y2 - y1
    denom = math.hypot(dx, dy)
    max_d = -1.0
    max_i = 0
    for i in range(1, len(points) - 1):
        px, py = points[i]
        if denom == 0:
            d = math.hypot(px - x1, py - y1)
        else:
            d = abs(dy * px - dx * py + x2 * y1 - y2 * x1) / denom
        if d > max_d:
            max_d = d
            max_i = i
    if max_d > tol:
        left = dp_simplify(points[: max_i + 1], tol)
        right = dp_simplify(points[max_i:], tol)
        return left[:-1] + right
    return [points[0], points[-1]]


def extract_lines_latlng(geom: dict | None, tol: float = 0.00018) -> list[list[list[float]]]:
    if not geom:
        return []
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    raw_lines = []
    if gtype == "LineString":
        raw_lines = [coords]
    elif gtype == "MultiLineString":
        raw_lines = coords
    result = []
    for line in raw_lines:
        pts = [[round(float(c[1]), 5), round(float(c[0]), 5)] for c in line if len(c) >= 2]
        if len(pts) >= 2:
            simp = dp_simplify(pts, tol)
            if len(simp) >= 2:
                result.append(simp)
    return result


def extract_outer_rings_latlng(geom: dict | None, tol: float = 0.00030) -> list[list[list[float]]]:
    if not geom:
        return []
    gtype = geom.get("type")
    coords = geom.get("coordinates") or []
    raw_rings = []
    if gtype == "Polygon" and coords:
        raw_rings = [coords[0]]
    elif gtype == "MultiPolygon":
        for poly in coords:
            if poly:
                raw_rings.append(poly[0])
    result = []
    for ring in raw_rings:
        pts = [[round(float(c[1]), 5), round(float(c[0]), 5)] for c in ring if len(c) >= 2]
        if len(pts) >= 4:
            simp = dp_simplify(pts, tol)
            if len(simp) >= 3:
                result.append(simp)
    return result


def pick(props: dict, *keys: str) -> str:
    for k in keys:
        if k in props and props[k] not in (None, ""):
            return str(props[k]).strip()
    return ""


def write_pack(filename: str, payload: dict) -> None:
    PACKS_DIR.mkdir(parents=True, exist_ok=True)
    out_path = PACKS_DIR / filename
    out_path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    kb = out_path.stat().st_size / 1024
    print(f"Wrote data/packs/{filename} ({kb:.1f} KB)")


def build_heritage_monuments() -> None:
    # 1. Declared Monuments (AMO)
    dm_did = "devb_wb_rcd_1639040299687_46105"
    dm_layer = discover_wfs_typenames(dm_did)[0]
    dm_feats = fetch_wfs_all(dm_did, dm_layer)
    monuments = []
    for idx, f in enumerate(dm_feats, 1):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if not is_valid_hk_coord(lat, lng):
            continue
        monuments.append(
            {
                "id": f"amo-dm-{pick(p, 'FILE_REF', 'OBJECTID') or idx}",
                "name_zh": pick(p, "NAME_TC", "NAME"),
                "name_en": pick(p, "NAME"),
                "address_zh": pick(p, "ADDRESS_TC", "ADDRESS"),
                "district": normalize_district(pick(p, "DISTRIC_TC", "DISTRICT")),
                "year": pick(p, "DEC_YE_TC", "DEC_YEAR"),
                "detail_url": pick(p, "DETAIL_TC", "DETAIL"),
                "image_url": pick(p, "URL_IMAGE", "IMAGE", "PHOTO_URL"),
                "lat": lat,
                "lng": lng,
            }
        )

    # 2. Heritage Trails established by AMO (points + polylines)
    ht_did = "devb_wb_rcd_1732687928039_22095"
    ht_layers = discover_wfs_typenames(ht_did)
    pt_layer = next((l for l in ht_layers if "Polyline" not in l), ht_layers[0])
    ln_layer = next((l for l in ht_layers if "Polyline" in l), None)

    trail_points = []
    for idx, f in enumerate(fetch_wfs_all(ht_did, pt_layer), 1):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if not is_valid_hk_coord(lat, lng):
            continue
        trail_points.append(
            {
                "id": f"amo-ht-{pick(p, 'OBJECTID') or idx}",
                "trail_zh": pick(p, "TRAIL_TC", "TRAIL"),
                "trail_en": pick(p, "TRAIL"),
                "item_no": pick(p, "ITEM_NO"),
                "name_zh": pick(p, "NAME_TC", "NAME"),
                "name_en": pick(p, "NAME"),
                "address_zh": pick(p, "ADDRESS_TC", "ADDRESS"),
                "image_url": pick(p, "URL_IMAGE"),
                "lat": lat,
                "lng": lng,
            }
        )

    trail_lines = []
    if ln_layer:
        for f in fetch_wfs_all(ht_did, ln_layer):
            p = f.get("properties") or {}
            lines = extract_lines_latlng(f.get("geometry"), tol=0.00012)
            if lines:
                trail_lines.append(
                    {
                        "trail_zh": pick(p, "TRAIL_TC", "TRAIL"),
                        "trail_en": pick(p, "TRAIL"),
                        "lines": lines,
                    }
                )

    # 3. Sites of Archaeological Interest (AMO)
    arch_did = "devb_wb_rcd_1666075478680_84061"
    arch_layer = discover_wfs_typenames(arch_did)[0]
    archaeological = []
    for idx, f in enumerate(fetch_wfs_all(arch_did, arch_layer), 1):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if not is_valid_hk_coord(lat, lng):
            continue
        archaeological.append(
            {
                "id": f"amo-arch-{pick(p, 'FILE_REF', 'OBJECTID') or idx}",
                "name_zh": pick(p, "NAME_TC", "NAME"),
                "name_en": pick(p, "NAME"),
                "address_zh": pick(p, "ADDRESS_TC", "ADDRESS"),
                "district": normalize_district(pick(p, "DISTRIC_TC", "DISTRICT")),
                "period": pick(p, "DEC_YE_TC", "DEC_YEAR", "PERIOD_TC", "PERIOD"),
                "detail_url": pick(p, "DETAIL_TC", "DETAIL"),
                "lat": lat,
                "lng": lng,
            }
        )

    # 4. Dr Sun Yat-sen Historical Trail (CSTB)
    sys_did = "cedb_citb_rcd_1634784058612_88093"
    sys_layer = discover_wfs_typenames(sys_did)[0]
    sunyatsen = []
    for idx, f in enumerate(fetch_wfs_all(sys_did, sys_layer), 1):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if not is_valid_hk_coord(lat, lng):
            continue
        sunyatsen.append(
            {
                "id": f"cstb-sys-{pick(p, 'SPOT', 'OBJECTID') or idx}",
                "spot": pick(p, "SPOT"),
                "name_zh": pick(p, "Name_TC", "Name_EN"),
                "name_en": pick(p, "Name_EN"),
                "address_zh": pick(p, "Address_TC", "Address_EN"),
                "district": "中西區",
                "lat": lat,
                "lng": lng,
            }
        )

    write_pack(
        "heritage_monuments.json",
        {
            "pack": "heritage_monuments",
            "imported_at": date.today().isoformat(),
            "sources": [
                {
                    "title": "香港法定古蹟（發展局古物古蹟辦事處）",
                    "publisher": "發展局古物古蹟辦事處（AMO）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-devb-amo-declared-monuments-with-image",
                },
                {
                    "title": "發展局古物古蹟辦事處設立的文物徑",
                    "publisher": "發展局古物古蹟辦事處（AMO）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-devb-htrails-heritage-trails-established-by-amo",
                },
                {
                    "title": "香港具考古研究價值的地點",
                    "publisher": "發展局古物古蹟辦事處（AMO）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-devb-amo-sites-of-archaeological-interest-in-hong-kong",
                },
                {
                    "title": "孫中山史蹟徑",
                    "publisher": "文化體育及旅遊局（CSTB）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-cstb-cstb_tc-tc-sunyatsen-historical-trail",
                },
            ],
            "monuments": monuments,
            "trail_points": trail_points,
            "trail_lines": trail_lines,
            "archaeological": archaeological,
            "sunyatsen": sunyatsen,
        },
    )
    print(
        f"  heritage_monuments: {len(monuments)} monuments, {len(trail_points)} trail pts, "
        f"{len(trail_lines)} trail lines, {len(archaeological)} archaeological, {len(sunyatsen)} Sun Yat-sen."
    )


def build_heritage_graded() -> None:
    did = "devb_wb_rcd_1639040388709_10687"
    layer = discover_wfs_typenames(did)[0]
    feats = fetch_wfs_all(did, layer)
    rows = []
    for idx, f in enumerate(feats, 1):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if not is_valid_hk_coord(lat, lng):
            continue
        rows.append(
            [
                f"amo-hbg-{pick(p, 'FILE_REF', 'OBJECTID') or idx}",
                pick(p, "NAME_TC", "NAME"),
                pick(p, "NAME"),
                pick(p, "GRADE"),
                pick(p, "GRADE_Y_TC", "GRADE_YEAR"),
                pick(p, "ADDRESS_TC", "ADDRESS"),
                normalize_district(pick(p, "DISTRIC_TC", "DISTRICT")),
                pick(p, "FILEREF_TC", "FILE_REF"),
                lat,
                lng,
            ]
        )

    write_pack(
        "heritage_graded.json",
        {
            "pack": "heritage_graded",
            "imported_at": date.today().isoformat(),
            "sources": [
                {
                    "title": "已評級歷史建築（發展局古物古蹟辦事處）",
                    "publisher": "發展局古物古蹟辦事處（AMO）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-devb-amo-graded-historic-buildings-with-image-and-grading",
                }
            ],
            "fields": ["id", "name_zh", "name_en", "grade", "year", "address_zh", "district", "file_ref", "lat", "lng"],
            "entries": rows,
        },
    )
    print(f"  heritage_graded: {len(rows)} graded historic buildings.")


def build_heritage_trees() -> None:
    did = "devb_wb_rcd_1629267205229_51162"
    layer = discover_wfs_typenames(did)[0]
    feats = fetch_wfs_all(did, layer)
    rows = []
    for idx, f in enumerate(feats, 1):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if not is_valid_hk_coord(lat, lng):
            continue
        ref = pick(p, "Department_Ref__No_", "OVT_No_", "OBJECTID") or str(idx)
        species_zh = pick(p, "Chinese_Name_CHT", "Species_CHT", "Chinese_Name")
        species_en = pick(p, "Scientific_Name", "English_Name", "Species_EN")
        loc_zh = pick(p, "Location_CHT", "Location_EN")
        dist = normalize_district(pick(p, "District_CHT", "District_EN"))
        cond = pick(p, "Condition_CHT", "Condition_EN")
        insp = pick(p, "Last_Inspection_Date")
        rows.append([f"devb-ovt-{idx}", ref, species_zh or ref, species_en, loc_zh, dist, cond, insp, lat, lng])

    write_pack(
        "heritage_trees.json",
        {
            "pack": "heritage_trees",
            "imported_at": date.today().isoformat(),
            "sources": [
                {
                    "title": "古樹名木及石牆樹資料（發展局）",
                    "publisher": "發展局綠化、園境及樹木管理組",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-devb-ovt-ovt-and-stonewall",
                }
            ],
            "fields": ["id", "ref_no", "species_zh", "species_en", "location_zh", "district", "condition_zh", "inspect_date", "lat", "lng"],
            "entries": rows,
        },
    )
    print(f"  heritage_trees: {len(rows)} old & valuable / stonewall trees.")


def build_boundaries_rural() -> None:
    # 1. Existing Village & Market Town Boundaries 2027-2030 (HAD)
    vil_did = "had_rcd_1698201058480_40217"
    vil_layer = discover_wfs_typenames(vil_did)[0]
    vil_feats = fetch_wfs_all(vil_did, vil_layer)
    villages = []
    for f in vil_feats:
        p = f.get("properties") or {}
        rings = extract_outer_rings_latlng(f.get("geometry"), tol=0.00032)
        if not rings:
            continue
        villages.append(
            {
                "name_zh": pick(p, "VIL_CNAME", "VIL_ENAME"),
                "name_en": pick(p, "VIL_ENAME"),
                "rcom_zh": pick(p, "HAD_RCOM_CNAME", "RCOM_CNAME"),
                "district": normalize_district(pick(p, "HAD_DISTRICT_CNAME", "DISTRICT")),
                "rings": rings,
            }
        )

    # 2. Historical District Boundaries (HAD - DC1999 & DC2015)
    hist_did = "had_rcd_1698200110310_61058"
    hist_districts = []
    for layer_id, label in [(2, "1999年地方行政區分界"), (3, "2015年地方行政區分界")]:
        try:
            feats = fetch_mapserver_all(hist_did, layer_id=layer_id, page_size=100)
            for f in feats:
                p = f.get("properties") or {}
                rings = extract_outer_rings_latlng(f.get("geometry"), tol=0.00090)
                if not rings:
                    continue
                hist_districts.append(
                    {
                        "era_label": label,
                        "name_zh": pick(p, "CNAME", "DC_CNAME", "DISTRICT_C", "NAME_TC", "ENAME", "DC_ENAME"),
                        "name_en": pick(p, "ENAME", "DC_ENAME", "DISTRICT_E", "NAME_EN"),
                        "rings": rings,
                    }
                )
        except Exception as exc:
            print(f"  WARN: historical district layer {layer_id} skipped: {exc}")

    write_pack(
        "boundaries_rural.json",
        {
            "pack": "boundaries_rural",
            "imported_at": date.today().isoformat(),
            "sources": [
                {
                    "title": "鄉郊代表選舉現有鄉村／墟鎮分界(2027-2030)",
                    "publisher": "民政事務總署（HAD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-had-json1-existing-village-market-town-boundary-2730",
                },
                {
                    "title": "歷史地方行政區分界",
                    "publisher": "民政事務總署（HAD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-had-json1-historical-district-boundary",
                },
            ],
            "villages": villages,
            "historical_districts": hist_districts,
        },
    )
    print(f"  boundaries_rural: {len(villages)} villages, {len(hist_districts)} historical district polygons.")


def build_hiking_trails() -> None:
    # 1. Hiking Trails (AFCD WFS)
    ht_did = "afcd_rcd_1665568199103_4360"
    ht_layer = discover_wfs_typenames(ht_did)[0]
    trails = []
    for idx, f in enumerate(fetch_wfs_all(ht_did, ht_layer), 1):
        p = f.get("properties") or {}
        lines = extract_lines_latlng(f.get("geometry"), tol=0.00022)
        lat, lng = geometry_centroid(f.get("geometry"))
        if not lines or not is_valid_hk_coord(lat, lng):
            continue
        length_m = parse_float(p.get("MEASURE_LEN"))
        trails.append(
            {
                "id": f"afcd-trail-{pick(p, 'TRAIL_ID', 'OBJECTID') or idx}",
                "name_zh": pick(p, "TRAIL_NAME_TC", "TRAIL_NAME_EN"),
                "name_en": pick(p, "TRAIL_NAME_EN"),
                "section": pick(p, "SECTION_NO"),
                "length_km": round(length_m / 1000.0, 2) if length_m else None,
                "start_zh": pick(p, "STARTpt_TC", "STARTpt_EN"),
                "finish_zh": pick(p, "FINISHpt_TC", "FINISHpt_EN"),
                "type_zh": pick(p, "TYPE_TC", "TYPE_EN"),
                "difficulty_zh": pick(p, "DIFFICULTY_TC", "DIFFICULTY_EN"),
                "lat": lat,
                "lng": lng,
                "lines": lines,
            }
        )

    # 2. Geopark Land Visiting Routes (AFCD MapServer)
    geo_did = "afcd_rcd_1697017552785_51614"
    geopark = []
    for idx, f in enumerate(fetch_mapserver_all(geo_did, layer_id=0), 1):
        p = f.get("properties") or {}
        lines = extract_lines_latlng(f.get("geometry"), tol=0.00020)
        lat, lng = geometry_centroid(f.get("geometry"))
        if not lines or not is_valid_hk_coord(lat, lng):
            continue
        geopark.append(
            {
                "id": f"afcd-geopark-{idx}",
                "name_zh": pick(p, "Name_TC", "NAME_TC", "Route_TC", "ROUTE_TC", "Name_EN", "NAME_EN", "Route_EN") or f"地質公園路線 #{idx}",
                "name_en": pick(p, "Name_EN", "NAME_EN", "Route_EN", "ROUTE_EN"),
                "desc_zh": pick(p, "Desc_TC", "DESC_TC", "REMARKS_TC", "Theme_TC"),
                "lat": lat,
                "lng": lng,
                "lines": lines,
            }
        )

    # 3. Country Park Centres / Boundaries (AFCD MapServer)
    cp_did = "afcd_rcd_1635129924112_81508"
    country_parks = []
    for f in fetch_mapserver_all(cp_did, layer_id=0):
        p = f.get("properties") or {}
        rings = extract_outer_rings_latlng(f.get("geometry"), tol=0.00045)
        lat, lng = geometry_centroid(f.get("geometry"))
        if not rings and not is_valid_hk_coord(lat, lng):
            continue
        country_parks.append(
            {
                "name_zh": pick(p, "NAME_TC", "CNAME", "CP_TC", "NAME_CH", "NAME_EN"),
                "name_en": pick(p, "NAME_EN", "ENAME", "CP_EN"),
                "lat": lat,
                "lng": lng,
                "rings": rings,
            }
        )

    # 4. Closed Trails in Country Parks (AFCD MapServer snapshot + live URL)
    closed_did = "afcd_rcd_1742550096880_1424"
    closed_trails = []
    try:
        for idx, f in enumerate(fetch_mapserver_all(closed_did, layer_id=0), 1):
            p = f.get("properties") or {}
            lines = extract_lines_latlng(f.get("geometry"), tol=0.00018)
            lat, lng = geometry_centroid(f.get("geometry"))
            if not lines and not is_valid_hk_coord(lat, lng):
                continue
            closed_trails.append(
                {
                    "id": f"afcd-closed-{idx}",
                    "name_zh": pick(p, "TRAIL_NAME_TC", "NAME_TC", "LOCATION_TC", "TRAIL_NAME_EN", "NAME_EN") or "封閉山徑",
                    "reason_zh": pick(p, "REASON_TC", "REMARKS_TC", "STATUS_TC", "REASON_EN", "REMARKS_EN"),
                    "lat": lat,
                    "lng": lng,
                    "lines": lines,
                }
            )
    except Exception as exc:
        print(f"  WARN: closed_trails snapshot skipped: {exc}")

    write_pack(
        "hiking_trails.json",
        {
            "pack": "hiking_trails",
            "imported_at": date.today().isoformat(),
            "live_closed_trails_url": f"https://portal.csdi.gov.hk/server/rest/services/common/{closed_did}/MapServer/0/query?where=1%3D1&outFields=*&outSR=4326&f=geojson",
            "sources": [
                {
                    "title": "郊野公園的遠足徑（漁農自然護理署）",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-hikingtrailscp",
                },
                {
                    "title": "香港地質公園的陸路遊覽路線",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-lergeopark",
                },
                {
                    "title": "郊野公園範圍",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-countrypark",
                },
                {
                    "title": "郊野公園的封閉路徑",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-cpclosedtrailcsdi",
                },
            ],
            "trails": trails,
            "geopark": geopark,
            "country_parks": country_parks,
            "closed_trails": closed_trails,
        },
    )
    print(
        f"  hiking_trails: {len(trails)} trails, {len(geopark)} geopark routes, "
        f"{len(country_parks)} country parks, {len(closed_trails)} closed trails."
    )


def build_hiking_spots() -> None:
    # 1. Attractions in Country Parks (AFCD MapServer)
    att_did = "afcd_rcd_1728896853370_57183"
    attractions = []
    for idx, f in enumerate(fetch_mapserver_all(att_did, layer_id=0), 1):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if not is_valid_hk_coord(lat, lng):
            continue
        attractions.append(
            {
                "id": f"afcd-att-{idx}",
                "name_zh": pick(p, "NAME_TC", "ATTRACTION_TC", "Site_TC", "NAME_EN", "ATTRACTION_EN"),
                "name_en": pick(p, "NAME_EN", "ATTRACTION_EN", "Site_EN"),
                "park_zh": pick(p, "CP_TC", "COUNTRY_PARK_TC", "PARK_TC", "CP_EN"),
                "desc_zh": pick(p, "DESC_TC", "DESCRIPTION_TC", "INTRO_TC", "REMARKS_TC"),
                "url": pick(p, "URL_TC", "URL", "WEBSITE_TC", "WEBSITE"),
                "lat": lat,
                "lng": lng,
            }
        )

    # 2. Viewing Points (CSV)
    viewing_points = []
    for idx, r in enumerate(fetch_csv_dicts("https://www.afcd.gov.hk/data/Viewing_Point_TC.csv"), 1):
        lat = parse_float(pick(r, "緯度", "Latitude"))
        lng = parse_float(pick(r, "經度", "Longitude"))
        if not is_valid_hk_coord(lat, lng):
            continue
        park = pick(r, "郊野公園/特別地區")
        viewing_points.append(
            {
                "id": f"afcd-vp-{idx}",
                "name_zh": f"{park}觀景台 #{idx}" if park else f"郊野公園觀景台 #{idx}",
                "park_zh": park,
                "extra": pick(r, "聯絡電話"),
                "lat": round(lat, 5),
                "lng": round(lng, 5),
            }
        )

    # 3. Campsites (CSV, Big5/CP950)
    campsites = []
    for idx, r in enumerate(fetch_csv_dicts("https://www.afcd.gov.hk/data/AFCD_Campsite.csv"), 1):
        lat = parse_float(pick(r, "Latitude Decimal Degree(DD.DDD)", "Latitude", "緯度"))
        lng = parse_float(pick(r, "Longitude Decimal Degree(DD.DDD)", "Longitude", "經度"))
        if not is_valid_hk_coord(lat, lng):
            continue
        name_zh = pick(r, "建築物/設施名稱", "Name of Building/Facility")
        name_en = pick(r, "Name of Building/Facility")
        park = pick(r, "郊野公園", "Country Park")
        water = pick(r, "水源", "Source of water")
        addr = pick(r, "建築物/設施名稱__2", "建築物/設施地址", "Address of Building/Facility")
        tent = pick(r, "營位數目", "Tent space")
        campsites.append(
            {
                "id": f"afcd-camp-{idx}",
                "name_zh": name_zh or name_en,
                "name_en": name_en,
                "park_zh": park,
                "water_zh": water,
                "tent_zh": tent,
                "address_zh": addr,
                "lat": round(lat, 5),
                "lng": round(lng, 5),
            }
        )

    # 4. Tree Walks Interpretation Plates (CSV)
    tree_walks = []
    for idx, r in enumerate(fetch_csv_dicts("https://www.afcd.gov.hk/data/tree_walks_tc.csv"), 1):
        lat = parse_float(pick(r, "緯度小數度 (N)", "緯度"))
        lng = parse_float(pick(r, "經度小數度 (E)", "經度"))
        if not is_valid_hk_coord(lat, lng):
            continue
        trail = pick(r, "樹木研習徑")
        content = pick(r, "解說牌內容")
        plate_no = pick(r, "解說牌號碼")
        tree_walks.append(
            {
                "id": f"afcd-tw-{idx}",
                "name_zh": content or f"{trail}解說牌 {plate_no}".strip(),
                "trail_zh": trail,
                "plate_no": plate_no,
                "lat": round(lat, 5),
                "lng": round(lng, 5),
            }
        )

    write_pack(
        "hiking_spots.json",
        {
            "pack": "hiking_spots",
            "imported_at": date.today().isoformat(),
            "sources": [
                {
                    "title": "郊野公園的景點（漁農自然護理署）",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-cpattractioncsdi",
                },
                {
                    "title": "郊野公園的觀景台位置資料",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-viewingpoint",
                },
                {
                    "title": "郊野公園的露營場地",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-campsite",
                },
                {
                    "title": "樹林研習徑解說牌",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-treewalks",
                },
            ],
            "attractions": attractions,
            "viewing_points": viewing_points,
            "campsites": campsites,
            "tree_walks": tree_walks,
        },
    )
    print(
        f"  hiking_spots: {len(attractions)} attractions, {len(viewing_points)} viewing points, "
        f"{len(campsites)} campsites, {len(tree_walks)} tree walks."
    )


def build_hiking_facilities() -> None:
    entries = []

    # 1. Distance Posts
    for r in fetch_csv_dicts("https://www.afcd.gov.hk/data/AFCD_Distance_Post.csv"):
        lat = parse_float(pick(r, "Latitude Decimal Degree(DD.DDD)", "Latitude"))
        lng = parse_float(pick(r, "Longitude Decimal Degree(DD.DDD)", "Longitude"))
        if is_valid_hk_coord(lat, lng):
            entries.append(
                [
                    "post",
                    pick(r, "Name of Building/Facility"),
                    pick(r, "路徑名稱", "Name of Trail"),
                    "",
                    round(lat, 5),
                    round(lng, 5),
                ]
            )

    # 2. Water Dispensers
    for r in fetch_csv_dicts("https://www.afcd.gov.hk/data/cp_water_dispenser_tc.csv"):
        lat = parse_float(pick(r, "緯度"))
        lng = parse_float(pick(r, "經度"))
        if is_valid_hk_coord(lat, lng):
            entries.append(
                [
                    "water",
                    pick(r, "建築物/設施名稱", "飲水機位置") or "郊野公園加水站",
                    pick(r, "建築物/設施地址 - 地區", "建築物/設施地址 - 街道"),
                    pick(r, "飲水機類別"),
                    round(lat, 5),
                    round(lng, 5),
                ]
            )

    # 3. Toilets
    for r in fetch_csv_dicts("https://www.afcd.gov.hk/data/AFCD_Toilet.csv"):
        lat = parse_float(pick(r, "Latitude Decimal Degree(DD.DDD)", "Latitude", "緯度"))
        lng = parse_float(pick(r, "Longitude Decimal Degree(DD.DDD)", "Longitude", "經度"))
        if is_valid_hk_coord(lat, lng):
            entries.append(
                [
                    "toilet",
                    pick(r, "建築物/設施名稱", "Name of Building/Facility") or "郊野公園洗手間",
                    pick(r, "郊野公園/特別地區", "Country Park/Special Area"),
                    pick(r, "建築物/設施地址", "Address of Building/Facility"),
                    round(lat, 5),
                    round(lng, 5),
                ]
            )

    # 4. Shelters (涼亭)
    for r in fetch_csv_dicts("https://www.afcd.gov.hk/data/cp_shelter_tc.csv"):
        lat = parse_float(pick(r, "緯度"))
        lng = parse_float(pick(r, "經度"))
        if is_valid_hk_coord(lat, lng):
            entries.append(
                [
                    "shelter",
                    pick(r, "設施類別") or "郊野公園涼亭",
                    pick(r, "郊野公園/特別地區"),
                    "",
                    round(lat, 5),
                    round(lng, 5),
                ]
            )

    # 5. Refreshment Kiosks (小食亭)
    for r in fetch_csv_dicts("https://www.afcd.gov.hk/data/Refreshment_Kiosk_TC.csv"):
        lat = parse_float(pick(r, "緯度"))
        lng = parse_float(pick(r, "經度"))
        if is_valid_hk_coord(lat, lng):
            entries.append(
                [
                    "kiosk",
                    pick(r, "設施類別") or "郊野公園小食亭",
                    pick(r, "郊野公園/特別地區"),
                    "",
                    round(lat, 5),
                    round(lng, 5),
                ]
            )

    # 6. BBQ Sites (via CSDI MapServer for direct WGS84 coordinates)
    for f in fetch_mapserver_all("afcd_rcd_1635132752214_22438", layer_id=0):
        p = f.get("properties") or {}
        lat, lng = geometry_centroid(f.get("geometry"))
        if is_valid_hk_coord(lat, lng):
            entries.append(
                [
                    "bbq",
                    pick(p, "Chi__Name", "NAME_TC", "Chi_Name", "Barbecue_Areas", "Eng__Name", "NAME_EN") or "燒烤場地",
                    pick(p, "CP_TC", "Country_Park_TC", "Country_Park", "CP_EN"),
                    pick(p, "Facility_Category", "TYPE_TC"),
                    lat,
                    lng,
                ]
            )

    # 7. Visitor Centres
    for r in fetch_csv_dicts("https://www.afcd.gov.hk/data/AFCD_Visitor_Centre_tc.csv"):
        lat = parse_float(pick(r, "緯度"))
        lng = parse_float(pick(r, "經度"))
        if is_valid_hk_coord(lat, lng):
            open_t = pick(r, "服務時間（開放）")
            close_t = pick(r, "服務時間（關閉）")
            hours = f"{open_t}-{close_t}" if open_t and close_t else ""
            entries.append(
                [
                    "visitor",
                    pick(r, "建築物/設施名稱") or "郊野公園遊客中心",
                    pick(r, "郊野公園/特別地區"),
                    hours,
                    round(lat, 5),
                    round(lng, 5),
                ]
            )

    write_pack(
        "hiking_facilities.json",
        {
            "pack": "hiking_facilities",
            "imported_at": date.today().isoformat(),
            "sources": [
                {
                    "title": "遠足徑標距柱、加水站、洗手間、涼亭、小食亭、燒烤場地及遊客中心（漁農自然護理署）",
                    "publisher": "漁農自然護理署（AFCD）",
                    "url": "https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-distance-trails",
                }
            ],
            "fields": ["kind", "name_zh", "park_zh", "extra", "lat", "lng"],
            "entries": entries,
        },
    )
    print(f"  hiking_facilities: {len(entries)} utility facilities.")


def main() -> None:
    print("Importing verified HKSAR Government open datasets into data/packs/ ...")
    build_heritage_monuments()
    build_heritage_graded()
    build_heritage_trees()
    build_boundaries_rural()
    build_hiking_trails()
    build_hiking_spots()
    build_hiking_facilities()
    print("All 7 modular packs generated successfully.")


if __name__ == "__main__":
    main()
