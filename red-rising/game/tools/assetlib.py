"""Helpers for turning generated art (on an off-white page) into game sprites."""
import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi


def cutout(im, tol=34, grow=2):
    """Remove the paper background connected to the image border. Returns RGBA."""
    rgb = np.asarray(im.convert("RGB")).astype(np.int16)
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    bg = np.median(border, axis=0)
    near = np.abs(rgb - bg).sum(axis=2) < tol
    barrier = ndi.binary_dilation(~near, iterations=grow)       # close small gaps in ink outlines
    lab, _ = ndi.label(~barrier)
    ids = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bgmask = np.isin(lab, ids[ids != 0])
    bgmask = ndi.binary_dilation(bgmask, iterations=grow + 2) & near
    alpha = np.where(bgmask, 0, 255).astype(np.uint8)
    alpha = np.asarray(Image.fromarray(alpha).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7)))
    out = np.dstack([rgb.astype(np.uint8), alpha])
    return Image.fromarray(out, "RGBA")


def components(rgba, min_area=2500, merge=6):
    """Bounding boxes (x0, y0, x1, y1) of separate objects, in reading order."""
    a = np.asarray(rgba)[:, :, 3] > 40
    lab, n = ndi.label(ndi.binary_dilation(a, iterations=merge))
    boxes = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        if sl is None:
            continue
        area = int((lab[sl] == i).sum())
        if area >= min_area:
            boxes.append((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop, i))
    if not boxes:
        return [], lab
    row_h = np.median([b[3] - b[1] for b in boxes])
    boxes.sort(key=lambda b: (round((b[1] + b[3]) / 2 / max(1, row_h * 0.8)), b[0]))
    return boxes, lab


def crop_component(rgba, lab, box):
    x0, y0, x1, y1, i = box
    arr = np.asarray(rgba).copy()[y0:y1, x0:x1]
    keep = ndi.binary_dilation(lab[y0:y1, x0:x1] == i, iterations=1)
    arr[:, :, 3] = np.where(keep, arr[:, :, 3], 0)
    im = Image.fromarray(arr, "RGBA")
    bb = im.getbbox()
    return im.crop(bb) if bb else im


def fit(im, w=None, h=None):
    if h:
        w2 = max(1, round(im.width * h / im.height)); return im.resize((w2, h), Image.LANCZOS)
    h2 = max(1, round(im.height * w / im.width)); return im.resize((w, h2), Image.LANCZOS)
