#!/usr/bin/env python3
"""Automated integrity & citation verification for data/places.json."""

import json
import sys
from collections import Counter
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT_DIR / "data" / "places.json"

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

    if errors:
        print(f"DATA VALIDATION FAILED ({len(errors)} issues):")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(f"PASS: data/places.json validated ({len(places)} places across {len(district_counts)} districts, all citations & coordinates valid).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
