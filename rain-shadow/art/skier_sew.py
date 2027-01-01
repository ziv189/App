# Everything that is sewn: seams with their stitches, zipper, pockets, hems, cuffs and knee panels, drawn on the same flat pieces
# as the folds, one millimeter to a pixel. Heights are in millimeters. All of it is our own design.
import numpy as np
import cv2
from skier_parts import noise, step

UNIT = 30       # pixels, and millimeters, for a square of the coarse net

class Cloth:
    """One piece on the table. Places are in squares: to the right, and down."""
    def __init__(self, rows, cols, seed):
        self.h, self.w = rows * UNIT, cols * UNIT; self.high = np.zeros((self.h, self.w), np.float32); self.rough = np.zeros_like(self.high); self.tone = np.zeros_like(self.high); self.seed = seed
        self.rows, self.cols = rows, cols; self.y, self.x = np.mgrid[0:self.h, 0:self.w].astype(np.float32)

    def line(self, points, width):
        """How near every pixel is to a line, 1 on it and 0 at `width` millimeters, and millimeters along it."""
        best = np.full_like(self.high, 1e9); along = np.zeros_like(best); done = 0
        for (ax, ay), (bx, by) in zip(points[:-1], points[1:]):
            a, d = np.array([ax, ay]) * UNIT, np.array([bx - ax, by - ay]) * UNIT; l = np.hypot(*d) + 1e-6; t = np.clip(((self.x - a[0]) * d[0] + (self.y - a[1]) * d[1]) / l ** 2, 0, 1)
            far = np.hypot(self.x - a[0] - t * d[0], self.y - a[1] - t * d[1]); k = far < best; best[k] = far[k]; along[k] = (done + t * l)[k]; done += l
        return best, along

    def seam(self, points, stitches=1, pucker=.9):
        """Two pieces meet: a narrow valley, one side a little higher, stitches beside it, and the cloth gathers along it."""
        far, along = self.line(points, 30); self.high += -1.1 * np.exp(-(far / 1.3) ** 2) + .55 * np.exp(-((far - 4) / 3) ** 2)
        for k in range(stitches): dash = np.clip(np.sin(along * 2 * np.pi / 4.2) * 2 + .8, 0, 1); self.high += -.45 * dash * np.exp(-((far - 4.5 - 4 * k) / .8) ** 2)
        r = cv2.GaussianBlur(np.random.default_rng(self.seed).normal(0, 1, 4000).astype(np.float32)[None], (0, 0), 5)[0]; r /= r.std(); self.high += pucker * r[np.clip(along, 0, 3999).astype(int)] * np.exp(-(far / 11) ** 2); self.tone -= .10 * np.exp(-(far / 2.2) ** 2)

    def panel(self, x0, y0, x1, y1, up=1.2, soft=2.5, corner=12, tone=0., rough=0.):
        """A second layer on top, with round corners."""
        cx, cy = (x0 + x1) / 2 * UNIT, (y0 + y1) / 2 * UNIT; hx, hy = (x1 - x0) / 2 * UNIT - corner, (y1 - y0) / 2 * UNIT - corner; q = np.maximum(np.abs(self.x - cx) - hx, 0), np.maximum(np.abs(self.y - cy) - hy, 0); out = np.hypot(*q) - corner
        k = step(-out, -soft / 2, soft / 2); self.high += up * k; self.tone += tone * k; self.rough += rough * k; self.high += -.4 * np.exp(-((out + 5) / .8) ** 2) * np.clip(np.sin((self.x + self.y) * 2 * np.pi / 5) * 2 + .8, 0, 1); return k

    def zipper(self, x, y0, y1, flap=True):
        """Teeth under a flap, along a column."""
        d = self.x - x * UNIT; on = step(self.y, y0 * UNIT, y0 * UNIT + 4) * (1 - step(self.y, y1 * UNIT - 4, y1 * UNIT)); teeth = np.sign(np.sin(self.y * np.pi / 1.6 + np.pi * (d > 0))) * (np.abs(d) < 2.6)
        self.high += on * (.5 * teeth + 1.0 * (np.abs(d) < 3)); self.rough -= .25 * on * (np.abs(d) < 3)
        if flap: k = step(d, -22, -19) * (1 - step(d, 6, 9)) * on; self.high += 2.0 * k - .45 * on * np.exp(-((d + 15) / .8) ** 2); self.tone -= .05 * k

    def band(self, y0, y1, ribs=0., tone=-.06):
        """A hem or a cuff all the way round."""
        k = step(self.y, y0 * UNIT - 1, y0 * UNIT + 1) * (1 - step(self.y, y1 * UNIT - 1, y1 * UNIT + 1)); self.high += 1.1 * k + ribs * k * np.sin(self.x * 2 * np.pi / 7); self.tone += tone * k
        for y in (y0 * UNIT + 4, y1 * UNIT - 4): self.high -= .45 * np.exp(-((self.y - y) / .8) ** 2) * np.clip(np.sin(self.x * 2 * np.pi / 4.2) * 2 + .8, 0, 1)

    def mark(self, x, y, size=26):
        """Our sign: three ridges under a small moon, rubber on cloth."""
        u, v = (self.x - x * UNIT) / size, (self.y - y * UNIT) / size; k = np.zeros_like(self.high)
        for i in range(3): d = np.abs(v - .15 - .28 * i + .22 * np.cos(u * 3.1 + i * .9)); k = np.maximum(k, (1 - step(d, .05, .09)) * (np.abs(u) < .95 - .12 * i))
        k = np.maximum(k, 1 - step(np.hypot(u - .45, v + .62), .13, .17)); self.high += .8 * k; self.tone += .5 * k; self.rough -= .25 * k

def sew(net):
    """Answers for each piece: tilt to the right and up, how much rougher, how much lighter."""
    out = []
    for i, (name, (rows, cols)) in enumerate(zip(net['names'], net['sizes'])):
        c = Cloth(rows, cols, 50 + i); m = cols / 2
        if name == 'front':
            c.zipper(m, -.2, rows - .1); c.seam([(0, 0), (0, rows)]); c.seam([(cols, 0), (cols, rows)]); c.seam([(0, 2.1), (m - 1.2, 2.9)], 2); c.seam([(m + 1, 2.9), (cols, 2.1)], 2)
            for x in (m - 6.6, m + 2): c.panel(x, 7.6, x + 4.6, 12.1, 1.8, tone=-.03); c.panel(x - .1, 7.3, x + 4.7, 8.7, 1.8, corner=6)      # pockets with flaps
            c.band(rows - .9, rows)
        elif name == 'chest':
            c.zipper(m, 0, rows + .2); c.seam([(m + 1.6, 3.2), (m + 1.6, 6.9)], 1, .3); c.zipper(m + 1.6, 3.4, 6.7, False); c.mark(m - 3.2, 4.6); c.seam([(0, 0), (cols, 0)])
        elif name == 'back': c.seam([(0, 2.1), (cols / 3, 1.2), (cols * 2 / 3, 1.2), (cols, 2.1)], 2); c.seam([(0, 0), (0, rows)]); c.seam([(cols, 0), (cols, rows)]); c.seam([(m - 3.4, 1.4), (m - 2.7, rows)], 1); c.seam([(m + 3.4, 1.4), (m + 2.7, rows)], 1); c.band(rows - .9, rows); c.mark(m, rows - 2.1, 18)
        elif name == 'shoulders': c.seam([(0, 4.9), (cols, 4.9)], 2); c.seam([(0, 0), (cols, 0)])
        elif name.startswith('sleeve'):
            c.seam([(0, .1), (cols, .1)], 2); c.seam([(0, 0), (0, rows)]); c.seam([(m, 0), (m + .6, 9.5), (m, rows - 2)], 1); c.seam([(m - 3.2, 8.6), (m, 9.7), (m + 3.2, 8.6)], 1); c.seam([(m - 3.2, 12.2), (m, 11.2), (m + 3.2, 12.2)], 1); c.band(rows - 1.7, rows, .25); c.panel(m - 1.1, rows - 1.55, m + 1.9, rows - .25, 1.6, corner=8, tone=-.05)
        elif name == 'collar': c.band(0, .5); c.seam([(0, rows - .05), (cols, rows - .05)]); c.zipper(3, 0, rows)
        elif name.startswith('seat'): front = cols if name.endswith('R') else 0; c.band(0, 1.4); c.seam([(front, 0), (front, rows)], 2); c.seam([(cols - front, 0), (cols - front, rows)], 2); c.seam([(front - np.sign(front - m) * 3.4, 1.4), (front - np.sign(front - m) * 7, rows)], 1); c.seam([(cols / 2, 1.4), (cols / 2, rows)])
        elif name.startswith('leg'):
            right = name.endswith('R'); side, face, back = 8, (12 if right else 4), (3 if right else 13)
            c.seam([(side, 0), (side, rows - 1.4)], 2); c.seam([(18, 0), (18, rows)], 1); c.seam([(face - 3.4, 10.4), (face, 9.7), (face + 3.4, 10.4)], 2); c.seam([(face - 3.4, 16.4), (face, 17.2), (face + 3.4, 16.4)], 2)
            for s in (-1, 1): c.seam([(face + s * 3.4, 10.4), (face + s * 3.0, 13.4), (face + s * 3.4, 16.4)], 1); c.seam([(face + s * 3.3, 12.4), (face + s * 1.7, 12.9)], 1, 1.6); c.seam([(face + s * 3.3, 14.2), (face + s * 1.7, 13.8)], 1, 1.6)
            c.panel(side - 2.1, 4.2, side + 2.1, 9.0, 1.6, tone=-.03); c.panel(side - 2.2, 3.9, side + 2.2, 5.2, 1.8, corner=6); c.zipper(side, rows - 8, rows - .2, False); c.band(rows - 1.2, rows); c.panel(15.6, rows - 7.5, 20.4, rows - .2, .9, tone=-.10, rough=-.12); c.seam([(back - 2, .4), (back + 2, .4)], 1)
        elif name == 'hood': c.seam([(cols, 0), (cols, rows)], 2); c.seam([(.7, 0), (.7, rows)], 1, .5); c.seam([(0, 9), (cols, 8)], 2); c.seam([(0, rows - 9), (cols, rows - 8)], 2)
        # Long worn creases of shell fabric that no iron takes out, a little everywhere and never twice the same.
        a = noise((c.h, c.w), max(3, cols // 2), 90 + i, 3); ridge = 1 - np.abs(a * 2 - 1); c.high += .45 * ridge ** 4; c.rough += .10 * (noise((c.h, c.w), cols, 120 + i, 3) - .5); c.tone += .08 * (noise((c.h, c.w), max(3, cols // 3), 150 + i, 4) - .5)
        h = cv2.GaussianBlur(c.high, (0, 0), .7); t = np.stack([-np.gradient(h, axis=1), np.gradient(h, axis=0)], -1); t /= np.sqrt(1 + (t * t).sum(-1, keepdims=True)); out.append(np.dstack([t, c.rough, c.tone]))
    return out
