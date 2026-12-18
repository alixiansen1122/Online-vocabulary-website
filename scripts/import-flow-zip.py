import json
import os
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(r"c:\Users\24071\Desktop\Online-vocabulary-website")
URLS_PATH = ROOT / "scripts" / "flow-memory-urls.json"
MANIFEST_PATH = ROOT / "src" / "data" / "memory-images.json"
IMAGES_DIR = ROOT / "public" / "memory-images"
DOWNLOADS_DIR = Path(os.environ["USERPROFILE"]) / "Downloads"


def term_key(term: str) -> str:
    return re.sub(r"\s+", " ", (term or "").strip().lower())


def slugify(term: str) -> str:
    s = term_key(term)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "word"


def find_zip(arg_path: str | None) -> Path:
    if arg_path:
        p = Path(arg_path)
        if p.exists():
            return p
    candidates = sorted(
        DOWNLOADS_DIR.glob("vocab-memory-images*.zip"),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    if not candidates:
        raise FileNotFoundError(f"No vocab-memory-images*.zip found in {DOWNLOADS_DIR}")
    return candidates[0]


def main():
    zip_path = find_zip(sys.argv[1] if len(sys.argv) > 1 else None)
    print(f"Importing from: {zip_path}")

    items = json.loads(URLS_PATH.read_text(encoding="utf-8"))
    by_slug = {slugify(item["term"]): item for item in items}

    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8")) if MANIFEST_PATH.exists() else {}

    imported = 0
    with zipfile.ZipFile(zip_path, "r") as zf:
        for name in zf.namelist():
            base = Path(name).name
            if not base or base.startswith("."):
                continue
            stem = Path(base).stem
            ext = Path(base).suffix.lower() or ".webp"
            item = by_slug.get(stem)
            if not item:
                print(f"  [SKIP] Unknown slug in zip: {base}")
                continue
            dest = IMAGES_DIR / f"{stem}{ext}"
            dest.write_bytes(zf.read(name))
            manifest[term_key(item["term"])] = {
                "src": f"/memory-images/{stem}{ext}",
                "caption": item.get("caption", ""),
            }
            imported += 1

    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Successfully imported {imported} images. Total words in memory-images.json: {len(manifest)}")


if __name__ == "__main__":
    main()
