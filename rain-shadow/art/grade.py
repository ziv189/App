# The film look as a table: for every mix of red, green and blue light, what the screen shows. 33 steps each, read with the
# logarithm of the light (src/view/real/film.js).
#
#   python art/grade.py <folder for the game>
#
# The goal is the sunset video: shade #6584b4 to #7c82a5, flat snow near the sun #9f98bd, snow in the sun #b092ac to #d5939b,
# horizon #fcf1d1, high sky #6581b2 to #94abd6, black that is black.

import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
LOW, STOPS, GRAY, N = -10, 16, .18, 33
LUMA = np.array([.2126, .7152, .0722])

def srgb(x): return np.where(x < .0031308, 12.92 * x, 1.055 * np.maximum(x, 0) ** (1 / 2.4) - .055)
def linear(x): return np.where(x < .04045, x / 12.92, ((np.maximum(x, 0) + .055) / 1.055) ** 2.4)

# Light after the exposure, and how much of it the screen shows: what a phone makes of an evening. Shade is lifted, what lies
# in the sun is held back, and below the shade it goes down to real black.
KNOTS = np.array([(.0004, .00001), (.002, .00015), (.006, .0011), (.012, .0034), (.02, .0082), (.035, .024), (.07, .084), (.134, .215), (.25, .355), (.42, .50), (.8, .68), (1.6, .835), (3.5, .94), (8, .99), (20, 1.0), (60, 1.0)])

def curve(x):
    from scipy.interpolate import PchipInterpolator
    f = PchipInterpolator(np.log2(KNOTS[:, 0]), np.log2(KNOTS[:, 1]))
    return 2 ** f(np.log2(np.clip(x, KNOTS[0, 0], KNOTS[-1, 0]))) * (x > 1e-5)

M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]])
M2 = np.array([[.2104542553, .7936177850, -.0040720468], [1.9779984951, -2.4285922050, .4505937099], [.0259040371, .7827717662, -.8086757660]])
def oklab(x): return np.cbrt(np.maximum(x, 0) @ M1.T) @ M2.T
def back(l): return (l @ np.linalg.inv(M2).T) ** 3 @ np.linalg.inv(M1).T

def near(h, middle, wide): d = (h - middle + np.pi) % (2 * np.pi) - np.pi; return np.exp(-(d / wide) ** 2)

def grade(x):
    x = np.maximum(x, 0)
    # Very saturated light spills into the other two layers of a film.
    spill = np.array([[.90, .08, .02], [.05, .90, .05], [.02, .07, .91]]); x = x @ spill.T
    # Half of the picture follows each layer alone, which turns bright orange to yellow and then white. The other half keeps its color.
    y = (x @ LUMA)[..., None]; whole = x * curve(y) / np.maximum(y, 1e-6); each = curve(x)
    o = each * .6 + np.minimum(whole, 1.2) * .4
    a = oklab(o); l, c, h = a[..., 0], np.hypot(a[..., 1], a[..., 2]), np.arctan2(a[..., 2], a[..., 1])
    middle = np.clip((l - .12) / .2, 0, 1) * np.clip((1.02 - l) / .25, 0, 1)
    # Shade leans to violet, and what the sun touches from orange to pink. Where the two mix, the snow of the video is lavender
    # and not gray: whatever has little color there gets some.
    blue, rose, gold, pale = near(h, -1.85, .9), near(h, .1, .9), near(h, 1.3, .6), np.exp(-(c / .05) ** 2) * np.clip((.86 - l) / .2, 0, 1)
    h = h + middle * (blue * .03 - rose * .34 * np.clip((.93 - l) / .2, 0, 1)); c = c * (1 + middle * (.42 * blue + .30 * rose + .14 * gold))
    o = back(np.stack([l, c * np.cos(h) + .006 * pale * middle, c * np.sin(h) - .026 * pale * middle], -1))
    return srgb(np.clip(o, 0, 1))

def table():
    t = 2.0 ** (np.arange(N) / (N - 1) * STOPS + LOW) * GRAY; t[0] = 0
    b, g, r = np.meshgrid(t, t, t, indexing='ij')
    return grade(np.stack([r, g, b], -1))

if __name__ == '__main__':
    from export import save_numbers
    save_numbers('grade', table().reshape(-1, 3), sys.argv[1])
    # light after the exposure, as film.js measures it with flat = 1
    show = {'shade #6584b4': (.115, .134, .225), 'lit #c893a3': (.43, .21, .24), 'flat #9f98bd': (.19, .17, .26), 'horizon #fcf1d1': (2.6, 1.9, 1.1), 'high sky #6581b2': (.10, .14, .26), 'low sky #b4d0fd': (.40, .55, .95), 'spruce #14161e': (.006, .007, .010)}
    for k, v in show.items():
        o = grade(np.array([v]))[0]; print(f'{k:20s}', '#' + ''.join(f'{int(round(c * 255)):02x}' for c in o))
