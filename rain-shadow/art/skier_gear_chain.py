# The silver chain: a curb chain. Every link is an oval, twisted so far that it lies flat: at its front end the upper strand goes
# over the next link and the lower one under it, behind it is the other way round. So they go through each other, and from the
# front you see two rows of slanting drops. It hangs in front of the knitted tube, its ends go under the hood.
import numpy as np
from scipy.interpolate import PchipInterpolator as curve
from skier_gear_kit import Sheet, bell, hexa, mix, step, unit

PITCH, LONG, WIDE, THICK, TWIST, SLANT = .0126, .0117, .0071, .0040, .0036, .72      # from one link to the next, half its length and width, its wire, how far it is bent out of the plane, and how much it leans

def chain(b):
    """Along a line from ear to ear: how deep it hangs was measured on the sheet, how far ahead follows from the neck."""
    a = np.linspace(-112, 112, 1200); w = np.abs(a); o = b.at('neck') + [0, 0, -.0095]; r = curve([0, 20, 45, 70, 95, 118], [.0850, .0845, .0820, .0780, .0755, .0745])(w); y = curve([0, 15, 35, 55, 75, 95, 118], [-.0300, -.0255, -.0060, .0190, .0420, .0600, .0720])(w); t = np.radians(a); line = o + np.stack([np.sin(t) * r, y, -np.cos(t) * r], 1)
    far = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]; n = int(far[-1] / PITCH); at = (far[-1] - (n - 1) * PITCH) / 2 + np.arange(n) * PITCH; on = lambda s: np.stack([np.interp(s, far, line[:, k]) for k in range(3)], -1); out = []; m = 12; f = np.arange(m + 1) * 2 * np.pi / m; q = np.arange(7) * 2 * np.pi / 6 + .3
    def steel(u, v, p):
        """Polished, and black where a strand dives under the next link and on the inside of the oval."""
        g, k = v * 2 * np.pi, u * 2 * np.pi + .3; under = step(-np.sin(2 * g), .10, .95); inner = step(-np.cos(k), .30, .95); flank = bell(np.cos(k) + .1, .35) * (.5 + .5 * np.sin(g + 1)); dark = np.clip(.85 * under * (.5 + .5 * inner) + .85 * inner + .30 * flank, 0, 1); return dict(color=mix(hexa('e9e6e7'), hexa('17161a'), dark), rough=.14 + .2 * dark, metal=1., open=1 - .6 * dark)
    for k, s in enumerate(at):
        p = on(s); d = unit(on(s + .005) - on(s - .005)); front = 1 - abs(2 * (k + .5) / n - 1); away = unit((p - o) * [1, 0, 1]) + [0, .15 + .55 * front, 0]; away = unit(away - d * (away @ d)); up = np.cross(d, away); up = up * np.sign(up[1] + 1e-9)
        x, z = np.cos(f) * LONG, np.sin(f) * WIDE; mid = p + (x + SLANT * z)[:, None] * d + z[:, None] * up + (TWIST * np.sin(2 * f))[:, None] * away; tan = unit(np.roll(mid[:-1], -1, 0) - np.roll(mid[:-1], 1, 0)); tan = np.vstack([tan, tan[:1]]); e = mid - p; e = unit(e - tan * (e * tan).sum(1)[:, None]); i = np.cross(tan, e)
        out.append(Sheet('link', mid[:, None] + THICK * (np.cos(q)[None, :, None] * e[:, None] * 1.05 + np.sin(q)[None, :, None] * i[:, None]), [('chain', 1)], (48, 128), steel, smooth=f'link{k}', inside=mid, bare=2))
    return out
