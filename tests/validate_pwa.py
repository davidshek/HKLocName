#!/usr/bin/env python3
"""Automated PWA & iphone-app-pwa.md compliance verification."""

import json
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent

SCAN_EXTS = {".html", ".css", ".js", ".mjs", ".py", ".webmanifest", ".json"}
ABSOLUTE_PATH_PATTERNS = [
    re.compile(r"/Users/"),
    re.compile(r"/home/"),
    re.compile(r"[A-Za-z]:\\\\"),
]


def main() -> int:
    errors = []

    # 1. Rule #1: Path portability — zero hardcoded absolute paths anywhere in project
    for path in ROOT_DIR.rglob("*"):
        if not path.is_file():
            continue
        if any(part.startswith(".") for part in path.relative_to(ROOT_DIR).parts):
            continue
        if "vendor" in path.relative_to(ROOT_DIR).parts:
            continue
        if path.suffix not in SCAN_EXTS:
            continue
        # Skip self pattern definitions
        if path.resolve() == Path(__file__).resolve():
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for pat in ABSOLUTE_PATH_PATTERNS:
            if pat.search(text):
                errors.append(f"Hardcoded local absolute path pattern '{pat.pattern}' found in {path.relative_to(ROOT_DIR)}")

    # 2. Rule #3: Service Worker versioned CACHE_NAME & asset manifest parity
    sw_path = ROOT_DIR / "sw.js"
    html_path = ROOT_DIR / "index.html"
    manifest_path = ROOT_DIR / "manifest.webmanifest"

    if not sw_path.exists():
        errors.append("Missing sw.js")
    else:
        sw_text = sw_path.read_text(encoding="utf-8")
        cache_match = re.search(r"const\s+CACHE_NAME\s*=\s*['\"](hklocname-(v\d+))['\"]", sw_text)
        if not cache_match:
            errors.append("sw.js missing versioned CACHE_NAME (expected hklocname-v<N>)")
        else:
            expected_cache = cache_match.group(1)
            expected_ver = cache_match.group(2)

            app_js_text = (ROOT_DIR / "js" / "app.js").read_text(encoding="utf-8")
            app_ver_match = re.search(r"const\s+APP_VERSION\s*=\s*['\"](v\d+)['\"]", app_js_text)
            if not app_ver_match or app_ver_match.group(1) != expected_ver:
                errors.append(
                    f"js/app.js APP_VERSION does not match sw.js CACHE_NAME version '{expected_ver}'"
                )

            html_check_text = html_path.read_text(encoding="utf-8")
            badge_match = re.search(
                r'id="app-version-badge"[^>]*>([^<]+)<', html_check_text
            )
            if not badge_match or badge_match.group(1).strip() != expected_ver:
                errors.append(
                    f"index.html #app-version-badge does not match sw.js version '{expected_ver}'"
                )
            cache_ver_match = re.search(
                r'id="app-cache-ver"[^>]*>([^<]+)<', html_check_text
            )
            if not cache_ver_match or expected_cache not in cache_ver_match.group(1):
                errors.append(
                    f"index.html #app-cache-ver does not contain sw.js CACHE_NAME '{expected_cache}'"
                )

        # Verify every local asset referenced by index.html exists and is cached in sw.js
        html_text = html_path.read_text(encoding="utf-8")
        local_refs = set(re.findall(r'(?:href|src)="(\./[^"]+)"', html_text))
        for ref in sorted(local_refs):
            rel = ref[2:]
            if not (ROOT_DIR / rel).exists():
                errors.append(f"index.html references missing local file: {ref}")
            if f"'{ref}'" not in sw_text and f'"{ref}"' not in sw_text:
                errors.append(f"Local asset {ref} referenced in index.html is missing from sw.js APP_SHELL_ASSETS")

        # Verify all JS modules imported by app.js exist and are cached in sw.js
        for js_file in (ROOT_DIR / "js").glob("*.js"):
            ref = f"./js/{js_file.name}"
            if f"'{ref}'" not in sw_text and f'"{ref}"' not in sw_text:
                errors.append(f"JS module {ref} is missing from sw.js APP_SHELL_ASSETS")

        if "'./data/places.json'" not in sw_text:
            errors.append("./data/places.json must be pre-cached in sw.js")
        if "'./data/landsd_gazetteer.json'" not in sw_text:
            errors.append("./data/landsd_gazetteer.json must be pre-cached in sw.js")
        if "/data/packs/" not in sw_text:
            errors.append("sw.js must cache lazy-loaded /data/packs/ JSON files for offline use")
        if "portal.csdi.gov.hk" not in sw_text or "WMSServer" not in sw_text:
            errors.append("sw.js should cache CSDI historical map export & PlanD WMSServer tiles under TILE_CACHE_NAME")

        # Verify every OVERLAY_CATALOG key in js/packs.js has a matching UI checkbox in index.html
        packs_js = (ROOT_DIR / "js" / "packs.js").read_text(encoding="utf-8")
        cat_match = re.search(r"export const OVERLAY_CATALOG\s*=\s*\{(.*?)\n\};", packs_js, re.S)
        if not cat_match:
            errors.append("Could not parse OVERLAY_CATALOG from js/packs.js")
        else:
            catalog_keys = set(re.findall(r"^\s*([a-z_]+)\s*:\s*\{", cat_match.group(1), re.M))
            ui_keys = set(re.findall(r'data-overlay-layer="([^"]+)"', html_text))
            missing_ui = catalog_keys - ui_keys
            extra_ui = ui_keys - catalog_keys
            if missing_ui:
                errors.append(f"OVERLAY_CATALOG keys missing in index.html: {sorted(missing_ui)}")
            if extra_ui:
                errors.append(f"Unknown data-overlay-layer keys in index.html: {sorted(extra_ui)}")

    # 3. Manifest checks
    if manifest_path.exists():
        mf = json.loads(manifest_path.read_text(encoding="utf-8"))
        if mf.get("display") != "standalone":
            errors.append("manifest.webmanifest display must be 'standalone'")
        for icon in mf.get("icons", []):
            src = icon.get("src", "")
            if src.startswith("./") and not (ROOT_DIR / src[2:]).exists():
                errors.append(f"Manifest icon missing on disk: {src}")
    else:
        errors.append("Missing manifest.webmanifest")

    # 4. Rule #2: iPhone narrow-screen & fullscreen touch guards
    layout_css = (ROOT_DIR / "styles" / "layout.css").read_text(encoding="utf-8")
    if "env(safe-area-inset-top)" not in layout_css:
        errors.append("styles/layout.css missing env(safe-area-inset-top) handling")
    if ".status-msg" not in layout_css or "text-overflow: ellipsis" not in layout_css:
        errors.append("styles/layout.css missing .status-msg narrow-screen anti-compression rule")

    map_js = (ROOT_DIR / "js" / "map.js").read_text(encoding="utf-8")
    if "invalidateSize" not in map_js:
        errors.append("js/map.js missing map.invalidateSize() touch/layout recovery")
    if "mapapi.geodata.gov.hk" in map_js:
        errors.append("js/map.js must not use deprecated mapapi.geodata.gov.hk domain")
    if "mapapi.hkmapservice.gov.hk" not in map_js:
        errors.append("js/map.js must use current official mapapi.hkmapservice.gov.hk domain")
    if "maxZoom: 22" not in map_js or "maxNativeZoom: 20" not in map_js:
        errors.append("js/map.js must support maxZoom: 22 with LandsD maxNativeZoom: 20")

    if errors:
        print(f"PWA VALIDATION FAILED ({len(errors)} issues):")
        for e in errors:
            print(f"  - {e}")
        return 1

    print("PASS: PWA shell, relative paths, SW cache parity, LandsD API domain & iPhone guards all validated.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
