"""Pack Cycles linear RGB output into 8-bit game textures. Requires Pillow."""
from PIL import Image, ImageFilter
from pathlib import Path
import sys

for path in map(Path,sys.argv[1:]):
    with Image.open(path) as src:
        # Sub-texel filter to suppress independent Monte Carlo noise in the bake.
        result = src.convert("RGB")
        if not path.stem.endswith("-walls"):
            result = result.filter(ImageFilter.GaussianBlur(.65))
    result.save(path,compress_level=8)
    print(path, path.stat().st_size)
