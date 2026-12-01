#!/usr/bin/env python3
"""Turn the generated art in ../../art/generated into game-ready assets in ../assets.

Run from anywhere:  python3 build_assets.py
Needs Pillow, numpy and scipy.
"""
import json
import pathlib
import sys

import numpy as np
from PIL import Image, ImageChops, ImageEnhance

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from assetlib import cutout, components, crop_component, fit  # noqa: E402

ART = HERE.parent.parent / "art" / "generated"
OUT = HERE.parent / "assets"
OUT.mkdir(exist_ok=True)
REVIEW = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
meta = {}


def save(im, name, q=84):
    im.save(OUT / name, "WEBP", quality=q, method=6)


# ---------------------------------------------------------------- player ----
CELL_W, CELL_H, FOOT_Y, BODY_H = 280, 230, 214, 150
ANIMS = [  # name, sheet, expected figures, which to keep, scale mode
    ("walk_down", "AN-002", 8, [0, 1, 2, 3, 4, 5, 6], "each"),
    ("walk_up", "AN-003", 7, [0, 1, 2, 3, 4, 5, 6], "each"),
    ("walk_side", "AN-004", 7, [0, 1, 2, 4, 5], "each"),
    ("idle_down", "AN-001", 6, [0], "each"),
    ("attack_side", "AN-006", 6, [0, 1, 2, 3, 4, 5], "sheet"),
    ("attack_down", "AN-007", 7, [0, 1, 2, 3, 4, 5, 6], "sheet"),
]


def split_figures(cut, expected):
    """Cut a row of figures apart. Uses separate blobs when they don't touch, else an even split."""
    boxes, lab = components(cut, min_area=250, merge=1)
    areas = sorted(((int((lab == b[4]).sum()), b) for b in boxes), key=lambda t: -t[0])
    bodies = sorted((b for _, b in areas[:expected]), key=lambda b: b[0])
    if len(bodies) == expected and areas[expected - 1][0] > areas[0][0] * 0.35:
        frames = []
        arr = np.asarray(cut)
        for bx0, by0, bx1, by1, bi in bodies:
            ids = [bi]
            for _, (x0, y0, x1, y1, i) in areas[expected:]:       # loose bits (blade tips) join the nearest body
                cx = (x0 + x1) / 2
                if bx0 - 30 <= cx <= bx1 + 30:
                    ids.append(i)
            part = arr.copy()
            part[:, :, 3] = np.where(np.isin(lab, ids), part[:, :, 3], 0)
            im = Image.fromarray(part, "RGBA")
            frames.append(im.crop(im.getbbox()))
        return frames
    a = np.asarray(cut)[:, :, 3] > 60
    xs = np.where(a.sum(axis=0) > 3)[0]
    x0, x1 = xs[0], xs[-1] + 1
    step = (x1 - x0) / expected
    print(f"   (figures touch: split evenly into {expected})")
    frames = []
    for i in range(expected):
        part = cut.crop((int(x0 + i * step), 0, int(x0 + (i + 1) * step), cut.height))
        pb, pl = components(part, min_area=60, merge=1)
        if pb:                                    # drop slivers of the neighbours that touch the cut edges
            main = max(pb, key=lambda b: int((pl == b[4]).sum()))
            keep = [b[4] for b in pb if b is main or (b[0] > 2 and b[2] < part.width - 2)]
            arr = np.asarray(part).copy()
            arr[:, :, 3] = np.where(np.isin(pl, keep), arr[:, :, 3], 0)
            part = Image.fromarray(arr, "RGBA")
        frames.append(part.crop(part.getbbox()))
    return frames


def build_player():
    cells = []
    for name, sheet, expected, keep, mode in ANIMS:
        cut = cutout(Image.open(ART / "animation" / f"{sheet}.webp"))
        frames = split_figures(cut, expected)
        med = float(np.median([f.height for f in frames]))
        idx = []
        for k in keep:
            f = frames[k]
            s = BODY_H / (f.height if mode == "each" else med)
            f = f.resize((max(1, round(f.width * s)), max(1, round(f.height * s))), Image.LANCZOS)
            a = np.asarray(f)[:, :, 3] > 60
            feet = a[int(f.height * 0.72):]
            xs = np.where(feet.any(axis=0))[0]
            ax = int(xs.mean()) if len(xs) else f.width // 2
            idx.append(len(cells)); cells.append((f, ax))
        meta.setdefault("player", {"cell": [CELL_W, CELL_H], "foot": [CELL_W // 2, FOOT_Y], "anims": {}})["anims"][name] = idx
        print(f"player {name}: {len(idx)} frames")
    cols = 6
    rows = -(-len(cells) // cols)
    atlas = Image.new("RGBA", (cols * CELL_W, rows * CELL_H), (0, 0, 0, 0))
    for i, (f, ax) in enumerate(cells):
        cell = Image.new("RGBA", (CELL_W, CELL_H), (0, 0, 0, 0))
        cell.paste(f, (CELL_W // 2 - ax, FOOT_Y - f.height))
        atlas.paste(cell, ((i % cols) * CELL_W, (i // cols) * CELL_H))
    meta["player"]["cols"] = cols
    save(atlas, "player.webp", 88)
    return atlas


# ------------------------------------------------------------- buildings ----
BUILDINGS = {  # id: stored width in px
    "BL-012": 760, "BL-013": 700, "BL-014": 560, "BL-015": 760, "BL-016": 700, "BL-017": 660, "BL-018": 560,
    "BL-019": 620, "BL-020": 620, "BL-021": 660, "BL-022": 620, "BL-023": 600, "BL-024": 330, "BL-025": 380,
    "BL-026": 360, "BL-027": 480, "BL-028": 440, "BL-029": 440, "BL-030": 300, "BL-032": 480, "BL-033": 320,
    "BL-034": 460, "BL-035": 200, "BL-036": 260, "BL-037": 260, "BL-039": 420, "BL-041": 1000,
}


PAPER_TOL = {"BL-035": 84, "BL-039": 70, "BL-028": 70, "BL-013": 60}


def biggest(cut, keep_ratio=0.02):
    boxes, lab = components(cut, min_area=400, merge=5)
    if not boxes:
        return cut
    areas = {b[4]: int((lab == b[4]).sum()) for b in boxes}
    top = max(areas.values())
    keep = np.isin(lab, [i for i, a in areas.items() if a >= top * keep_ratio])
    arr = np.asarray(cut).copy()
    arr[:, :, 3] = np.where(keep, arr[:, :, 3], 0)
    im = Image.fromarray(arr, "RGBA")
    return im.crop(im.getbbox())


def build_buildings():
    thumbs = []
    meta["buildings"] = {}
    for bid, w in BUILDINGS.items():
        src = Image.open(ART / "buildings" / f"{bid}.webp")
        cut = cutout(src, tol=PAPER_TOL.get(bid, 44))
        if bid == "BL-014":                        # the tree fortress: clear the paper showing through its leaves
            rgb = np.asarray(cut)[:, :, :3].astype(np.int16)
            paper = np.median(np.asarray(src.convert("RGB")).reshape(-1, 3), axis=0)
            arr = np.asarray(cut).copy()
            arr[:, :, 3] = np.where(np.abs(rgb - paper).sum(axis=2) < 36, 0, arr[:, :, 3])
            cut = Image.fromarray(arr, "RGBA")
        cut = biggest(cut)
        im = fit(cut, w=w)
        save(im, f"b_{bid}.webp")
        meta["buildings"][bid] = [im.width, im.height]
        thumbs.append((bid, im))
    print("buildings:", len(thumbs))
    return thumbs


# ---------------------------------------------------------------- nature ----
NATURE = [  # sheet, name prefix, stored height, min area
    ("PR-071", "pine", 300, 9000), ("PR-072", "tree", 400, 9000), ("PR-073", "rock", 150, 4000),
    ("PR-074", "peak", 420, 9000), ("PR-075", "bit", 96, 700),
]


def build_nature():
    sprites = []
    for sheet, prefix, h, min_area in NATURE:
        src = Image.open(ART / "props" / f"{sheet}.webp")
        mx, my = int(src.width * 0.03), int(src.height * 0.03)      # some sheets have a darker paper edge
        cut = cutout(src.crop((mx, my, src.width - mx, src.height - my)), tol=60 if sheet == "PR-073" else 46)
        if sheet == "PR-072":                      # trees: also clear the paper showing between branches
            rgb = np.asarray(cut)[:, :, :3].astype(np.int16)
            paper = np.median(np.asarray(src.convert("RGB")).reshape(-1, 3), axis=0)
            arr = np.asarray(cut).copy()
            arr[:, :, 3] = np.where(np.abs(rgb - paper).sum(axis=2) < 40, 0, arr[:, :, 3])
            cut = Image.fromarray(arr, "RGBA")
        boxes, lab = components(cut, min_area=min_area, merge=5)
        for i, b in enumerate(boxes):
            sprites.append((f"{prefix}{i}", fit(crop_component(cut, lab, b), h=h)))
        print(f"nature {prefix}: {len(boxes)}")
    width, x, y, row_h, rects = 2048, 0, 0, 0, {}
    for name, im in sprites:                       # shelf packing
        if x + im.width + 4 > width:
            x, y, row_h = 0, y + row_h + 4, 0
        rects[name] = [x, y, im.width, im.height]
        x += im.width + 4; row_h = max(row_h, im.height)
    atlas = Image.new("RGBA", (width, y + row_h), (0, 0, 0, 0))
    for name, im in sprites:
        atlas.paste(im, tuple(rects[name][:2]))
    save(atlas, "nature.webp", 86)
    meta["nature"] = rects
    return sprites


# -------------------------------------------------------------- textures ----
TEXTURES = [  # name, tile sheet, tile index in reading order
    ("grass", "TL-012", 4), ("heather", "TL-012", 0), ("mud", "TL-014", 0), ("dirt", "TL-012", 8),
    ("cobble", "TL-016", 0), ("water", "TL-019", 0), ("ice", "TL-022", 0), ("snow", "TL-023", 0),
    ("forest", "TL-026", 0), ("leaves", "TL-026", 5), ("rock", "TL-001", 8),
]
TEX = 256


def seamless(im):
    """Blend a texture with a half-shifted copy of itself, once per axis, so its edges match."""
    w, h = im.size
    for axis in (0, 1):
        shifted = ImageChops.offset(im, w // 2 if axis == 0 else 0, h // 2 if axis == 1 else 0)
        n = w if axis == 0 else h
        ramp = np.clip((1 - np.abs(np.linspace(-1, 1, n))) * 2.2, 0, 1)   # 1 in the middle, 0 at the edges
        mask = np.tile(ramp, (h, 1)) if axis == 0 else np.tile(ramp[:, None], (1, w))
        im = Image.composite(im, shifted, Image.fromarray((mask * 255).astype(np.uint8)))
    return im


def without_stones(tile):
    """Paint over the gray stones in the grass tile with grass from elsewhere in the same tile,
    so the repeating ground has no grid of stones. Rocks are placed as separate sprites instead."""
    from scipy import ndimage as ndi
    a = np.asarray(tile).astype(np.int16)
    sat = a.max(axis=2) - a.min(axis=2)
    mask = ndi.binary_dilation(sat < 34, iterations=5)
    out = a.copy()
    for dx, dy in ((37, 53), (-61, 29), (83, -47), (-29, -71), (101, 13), (-13, 97), (59, -89), (-97, -41)):
        src, smask = np.roll(a, (dy, dx), axis=(0, 1)), np.roll(mask, (dy, dx), axis=(0, 1))
        take = mask & ~smask
        out[take] = src[take]; mask = mask & ~take
    if mask.any():
        out[mask] = np.median(out[~mask].reshape(-1, 3), axis=0)
    return Image.fromarray(out.astype(np.uint8), "RGB")


def build_textures():
    strip = Image.new("RGB", (TEX * len(TEXTURES), TEX))
    cache, meta["textures"] = {}, {}
    for i, (name, sheet, idx) in enumerate(TEXTURES):
        if sheet not in cache:
            cut = cutout(Image.open(ART / "tiles" / f"{sheet}.webp"))
            cache[sheet] = (cut, components(cut, min_area=8000, merge=1)[0])
        cut, boxes = cache[sheet]
        x0, y0, x1, y1, _ = boxes[min(idx, len(boxes) - 1)]
        mx, my = (x1 - x0) * 0.1, (y1 - y0) * 0.1
        tile = cut.convert("RGB").crop((int(x0 + mx), int(y0 + my), int(x1 - mx), int(y1 - my))).resize((TEX, TEX), Image.LANCZOS)
        if name == "grass":
            tile = without_stones(tile)
        if name == "heather":                      # calmer: less saturated, mixed with grass
            grass = strip.crop((meta["textures"]["grass"] * TEX, 0, meta["textures"]["grass"] * TEX + TEX, TEX))
            tile = Image.blend(ImageEnhance.Color(tile).enhance(0.5), grass, 0.35)
        if name == "leaves":
            tile = ImageEnhance.Brightness(ImageEnhance.Color(tile).enhance(0.75)).enhance(0.62)
        strip.paste(seamless(tile), (i * TEX, 0))
        meta["textures"][name] = i
        print(f"texture {name}: {sheet} tile {idx} of {len(boxes)}")
    save(strip, "textures.webp", 88)
    return strip


# ------------------------------------------------------- paintings and UI ----
def build_gallery():
    n = 0
    for folder, prefix in (("environments", "EN"),):
        for p in sorted((ART / folder).glob(f"{prefix}-*.webp")):
            im = Image.open(p).convert("RGB")
            save(fit(im, w=1280) if im.width > 1280 else im, f"g_{p.stem}.webp", 72)
            n += 1
    for bid in ("BL-021", "BL-022"):
        save(fit(Image.open(ART / "buildings" / f"{bid}.webp").convert("RGB"), w=1000), f"g_{bid}.webp", 74)
        n += 1
    print("paintings:", n)
    # one sheet of small previews for the atlas cards
    files = sorted(OUT.glob("g_*.webp"))
    cols, tw, th = 12, 240, 135
    rows = -(-len(files) // cols)
    sheet = Image.new("RGB", (cols * tw, rows * th))
    index = {}
    for i, f in enumerate(files):
        im = Image.open(f).convert("RGB")
        w, h = im.size
        if w / h > tw / th:
            cw = int(h * tw / th); im = im.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
        else:
            ch = int(w * th / tw); im = im.crop((0, (h - ch) // 2, w, (h - ch) // 2 + ch))
        sheet.paste(im.resize((tw, th), Image.LANCZOS), ((i % cols) * tw, (i // cols) * th))
        index[f.stem[2:]] = i
    save(sheet, "thumbs.webp", 70)
    meta["thumbs"] = {"index": index, "cols": cols, "rows": rows}


def build_ui():
    logo = biggest(cutout(Image.open(ART / "ui" / "UI-001.webp"), tol=46), keep_ratio=0.004)
    save(fit(logo, w=900), "logo.webp", 90)
    for eid, name, w in (("EM-019", "mars", 220), ("EM-034", "mark", 200)):
        save(fit(biggest(cutout(Image.open(ART / "emblems" / f"{eid}.webp"))), w=w), f"{name}.webp", 88)
    meta["logo"] = True


def review(player, buildings, nature, strip):
    def board(items, cell, cols, bg):
        rows = -(-len(items) // cols)
        im = Image.new("RGB", (cols * cell[0], rows * cell[1]), bg)
        for i, (name, sp) in enumerate(items):
            t = sp.copy(); t.thumbnail((cell[0] - 8, cell[1] - 8))
            im.paste(t, ((i % cols) * cell[0] + 4, (i // cols) * cell[1] + 4), t)
        return im
    board(buildings, (190, 170), 7, (96, 128, 84)).save(REVIEW / "review-buildings.jpg", quality=80)
    board(nature, (120, 130), 12, (96, 128, 84)).save(REVIEW / "review-nature.jpg", quality=80)
    bg = Image.new("RGB", player.size, (96, 128, 84)); bg.paste(player, (0, 0), player)
    bg.resize((bg.width // 2, bg.height // 2)).save(REVIEW / "review-player.jpg", quality=80)
    n = strip.width // TEX
    tiled = Image.new("RGB", (n * 260, 260))
    for i in range(n):
        t = strip.crop((i * TEX, 0, (i + 1) * TEX, TEX)).resize((128, 128))
        for dx in (0, 128):
            for dy in (0, 128):
                tiled.paste(t, (i * 260 + dx, dy))
    tiled.save(REVIEW / "review-textures.jpg", quality=85)


if __name__ == "__main__":
    player = build_player()
    buildings = build_buildings()
    nature = build_nature()
    strip = build_textures()
    build_gallery()
    build_ui()
    (OUT / "assets.json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    if REVIEW:
        review(player, buildings, nature, strip)
    total = sum(p.stat().st_size for p in OUT.iterdir())
    print(f"{len(list(OUT.iterdir()))} files, {total / 1e6:.1f} MB")
