# The signs of the team, drawn as shapes: a star with a tail, and block digits. They are given in millimeters, x to the right
# and y down, and know for every spot how far inside of a color it is. So their edges stay sharp however near you come, on
# cloth as well as on the helmet and the skis.
import cv2
import numpy as np

NUMBER = '88'       # on the back and on both arms. Any digits will do
FAR = 30.           # millimeters: no distance is larger than this

def outward(p, by):
    """A closed shape made larger all round, with sharp corners. `by`: millimeters."""
    p = np.array(p, float); p = p if (p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1]).sum() > 0 else p[::-1]
    d = np.roll(p, -1, 0) - p; d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([d[:, 1], -d[:, 0]], 1); a, b = np.roll(n, 1, 0), n; m = a + b; return p + m * (by / np.maximum((m * b).sum(1), .22))[:, None]

def bent(points, n=14):
    """A soft line through a few points."""
    from scipy.interpolate import CubicSpline
    p = np.array(points, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return CubicSpline(t, p)(np.linspace(0, t[-1], n * (len(p) - 1)))

class Flat:
    """A table to draw on, with a grid fine enough for a clean edge. `box`: left, top, right, bottom in millimeters."""
    def __init__(self, box, step=.25):
        self.box, self.step = box, step; self.size = tuple(int(np.ceil((box[k + 2] - box[k]) / step)) for k in (1, 0))

    def fill(self, *shapes):
        a = np.zeros(self.size, np.uint8)
        for p in shapes: cv2.fillPoly(a, [np.round((np.array(p) - self.box[:2]) / self.step * 16).astype(np.int32)], 1, cv2.LINE_8, 4)
        return a > 0

    def inside(self, a):
        """How far inside every spot is, below 0: outside."""
        d = lambda x: cv2.distanceTransform(x.astype(np.uint8), cv2.DIST_L2, 5).astype(np.float32); return np.clip((d(a) - d(~a)) * self.step, -FAR, FAR)

    def at(self, field, x, y, other=-FAR):
        """A field at other places, given in millimeters."""
        mx, my = ((x - self.box[0]) / self.step - .5).astype(np.float32), ((y - self.box[1]) / self.step - .5).astype(np.float32); return cv2.remap(field.astype(np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=other)

# ------------------------------------------------------------------------------------------------------- star and tail

STAR = np.array([(1170, 150), (1180, 396), (1420, 420), (1186, 552), (1195, 855), (1010, 690), (640, 965), (893, 558), (715, 442), (990, 408)], float)
_up = [(690, 478), (560, 530), (400, 655), (250, 800), (125, 965), (40, 1150)]; _lo = [(40, 1150), (130, 1005), (260, 850), (420, 704), (600, 592), (785, 535)]
_u2 = [(826, 590), (650, 640), (450, 762), (260, 920), (115, 1090), (5, 1290)]; _l2 = [(5, 1290), (130, 1130), (250, 1012), (400, 905), (545, 822)]
_u3 = [(545, 822), (440, 905), (330, 1015), (232, 1150), (95, 1385)]; _l3 = [(95, 1385), (230, 1222), (320, 1095), (430, 975), (560, 885), (668, 845)]
MM = np.array([.233, .253]); MIDDLE = np.array([1010., 560.])
mm = lambda p: (np.array(p, float) - MIDDLE) * MM

def tail():
    """Three strokes that start at the star and end in points."""
    return [mm(np.r_[bent(_up), bent(_lo)]), mm(np.r_[bent(_u2), bent(_l2), [(700, 800), (800, 640)]]), mm(np.r_[bent(_u3), bent(_l3), [(700, 790)]])]

def sign(size=1., ring=6.5, line=3.4, thin=3.6, lean=0, sweep=0):
    """The star with its tail on a table: how far inside of white and of navy every spot is. The star has two outlines.
    `lean`, `sweep`: degrees by which star and tail are turned to the right. Last come the felt (star and tail) and the star alone."""
    t = Flat((-280 * size, -150 * size, 140 * size, 250 * size)); turn = lambda p, d: p @ np.array([[np.cos(np.radians(d)), np.sin(np.radians(d))], [-np.sin(np.radians(d)), np.cos(np.radians(d))]]); star = turn(mm(STAR), lean) * size; white, one, two = t.fill(star), t.fill(outward(star, ring)), t.fill(outward(star, ring + line)); strokes = t.fill(*[p * size for p in [turn(p, sweep) for p in tail()]])
    near = t.inside(strokes) > -thin; strokes &= ~one; w = white | strokes | (two & ~one & ~near); n = (one | near) & ~w; return t, t.inside(w), t.inside(n), t.inside(white | strokes), t.inside(white)

# ------------------------------------------------------------------------------------------------------------- digits

def digit(k, t=.35, c=.20, n=.095):
    """One block digit, one wide and two high: outlines, and what is cut out of them. All corners are cut off."""
    o = 1 - c; full = [(c, 0), (o, 0), (1, c), (1, 2 - c), (o, 2), (c, 2), (0, 2 - c), (0, c)]; hole = [(t, t), (1 - t, t), (1 - t, 2 - t), (t, 2 - t)]; h = .17
    upper = [(t, t), (1 - t, t), (1 - t, 1 - h), (t, 1 - h)]; lower = [(t, 1 + h), (1 - t, 1 + h), (1 - t, 2 - t), (t, 2 - t)]; turn = lambda p: [(1 - x, 2 - y) for x, y in p]
    if k == '0': return [full], [hole]
    if k == '8': return [[(c, 0), (o, 0), (1, c), (1, 1 - n), (1 - n, 1), (1, 1 + n), (1, 2 - c), (o, 2), (c, 2), (0, 2 - c), (0, 1 + n), (n, 1), (0, 1 - n), (0, c)]], [upper, lower]
    if k == '6': return [[(c, 0), (o, 0), (1, c), (1, .62), (1 - t, .62), (1 - t, t), (t, t), (t, .83), (o, .83), (1, .83 + c), (1, 2 - c), (o, 2), (c, 2), (0, 2 - c), (0, c)]], [lower]
    if k == '9': a, b = digit('6', t, c, n); return [turn(p) for p in a], [turn(p) for p in b]
    if k == '1': return [[(.30, 0), (.68, 0), (.68, 2 - t * .8), (.92, 2 - t * .8), (.92, 2), (.08, 2), (.08, 2 - t * .8), (.32, 2 - t * .8), (.32, t + .08), (.08, t + .08), (.08, .22)]], []
    if k == '7': return [[(0, 0), (1, 0), (1, t + .05), (.62, 2), (.22, 2), (.60, t), (0, t)]], []
    if k == '4': return [[(.52, 0), (.86, 0), (.86, 1.22), (1, 1.22), (1, 1.22 + t), (.86, 1.22 + t), (.86, 2), (.50, 2), (.50, 1.22 + t), (0, 1.22 + t), (0, 1.15)]], [[(.50, .62), (.50, 1.22), (.30, 1.22)]]
    if k == '2': return [[(c, 0), (o, 0), (1, c), (1, .95), (.42, 2 - t), (1, 2 - t), (1, 2), (0, 2), (0, 1.62), (1 - t, .80), (1 - t, t), (t, t), (t, .62), (0, .62), (0, c)]], []
    if k == '3': return [[(c, 0), (o, 0), (1, c), (1, 1 - n), (1 - n, 1), (1, 1 + n), (1, 2 - c), (o, 2), (c, 2), (0, 2 - c), (0, 1.40), (t, 1.40), (t, 2 - t), (1 - t, 2 - t), (1 - t, 1 + h), (.38, 1 + h), (.38, 1 - h), (1 - t, 1 - h), (1 - t, t), (t, t), (t, .60), (0, .60), (0, c)]], []
    if k == '5': return [[(0, 0), (1, 0), (1, t), (t, t), (t, .74), (o, .74), (1, .74 + c), (1, 2 - c), (o, 2), (c, 2), (0, 2 - c), (0, 1.40), (t, 1.40), (t, 2 - t), (1 - t, 2 - t), (1 - t, .74 + t), (0, .74 + t)]], []
    raise ValueError(k)

def number(high, text=NUMBER, ring=.030, line=.014, gap=.10):
    """The number, its middle at 0, 0. `high` in millimeters, the outlines as a share of it. Like sign()."""
    s = high / 2; wide = s * 1.0; ring, line, gap = ring * high, line * high, gap * high; total = len(text) * wide + (len(text) - 1) * gap; m = ring + line + 4; t = Flat((-total / 2 - m, -s - m, total / 2 + m, s + m), min(.25, high / 400))
    white, one, two = (np.zeros(t.size, bool) for _ in range(3))
    for i, k in enumerate(text):
        at = lambda p: np.array(p, float) * [wide, s] + [-total / 2 + i * (wide + gap), -s]; outer, holes = digit(k, .36)
        cut = t.fill(*[at(p) for p in holes]) if holes else np.zeros(t.size, bool)
        no = np.zeros(t.size, bool); small = t.fill(*[outward(at(p), -ring) for p in holes]) if holes else no; less = t.fill(*[outward(at(p), -ring - line) for p in holes]) if holes else no
        white |= t.fill(*[at(p) for p in outer]) & ~cut; one |= t.fill(*[outward(at(p), ring) for p in outer]) & ~small; two |= t.fill(*[outward(at(p), ring + line) for p in outer]) & ~less
    w = white | (two & ~one); return t, t.inside(w), t.inside(one & ~w), t.inside(white)
