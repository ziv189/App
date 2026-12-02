"""Cut Soul Cinema sprite sheets into separate transparent sprites for the game.

usage: python3 cut_sprites.py SHEET.png NAME OUTDIR [--max 768] [--min-area 6000]
Writes OUTDIR/NAME_<n>.webp (left to right) and prints a JSON list of {file, w, h}.
"""
import sys, json, pathlib
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "game" / "tools"))
from assetlib import cutout, components, crop_component

src, name, out = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
mx = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else 768
min_area = int(sys.argv[sys.argv.index("--min-area") + 1]) if "--min-area" in sys.argv else 6000
im = Image.open(src).convert("RGB")
rgba = cutout(im, tol=40, grow=2)
boxes, lab = components(rgba, min_area=min_area, merge=8)
H = im.height
boxes = [b for b in boxes if (b[3] - b[1]) > 0.18 * H]
boxes.sort(key=lambda b: (b[0] + b[2]) / 2)
res = []
for i, b in enumerate(boxes):
    spr = crop_component(rgba, lab, b)
    if spr.height > mx: spr = spr.resize((max(1, round(spr.width * mx / spr.height)), mx), Image.LANCZOS)
    f = out / f"{name}_{i}.webp"; spr.save(f, "WEBP", quality=88, method=4)
    res.append({"file": f.name, "w": spr.width, "h": spr.height})
print(json.dumps(res))
