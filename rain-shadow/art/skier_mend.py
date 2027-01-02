# Takes the black holes out of the shade in the folds. Where two folds lie inside of each other, Blender finds no sky at all
# and leaves hard black spots, like a slit across the back of a crouching skier. Small ones are filled from around them. What
# is dark and wide, like the neck under the hood, stays. And where the lower layer of such a fold on the back comes through the
# upper one, it goes a little deeper. art/skier.py does this at the end.
import cv2, numpy as np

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

def sink(p, dark, near, part, head):
    """`p`: the points folded up, as they would be on somebody standing straight. `dark`: how much sky each of them sees. What sees none lies
    below something else. `near`: their neighbors, `part`: how much they belong to each leg and arm, `head`: those of the hood."""
    below = ((dark < .12) & (part[:, 2:].sum(1) < .2) & (p[:, 2] > .04) & (p[:, 1] > .85) & ~head).astype(float)
    for _ in range(3): below = below * .5 + below[near].mean(1) * .5
    print(int((below > .3).sum()), 'points of', len(p), 'lie deeper now'); return p - np.array([0, 0, DEEPER]) * np.minimum(1, below * 1.4)[:, None]
