# What is sewn on the jersey, in the outlines of the owner's sheet (sheet_shapes.json): the star with its tail, the numbers, the
# collar and the lacing. All of it in millimeters, x to the right and y down, from the origin that the shape has on the
# sheet. A sign knows for every spot how far inside of each color it is, so its edges stay sharp however near you come.
import cv2
import numpy as np
from skier_marks import Flat, bent, outward
from skier_sew_place import SHAPES

part = lambda shape, name: np.array(SHAPES[shape]['parts'][name]['points'], float) * 1000

class Sign:
    """`white`, `navy`: how far inside. `felt`: the same for the thick white felt alone. `ground`: 1 where it lies on smooth cloth instead
    of mesh. `high`: how far it stands up, mm."""
    def __init__(self, table, white, navy, felt, ground, high): self.table, self.white, self.navy, self.felt, self.ground, self.high = table, white, navy, felt, ground, high

    def at(self, x, y):
        t = self.table; return [t.at(f, x, y, o) for f, o in ((self.white, -30), (self.navy, -30), (self.felt, -30), (self.ground, 0), (self.high, 0))]

def smooth(mask, by):
    """Takes the steps of the pixels out of a traced outline. `by`: in pixels of the table."""
    return cv2.GaussianBlur(mask.astype(np.float32), (0, 0), by) > .5

def step(x, a, b): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)

def felt_height(f, step_, edge=4., up=1.):
    """Thick felt: an edge that is rolled over a cord, a groove beside it, and then flat. Where it is narrow it is only round. `step_`: mm from pixel to pixel."""
    r = int(edge * 2.2 / step_) | 1; half = cv2.blur(cv2.dilate(f.astype(np.float32), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (r, r))), (r, r)); wide = step(half, edge * 1.1, edge * 1.7); e = np.minimum(edge, np.maximum(half, .8) * 1.6)
    roll = np.sqrt(np.clip(1 - (2 * np.clip(f / e, 0, 1) - 1) ** 2, 0, 1)); thin = np.sqrt(np.clip(f / np.maximum(half, .8), 0, 1)); thick = 1.35 * roll * (f < edge) + .75 * step(f, edge - .6, edge + 1.6) - .4 * np.exp(-((f - edge - .3) / .7) ** 2)
    return up * (f > 0) * (thick * wide + 1.1 * thin * (1 - wide))

def embroidered(l, wide): """A line of thread: round.""" ; return .8 * np.sqrt(np.clip(l / (wide / 2), 0, 1)) * (l > 0)

def star():
    """The shooting star on the chest."""
    s = 'chest_star'; t = Flat((-205, 20, 200, 390)); body = part(s, 'star'); white = t.fill(body); k = 1 / t.step; gx = (np.arange(t.size[1]) * t.step + t.box[0])[None]; round_ = lambda mm: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(mm * k) | 1,) * 2)
    rough = t.fill(part(s, 'stroke_upper')) | t.fill(part(s, 'strokes_lower')); fine = smooth(rough, .8 * k); thin = ~cv2.morphologyEx(fine.astype(np.uint8), cv2.MORPH_OPEN, round_(7)).astype(bool); strokes = smooth(rough, 2.6 * k) | (smooth(rough, 1.3 * k) & thin); tips = np.zeros(t.size, np.uint8)
    for name in ('strokes_lower_tip', 'strokes_lower_tip2'):        # the last thin bit of a stroke, a point on the sheet
        p = part(s, name); d = p[0] - p[1]; p = bent(np.concatenate([[p[0] + d * .5], p]), 12); n = len(p)
        for i in range(n - 1): cv2.line(tips, *[tuple(int(v) for v in np.round((q - t.box[:2]) * k * 16)) for q in (p[i], p[i + 1])], 1, max(1, int(round(3. * k * (1 - i / n) ** .7))), cv2.LINE_8, 4)
    strokes |= tips > 0; on = t.inside(white); cut = (gx < body[:, 0].max() - 14) | (on > -7.5); one, two = t.fill(outward(body, 5.2)) & cut, t.fill(outward(body, 7.9)) & ((gx < body[:, 0].max() - 14) | (on > -10.2))      # the corner at the armpit is a round one
    above, below = (t.fill(part(s, n)) for n in ('line_above', 'line_below')); near = t.inside(above | below) > -3.5; left = (gx < -9) & ~(t.inside(below) > -4); ring = two & ~one & (near | (gx > 20)) & ~left & ~(t.inside(strokes) > -9)      # to the left the line leaves the star and goes on above the tail
    tail = smooth(above, 1.5 * k) & (gx < 14); ring = smooth(ring | (tail & (gx > -14)), .5 * k); small = smooth(t.fill(part(s, 'line_small')), .7 * k); line = (ring | tail | (small & ~one)) & ~strokes; felt = white | strokes; f = t.inside(felt); line &= f < -2.; w = felt | line
    between = cv2.morphologyEx((one | tail).astype(np.uint8), cv2.MORPH_CLOSE, round_(12)) > 0; n = (((one | (between & (gx < 2.5) & (gx > body[:, 0].min() - 4))) & ~white) | ((f > -3.2) & ~felt)) & ~w; ground = t.inside(cv2.morphologyEx((w | n).astype(np.uint8), cv2.MORPH_CLOSE, round_(26)) > 0) > -1
    l = t.inside(line); return Sign(t, t.inside(w), t.inside(n), f, ground.astype(np.float32), np.maximum(felt_height(f, t.step), embroidered(l, 2.7)) + .25 * ground)

def digit(half, top, low, cut, notch, hole, upper, lower, waist=-5.):
    """One 8 with all its corners cut off, its middle at 0. `cut`, `notch`: how much is missing at the corners and at the waist, across and down."""
    a, b = cut; n, h = notch; r = [(half - a, top), (half, top + b), (half, waist - h), (half - n, waist), (half, waist + h), (half, low - b), (half - a, low)]; box = lambda y0, y1: [(-hole, y0), (hole, y0), (hole, y1), (-hole, y1)]
    return np.array(r + [(-x, y) for x, y in r[::-1]], float), [np.array(box(*upper), float), np.array(box(*lower), float)]

def number(one, apart, ring, line, inner, edge, room):
    """Two of them side by side. `ring`: of navy round the felt, `line`: of white round that, `inner`: the same in the holes, for navy and the thin line."""
    outer, holes = one; x = np.abs(outer[:, 0]).max() + apart + room; t = Flat((-x, outer[:, 1].min() - room, x, outer[:, 1].max() + room)); put = lambda p, by=0.: [(outward(p, by) if by else p) + [s * apart, 0] for s in (-1, 1)]
    both = t.fill(*put(outer)); cut = t.fill(*[q for h in holes for q in put(h)]); less = t.fill(*[q for h in holes for q in put(h, -inner[0])]); least = t.fill(*[q for h in holes for q in put(h, -inner[0] - inner[1])])
    big, all_ = [np.maximum.reduce([t.fill(q) for q in put(outer, k)]) for k in (ring, ring + line)]; felt = both & ~cut; lines = (all_ & ~big) | (less & ~least); w = felt | lines; n = (big & ~both) | (cut & ~less); f = t.inside(felt); l = t.inside(lines)
    return Sign(t, t.inside(w), t.inside(n), f, t.fill(*put(outer, ring + line + 1)).astype(np.float32), np.maximum(felt_height(f, t.step, edge), embroidered(l, line)) + .25 * all_)

def back_number(): return number(digit(68, -141, 139.5, (31.5, 38), (17.5, 20.5), 23.7, (-89.3, -30.8), (19.8, 86.8)), 81, 7., 2.8, (7.3, 1.5), 5., 16)
def arm_number(): return number(digit(27.6, -48.5, 47, (11.5, 11.5), (8.6, 9.2), 8.2, (-31.5, -12.), (5.5, 28.), -3.2), 31., 4.7, 2.3, (3.2, 1.1), 3.2, 12)

def bar(x, y, line, r):
    """How far inside of a round cord along a line every spot is."""
    best = np.full(x.shape, -99.)
    for a, b in zip(line[:-1], line[1:]): d = np.subtract(b, a); t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (d @ d + 1e-9), 0, 1); best = np.maximum(best, r - np.hypot(x - a[0] - t * d[0], y - a[1] - t * d[1]))
    return best

def collar():
    """The white band of the neck that ends in a V, the navy cloth behind it, and the cord that laces it up. Above it the hoodie looks out."""
    s = 'collar_and_lacing'; t = Flat((-230, -230, 230, 75)); gx, gy = np.meshgrid(np.arange(t.size[1]) * t.step + t.box[0], np.arange(t.size[0]) * t.step + t.box[1]); k = 1 / t.step
    wide = 20.; slope = .80; down = gy + np.abs(gx) * slope * (1 - np.abs(gx) / 900)       # millimeters below the lower edge of the V, straight down
    out = -down / np.hypot(1, slope); tip = step(np.abs(gx), 0, 12); band = np.minimum(out, wide * (.93 + .07 * tip) - out); inset = out - wide; high = -57.
    navy = np.minimum(inset, gy - high); white = np.maximum(band, np.minimum(inset, high - gy)); felt = np.full(t.size, -30., np.float32); h = 1.5 * step(band, -.4, 2.2) - .45 * np.exp(-((band - 3.4) / .8) ** 2)
    fold = np.exp(-((gx - 1 - (-2 - gy) * .2) / .9) ** 2) * (gy < 1) * (out < wide + 1); h = h - .8 * fold + .4 * (gx < 1 + (-2 - gy) * .2) * (band > 0) * step(np.abs(gx), 30, 6)       # one end of the band lies on the other
    d = np.mod(np.hypot(gx, gy), 8.); dash = np.where((d < 5) & (gy < -12), .55 - np.abs(out + 7.5), -30.); white = np.maximum(white, dash); h = h - .5 * np.exp(-((out + 7.5) / 1.4) ** 2)
    slit = np.where((gy > 2) & (gy < 52), 1.1 - np.abs(gx - .4), -30.); h = h - 1.6 * np.exp(-((gx - .4) / 1.3) ** 2) * (gy > 0) * (gy < 52); navy = np.maximum(navy, slit)
    for cx, cy in ((-16.4, 9.9), (16.2, 5.6), (-16.4, 35.7), (15.2, 33.0)):
        r = np.hypot(gx - cx, gy - cy); ring = 1.2 - np.abs(r - 5.1); hole = 3.9 - r; white = np.where(hole > -1, np.maximum(ring, np.minimum(white, -hole)), np.maximum(white, ring)); navy = np.maximum(navy, hole); h = np.where(r < 3.9, -1.4, h + 1.5 * step(ring, -.4, .9))
    def cord(line, r, up=1.):
        nonlocal white, navy, h
        b = bar(gx, gy, line, r); white = np.maximum(white, b); navy = np.minimum(navy, -b); round_ = np.sqrt(np.clip(b / r, 0, 1)); h = np.where(b > 0, np.maximum(h, 0) + up * r * .95 * round_, h)
    cord([(-2.5, 20.5), (-.4, 29), (2, 33)], 3.1, .6); cord([(-14.3, 9.9), (-4, 9.6), (5, 7.6), (14, 5.8)], 3.3); cord([(-14.3, 35.7), (-4, 35.8), (5, 34.3), (13, 33.1)], 3.3)
    for side, a, e in ((-1, part(s, 'end_left'), part(s, 'tip_left')), (1, part(s, 'end_right'), part(s, 'tip_right'))):
        m = np.stack([(a[:len(a) // 2] + a[:len(a) // 2 - 1:-1]) / 2], 0)[0]; m = m[np.argsort(m[:, 1])]; m = bent(np.stack([np.interp(np.linspace(0, 1, 5), np.linspace(0, 1, len(m)), m[:, j]) for j in (0, 1)], 1), 6); top, end = m[0], [e[:, 0].mean(), e[:, 1].max()]; last = m[-1]
        cord(np.concatenate([[[top[0] - side * 4, top[1] - 6]], m, [last]]), 3.5); cord([last, [(last[0] + end[0]) / 2, end[1] - 12], [end[0], end[1] - 4]], 4.3, .9)
    f = lambda a: cv2.GaussianBlur(np.clip(a, -30, 30).astype(np.float32), (0, 0), .8); ground = step(np.maximum(white, navy), -9, -6); return Sign(t, f(white), f(np.minimum(navy, 30)), felt, ground.astype(np.float32), f(h))
