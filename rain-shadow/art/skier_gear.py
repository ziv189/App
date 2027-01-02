# Everything the skier wears that isn't sewn of soft cloth, as on the owner's sheet: helmet, goggles, knitted mask, chain,
# gloves, boots, bindings and two skis, and poles for those who want them. Sizes in meters, on somebody standing straight
# (src/view/body/skeleton.js). What was traced from the sheet is in sheet_shapes.json.
import numpy as np
from skier_gear_chain import chain
from skier_gear_feet import binding, boots, skis
from skier_gear_hands import hands
from skier_gear_head import head
from skier_gear_kit import Sheet, hexa, mix, noise, step

def pole(b):
    x0, y0, z0 = b.at('poleR'); h = [('poleR', 1)]; out = []; n = 10; black, blue, steel, white = (hexa(c) for c in ('15171c', '0a2a9e', '9a9ea6', 'e6e5ea'))
    def bar(name, rows, px, paint, n=n):
        k = np.array(rows, float); c = np.stack([0 * k[:, 0] + x0, y0 - k[:, 0], 0 * k[:, 0] + z0], 1); t = np.arange(n + 1) * 2 * np.pi / n; p = c[:, None] + k[:, 1][:, None, None] * np.stack([np.cos(t), 0 * t, np.sin(t)], 1)[None]; out.append(Sheet(name, p, h, px, paint, True, inside=c))
    bar('grip', [(-.088, .002), (-.086, .012), (-.078, .0175), (-.066, .0175), (-.055, .0150), (-.03, .0155), (-.01, .0150), (.012, .0155), (.034, .0150), (.052, .0158), (.062, .0185), (.068, .0150), (.072, .009)], (40, 64), lambda u, v, q: dict(color=np.broadcast_to(black, u.shape + (3,)), rough=.8, high=6e-4 * np.sin(v * np.pi * 30)))
    def tube(u, v, q): band = ((v > .055) & (v < .10)) * 1. + ((v > .115) & (v < .125)) * 1.; return dict(color=mix(np.broadcast_to(blue, u.shape + (3,)), white, band), rough=.34)
    bar('shaft', [(.066, .0085), (.3, .0084), (.6, .0076), (.85, .0068), (1.0, .0062), (1.055, .0058)], (12, 220), tube, 8); bar('spike', [(1.052, .0068), (1.072, .0062), (1.090, .0035), (1.10, .001)], (12, 12), lambda u, v, q: dict(color=np.broadcast_to(steel, u.shape + (3,)), rough=.35, metal=1.), 6)
    t = np.arange(33) * 2 * np.pi / 32; lobe = .024 + .014 * step(np.cos(t * 8), -.5, .55); c = np.array([(0, .007), (.002, .012), (.006, 1.), (.0095, 1.), (.012, .010), (.016, .007)]); p = np.stack([np.stack([x0 + np.cos(t) * (lobe if r == 1 else r), np.full(33, y0 - 1.008 - d), z0 + np.sin(t) * (lobe if r == 1 else r)], -1) for d, r in c]); out.append(Sheet('basket', p, h, (40, 12), lambda u, v, q: dict(color=np.broadcast_to(white, u.shape + (3,)), rough=.5), True, inside=np.array([x0, y0 - 1.016, z0])))
    a = np.linspace(0, 2 * np.pi, 19); mid = np.stack([x0 + .046 * np.sin(a), y0 + .030 + .046 * np.cos(a), z0 + .004 + .036 * (1 - np.cos(a))], 1); w = np.stack([0 * a, .004 + 0 * a, .008 + 0 * a], 1); out.append(Sheet('loop', np.stack([mid + w, mid - w]), h, (40, 8), lambda u, v, q: dict(color=np.broadcast_to(black, u.shape + (3,)), rough=.9), True, inside=np.array([x0, y0 + .03, z0 + .04])))
    return out

def gear(b):
    """The poles come last, so that leaving them out is only a matter of stopping earlier."""
    return head(b) + chain(b) + hands(b) + boots(b) + binding(b) + skis(b) + pole(b)
