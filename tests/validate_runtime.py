#!/usr/bin/env python3
"""Static & handler-level runtime validation for HKLocName (zero-network, portable)."""

import json
import mimetypes
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
JS_DIR = ROOT_DIR / "js"
sys.path.insert(0, str(ROOT_DIR / "scripts"))
from serve import HKLocNameHandler  # noqa: E402


def check_es_modules() -> list[str]:
    errors = []
    exports_by_file: dict[str, set[str]] = {}

    for js_file in sorted(JS_DIR.glob("*.js")):
        text = js_file.read_text(encoding="utf-8")
        names = set(
            re.findall(
                r"export\s+(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)",
                text,
            )
        )
        exports_by_file[js_file.name] = names

    for js_file in sorted(JS_DIR.glob("*.js")):
        text = js_file.read_text(encoding="utf-8")
        for match in re.finditer(
            r"import\s*\{([^}]+)\}\s*from\s*['\"]\.\/([^'\"]+)['\"]", text, re.S
        ):
            imported = [
                part.strip().split(" as ")[0].strip()
                for part in match.group(1).split(",")
                if part.strip()
            ]
            target = match.group(2)
            if target not in exports_by_file:
                errors.append(f"js/{js_file.name}: imports missing module './{target}'")
                continue
            for sym in imported:
                if sym not in exports_by_file[target]:
                    errors.append(
                        f"js/{js_file.name}: imported symbol '{sym}' not exported by js/{target}"
                    )
    return errors


def check_dom_ids() -> list[str]:
    errors = []
    html_text = (ROOT_DIR / "index.html").read_text(encoding="utf-8")
    dossier_text = (JS_DIR / "dossier.js").read_text(encoding="utf-8")
    defined_ids = set(re.findall(r'id="([^"]+)"', html_text)) | set(
        re.findall(r'id="([^"]+)"', dossier_text)
    )

    for js_file in sorted(JS_DIR.glob("*.js")):
        text = js_file.read_text(encoding="utf-8")
        for ref_id in re.findall(r"getElementById\(\s*['\"]([^'\"]+)['\"]\s*\)", text):
            if ref_id not in defined_ids:
                errors.append(
                    f"js/{js_file.name}: getElementById('{ref_id}') not found in index.html or dossier.js"
                )
    return errors


def check_app_shell_assets_and_mimes() -> list[str]:
    errors = []
    sw_text = (ROOT_DIR / "sw.js").read_text(encoding="utf-8")
    m = re.search(r"APP_SHELL_ASSETS\s*=\s*\[(.*?)\];", sw_text, re.S)
    if not m:
        return ["Could not parse APP_SHELL_ASSETS array from sw.js"]
    assets = re.findall(r"'(\./[^']*)'", m.group(1))
    if not assets:
        return ["APP_SHELL_ASSETS array is empty in sw.js"]

    ext_map = HKLocNameHandler.extensions_map
    for asset in assets:
        rel = "index.html" if asset == "./" else asset[2:]
        file_path = ROOT_DIR / rel
        if not file_path.is_file():
            errors.append(f"SW asset missing on disk: {asset}")
            continue
        raw = file_path.read_bytes()
        if len(raw) == 0:
            errors.append(f"SW asset is empty: {asset}")
            continue
        ext = file_path.suffix.lower()
        ctype = ext_map.get(ext) or mimetypes.guess_type(str(file_path))[0] or ""
        if ext == ".js" and "javascript" not in ctype:
            errors.append(f"Unexpected MIME '{ctype}' for {asset}")
        if ext == ".webmanifest" and "manifest" not in ctype and "json" not in ctype:
            errors.append(f"Unexpected MIME '{ctype}' for {asset}")
        if ext in (".json", ".webmanifest"):
            try:
                json.loads(raw.decode("utf-8"))
            except Exception as exc:
                errors.append(f"Invalid JSON in {asset}: {exc}")
        if ext == ".css":
            text = raw.decode("utf-8")
            if text.count("{") != text.count("}"):
                errors.append(f"Unbalanced CSS braces in {asset}")
    # Also validate all lazy-loaded data packs JSON syntax
    packs_dir = ROOT_DIR / "data" / "packs"
    if packs_dir.is_dir():
        for pf in sorted(packs_dir.glob("*.json")):
            try:
                json.loads(pf.read_text(encoding="utf-8"))
            except Exception as exc:
                errors.append(f"Invalid JSON in data/packs/{pf.name}: {exc}")
    return errors, len(assets)


def main() -> int:
    errors = []
    errors.extend(check_es_modules())
    errors.extend(check_dom_ids())
    asset_errors, asset_count = check_app_shell_assets_and_mimes()
    errors.extend(asset_errors)

    if errors:
        print(f"RUNTIME VALIDATION FAILED ({len(errors)} issues):")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(
        f"PASS: ES Module imports/exports, DOM ID references, CSS/JSON syntax & all {asset_count} SW app-shell assets + packs validated."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
