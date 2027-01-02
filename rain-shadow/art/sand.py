# Dry sand, close up: 5 m of it with the ripples the wind leaves, as a real height field that repeats without a seam.
#
#   python art/sand.py <folder for the game> [folder for previews]
#
# It is packed like the snow (art/snow.py): how steep it is along x and z, how high the light has to stand to get down to
# each point, and how much of the sky each point sees, as four gray pictures below each other. src/view/real/sand.js reads it.

import math, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import snow as S
from snow import N, blur, noise, ripples, smooth

SIZE = 5.0

def sand():
    """Ripples a hand wide. The wind comes from the east: gentle on that side, steep on the other, with sharp backs, that wander, meet and end."""
    px = SIZE / N; much = noise(91, 1, 5, 1.0)
    r = .72 * ripples(92, 41, .20, .04, .16) + .38 * ripples(93, 52, .25, -.06, .22); r = r / r.std()
    bend = .010 * noise(94, 1, 6, 1.1); r = S.moved(r, bend, bend * .2)           # crest lines swing a little
    back = np.tanh(r * .85); back = back - .18 * back ** 2                        # round hollows, narrower backs
    h = .0062 * (.8 + .3 * smooth(much, -1, 1.2)) * back
    h = S.moved(h, 9 * (h / h.max()) / N, np.zeros_like(h))                       # and they lean away from the wind
    h += .009 * noise(95, 1, 5, 1.2) + .0016 * noise(96, 6, 22, .8)
    h += .00030 * noise(97, 90, 330, .1)                                          # single grains, as far as one sees them
    return h

if __name__ == '__main__':
    from PIL import Image
    out = sys.argv[1]; h = sand(); px = SIZE / N; planes = S.four(h, SIZE)
    hor = S.horizon(h, px, .5); planes[2] = np.sqrt(np.clip(hor / S.HIGH, 0, 1)); planes[3] = np.clip(planes[3] / planes[3].mean() * .75, 0, 1); f = os.path.join(out, 'sand.webp')
    Image.fromarray(np.clip(np.concatenate(planes, 0) * 255 + .5, 0, 255).astype(np.uint8), 'L').convert('RGB').save(f, quality=74, method=5)
    print('sand', round((h.max() - h.min()) * 1000), 'mm, slopes', [round(float(p.std()) * 2, 3) for p in planes[:2]], 'horizon', round(float(hor.mean()), 3), os.path.getsize(f) // 1024, 'kB')
    if len(sys.argv) > 2:
        sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); sz = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px); n = np.sqrt(1 + sx ** 2 + sz ** 2); g = np.array([-.94, .208, .27]); lit = np.clip((-sx * g[0] + g[1] - sz * g[2]) / n, 0, 1) * (hor < .212)
        Image.fromarray(np.clip((lit[..., None] * [2.2, 1.2, .5] + [.12, .16, .28]) ** .45 * 200, 0, 255).astype(np.uint8)).save(os.path.join(sys.argv[2], 'sand.png'))
