# Takes the black holes out of the shade in the folds. Where two folds lie inside of each other, Blender finds no sky at all
# and leaves hard black spots, like a slit across the back of a crouching skier. Small ones are filled from around them. What
# is dark and wide, like the neck under the hood, stays. And where the lower layer of such a fold on the back comes through the
# upper one, it goes a little deeper.
#
#   python art/skier_mend.py <folder for the game>          once, after art/skier.py
import base64, json, os, sys
import cv2, numpy as np
from PIL import Image

BLACK, MOST, AROUND = 30, 2600, 60  # of 255. Pixels: no hole is larger. And it is this light right beside one

def mend(a):
    """`a`: how much sky a spot sees, 0 to 255. Shade that belongs there gets dark slowly, a hole does not."""
    _, name, facts, _ = cv2.connectedComponentsWithStats((a < BLACK).astype(np.uint8)); hole = np.zeros_like(a); ring = np.ones((9, 9), np.uint8)
    for k, (x, y, w, h, many) in enumerate(facts):
        if k == 0 or many > MOST or many < 6: continue
        cut = np.s_[max(0, y - 8):y + h + 8, max(0, x - 8):x + w + 8]; on = (name[cut] == k).astype(np.uint8); rim = (cv2.dilate(on, ring) > 0) & (on == 0) & (a[cut] < 250)
        if rim.sum() > 5 and np.mean(a[cut][rim]) > AROUND: hole[cut] |= on
    hole = cv2.dilate(hole, np.ones((11, 11), np.uint8)); out = cv2.inpaint(a, hole, 9, cv2.INPAINT_TELEA).astype(np.float32); calm = cv2.GaussianBlur(out, (0, 0), 3); soft = cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 2)
    return np.clip(calm * soft + out * (1 - soft) + .5, 0, 255).astype(np.uint8), float(hole.mean())

DEEPER = .027  # meters
HEAD = (3, 4, 5, 6)  # neck, head, hood down, hood up: numbers of the bones in src/view/body/skeleton.js

def sink(path, sees):
    """`sees`: the picture of how much sky a spot sees in the pose folded up. What sees none lies below something else."""
    d = json.load(open(path)); c = d['cloth']
    if c.get('mended'): return print('the cloth was mended before')
    read = lambda k, kind: np.frombuffer(base64.b64decode(c[k]), kind).copy(); q = read('place', '<u2').reshape(3, -1, 3); n = c['points']; low, size = np.array(c['low']), c['size']
    point, uv = read('point', '<u2').astype(int), read('uv', '<u2').reshape(-1, 2) / 65535; part = read('part', np.uint8).reshape(-1, 4) / 255; h, w = sees.shape
    at = sees[np.clip((uv[:, 1] * h).astype(int), 0, h - 1), np.clip((uv[:, 0] * w).astype(int), 0, w - 1)] / 255.
    dark = np.ones(n); np.minimum.at(dark, point, at); near = read('around', '<u2').reshape(-1, 4).astype(int)
    hold, share = read('hold', np.uint8).reshape(3, -1, 4)[1], read('share', np.uint8).reshape(3, -1, 4)[1]; head = (np.isin(hold, HEAD) * share).sum(1) > 40  # hoods stay on the helmet
    p = q[1] * size / 65535 + low; below = ((dark < .12) & (part[:, 2:].sum(1) < .2) & (p[:, 2] > .04) & (p[:, 1] > .85) & ~head).astype(float)
    for _ in range(3): below = below * .5 + below[near].mean(1) * .5
    p[:, 2] -= DEEPER * np.minimum(1, below * 1.4); q[1] = np.round((p - low) / size * 65535).clip(0, 65535); c['place'] = base64.b64encode(q.tobytes()).decode(); c['mended'] = 1
    json.dump(d, open(path, 'w'), separators=(',', ':')); print(int((below > .3).sum()), 'points of', n, 'lie deeper now')

if __name__ == '__main__':
    path = os.path.join(sys.argv[1], 'public/real/skier_folds.webp') if os.path.isdir(os.path.join(sys.argv[1], 'public')) else os.path.join(sys.argv[1], 'skier_folds.webp')
    a = np.array(Image.open(path).convert('L')); h, w = a.shape[0] // 3, a.shape[1] // 4
    sink(os.path.join(os.path.dirname(path), 'skier.json'), a[h:2 * h, 2 * w:3 * w].copy())
    for k in range(3):
        cell = np.s_[k * h:(k + 1) * h, 2 * w:3 * w]; a[cell], part = mend(a[cell].copy()); print('pose', k, f'{part * 100:.1f}% filled')
    Image.fromarray(a, 'L').save(path, quality=92, method=5); print(path, os.path.getsize(path) // 1024, 'kB')
