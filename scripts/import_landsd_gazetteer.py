#!/usr/bin/env python3
"""
Import & classify Hong Kong Lands Department Geographic Name Gazetteer (CSDI WFS)
into compact offline-ready data/landsd_gazetteer.json.

Source:
  - data.gov.hk resource: e0701826-5756-423e-8a48-a5f0c5b2e5e7
  - CSDI Dataset ID: landsd_rcd_1648571595120_89752
  - WFS Endpoint: https://portal.csdi.gov.hk/server/services/common/landsd_rcd_1648571595120_89752/MapServer/WFSServer

All paths are resolved relative to this script (portable across directory moves).
"""

import argparse
import json
import math
import urllib.request
from collections import Counter
from datetime import date
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
CURATED_PATH = ROOT_DIR / "data" / "places.json"
OUTPUT_PATH = ROOT_DIR / "data" / "landsd_gazetteer.json"

WFS_BASE = (
    "https://portal.csdi.gov.hk/server/services/common/"
    "landsd_rcd_1648571595120_89752/MapServer/WFSServer"
)
DATA_GOV_URL = (
    "https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-landsd-geographic-name/"
    "resource/e0701826-5756-423e-8a48-a5f0c5b2e5e7"
)
CSDI_URL = "https://portal.csdi.gov.hk/geoportal/?datasetId=landsd_rcd_1648571595120_89752"

DISTRICT_CODE_MAP = {
    "CW": "中西區",
    "WC": "灣仔區",
    "EST": "東區",
    "STH": "南區",
    "YTM": "油尖旺區",
    "SSP": "深水埗區",
    "KLC": "九龍城區",
    "WTS": "黃大仙區",
    "KT": "觀塘區",
    "KC": "葵青區",
    "TW": "荃灣區",
    "TM": "屯門區",
    "YL": "元朗區",
    "NTH": "北區",
    "TP": "大埔區",
    "ST": "沙田區",
    "SK": "西貢區",
    "ILD": "離島區",
}

VALID_CLASSES = {"Settlement", "Topographic", "Hydrographic"}

VALID_TYPES = {
    "Village", "Area", "Town",
    "Hill", "Cape", "Island", "Reef", "Pass", "Rock", "Valley", "Cave", "Peninsula", "Islands",
    "Bay", "River", "Strait", "Stream", "Harbour", "Channel",
}


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def fetch_wfs_geojson(type_name: str, with_srs: bool = False) -> dict:
    url = (
        f"{WFS_BASE}?service=WFS&version=2.0.0&request=GetFeature"
        f"&typeNames={type_name}&outputFormat=GeoJSON&count=5000"
    )
    if with_srs:
        url += "&srsName=EPSG:4326"
    with urllib.request.urlopen(url, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_geojson(path_arg: str | None, type_name: str, with_srs: bool = False) -> dict:
    if path_arg:
        return json.loads(Path(path_arg).read_text(encoding="utf-8"))
    return fetch_wfs_geojson(type_name, with_srs=with_srs)


def main() -> None:
    parser = argparse.ArgumentParser(description="Build data/landsd_gazetteer.json from CSDI WFS")
    parser.add_argument("--geo", help="Optional local GEO_PLACE_NAME GeoJSON path")
    parser.add_argument("--names", help="Optional local PLACE_NAME GeoJSON path")
    args = parser.parse_args()

    geo_fc = load_geojson(args.geo, "GEO_PLACE_NAME", with_srs=True)
    names_fc = load_geojson(args.names, "PLACE_NAME", with_srs=False)
    curated_places = json.loads(CURATED_PATH.read_text(encoding="utf-8"))["places"]

    # Group PLACE_NAME by GEO_NAME_ID
    names_by_id: dict[str, list[dict]] = {}
    for feat in names_fc.get("features", []):
        props = feat.get("properties") or {}
        gid = str(props.get("GEO_NAME_ID", "")).strip()
        if gid:
            names_by_id.setdefault(gid, []).append(props)

    records = []
    class_counts = Counter()
    type_counts = Counter()

    for feat in geo_fc.get("features", []):
        props = feat.get("properties") or {}
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            raise ValueError(f"Missing coordinates for GEO_PLACE_NAME: {props}")

        lng = round(float(coords[0]), 5)
        lat = round(float(coords[1]), 5)
        gid = str(props["GEO_NAME_ID"]).strip()
        pclass = str(props["PLACE_CLASS"]).strip()
        ptype = str(props["PLACE_TYPE"]).strip()
        dcode = str(props["DISTRICT"]).strip()

        if pclass not in VALID_CLASSES:
            raise ValueError(f"Unexpected PLACE_CLASS '{pclass}' on GEO_NAME_ID={gid}")
        if ptype not in VALID_TYPES:
            raise ValueError(f"Unexpected PLACE_TYPE '{ptype}' on GEO_NAME_ID={gid}")
        if dcode not in DISTRICT_CODE_MAP:
            raise ValueError(f"Unexpected DISTRICT code '{dcode}' on GEO_NAME_ID={gid}")

        name_rows = names_by_id.get(gid, [])
        if not name_rows:
            raise ValueError(f"GEO_NAME_ID={gid} has no matching PLACE_NAME record")

        official_row = next(
            (r for r in name_rows if r.get("NAME_STATUS") == "Official"), name_rows[0]
        )
        name_tc = (official_row.get("NAME_TC") or "").strip()
        name_en = (official_row.get("NAME_EN") or "").strip()

        aliases = []
        for row in name_rows:
            if row is official_row:
                continue
            atc = (row.get("NAME_TC") or "").strip()
            aen = (row.get("NAME_EN") or "").strip()
            if atc and atc != name_tc and atc not in aliases:
                aliases.append(atc)
            if aen and aen != name_en and aen not in aliases:
                aliases.append(aen)

        class_counts[pclass] += 1
        type_counts[ptype] += 1

        records.append(
            {
                "geo_name_id": gid,
                "name_zh": name_tc or name_en,
                "name_en": name_en,
                "aliases": aliases,
                "district": DISTRICT_CODE_MAP[dcode],
                "place_class": pclass,
                "place_type": ptype,
                "lat": lat,
                "lng": lng,
            }
        )

    # Link matching LandsD records to existing 54 curated deep-research stories
    # Requires both exact Chinese name match AND spatial proximity (<= 3.5 km) to avoid cross-district collisions
    linked_gids: set[str] = set()
    curated_links: dict[str, dict] = {}

    for c in curated_places:
        base_zh = c["name_zh"].split("（")[0].strip()
        paren_zh = ""
        if "（" in c["name_zh"] and "）" in c["name_zh"]:
            paren_zh = c["name_zh"].split("（", 1)[1].split("）", 1)[0].strip()
        cand_names = {base_zh}
        if paren_zh:
            cand_names.add(paren_zh)
        for alt in c.get("alt_names", []):
            cand_names.add(alt.split("（")[0].strip())

        best = None
        best_dist = 1e9
        for rec in records:
            if rec["geo_name_id"] in linked_gids:
                continue
            rec_names = {rec["name_zh"]} | set(rec["aliases"])
            if not (cand_names & rec_names):
                continue
            dist = haversine_m(c["lat"], c["lng"], rec["lat"], rec["lng"])
            if dist <= 3500 and dist < best_dist:
                best = rec
                best_dist = dist

        if best:
            linked_gids.add(best["geo_name_id"])
            curated_links[c["id"]] = {
                "geo_name_id": best["geo_name_id"],
                "place_class": best["place_class"],
                "place_type": best["place_type"],
                "official_tc": best["name_zh"],
                "official_en": best["name_en"],
                "aliases": best["aliases"],
            }

    # Build compact entries for all remaining unlinked LandsD records
    remaining = [r for r in records if r["geo_name_id"] not in linked_gids]
    remaining.sort(key=lambda r: (r["district"], r["place_class"], r["place_type"], r["name_zh"]))

    entries = [
        [
            r["geo_name_id"],
            r["name_zh"],
            r["name_en"],
            r["aliases"],
            r["district"],
            r["place_class"],
            r["place_type"],
            r["lat"],
            r["lng"],
        ]
        for r in remaining
    ]

    output = {
        "source": {
            "name": "香港地政總署測繪處《地理名稱》（Geographic Name / Place Name）開放數據集",
            "publisher": "香港特別行政區政府地政總署（CSDI）",
            "dataset_id": "landsd_rcd_1648571595120_89752",
            "resource_id": "e0701826-5756-423e-8a48-a5f0c5b2e5e7",
            "data_gov_url": DATA_GOV_URL,
            "csdi_url": CSDI_URL,
            "wfs_endpoint": WFS_BASE,
            "imported_at": date.today().isoformat(),
        },
        "total_official_geo_names": len(records),
        "linked_to_curated": len(curated_links),
        "standalone_gazetteer_count": len(entries),
        "counts_by_class": dict(class_counts),
        "counts_by_type": dict(type_counts),
        "curated_links": curated_links,
        "fields": [
            "geo_name_id",
            "name_zh",
            "name_en",
            "aliases",
            "district",
            "place_class",
            "place_type",
            "lat",
            "lng",
        ],
        "entries": entries,
    }

    OUTPUT_PATH.write_text(
        json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    size_kb = OUTPUT_PATH.stat().st_size / 1024
    print(
        f"Generated {OUTPUT_PATH.relative_to(ROOT_DIR)} ({size_kb:.1f} KB): "
        f"{len(records)} official total = {len(curated_links)} linked to curated + {len(entries)} standalone."
    )


if __name__ == "__main__":
    main()
