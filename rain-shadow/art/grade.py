# The film look as a table: for every mix of red, green and blue light, what the screen shows. 33 steps each, read with the
# logarithm of the light (src/view/real/film.js).
#
#   python art/grade.py <folder for the game>
#
# The goal is the sunset video: shade #6584b4 to #9f98bd, sunlit snow #b092ac to #d5939b, horizon #fcf1d1, black that is black.

import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
LOW, STOPS, GRAY, N = -10, 16, .18, 33

def srgb(x): return np.where(x < .0031308, 12.92 * x, 1.055 * np.maximum(x, 0) ** (1 / 2.4) - .055)
def linear(x): return np.where(x < .04045, x / 12.92, ((np.maximum(x, 0) + .055) / 1.055) ** 2.4)
LUMA = np.array([.2126, .7152, .0722])

def curve(x):
    """Light in, light out: real black at the foot, a long soft shoulder that only the sun gets over."""
    a, b, c, d, e = 2.2, .03, 2.05, .62, .16
    return np.clip(x * (a * x + b) / (x * (c * x + d) + e), 0, 1.07) / 1.0

def grade(x):
    x = np.maximum(x, 0)
    y = (x @ LUMA)[..., None]
    # Very saturated light spills into the other two layers of a film. Deep blue shade turns into the slate of the video.
    spill = np.array([[.78, .16, .06], [.10, .82, .08], [.06, .17, .77]])
    x = x @ spill.T
    o = curve(x * 1.05)
    l = (o @ LUMA)[..., None]
    # Shade leans to violet, and what the sun touches from orange to pink.
    warm = np.clip((x[..., :1] / (x[..., 2:] + 1e-5) - 1) / 1.5, 0, 1) * np.clip(1 - l, 0, 1)
    o = o * (1 + warm * np.array([.03, -.07, .34]))
    cool = np.clip((x[..., 2:] / (x[..., :1] + 1e-5) - 1) / 2, 0, 1) * np.clip(1 - l * 1.1, 0, 1)
    o = o * (1 + cool * np.array([.16, -.01, -.06]))
    l = (o @ LUMA)[..., None]
    o = l + (o - l) * 1.04
    return srgb(np.clip(o, 0, 1))

def table():
    t = 2.0 ** (np.arange(N) / (N - 1) * STOPS + LOW) * GRAY; t[0] = 0
    b, g, r = np.meshgrid(t, t, t, indexing='ij')
    return grade(np.stack([r, g, b], -1))

if __name__ == '__main__':
    from export import save_numbers
    save_numbers('grade', table().reshape(-1, 3), sys.argv[1])
    show = {'shade': (.22, .43, 1.0), 'lit slope': (3.07, 1.44, 1.11), 'lit flat': (.48, .52, 1.0), 'horizon': (7.1, 4.8, 2.7), 'high sky': (.14, .32, .83), 'mid sky': (.35, .72, 1.65), 'spruce': (.01, .014, .012)}
    for k, v in show.items():
        o = grade(np.array([v]) * .42)[0]; print(f'{k:10s}', '#' + ''.join(f'{int(round(c * 255)):02x}' for c in o))
