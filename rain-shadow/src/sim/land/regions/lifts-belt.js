// Two lifts without chairs: the handle tow in town, and the old salt belt up the Foreman (p.31).

import { gx, gz } from '../map.js';
import { lifts as standing } from '../things.js';
import { lineOf } from './lifts-towers.js';
import { BED, ledge, trail } from './shift-sand.js';

/** Spool: a rope at the height of your hips, and a handle every five meters. */
export function tow(k, l) {
  const { at, faces, long } = lineOf(k, l);
  const held = [];
  for (let i = 0; i <= 6; i++) {
    const s = (long * i) / 6;
    const p = at(s);
    const end = i === 0 || i === 6;
    k.post({ name: 'tow post', ...p, high: end ? 1.5 : 1.15, trunk: end ? 0.14 : 0.07, tone: 'dark' });
    k.box({ ...p, faces, long: 0.12, wide: 1.5, high: 0.1, on: 0.86, tone: 'steel' });
    held.push([gx(p.x), k.sea(p.x, p.z) - 2260 + 0.96, gz(p.z)]);
  }
  standing.push({ key: l.key, kind: 'rope', seats: 1, gauge: 1.3, every: 5, speed: long / 30, held });
  k.box({ ...at(-2.2), faces, long: 1.6, wide: 1.5, high: 1.3, tone: 'dark' });
  k.clear({ path: [[l.X, l.Z], [l.toX, l.toZ]], half: 6 });
  k.sign({ ...at(3, 3.4), faces, text: l.name });
}

const EVERY = 8; // meters between two frames under the belt
const OVER = 0.95; // meters from the sand to the belt, at least
const FLOOR = 0.03; // meters from the middle of the belt to where your skis are
const HALF = 0.85; // meters from its middle to its edge

/**
 * The Conveyor: 420 m of belt on steel frames, over the sand. It still carries a little salt, and you. Take hold at its foot
 * and you are up at once (lift.js). Ride onto it and you are up in three minutes, with time to look around.
 */
export function belt(k, l) {
  const { at, faces, long } = lineOf(k, l);
  const n = Math.round(long / EVERY);
  const sand = Array.from({ length: n + 1 }, (_, i) => { const p = at((long * i) / n); return Math.max(k.sea(p.x, p.z), k.sea(at((long * i) / n, -1).x, at((long * i) / n, -1).z), k.sea(at((long * i) / n, 1).x, at((long * i) / n, 1).z)); });
  // Steel bends less than sand: it lies on the highest places and bridges what is between them.
  const y = sand.map((v, i) => {
    let most = v;
    for (let a = 1; a <= 4; a++) for (let b = 1; b <= 4; b++) if (i - a >= 0 && i + b <= n) most = Math.max(most, (sand[i - a] * b + sand[i + b] * a) / (a + b));
    return most + OVER;
  });
  const held = [];
  for (let i = 0; i <= n; i++) {
    const s = (long * i) / n;
    const p = at(s);
    held.push([gx(p.x), y[i] - 2260 + 0.04, gz(p.z)]);
    for (const t of [-HALF, HALF]) {
      const q = at(s, t);
      const tall = y[i] - 0.1 - k.sea(q.x, q.z);
      if (tall > 0.15) k.post({ name: 'belt frame', ...q, high: tall, trunk: 0.07, tone: 'steel' });
    }
    if (i === 0) continue;
    const m = at((long * (i - 0.5)) / n);
    const rise = (Math.atan2(y[i] - y[i - 1], long / n) * 180) / Math.PI;
    const size = Math.hypot(y[i] - y[i - 1], long / n) + 0.05;
    // Laid down flat and tipped back by its slope, a box becomes a piece of belt.
    for (const [t, wide, high, lift, tone] of [[0, 2 * HALF, 0.07, -0.05, 'dark'], [-HALF - 0.05, 0.1, 0.3, -0.18, 'steel'], [HALF + 0.05, 0.1, 0.3, -0.18, 'steel']]) {
      const q = k.from(m.x, m.z, faces, 0, t);
      k.box({ ...q, faces, long: size, wide, high, on: (y[i] + y[i - 1]) / 2 + lift - k.sea(q.x, q.z), lean: rise, tone });
    }
  }
  standing.push({ key: l.key, kind: 'belt', seats: 1, gauge: 0.02, every: 9, speed: long / 180, held });
  k.belt({
    name: l.name, from: [l.X, l.Z], to: [l.toX, l.toZ], wide: 2 * HALF, speed: long / 180,
    top(s) {
      const u = Math.min(n - 1e-6, Math.max(0, (s / long) * n));
      const i = Math.floor(u);
      const drum = 0.14 * Math.max(0, 1 - s / 1.4) ** 2; // at its foot it comes up round a drum, so there is no edge to trip over
      return y[i] + (y[i + 1] - y[i]) * (u - i) - 2260 + FLOOR - drum;
    },
  });
  // At the top it lays you down on a level place, big enough to turn round on.
  ledge(k, { name: 'the top of the belt', ...at(long + 4.5), r: 5.5, top: y[n] + FLOOR - BED - 0.05, made: 'saltflat' });
  // Salt that has missed the belt for seventy years: round the corner from where Half Shift ends, and up onto it.
  const round = (deg, r) => [5168.5 - r * Math.cos((deg * Math.PI) / 180), 2058 + r * Math.sin((deg * Math.PI) / 180)];
  trail({ name: 'the corner at the foot of the belt', path: [[5178, 2040], round(180, 9.5), round(135, 9.5), round(90, 9.5), round(45, 9.5), round(0, 9.5), [at(-22).x, at(-22).z], [at(-2).x, at(-2).z]], half: 4.5, made: 'salt' });
  k.sweep({ name: 'the bank at the foot of the belt', path: [0, 45, 90, 135, 180].map((d) => round(d, 13)), from: 0, step: 2, fade: 9, made: 'salt', section: (p) => p.arc(40, 5).lineToHeight(1.9).arc(0, 1).line(0.6).lineToHeight(0.3, -36).arc(0, 2) });
  const on = at(-9);
  k.ramp({ name: 'the way onto the belt', ...on, faces, half: 1.9, wall: 1.2, made: 'salt', draw: (p) => p.arc(9, 14).lineToHeight(y[0] + FLOOR - k.sea(on.x, on.z) - 0.14).arc(0, 10).lineTo(9.6) });
  // Drums at both ends, and a shed for the motor nobody can kill.
  for (const s of [-0.4, long + 0.4]) k.box({ ...at(s), faces, long: 0.5, wide: 2 * HALF + 0.25, high: 0.5, on: (s < 0 ? y[0] : y[n]) - 0.42 - k.sea(at(s).x, at(s).z), tone: 'dark' });
  k.block({ name: 'the belt house', ...at(-5.5, -4.4), faces, long: 4.6, wide: 3.4, high: 3, tilt: 6, made: 'tin' });
  k.sign({ ...at(-1, 3.6), faces: faces + 180, text: l.name });
  // It lets go of you 45 m below the top, and everybody walks the last bit anyway. So you arrive there.
  k.start(l.key, {
    x: 5057, z: 1563, faces: 165, speed: 2, end: 1e5,
    lines: ['Straight on, beside the belt: Half Shift, over seventy years of spilled salt.', 'Turn right for the long face, 350 m of it.', 'The top and his three arms are ten steps behind you.'],
  });
}
