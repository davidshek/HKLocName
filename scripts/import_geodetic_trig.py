#!/usr/bin/env python3
"""
Import Hong Kong Lands Department Geodetic Survey Control Station Database —
Trigonometrical Stations (Trig_point, 230 official stations / 標高柱)
into compact offline-ready data/packs/geodetic_trig.json.

Sources:
  - data.gov.hk: https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-geodetic-database
  - CSDI Dataset ID: landsd_rcd_1637226129981_91080
  - Geodetic Portal: https://www.geodetic.gov.hk

All paths are resolved relative to this script (portable across directory moves).
"""

import json
import math
import urllib.request
from datetime import date
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
GAZETTEER_PATH = ROOT_DIR / "data" / "landsd_gazetteer.json"
OSM_NATURE_PATH = ROOT_DIR / "data" / "packs" / "osm_nature.json"
OUTPUT_PATH = ROOT_DIR / "data" / "packs" / "geodetic_trig.json"

WFS_URL = (
    "https://portal.csdi.gov.hk/server/services/common/"
    "landsd_rcd_1637226129981_91080/MapServer/WFSServer"
    "?service=WFS&version=2.0.0&request=GetFeature"
    "&typeNames=Trig_point&outputFormat=GeoJSON&srsName=EPSG:4326&count=5000"
)


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def load_verified_bilingual_refs() -> list[tuple[str, str, float, float, str]]:
    refs: list[tuple[str, str, float, float, str]] = []
    if GAZETTEER_PATH.exists():
        gaz = json.loads(GAZETTEER_PATH.read_text(encoding="utf-8"))
        for row in gaz.get("entries", []):
            refs.append((row[1], (row[2] or "").strip().lower(), float(row[7]), float(row[8]), "landsd"))
        for link in (gaz.get("curated_links") or {}).values():
            # curated_links does not store coords; skip if no coords
            pass
    if OSM_NATURE_PATH.exists():
        osm = json.loads(OSM_NATURE_PATH.read_text(encoding="utf-8"))
        for row in osm.get("entries", []):
            if row[1] in ("peak", "cape", "island", "saddle", "rock"):
                refs.append((row[2], (row[3] or "").strip().lower(), float(row[8]), float(row[9]), "osm"))
    return refs


def match_chinese_name(
    stn_name_en: str, lat: float, lng: float, refs: list[tuple[str, str, float, float, str]]
) -> tuple[str, str]:
    """Match verified bilingual name ONLY on exact English match within 1.2 km or same peak within 120 m."""
    sn = stn_name_en.strip().lower()
    best = None
    best_d = 1e9

    if sn:
        for zh, en, rlat, rlng, src in refs:
            if not zh or not en or en != sn:
                continue
            d = haversine_m(lat, lng, rlat, rlng)
            if d <= 1200 and d < best_d:
                best = (zh, src)
                best_d = d
        if best:
            return best

    for zh, en, rlat, rlng, src in refs:
        if not zh:
            continue
        d = haversine_m(lat, lng, rlat, rlng)
        if d <= 120 and d < best_d:
            best = (zh, src)
            best_d = d
    return best if best else ("", "")


def fmt_stn_no(val) -> str:
    if val is None or val == "":
        return ""
    try:
        f = float(val)
        return str(int(f)) if f.is_integer() else str(f)
    except Exception:
        return str(val).strip()


def main() -> None:
    print("Fetching Hong Kong LandsD Trig_point stations from CSDI WFS...")
    with urllib.request.urlopen(WFS_URL, timeout=45) as resp:
        gj = json.loads(resp.read().decode("utf-8"))

    refs = load_verified_bilingual_refs()
    features = gj.get("features", [])

    seen_ids: set[str] = set()
    entries = []
    matched_count = 0

    for feat in features:
        props = feat.get("properties") or {}
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        lng = round(float(coords[0]), 5)
        lat = round(float(coords[1]), 5)
        if not (22.10 <= lat <= 22.60 and 113.80 <= lng <= 114.50):
            continue

        stn_no = fmt_stn_no(props.get("STN_NO"))
        obj_id = fmt_stn_no(props.get("OBJECTID"))
        base_id = f"landsd-trig-{stn_no}" if stn_no else f"landsd-trig-obj{obj_id}"
        rec_id = base_id if base_id not in seen_ids else f"{base_id}-{obj_id}"
        seen_ids.add(rec_id)

        stn_name = (props.get("STN_NAME") or "").strip()
        locality = (props.get("LOCALITY") or "").strip()
        monu_type = (props.get("MONU_TYPE") or "").strip()

        hkpd_raw = props.get("HKPD_m")
        hkpd_m = round(float(hkpd_raw), 1) if hkpd_raw not in (None, "") else None

        cla_acc = (props.get("CLA_ACURCY") or "").strip()
        lev_acc = (props.get("LEV_ACURCY") or "").strip()
        gps_acc = (props.get("GPS_ACURCY") or "").strip()

        easting = round(float(props["Easting_m"]), 1) if props.get("Easting_m") not in (None, "") else None
        northing = round(float(props["Northing_m"]), 1) if props.get("Northing_m") not in (None, "") else None

        zh_name, zh_src = match_chinese_name(stn_name, lat, lng, refs)
        if zh_name:
            matched_count += 1

        entries.append(
            [
                rec_id,
                stn_no,
                zh_name,
                stn_name,
                locality,
                monu_type,
                hkpd_m,
                cla_acc,
                lev_acc,
                gps_acc,
                easting,
                northing,
                zh_src,
                lat,
                lng,
            ]
        )

    entries.sort(key=lambda r: (-(r[6] if r[6] is not None else -1), r[1]))

    output = {
        "pack": "geodetic_trig",
        "imported_at": date.today().isoformat(),
        "total_stations": len(entries),
        "bilingual_matched": matched_count,
        "sources": [
            {
                "title": "香港地政總署《大地測量控制站數據庫》— 三角網測站（Trig_point）",
                "publisher": "香港特別行政區政府地政總署（data.gov.hk / CSDI）",
                "url": "https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-geodetic-database",
                "note": f"CSDI landsd_rcd_1637226129981_91080（資源 67b7e854-e123-40a6-af28-8aaff316a3cd），共 {len(entries)} 處，其中 {matched_count} 處經嚴格比對附可查證中文山名。",
            },
            {
                "title": "地政總署香港大地測量網（點之記與控制站查詢）",
                "publisher": "香港特別行政區政府地政總署大地測量組",
                "url": "https://www.geodetic.gov.hk",
                "note": "可按測站編號查閱最新點之記（Station Description）及維護狀態。",
            },
        ],
        "fields": [
            "id",
            "stn_no",
            "name_zh",
            "stn_name_en",
            "locality_en",
            "monu_type",
            "hkpd_m",
            "cla_acurcy",
            "lev_acurcy",
            "gps_acurcy",
            "easting",
            "northing",
            "zh_match_src",
            "lat",
            "lng",
        ],
        "entries": entries,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Wrote {OUTPUT_PATH.relative_to(ROOT_DIR)} ({OUTPUT_PATH.stat().st_size / 1024:.1f} KB): "
        f"{len(entries)} trig stations ({matched_count} verified bilingual matches, {len(entries) - matched_count} English-only)."
    )


if __name__ == "__main__":
    main()
