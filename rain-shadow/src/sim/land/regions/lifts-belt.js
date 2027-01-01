// Two lifts without chairs: the handle tow in town, and the old salt belt up the Foreman (p.31).

import { gx, gz } from '../map.js';
import { lifts as standing } from '../things.js';
import { lineOf } from './lifts-towers.js';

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

/** The Conveyor: 420 m of belt on steel frames, over the sand. It still carries a little salt. */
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
    for (const t of [-0.55, 0.55]) {
      const q = at(s, t);
      const tall = y[i] - 0.1 - k.sea(q.x, q.z);
      if (tall > 0.15) k.post({ name: 'belt frame', ...q, high: tall, trunk: 0.07, tone: 'steel' });
    }
    if (i === 0) continue;
    const m = at((long * (i - 0.5)) / n);
    const rise = (Math.atan2(y[i] - y[i - 1], long / n) * 180) / Math.PI;
    const size = Math.hypot(y[i] - y[i - 1], long / n) + 0.05;
    // Laid down flat and tipped back by its slope, a box becomes a piece of belt.
    for (const [t, wide, high, lift, tone] of [[0, 1, 0.07, -0.05, 'dark'], [-0.57, 0.1, 0.3, -0.18, 'steel'], [0.57, 0.1, 0.3, -0.18, 'steel']]) {
      const q = k.from(m.x, m.z, faces, 0, t);
      k.box({ ...q, faces, long: size, wide, high, on: (y[i] + y[i - 1]) / 2 + lift - k.sea(q.x, q.z), lean: rise, tone });
    }
  }
  standing.push({ key: l.key, kind: 'belt', seats: 1, gauge: 0.02, every: 9, speed: long / 180, held });
  // Drums at both ends, and a shed for the motor nobody can kill.
  for (const s of [-0.4, long + 0.4]) k.box({ ...at(s), faces, long: 0.5, wide: 1.25, high: 0.5, on: (s < 0 ? y[0] : y[n]) - 0.42 - k.sea(at(s).x, at(s).z), tone: 'dark' });
  k.block({ name: 'the belt house', ...at(-5.5, -4.4), faces, long: 4.6, wide: 3.4, high: 3, tilt: 6, made: 'tin' });
  k.sign({ ...at(-1, 3.6), faces: faces + 180, text: l.name });
  // It lets go of you 45 m below the top, and everybody walks the last bit anyway. So you arrive there.
  k.start(l.key, {
    x: 5057, z: 1563, faces: 165, speed: 2, end: 1e5,
    lines: ['Straight on, beside the belt: Half Shift, over seventy years of spilled salt.', 'Turn right for the long face, 350 m of it.', 'The top and his three arms are ten steps behind you.'],
  });
}
