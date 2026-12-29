#!/usr/bin/env python3
"""Automated integrity & citation verification for data/places.json."""

import json
import sys
from collections import Counter
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT_DIR / "data" / "places.json"
GAZETTEER_FILE = ROOT_DIR / "data" / "landsd_gazetteer.json"
PACKS_DIR = ROOT_DIR / "data" / "packs"

EXPECTED_PACKS = {
    "heritage_monuments": ("monuments", "trail_points", "trail_lines", "archaeological", "sunyatsen"),
    "heritage_graded": ("entries",),
    "heritage_trees": ("entries",),
    "boundaries_rural": ("villages", "historical_districts"),
    "hiking_trails": ("trails", "geopark", "country_parks", "closed_trails"),
    "hiking_spots": ("attractions", "viewing_points", "campsites", "tree_walks"),
    "hiking_facilities": ("entries",),
    "osm_nature": ("entries",),
    "osm_historic": ("entries",),
    "geodetic_trig": ("entries",),
    "urban_civic": ("pos", "lampposts"),
}

VALID_RAO_ETYMOLOGY = {
    "肖形地名", "示位地名", "說明地名", "物產地名", "用途地名", "族性地名",
    "祈願地名", "歷史地名", "掌故地名", "宗教地名", "風水地名", "其他地名",
}

VALID_CHRONICLE_CONTEXTS = {
    "歷朝建置與海防",
    "古代鄉里與傳統產業社區",
    "開埠市區與維多利亞城演變",
    "近代新市鎮與十八區演變",
}

VALID_GEO_CLASSES = {"Settlement", "Topographic", "Hydrographic"}
VALID_GEO_TYPES = {
    "Village", "Area", "Town",
    "Hill", "Cape", "Island", "Reef", "Pass", "Rock", "Valley", "Cave", "Peninsula", "Islands",
    "Bay", "River", "Strait", "Stream", "Harbour", "Channel",
}

EXPECTED_DISTRICTS = {
    "中西區", "灣仔區", "東區", "南區",
    "油尖旺區", "深水埗區", "九龍城區", "黃大仙區", "觀塘區",
    "葵青區", "荃灣區", "屯門區", "元朗區", "北區",
    "大埔區", "沙田區", "西貢區", "離島區",
}

FORBIDDEN_TOKENS = ["TODO", "TBD", "FIXME", "example.com", "placeholder"]


def main() -> int:
    errors = []

    if not DATA_FILE.exists():
        print(f"FAIL: Missing dataset {DATA_FILE}")
        return 1

    raw_text = DATA_FILE.read_text(encoding="utf-8")
    for token in FORBIDDEN_TOKENS:
        if token.lower() in raw_text.lower():
            errors.append(f"Forbidden placeholder token found in dataset: {token}")

    data = json.loads(raw_text)
    places = data.get("places", [])
    if len(places) != 54:
        errors.append(f"Expected 54 curated places, found {len(places)}")

    ids = set()
    district_counts = Counter()

    for idx, p in enumerate(places):
        pid = p.get("id", f"<index:{idx}>")
        if pid in ids:
            errors.append(f"Duplicate place id: {pid}")
        ids.add(pid)

        for req in ("id", "name_zh", "name_en", "jyutping", "region", "district", "era", "summary", "origin_story"):
            val = p.get(req)
            if not isinstance(val, str) or not val.strip():
                errors.append(f"{pid}: missing or empty required field '{req}'")

        lat, lng = p.get("lat"), p.get("lng")
        if not (isinstance(lat, (int, float)) and 22.15 <= lat <= 22.58):
            errors.append(f"{pid}: lat {lat} out of Hong Kong bounds")
        if not (isinstance(lng, (int, float)) and 113.83 <= lng <= 114.45):
            errors.append(f"{pid}: lng {lng} out of Hong Kong bounds")

        cats = p.get("categories")
        if not isinstance(cats, list) or len(cats) == 0:
            errors.append(f"{pid}: must have at least one category")

        etym = p.get("etymology_classes")
        if not isinstance(etym, list) or len(etym) == 0:
            errors.append(f"{pid}: missing Rao etymology_classes")
        else:
            for ec in etym:
                if ec not in VALID_RAO_ETYMOLOGY:
                    errors.append(f"{pid}: invalid Rao etymology class '{ec}'")

        cctx = p.get("chronicle_context")
        if cctx not in VALID_CHRONICLE_CONTEXTS:
            errors.append(f"{pid}: invalid HK Chronicles context '{cctx}'")

        timeline = p.get("timeline")
        if not isinstance(timeline, list) or len(timeline) < 2:
            errors.append(f"{pid}: timeline should have at least 2 entries")

        sources = p.get("sources")
        if not isinstance(sources, list) or len(sources) == 0:
            errors.append(f"{pid}: must have at least 1 verifiable source citation")
        else:
            for s in sources:
                if not s.get("title") or not s.get("publisher"):
                    errors.append(f"{pid}: source missing title or publisher: {s}")
                url = s.get("url", "")
                if url and not (url.startswith("https://") or url.startswith("http://")):
                    errors.append(f"{pid}: invalid source URL '{url}'")

        district_counts[p.get("district")] += 1

    # Check all 18 districts covered with 3 places each
    missing_districts = EXPECTED_DISTRICTS - set(district_counts.keys())
    if missing_districts:
        errors.append(f"Missing districts: {sorted(missing_districts)}")
    for dist in sorted(EXPECTED_DISTRICTS):
        if district_counts[dist] < 3:
            errors.append(f"District {dist} has only {district_counts[dist]} places (expected >= 3)")

    # Validate related_ids graph
    for p in places:
        pid = p["id"]
        for rid in p.get("related_ids", []):
            if rid == pid:
                errors.append(f"{pid}: self-referencing related_id")
            if rid not in ids:
                errors.append(f"{pid}: unknown related_id '{rid}'")

    # Validate official LandsD gazetteer dataset
    seen_gids = set()
    if not GAZETTEER_FILE.exists():
        errors.append(f"Missing official gazetteer dataset {GAZETTEER_FILE}")
    else:
        gaz = json.loads(GAZETTEER_FILE.read_text(encoding="utf-8"))
        src = gaz.get("source", {})
        if "e0701826-5756-423e-8a48-a5f0c5b2e5e7" not in src.get("data_gov_url", ""):
            errors.append("landsd_gazetteer.json missing verified data.gov.hk resource URL")
        if "landsd_rcd_1648571595120_89752" not in src.get("csdi_url", ""):
            errors.append("landsd_gazetteer.json missing verified CSDI dataset URL")

        curated_links = gaz.get("curated_links", {})
        entries = gaz.get("entries", [])

        for cid, link in curated_links.items():
            if cid not in ids:
                errors.append(f"curated_links references unknown curated id: {cid}")
            gid = str(link.get("geo_name_id", ""))
            if not gid or gid in seen_gids:
                errors.append(f"Duplicate or missing geo_name_id in curated_links: {gid}")
            seen_gids.add(gid)
            if link.get("place_class") not in VALID_GEO_CLASSES:
                errors.append(f"Invalid place_class in curated_links[{cid}]: {link.get('place_class')}")
            if link.get("place_type") not in VALID_GEO_TYPES:
                errors.append(f"Invalid place_type in curated_links[{cid}]: {link.get('place_type')}")

        for idx, row in enumerate(entries):
            if not isinstance(row, list) or len(row) != 9:
                errors.append(f"gazetteer entry[{idx}] malformed tuple")
                continue
            gid, name_zh, name_en, aliases, district, pclass, ptype, lat, lng = row
            if not gid or gid in seen_gids:
                errors.append(f"Duplicate or empty geo_name_id in entries: {gid}")
            seen_gids.add(gid)
            if not name_zh:
                errors.append(f"gazetteer GEO_NAME_ID={gid} missing Chinese/fallback name")
            if district not in EXPECTED_DISTRICTS:
                errors.append(f"gazetteer GEO_NAME_ID={gid} invalid district '{district}'")
            if pclass not in VALID_GEO_CLASSES:
                errors.append(f"gazetteer GEO_NAME_ID={gid} invalid place_class '{pclass}'")
            if ptype not in VALID_GEO_TYPES:
                errors.append(f"gazetteer GEO_NAME_ID={gid} invalid place_type '{ptype}'")
            if not (isinstance(lat, (int, float)) and 22.15 <= lat <= 22.58):
                errors.append(f"gazetteer GEO_NAME_ID={gid} lat {lat} out of HK bounds")
            if not (isinstance(lng, (int, float)) and 113.83 <= lng <= 114.45):
                errors.append(f"gazetteer GEO_NAME_ID={gid} lng {lng} out of HK bounds")

        total_expected = gaz.get("total_official_geo_names", 0)
        if len(seen_gids) != total_expected or total_expected < 2700:
            errors.append(
                f"Expected >= 2700 unique official GEO_NAME_IDs matching total_official_geo_names ({total_expected}), got {len(seen_gids)}"
            )

    # Validate 7 v4 official open-data packs
    total_pack_records = 0
    for pack_name, expected_keys in EXPECTED_PACKS.items():
        pack_path = PACKS_DIR / f"{pack_name}.json"
        if not pack_path.exists():
            errors.append(f"Missing v4 data pack: {pack_path.relative_to(ROOT_DIR)}")
            continue
        raw_pack = pack_path.read_text(encoding="utf-8")
        if "\ufffd" in raw_pack:
            errors.append(f"{pack_name}.json contains garbled replacement character U+FFFD")
        pack_data = json.loads(raw_pack)
        pack_sources = pack_data.get("sources", [])
        if not isinstance(pack_sources, list) or len(pack_sources) == 0:
            errors.append(f"{pack_name}.json missing verifiable 'sources' list")
        else:
            for s in pack_sources:
                if not s.get("title") or not s.get("publisher"):
                    errors.append(f"{pack_name}.json source missing title/publisher: {s}")
        for key in expected_keys:
            items = pack_data.get(key)
            if not isinstance(items, list):
                errors.append(f"{pack_name}.json missing array '{key}'")
                continue
            if key != "closed_trails" and len(items) == 0:
                errors.append(f"{pack_name}.json array '{key}' is unexpectedly empty")
            total_pack_records += len(items)
            # Spot-check HK bounds for point entries
            for item in items:
                lat = lng = None
                if isinstance(item, dict) and "lat" in item and "lng" in item:
                    lat, lng = item["lat"], item["lng"]
                elif isinstance(item, list) and len(item) >= 2 and isinstance(item[-2], (int, float)) and isinstance(item[-1], (int, float)):
                    lat, lng = item[-2], item[-1]
                if lat is not None and lng is not None:
                    if not (22.10 <= lat <= 22.60 and 113.80 <= lng <= 114.50):
                        errors.append(f"{pack_name}.{key}: coordinate ({lat}, {lng}) out of HK bounds")
                        break

    if errors:
        print(f"DATA VALIDATION FAILED ({len(errors)} issues):")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(
        f"PASS: data/places.json ({len(places)} curated across 18 districts, Rao+HKChronicles tagged) + "
        f"data/landsd_gazetteer.json ({len(seen_gids)} official LandsD geographic names) + "
        f"{len(EXPECTED_PACKS)} v6 open-data & OSM packs ({total_pack_records} records) all validated."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
