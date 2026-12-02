"""Split a sprite sheet with N figures in a row into N transparent sprites, cutting at the
emptiest columns between them (works when figures touch).

usage: python3 split_sprites.py SHEET.png NAME OUTDIR N [--max 768]
"""
import sys, json, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / "game" / "tools"))
from assetlib import cutout

src, name, out, N = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3]), int(sys.argv[4]); out.mkdir(parents=True, exist_ok=True)
mx = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else 768
im = Image.open(src).convert("RGB")
rgba = np.asarray(cutout(im, tol=40, grow=2))
a = rgba[:, :, 3] > 40
# drop specks
lab, n = ndi.label(a); sizes = ndi.sum(a, lab, range(1, n + 1))
a = np.isin(lab, np.where(sizes > 1500)[0] + 1)
occ = ndi.uniform_filter1d(a.sum(axis=0).astype(float), 9)
cols = np.where(occ > 0)[0]; x0, x1 = cols[0], cols[-1]
W = x1 - x0
cuts = [x0]
for k in range(1, N):
    c = x0 + W * k / N; lo, hi = int(c - W / (2.6 * N)), int(c + W / (2.6 * N))
    cuts.append(lo + int(np.argmin(occ[lo:hi])))
cuts.append(x1 + 1)
res = []
for i in range(N):
    seg = rgba[:, cuts[i]:cuts[i + 1]].copy(); m = a[:, cuts[i]:cuts[i + 1]]
    seg[:, :, 3] = np.where(m, seg[:, :, 3], 0)
    spr = Image.fromarray(seg, "RGBA"); bb = spr.getbbox()
    if not bb: continue
    spr = spr.crop(bb)
    if spr.height > mx: spr = spr.resize((max(1, round(spr.width * mx / spr.height)), mx), Image.LANCZOS)
    f = out / f"{name}_{i}.webp"; spr.save(f, "WEBP", quality=88, method=4)
    res.append({"file": f.name, "w": spr.width, "h": spr.height})
print(json.dumps(res))
