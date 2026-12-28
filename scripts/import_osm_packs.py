#!/usr/bin/env python3
"""
Import & clean OpenStreetMap (OSM) Hong Kong Natural Features & Folk Historic Sites
via the public Overpass API into two compact offline-ready lazy data packs:
  - data/packs/osm_nature.json
  - data/packs/osm_historic.json

License & Attribution:
  Data (c) OpenStreetMap contributors, available under the Open Database License (ODbL):
  https://www.openstreetmap.org/copyright

All paths are resolved relative to this script (portable across directory moves).
"""

import json
import math
import re
import time
import urllib.parse
import urllib.request
from collections import Counter
from datetime import date
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
PACKS_DIR = ROOT_DIR / "data" / "packs"

OVERPASS_URL = "https://overpass-api.de/api/interpreter"
USER_AGENT = "HKLocName-Importer/1.0 (https://github.com/davidshek/HKLocName)"

ODBL_SOURCE_BASE = {
    "publisher": "OpenStreetMap contributors (ODbL)",
    "url": "https://www.openstreetmap.org/copyright",
}

NATURE_QL = """[out:json][timeout:45];
area["ISO3166-2"="CN-HK"]->.hk;
(
  nwr["natural"~"^(bay|beach|peak|saddle|cape|cliff|rock|cave_entrance)$"]["name"](area.hk);
  nwr["waterway"="waterfall"]["name"](area.hk);
  nwr["place"~"^(island|islet)$"]["name"](area.hk);
);
out center tags;"""

HISTORIC_QL = """[out:json][timeout:45];
area["ISO3166-2"="CN-HK"]->.hk;
(
  nwr["historic"]["name"](area.hk);
);
out center tags;"""

HISTORIC_SUBTYPE_ZH = {
    "ruins": "歷史遺跡／廢墟",
    "boundary_stone": "歷史界石",
    "fort": "古砲台／軍事遺跡",
    "monument": "紀念碑／古蹟",
    "memorial": "歷史紀念物",
    "tomb": "古墓／墓葬",
    "mine": "古礦場遺跡",
    "wayside_shrine": "路邊神壇／土地壇",
    "archaeological_site": "考古遺址",
    "building": "歷史建築",
    "temple": "傳統廟宇",
    "house": "歷史大宅／老屋",
    "hamlet": "古村遺址",
    "railway_car": "歷史鐵路遺蹟",
    "bunker": "戰時碉堡／機槍堡",
    "milestone": "里程碑",
    "well": "古井",
    "yes": "民間歷史地點",
}

CJK_RE = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbf]")
LATIN_RE = re.compile(r"[A-Za-z]")


def haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def query_overpass(ql: str) -> list[dict]:
    body = urllib.parse.urlencode({"data": ql}).encode("utf-8")
    req = urllib.request.Request(
        OVERPASS_URL,
        data=body,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data.get("elements", [])


def extract_coords(el: dict) -> tuple[float, float] | None:
    lat = el.get("lat")
    lng = el.get("lon")
    if lat is None or lng is None:
        center = el.get("center") or {}
        lat = center.get("lat")
        lng = center.get("lon")
    if lat is None or lng is None:
        return None
    lat_f, lng_f = round(float(lat), 5), round(float(lng), 5)
    if not (22.10 <= lat_f <= 22.60 and 113.80 <= lng_f <= 114.50):
        return None
    return lat_f, lng_f


def split_bilingual_name(tags: dict) -> tuple[str, str, list[str]]:
    raw = (tags.get("name") or "").strip()
    zh = (
        tags.get("name:zh-Hant")
        or tags.get("name:zh-HK")
        or tags.get("name:zh")
        or tags.get("name:yue")
        or ""
    ).strip()
    en = (tags.get("name:en") or "").strip()

    if raw and (not zh or not en):
        # Handle Hong Kong OSM convention "中文名 English Name"
        m = re.match(r"^([^\x00-\x7F]+?)\s+([A-Za-z0-9'\"().,&/ -]+)$", raw)
        if m:
            if not zh:
                zh = m.group(1).strip()
            if not en:
                en = m.group(2).strip()
        elif not zh and CJK_RE.search(raw):
            zh = raw
        elif not en and LATIN_RE.search(raw) and not CJK_RE.search(raw):
            en = raw

    if not zh:
        zh = en or raw

    aliases = []
    for key in (
        "loc_name",
        "loc_name:zh",
        "old_name",
        "old_name:zh",
        "alt_name",
        "alt_name:zh",
        "alt_name:yue",
        "name:yue",
        "short_name",
    ):
        val = (tags.get(key) or "").strip()
        if not val:
            continue
        for part in re.split(r"[;；、]", val):
            cleaned = part.strip()
            if cleaned and cleaned != zh and cleaned != en and cleaned not in aliases:
                aliases.append(cleaned)

    return zh, en, aliases[:6]


def classify_nature_category(tags: dict) -> str | None:
    nat = tags.get("natural", "")
    ww = tags.get("waterway", "")
    pl = tags.get("place", "")
    if nat == "bay":
        return "bay"
    if nat == "peak":
        return "peak"
    if nat == "cape":
        return "cape"
    if pl in ("island", "islet"):
        return "island"
    if nat == "saddle":
        return "saddle"
    if nat in ("rock", "cliff"):
        return "rock"
    if nat == "cave_entrance":
        return "cave"
    if ww == "waterfall":
        return "waterfall"
    if nat == "beach":
        return "beach"
    return None


def deduplicate_records(records: list[dict]) -> list[dict]:
    """Deduplicate same-category + same-name node/way duplicates within 150m, keeping richest tags."""
    # Sort richest metadata first so we retain the best entry
    records.sort(key=lambda r: (r["richness"], r["osm_type"] == "node"), reverse=True)
    kept: list[dict] = []
    by_key: dict[tuple[str, str], list[dict]] = {}

    for rec in records:
        key = (rec["cat"], rec["name_zh"].lower())
        bucket = by_key.get(key, [])
        is_dup = False
        for prev in bucket:
            if haversine_m(rec["lat"], rec["lng"], prev["lat"], prev["lng"]) <= 150:
                # Merge any extra aliases into the kept record
                for a in rec["aliases"]:
                    if a not in prev["aliases"] and a != prev["name_zh"] and a != prev["name_en"]:
                        prev["aliases"].append(a)
                if not prev["ele"] and rec["ele"]:
                    prev["ele"] = rec["ele"]
                if not prev["wiki"] and rec["wiki"]:
                    prev["wiki"] = rec["wiki"]
                is_dup = True
                break
        if not is_dup:
            kept.append(rec)
            by_key.setdefault(key, []).append(rec)

    kept.sort(key=lambda r: (r["cat"], r["name_zh"]))
    return kept


def build_nature_pack(elements: list[dict]) -> dict:
    raw_records = []
    for el in elements:
        tags = el.get("tags") or {}
        cat = classify_nature_category(tags)
        if not cat:
            continue
        coords = extract_coords(el)
        if not coords:
            continue
        zh, en, aliases = split_bilingual_name(tags)
        if not zh:
            continue
        ele = (tags.get("ele") or "").strip()
        wiki = (tags.get("wikipedia") or tags.get("wikidata") or "").strip()
        osm_type = el.get("type", "node")[0]  # n / w / r
        osm_id = el.get("id")
        richness = len(aliases) * 2 + (2 if wiki else 0) + (1 if ele else 0) + (1 if en else 0)
        raw_records.append(
            {
                "id": f"osm-nat-{osm_type}{osm_id}",
                "osm_type": el.get("type", "node"),
                "osm_ref": f"{osm_type}/{osm_id}",
                "cat": cat,
                "name_zh": zh,
                "name_en": en,
                "aliases": aliases,
                "ele": ele,
                "wiki": wiki,
                "lat": coords[0],
                "lng": coords[1],
                "richness": richness,
            }
        )

    cleaned = deduplicate_records(raw_records)
    counts = Counter(r["cat"] for r in cleaned)

    entries = [
        [
            r["id"],
            r["cat"],
            r["name_zh"],
            r["name_en"],
            r["aliases"],
            r["ele"],
            r["wiki"],
            r["osm_ref"],
            r["lat"],
            r["lng"],
        ]
        for r in cleaned
    ]

    return {
        "pack": "osm_nature",
        "imported_at": date.today().isoformat(),
        "counts_by_category": dict(counts),
        "sources": [
            {
                **ODBL_SOURCE_BASE,
                "title": "OpenStreetMap 香港自然地貌（海灣、山峰、海角、島嶼、山坳、奇石崖壁、洞穴、瀑布、沙灘）",
                "note": f"經 Overpass API（area ISO3166-2=CN-HK）於 {date.today().isoformat()} 匯入並去重，共 {len(entries)} 處；依 ODbL 授權發布。",
            }
        ],
        "fields": [
            "id",
            "cat",
            "name_zh",
            "name_en",
            "aliases",
            "ele",
            "wiki",
            "osm_ref",
            "lat",
            "lng",
        ],
        "entries": entries,
    }


def build_historic_pack(elements: list[dict]) -> dict:
    raw_records = []
    for el in elements:
        tags = el.get("tags") or {}
        hval = (tags.get("historic") or "").strip().lower()
        if not hval:
            continue
        coords = extract_coords(el)
        if not coords:
            continue
        zh, en, aliases = split_bilingual_name(tags)
        if not zh:
            continue
        subtype_zh = HISTORIC_SUBTYPE_ZH.get(hval, f"歷史地點（{hval}）")
        wiki = (tags.get("wikipedia") or tags.get("wikidata") or "").strip()
        desc = (tags.get("description:zh") or tags.get("description") or tags.get("inscription") or "").strip()[:140]
        osm_type = el.get("type", "node")[0]
        osm_id = el.get("id")
        richness = len(aliases) * 2 + (2 if wiki else 0) + (2 if desc else 0) + (1 if en else 0)
        raw_records.append(
            {
                "id": f"osm-hist-{osm_type}{osm_id}",
                "osm_type": el.get("type", "node"),
                "osm_ref": f"{osm_type}/{osm_id}",
                "cat": hval,
                "subtype_zh": subtype_zh,
                "name_zh": zh,
                "name_en": en,
                "aliases": aliases,
                "ele": "",
                "desc": desc,
                "wiki": wiki,
                "lat": coords[0],
                "lng": coords[1],
                "richness": richness,
            }
        )

    cleaned = deduplicate_records(raw_records)
    counts = Counter(r["cat"] for r in cleaned)

    entries = [
        [
            r["id"],
            r["subtype_zh"],
            r["name_zh"],
            r["name_en"],
            r["aliases"],
            r["desc"],
            r["wiki"],
            r["osm_ref"],
            r["lat"],
            r["lng"],
        ]
        for r in cleaned
    ]

    return {
        "pack": "osm_historic",
        "imported_at": date.today().isoformat(),
        "counts_by_subtype": dict(counts.most_common(20)),
        "sources": [
            {
                **ODBL_SOURCE_BASE,
                "title": "OpenStreetMap 香港民間歷史遺跡（historic=*：遺跡、界石、砲台、古墓、古礦場、神壇碑記）",
                "note": f"經 Overpass API（area ISO3166-2=CN-HK）於 {date.today().isoformat()} 匯入並去重，共 {len(entries)} 處；依 ODbL 授權發布。",
            }
        ],
        "fields": [
            "id",
            "subtype_zh",
            "name_zh",
            "name_en",
            "aliases",
            "desc",
            "wiki",
            "osm_ref",
            "lat",
            "lng",
        ],
        "entries": entries,
    }


def main() -> None:
    PACKS_DIR.mkdir(parents=True, exist_ok=True)

    print("Fetching Hong Kong OSM natural features from Overpass API...")
    nat_elements = query_overpass(NATURE_QL)
    nat_pack = build_nature_pack(nat_elements)
    nat_path = PACKS_DIR / "osm_nature.json"
    nat_path.write_text(
        json.dumps(nat_pack, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Wrote {nat_path.relative_to(ROOT_DIR)} ({nat_path.stat().st_size / 1024:.1f} KB): "
        f"{len(nat_pack['entries'])} records {nat_pack['counts_by_category']}"
    )

    # Be polite to public Overpass instance between queries
    time.sleep(2.5)

    print("Fetching Hong Kong OSM historic features from Overpass API...")
    hist_elements = query_overpass(HISTORIC_QL)
    hist_pack = build_historic_pack(hist_elements)
    hist_path = PACKS_DIR / "osm_historic.json"
    hist_path.write_text(
        json.dumps(hist_pack, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Wrote {hist_path.relative_to(ROOT_DIR)} ({hist_path.stat().st_size / 1024:.1f} KB): "
        f"{len(hist_pack['entries'])} records"
    )


if __name__ == "__main__":
    main()
