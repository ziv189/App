"""Everything round in the universe, measured. (file, time s, cx, cy, r in source px, playback speed, grade, spin deg/frame)"""
import cv2, numpy as np, os
A = '/tmp/claude-0/s/186910648072/scratchpad/assets/'
CX, CY, R0 = 540, 900, 400
S = dict(
 eye_green=('mkr/48017.mp4', 4.0, 562, 424, 318, 1., 'iris', .05), eye_blue=('mkr/20962.mp4', .6, 650, 379, 275, 1., 'iris', .05), eye_hazel=('mk/4257.mp4', 2.0, 964, 512, 368, 1., 'iris', .05), eye_brown=('mkr/17702.mp4', 1.6, 613, 318, 237, 1., 'iris', -.05), eye_dark=('mkr/20843.mp4', 1.6, 645, 350, 272, 1., 'iris', .04),
 sun=('nasa/sun_flare4k.mp4', 8.2, 970, 540, 460, 1.2, 'ember', .12), sun_cme=('nasa/sun_cme.jpg', 0, 1025, 985, 810, 1., 'ember', .15), bh=('nasa/bh_360.mp4', 5.2, 542, 548, 278, 1.6, 'ember', .5), bh2=('mkr/45020.mp4', 3.6, 599, 353, 187, 1., 'ember', -.3),
 hurricane=('mkr/44981.mp4', 1.6, 598, 352, 200, 1.6, 'bw', -.5), hoop=('mkr/13733.mp4', 1.75, 530, 314, 366, .9, 'ember', .0), clock=('mk/28897.mp4', 3.0, 959, 553, 300, 3., 'bw', .0), watch=('mkr/39822.mp4', 4., 956, 540, 500, 2., 'bw', .1), tunnel=('mk/2026.mp4', 8.4, 1016, 790, 343, 1.5, 'bw', .0),
 moon=('nasa/moon.jpg', 0, 3256, 2230, 807, 1., 'bw', .1), moon2=('mk/4433.mp4', 14., 948, 430, 202, 1., 'bw', .05), mandala=('mkr/31491.mp4', 4., 637, 359, 200, 1.4, 'ember', .8), train=('mkr/44882.mp4', 5., 641, 276, 135, 1.5, 'bw', .0), warp=('mkr/12746.mp4', 5., 640, 357, 190, 1.4, 'bw', .3),
 eclipse=('nasa/eclipse_orion.jpg', 0, 2643, 1226, 756, 1., 'bw', .0), diamond=('nasa/eclipse_ring.jpg', 0, 2438, 1786, 365, 1., 'bw', .0), helix=('nasa/helix_b.jpg', 0, 1035, 1256, 640, 1., 'ember', .2), helix2=('nasa/helix_a.jpg', 0, 2137, 1709, 827, 1., 'bw', -.2), earth=('nasa/blue_marble.jpg', 0, 4000, 3875, 3286, 1., 'bw', .1), window=('nasa/hurricane_window.jpg', 0, 2970, 1828, 1668, 1., 'bw', .1))
_img = {}
def still(f, r):
    if f not in _img:
        im = cv2.imread(A + f); k = min(1., 900. / r); _img[f] = (cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA) if k < 1 else im, k)
    return _img[f]
def warp(im, cx, cy, r, R=R0, rot=0., W=1080, H=1920, x=CX, y=CY, border=cv2.BORDER_REFLECT_101):
    s = R / r; a = np.radians(rot); c, d = np.cos(a) * s, np.sin(a) * s; M = np.float32([[c, -d, x - c * cx + d * cy], [d, c, y - d * cx - c * cy]]); return cv2.warpAffine(im, M, (W, H), flags=cv2.INTER_AREA if s < .7 else cv2.INTER_CUBIC, borderMode=border)
def frame0(k, dt=0.):
    f, t, cx, cy, r, sp, g, w = S[k]
    if f.endswith('.jpg'): im, q = still(f, r); return im, cx * q, cy * q, r * q
    c = cv2.VideoCapture(A + f); c.set(0, (t + dt * sp) * 1000); ok, im = c.read(); return im, cx, cy, r
if __name__ == '__main__':
    cells = []
    for k in S:
        im, cx, cy, r = frame0(k); o = warp(im, cx, cy, r); cv2.circle(o, (CX, CY), R0, (255, 255, 0), 3); cv2.circle(o, (CX, CY), 8, (255, 255, 0), -1); o = cv2.resize(o, (225, 400), interpolation=cv2.INTER_AREA); cv2.putText(o, k, (5, 390), 0, .5, (100, 230, 255), 1); cells.append(o)
    while len(cells) % 10: cells.append(np.zeros_like(cells[0]))
    cv2.imwrite(A + 'circ_check.jpg', np.vstack([np.hstack(cells[i:i + 10]) for i in range(0, len(cells), 10)]), [1, 88])
