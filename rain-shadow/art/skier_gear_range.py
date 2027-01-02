# The mountains in the goggles. A small mountain range is built out of numbers, with its peaks where the big picture of the
# sheet has them, lit from the right, looked at from across a valley, and then seen through a mirror of blue glass.
import numpy as np
import cv2
from skier_gear_kit import bell, hexa, mix, noise, step

# Each peak: how far across the glass and how far away it stands, how high, how steep, and where its ridges run (degrees, 90 is toward you).
PEAKS = [(.752, .66, .485, 1.12, (5, 58, 112, 190, 290)), (.690, .70, .385, 1.15, (20, 95, 170, 260)), (.845, .60, .300, 1.0, (40, 110, 200, 300)), (.925, .80, .345, 1.05, (30, 100, 185, 280)), (.535, .76, .345, 1.05, (12, 66, 130, 200, 300)), (.592, .72, .300, 1.1, (30, 100, 190, 280)),
         (.385, .66, .335, 1.0, (10, 70, 140, 200, 290)), (.310, .70, .240, 1.0, (35, 100, 180, 270)), (.470, .52, .165, .85, (30, 110, 190, 290)), (.610, .50, .215, .9, (20, 80, 150, 210, 300)), (.215, .62, .215, .95, (20, 90, 170, 260)), (.110, .74, .250, 1.0, (20, 95, 180, 270)), (.030, .66, .225, 1.0, (30, 100, 190, 280)),
         (.870, .36, .190, .75, (25, 95, 165, 220, 300)), (.300, .36, .150, .75, (30, 105, 180, 270)), (.990, .60, .285, .95, (30, 100, 190, 280)), (.700, .28, .125, .6, (25, 100, 175, 280)), (.130, .34, .170, .7, (30, 110, 200, 290)), (.480, .20, .09, .5, (20, 110, 200, 290)), (.960, .20, .10, .5, (20, 100, 190, 290))]

def _rough(shape, cells, seed, octaves, stretch=(1, 1)):
    """Noise with sharp crests, as water and ice leave them."""
    out, k, all_ = 0, 1., 0
    for o in range(octaves): out = out + k * (1 - np.abs(2 * noise(shape, cells * 2 ** o, seed + o, 1, stretch) - 1)) ** 2; all_ += k; k *= .5
    return out / all_

def _land(wide, deep):
    """Heights, rows from near to far."""
    x, y = np.meshgrid((np.arange(wide) + .5) / wide, (np.arange(deep) + .5) / deep); s = x.shape; x = x + .034 * (noise(s, 9, 1, 4) - .5); y = y + .09 * (noise(s, 9, 2, 4) - .5); land = np.full(s, -1.)
    for i, (px, py, high, steep, ridges) in enumerate(PEAKS):
        dx, dy = (x - px) * 2.3, (y - py) * 1.0; r = np.hypot(dx, dy); a = np.degrees(np.arctan2(-dy, dx)) + 14 * np.sin(r * 30 + i); gap = np.min([np.abs((a - g + 180) % 360 - 180) for g in ridges], 0) / 45; land = np.maximum(land, high - steep * r * (.66 + .74 * np.clip(gap, 0, 1) ** .8))
    crest = _rough(s, 11, 20, 5); fine = _rough(s, 44, 30, 4); rest = .09 * _rough(s, 5, 5, 4) * np.clip(1.3 - y, .3, 1) - .01; land = np.maximum(land, rest); up = np.clip(land / .16, .25, 1) * (1 - .5 * step(land, .2, .42)); return land + up * (.066 * (crest - .45) + .022 * (fine - .45))

def picture(wide=1000, high=430, fine=2):
    W, H, D = wide * fine, high * fine, 1100; h = _land(W, D); g = (np.arange(D) + .5) / D; v = (1.095 - .47 * g ** .8)[:, None] - h * 1.0; front = np.minimum.accumulate(v, 0)
    dx, dy = np.gradient(h, axis=1) * W / 2.3, np.gradient(h, axis=0) * D; n = np.stack([-dx, np.ones_like(h), dy], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); sun = np.array([.80, .42, .43]); sun /= np.linalg.norm(sun); light = np.clip(n @ sun, 0, 1)
    # Shadows: walk toward the light and remember the highest slope line.
    shade = np.zeros_like(h); line = np.full(D, -9.)
    for i in range(W - 1, -1, -1): line = np.maximum(line - .55 * 2.3 / W, h[:, i]); shade[:, i] = line - h[:, i]
    lit = light * (1 - step(cv2.GaussianBlur(shade.astype(np.float32), (0, 0), 1.2), .002, .016)); flat = n[..., 1]; snow = step(flat + .26 * (noise(h.shape, 40, 50, 4) - .5) + .75 * (h - .14) + .22 * lit, .44, .56); streak = _rough(h.shape, 60, 60, 3, (1, 4)); snow = snow * (1 - .55 * step(streak, .62, .8) * (1 - step(h, .28, .40)))
    rock = mix(hexa('04114e'), hexa('1246cc'), np.clip(lit * 1.25 + .10 * streak, 0, 1)); pale = mix(hexa('2c66ec'), hexa('eef3ff'), step(h, .15, .33)); white = hexa('0a3cc8') + (pale - hexa('0a3cc8')) * (np.clip(lit * 1.45, 0, 1) ** 1.3)[..., None]; c = mix(rock, white, snow); far = g[:, None] * np.ones_like(h); c = mix(c, mix(hexa('03127a'), hexa('0c43d4'), np.clip(lit * 1.3, 0, 1)), .72 * (1 - step(h, .04, .20))); c = mix(c, hexa('0c49d8'), .30 * step(far, .55, .95)); c = c * (.62 + .38 * step(far + h, .18, .50))[..., None]
    rows = (np.arange(H) + .5) / H; out = np.empty((H, W, 3)); sky = mix(mix(hexa('0034c0'), hexa('0a50ec'), step(rows, .02, .32)), hexa('3a84ff'), step(rows, .20, .56)); out[:] = sky[:, None]
    for i in range(W):
        k = np.searchsorted(-front[:, i], -rows, side='left'); on = k < D; out[on, i] = c[k[on], i]
    out = out[:, :, :]; cloud = noise((H, W), 6, 80, 5, (1, 2)); sky_ = (rows[:, None] < front[-1][None]); out = mix(out, hexa('7aa6ff'), .16 * step(cloud, .62, .95) * sky_)
    return cv2.resize(out.astype(np.float32), (wide, high), interpolation=cv2.INTER_AREA)

def paint(u, v, p):
    """`u` runs to the right of the one who wears them, so from in front the picture is the other way round."""
    a = picture(u.shape[1], u.shape[0])[:, ::-1]; u = 1 - u; glow = step(u, .128, .137) * (1 - step(u, .140, .235)) ** 1.6 * (1 - .75 * step(v, .45, .95)); a = mix(a, hexa('5a50ff'), .55 * step(u, .10, .135) * (1 - step(u, .16, .30)) * (1 - .5 * v)); a = mix(a, hexa('dfe4ff'), .88 * glow); a = mix(a, hexa('8f9bff'), .35 * bell(u - .105, .012) + .25 * bell(u - .955, .010))
    a = a * (1 - .42 * step(u, .86, .97) - .25 * step(-u, -.13, -.02))[..., None]; return dict(color=a, rough=.05)

if __name__ == '__main__':
    import sys
    a = picture(1000, 430); cv2.imwrite(sys.argv[1], (a[..., ::-1] * 255).clip(0, 255).astype(np.uint8))
