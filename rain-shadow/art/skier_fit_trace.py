# The folds of the owner's sheet, traced. The light on the sheet is soft and comes from above and from the front, so cloth that
# looks up is bright, cloth that looks down and the bottom of a fold are dark. Read the other way round, that says how high
# every spot of a garment lies over its smooth shape. What comes out is one gray picture that the jeans and the jersey are
# shaped with (skier_fit_jeans.py, skier_fit_jersey.py): front, side and back, each pixel two pixels of the sheet.
#
#   python art/skier_fit_trace.py <sheet.png> [picture to look at]
import json, os, sys
import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); PX = .0022432; SOLE = 879; MIDDLE = dict(front=190, side=467.5, back=749)
LEFT, TOP, WIDE, HIGH = dict(front=10, side=365, back=585), 150, 360, 730      # what of each view is kept, in pixels of the sheet
MOST = .055     # meters: white is this far out, black this far in
FILE = os.path.join(HERE, 'sheet_folds.webp')

def filled(rings, shape):
    m = np.zeros(shape, np.uint8)
    for r in rings: t = np.zeros_like(m); cv2.fillPoly(t, [np.round(np.array(r)).astype(np.int32)], 1); m ^= t
    return m

def soft(a, on, s):
    """Blurred, but only with what belongs to it."""
    return cv2.GaussianBlur(a * on, (0, 0), s) / (cv2.GaussianBlur(on, (0, 0), s) + 1e-4)

def heights(light, on, fine, wide, up=1., hollow=.35):
    """`light`: bright and dark without the color of the cloth, `on`: where it is known. Keeps folds between `fine` and `wide` pixels."""
    b = (soft(light, on, fine) - soft(light, on, wide)) * cv2.GaussianBlur(on, (0, 0), 2.); h, w = b.shape; pad = 64; b = np.pad(b, pad)
    fy, fx = np.meshgrid(np.fft.fftfreq(b.shape[0]) * 2 * np.pi, np.fft.fftfreq(b.shape[1]) * 2 * np.pi, indexing='ij'); k = .035      # slower than this nothing is believed
    f = np.fft.fft2(b) * (-1j * fy * up + hollow * k * 2) / (fy ** 2 + .15 * fx ** 2 + k ** 2); return np.fft.ifft2(f).real[pad:pad + h, pad:pad + w]

def trace(sheet):
    im = cv2.imread(sheet); s = json.load(open(os.path.join(HERE, '../tools/sheet.json'))); lab = cv2.cvtColor(im.astype(np.float32) / 255, cv2.COLOR_BGR2LAB); L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]; c = np.hypot(a, b); big = filled(s['outlines']['bust'], L.shape); out = []
    for view in LEFT:
        on = filled(s['outlines'][view], L.shape) * (1 - big if view == 'back' else 1); on = cv2.erode(on, np.ones((3, 3), np.uint8)); hem = 536 if view != 'back' else 545; y = np.arange(L.shape[0])[:, None] * np.ones(L.shape[1])
        # Denim: gray blue. What is stitched on it is light and narrow, and a middle value over 11 pixels takes it out.
        jeans = (on > 0) & (y > hem) & (c < 30); jeans = cv2.erode(cv2.morphologyEx(jeans.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)), np.ones((3, 3), np.uint8)).astype(float); flat = cv2.medianBlur(np.clip(L * 2.55, 0, 255).astype(np.uint8), 11) / 255.
        h1 = heights(flat, jeans, 2.2, 26, hollow=.5); h1 += .45 * (h1 - soft(h1, np.maximum(jeans, .02), 6))      # heavy denim: round valleys, sharper ridges
        # The jersey is white, navy and blue. Each of the three counts from its own middle, and what lies between two of them not at all.
        cloth = (on > 0) & (y > 205) & (y < hem); kinds = [cloth & (L > 62) & (c < 30), cloth & (L < 17) & (c < 48), cloth & (c > 48)]; light, sure = np.zeros_like(L), np.zeros_like(L)
        for k in kinds:
            k = cv2.erode(k.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(np.float32); t = cv2.medianBlur(np.clip(L * 2.55, 0, 255).astype(np.uint8), 5) / 255.; m, d = (t * k).sum() / k.sum(), 0; d = np.sqrt((((t - m) * k) ** 2).sum() / k.sum()); light += k * np.clip((t - m) / d, -2, 2) * .06; sure += k
        # Folds of the trunk run from top to bottom, so across them nothing may be blurred and along them all may. Star and numbers leave a rim: not there.
        h2 = heights(light, sure, 3.2, 20, hollow=.5); h2 = soft(h2, np.maximum(sure, .02), 3.); long_ = cv2.GaussianBlur(h2, (0, 0), 3., sigmaY=34.); arm = np.zeros_like(L); m = MIDDLE[view]; x_ = np.arange(L.shape[1])[None]; arm = np.broadcast_to(np.clip((np.abs(x_ - m) - 78) / 14, 0, 1), L.shape) if view != 'side' else np.broadcast_to(np.clip((y - 288) / 10, 0, 1) * np.clip((540 - x_) / 20, 0, 1), L.shape); calm = np.ones_like(L)
        for a0, b0, a1, b1 in dict(front=[(112, 245, 272, 395)], back=[(672, 240, 826, 400)], side=[(440, 225, 515, 292)])[view]: q = np.zeros_like(L); q[b0:b1, a0:a1] = 1; calm -= .8 * cv2.GaussianBlur(q, (0, 0), 7)
        h2 = (h2 * arm + long_ * 1.3 * (1 - arm)) * calm; x0 = LEFT[view]; part = np.s_[TOP:TOP + HIGH, x0:x0 + WIDE]; get = lambda q: np.pad(q[part], ((0, 0), (0, WIDE - q[part].shape[1])))
        h1, h2, jeans, sure = (get(q) for q in (h1, h2, jeans, np.minimum(sure, 1))); size = lambda h, m: np.percentile(np.abs(h[m > 0]), 96); print(view, 'jeans', size(h1, jeans).round(3), 'jersey', size(h2, sure).round(3)); out.append(h1 / size(h1, jeans) * .044 * (jeans > 0) + h2 / size(h2, sure) * .010 * soft(np.ones_like(sure), np.maximum(sure, .02), 2) * (sure + jeans > 0))
    a = cv2.resize(np.hstack(out).astype(np.float32), None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA); return np.clip(a / MOST * .5 + .5, 0, 1)

class Folds:
    """Asks the picture: how far out is the cloth at a point, seen from one of three sides. Points and answers in meters."""
    def __init__(self):
        a = cv2.imread(FILE, cv2.IMREAD_GRAYSCALE).astype(np.float32) / 255 * 2 - 1; self.a = {v: cv2.GaussianBlur(a[:, k * WIDE // 2:(k + 1) * WIDE // 2], (0, 0), .7) * MOST for k, v in enumerate(LEFT)}

    def ask(self, view, aside, up):
        """`aside`: to the right as the picture shows it, from the middle of the body."""
        from scipy.ndimage import map_coordinates
        x, y = (aside / PX + MIDDLE[view] - LEFT[view]) / 2 - .25, (SOLE - up / PX - TOP) / 2 - .25; return map_coordinates(self.a[view], [np.ravel(y), np.ravel(x)], order=1, mode='nearest').reshape(np.shape(x)).astype(float)

if __name__ == '__main__':
    from PIL import Image
    a = trace(sys.argv[1]); Image.fromarray((a * 255 + .5).astype(np.uint8), 'L').save(FILE, lossless=True, method=6); print(a.shape, os.path.getsize(FILE) // 1024, 'kB')
    if len(sys.argv) > 2: cv2.imwrite(sys.argv[2], cv2.resize((a * 255).astype(np.uint8), None, fx=3, fy=3))
