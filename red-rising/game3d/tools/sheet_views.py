"""Cut a character turnaround sheet into separate views for 3D reconstruction.

usage: python3 sheet_views.py SHEET.png OUTDIR [--views front,threequarter,side,back,closeup]
Finds the figures left to right (largest connected shapes), keeps the full-body ones,
and writes OUTDIR/<view>.png: the figure on a plain white square canvas, centred, with margin.
"""
import sys, pathlib
import numpy as np
from PIL import Image
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "game" / "tools"))
from assetlib import cutout, components, crop_component

src, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
names = (sys.argv[sys.argv.index("--views") + 1] if "--views" in sys.argv else "front,threequarter,side,back,closeup").split(",")
im = Image.open(src).convert("RGB")
rgba = cutout(im, tol=40, grow=2)
boxes, lab = components(rgba, min_area=8000, merge=10)
H = im.height
figs = [b for b in boxes if (b[3] - b[1]) > 0.45 * H]          # full-height figures and the close-up
figs.sort(key=lambda b: b[0])
print(len(boxes), "shapes;", len(figs), "figures:", [(b[0], b[2] - b[0], b[3] - b[1]) for b in figs])
for name, b in zip(names, figs):
    fig = crop_component(rgba, lab, b)
    side = int(max(fig.width, fig.height) * 1.18)
    canvas = Image.new("RGBA", (side, side), (255, 255, 255, 255))
    canvas.alpha_composite(fig, ((side - fig.width) // 2, (side - fig.height) // 2))
    canvas = canvas.convert("RGB")
    if side > 1400: canvas = canvas.resize((1400, 1400), Image.LANCZOS)
    canvas.save(out / f"{name}.png")
    print(name, fig.size, "->", out / f"{name}.png")
