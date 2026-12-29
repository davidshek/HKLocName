#!/usr/bin/env python3
"""
Import Hong Kong Lands Department Public Open Space (POS, 99 sites) and
Multi-functional Smart Lampposts Positioning Devices (416 lampposts + attached
Bluetooth/RFID/NFC/GeoMarker summary) into data/packs/urban_civic.json.

Sources:
  - Public Open Space: https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-public-open-space
    (CSDI landsd_rcd_1637304969323_68704)
  - Smart Lampposts Positioning: https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-geodetic-smartlp-positioning
    (CSDI landsd_rcd_1637304187229_53696)

All paths are resolved relative to this script (portable across directory moves).
"""

import json
import urllib.request
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_PATH = ROOT_DIR / "data" / "packs" / "urban_civic.json"

POS_WFS_URL = (
    "https://portal.csdi.gov.hk/server/services/common/"
    "landsd_rcd_1637304969323_68704/MapServer/WFSServer"
    "?service=WFS&version=2.0.0&request=GetFeature"
    "&typeNames=POS&outputFormat=GeoJSON&srsName=EPSG:4326&count=5000"
)

SMARTLP_WFS_BASE = (
    "https://portal.csdi.gov.hk/server/services/common/"
    "landsd_rcd_1637304187229_53696/MapServer/WFSServer"
    "?service=WFS&version=2.0.0&request=GetFeature"
    "&outputFormat=GeoJSON&srsName=EPSG:4326&count=5000&typeNames="
)

DEVICE_LAYERS = [
    ("IBEACON", "藍牙 iBeacon"),
    ("RFID", "RFID 標籤"),
    ("NFC", "NFC"),
    ("GEOMARKER", "地理二維碼"),
]


def fetch_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def clean_str(val) -> str:
    if val is None:
        return ""
    return str(val).strip()


def import_pos() -> list[dict]:
    gj = fetch_json(POS_WFS_URL)
    out = []
    for idx, feat in enumerate(gj.get("features", []), start=1):
        p = feat.get("properties") or {}
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        lng = round(float(coords[0]), 5)
        lat = round(float(coords[1]), 5)
        if not (22.10 <= lat <= 22.60 and 113.80 <= lng <= 114.50):
            continue

        obj_id = clean_str(p.get("OBJECTID")) or str(idx)
        name_zh = clean_str(p.get("設施名稱")) or clean_str(p.get("Facility_Name"))
        name_en = clean_str(p.get("Facility_Name"))
        if not name_zh:
            continue

        out.append(
            {
                "id": f"landsd-pos-{obj_id}",
                "name_zh": name_zh,
                "name_en": name_en,
                "district": clean_str(p.get("所屬區議會")) or "香港",
                "address_zh": clean_str(p.get("地址")) or clean_str(p.get("Address")),
                "ownership_zh": clean_str(p.get("業權")),
                "area_sqm": clean_str(p.get("面積_約__平方米_")),
                "access_zh": clean_str(p.get("前往方法___所處位置")),
                "hours_zh": clean_str(p.get("開放時間")),
                "seating_zh": clean_str(p.get("提供有蓋座位")),
                "barrier_free_zh": clean_str(p.get("提供無障礙通道設施")),
                "remarks_zh": clean_str(p.get("備註")),
                "updated": clean_str(p.get("Last_Updated_Date___最後更新日期")),
                "lat": lat,
                "lng": lng,
            }
        )
    out.sort(key=lambda r: (r["district"], r["name_zh"]))
    return out


def import_smart_lampposts() -> tuple[list[list], dict[str, int]]:
    lp_gj = fetch_json(SMARTLP_WFS_BASE + "LAMPPOST")
    devices_by_lp: dict[str, set[str]] = defaultdict(set)
    sublayer_counts: dict[str, int] = {}

    for layer_name, label_zh in DEVICE_LAYERS:
        try:
            sub_gj = fetch_json(SMARTLP_WFS_BASE + layer_name)
            feats = sub_gj.get("features", [])
            sublayer_counts[layer_name] = len(feats)
            for feat in feats:
                props = feat.get("properties") or {}
                lp_num = clean_str(
                    props.get("LP_NUM")
                    or props.get("LAMPPOST_NO")
                    or props.get("LP_NO")
                    or props.get("LAMP_POST_NO")
                )
                if lp_num:
                    devices_by_lp[lp_num].add(label_zh)
        except Exception as exc:
            print(f"  Warning: could not fetch {layer_name}: {exc}")
            sublayer_counts[layer_name] = 0

    out = []
    seen_lp: set[str] = set()
    for feat in lp_gj.get("features", []):
        p = feat.get("properties") or {}
        coords = (feat.get("geometry") or {}).get("coordinates") or []
        if len(coords) < 2:
            continue
        lng = round(float(coords[0]), 5)
        lat = round(float(coords[1]), 5)
        if not (22.10 <= lat <= 22.60 and 113.80 <= lng <= 114.50):
            continue

        lp_num = clean_str(p.get("LP_NUM"))
        if not lp_num or lp_num in seen_lp:
            continue
        seen_lp.add(lp_num)

        gl = round(float(p["LP_GL"]), 1) if p.get("LP_GL") not in (None, "") else None
        east = round(float(p["LP_EAST"]), 1) if p.get("LP_EAST") not in (None, "") else None
        north = round(float(p["LP_NORTH"]), 1) if p.get("LP_NORTH") not in (None, "") else None
        devs = "、".join(sorted(devices_by_lp.get(lp_num, set())))

        out.append([lp_num, gl, east, north, devs, lat, lng])

    out.sort(key=lambda r: r[0])
    return out, sublayer_counts


def main() -> None:
    print("Fetching Public Open Space (POS) from CSDI WFS...")
    pos_list = import_pos()
    print(f"  Fetched {len(pos_list)} Public Open Space entries.")

    print("Fetching Multi-functional Smart Lampposts & positioning devices from CSDI WFS...")
    lp_list, sub_counts = import_smart_lampposts()
    print(f"  Fetched {len(lp_list)} lampposts; sublayers={sub_counts}")

    output = {
        "pack": "urban_civic",
        "imported_at": date.today().isoformat(),
        "device_sublayer_counts": sub_counts,
        "sources": [
            {
                "title": "香港地政總署《公眾休憩空間》（Public Open Space）",
                "publisher": "香港特別行政區政府地政總署（data.gov.hk / CSDI）",
                "url": "https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-public-open-space",
                "note": f"CSDI landsd_rcd_1637304969323_68704（資源 2eee0e1f-c650-4d4c-b5d3-9dfa8b3e2ff1），共 {len(pos_list)} 處私人發展公眾休憩空間。",
            },
            {
                "title": "香港地政總署《多功能智慧燈柱定位裝置》",
                "publisher": "香港特別行政區政府地政總署（data.gov.hk / CSDI）",
                "url": "https://data.gov.hk/tc-data/dataset/hk-landsd-openmap-geodetic-smartlp-positioning",
                "note": f"CSDI landsd_rcd_1637304187229_53696（資源 0e9ccf96-e722-4281-9dd6-85bd05908b7b），共 {len(lp_list)} 支智慧燈柱及附設定位設備摘要。",
            },
        ],
        "pos": pos_list,
        "lamppost_fields": ["lp_num", "ground_level_m", "easting", "northing", "devices", "lat", "lng"],
        "lampposts": lp_list,
    }

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"Wrote {OUTPUT_PATH.relative_to(ROOT_DIR)} ({OUTPUT_PATH.stat().st_size / 1024:.1f} KB): "
        f"{len(pos_list)} POS + {len(lp_list)} smart lampposts."
    )


if __name__ == "__main__":
    main()
