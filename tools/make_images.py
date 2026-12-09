"""Convert original photos into the web images the site uses.

Usage (from the repository root):
    python tools/make_images.py           # convert new or changed photos
    python tools/make_images.py --force   # rebuild everything

Put originals in photos-src/<folder>/. Each one becomes WebP in by-hahn-assets/<folder>/,
with orientation fixed and all metadata (EXIF, GPS) removed. Both folders are git-ignored:
photos are served from https://assets.by-hahn.com (Cloudflare Pages), not from this repo.
See docs/cloudflare-assets.md for deploying by-hahn-assets/.

    photos-src/projects/name.jpg  ->  by-hahn-assets/projects/name.webp           viewer, long edge 2000px
                                      by-hahn-assets/projects/name-thumb-400.webp  16:10 thumbnail
                                      by-hahn-assets/projects/name-thumb-800.webp  16:10 thumbnail, 2x / mobile
    photos-src/life/name.jpg      ->  by-hahn-assets/life/name-800.webp            Life gallery, long edge 800px
                                      by-hahn-assets/life/name-1600.webp           Life viewer, long edge 1600px
    photos-src/<other>/name.jpg   ->  by-hahn-assets/<other>/name.webp             e.g., award photos for hover links
                                      by-hahn-assets/<other>/name-preview.webp     480px wide, for the hover card

File names are lowercased and spaces become hyphens. The script prints each file's URL;
for Life photos it also prints a data/life-photos.json entry with the size filled in.
Requires Pillow (pip install Pillow).
"""

import argparse
import json
import re
import sys
from pathlib import Path

try:
    from PIL import Image, ImageOps
except ImportError:
    sys.exit("Pillow is not installed. Run: pip install Pillow")

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "photos-src"
OUT = ROOT / "by-hahn-assets"
ASSETS_URL = "https://assets.by-hahn.com"
EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
QUALITY = 82

# Output variants per folder: (suffix, kind, size)
#   "fit":  scale so the long edge is at most `size` (never upscale)
#   "crop": center-crop to 16:10 at `size` = (width, height)
#   "width": scale to at most `size` pixels wide
VARIANTS = {
    "projects": [("", "fit", 2000), ("-thumb-400", "crop", (400, 250)), ("-thumb-800", "crop", (800, 500))],
    "life": [("-800", "fit", 800), ("-1600", "fit", 1600)],
}
DEFAULT_VARIANTS = [("", "fit", 2000), ("-preview", "width", 480)]


def slug(name):
    """'My Photo 01' -> 'my-photo-01'"""
    return re.sub(r"[^a-z0-9_-]+", "-", name.lower()).strip("-") or "image"


def render(image, kind, size):
    if kind == "crop":
        return ImageOps.fit(image, size, Image.Resampling.LANCZOS, centering=(0.5, 0.5))
    copy = image.copy()
    bound = (size, size) if kind == "fit" else (size, copy.height)
    copy.thumbnail(bound, Image.Resampling.LANCZOS)  # shrinks only
    return copy


def load(path):
    image = Image.open(path)
    image = ImageOps.exif_transpose(image)  # apply camera rotation before metadata is dropped
    has_alpha = image.mode in ("RGBA", "LA") or (image.mode == "P" and "transparency" in image.info)
    return image.convert("RGBA" if has_alpha else "RGB")


def convert(path, force):
    folder = path.parent.relative_to(SRC)
    variants = VARIANTS.get(folder.parts[0], DEFAULT_VARIANTS) if folder.parts else DEFAULT_VARIANTS
    target_dir = OUT / folder
    base = slug(path.stem)
    targets = [(target_dir / f"{base}{suffix}.webp", kind, size) for suffix, kind, size in variants]

    source_time = path.stat().st_mtime
    if not force and all(t.exists() and t.stat().st_mtime >= source_time for t, _, _ in targets):
        return None

    target_dir.mkdir(parents=True, exist_ok=True)
    image = load(path)
    written = []
    for target, kind, size in targets:
        # No exif/icc arguments, so the WebP carries no metadata
        output = render(image, kind, size)
        output.save(target, "WEBP", quality=QUALITY, method=6)
        written.append((target, output.size))
    return written


def url_of(target):
    """Public URL of a file in by-hahn-assets/ once deployed."""
    return f"{ASSETS_URL}/{target.relative_to(OUT).as_posix()}"


def life_entry(written):
    """data/life-photos.json entry for a converted Life photo."""
    (small, _), (full, (width, height)) = written
    return json.dumps({
        "src": url_of(small),
        "full": url_of(full),
        "w": width, "h": height,
        "alt": "", "caption": "", "date": "", "place": "",
    })


def main():
    parser = argparse.ArgumentParser(description="Convert photos-src/ originals into site images.")
    parser.add_argument("--force", action="store_true", help="rebuild every image, even if unchanged")
    args = parser.parse_args()

    if not SRC.is_dir():
        SRC.mkdir()
        print(f"Created {SRC.relative_to(ROOT)}/. Put originals in subfolders such as photos-src/projects/.")
        return

    sources = sorted(p for p in SRC.rglob("*") if p.is_file() and p.suffix.lower() in EXTENSIONS)
    converted = skipped = 0
    life_entries = []
    for path in sources:
        try:
            written = convert(path, args.force)
        except Exception as error:  # keep going; report the bad file
            print(f"  ! {path.relative_to(ROOT)}: {error}")
            continue
        if written is None:
            skipped += 1
            continue
        converted += 1
        print(f"  {path.relative_to(ROOT)}")
        for target, (width, height) in written:
            print(f"    -> {url_of(target)}  ({width}x{height}, {target.stat().st_size / 1024:.0f} KB)")
        if path.relative_to(SRC).parts[0] == "life":
            life_entries.append(life_entry(written))

    print(f"Done: {converted} converted, {skipped} unchanged.")
    if converted:
        print("Deploy by-hahn-assets/ to Cloudflare Pages before the new URLs work (docs/cloudflare-assets.md).")
        print("Projects/awards: link the main file's URL (no suffix); the site finds -thumb/-preview itself.")
    if life_entries:
        print("Life: add these to data/life-photos.json (newest first) and fill in the caption, date, and place.")
        for entry in life_entries:
            print(f"    {entry},")


if __name__ == "__main__":
    main()
