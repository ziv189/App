// How a lift gets up the hill: where its towers stand, how high they are, and where the cable lies on them.
//
// The last region to be built, so it sees everything the others have made. A tower never stands in the middle of a run,
// on a jump, next to a rail or in front of somebody who has just arrived: then it moves along the line until it is out
// of the way, and the towers next to it do the rest.

import { frame, way } from '../frames.js';
import { gx, gz } from '../map.js';
import { ground, groomed } from '../mountain.js';
import { extras, lifts, spots, stops } from '../places.js';
import { railsNear } from '../rails.js';
import { lifts as standing, SAG, signs } from '../things.js';

/**
 * `tower` is how high the cable is there, `clear` the least it has to be over the snow in between, `wheel` its height at
 * both ends, `apart` the meters between towers, `every` the meters between chairs, `ride` the seconds to the top (p.31).
 */
export const BUILT = {
  wringerlift: { kind: 'chair', seats: 2, gauge: 3.8, tower: 10, clear: 7.6, wheel: 4.5, apart: 90, trunk: 0.36, every: 25, ride: 600 },
  starch: { kind: 'chair', seats: 4, gauge: 5.4, tower: 11.5, clear: 7.8, wheel: 4.5, apart: 98, trunk: 0.44, every: 32, ride: 240 },
  clothesline: { kind: 'bar', seats: 2, gauge: 2.6, tower: 5.6, clear: 3.9, wheel: 4, apart: 62, trunk: 0.2, every: 17, ride: 360 },
  button: { kind: 'bar', seats: 1, gauge: 2.2, tower: 5.2, clear: 3.6, wheel: 3.7, apart: 52, trunk: 0.17, every: 11, ride: 360 },
};
const INSIDE = 3.5; // meters a tower may stand in from the edge of a run: there it is still at the side

/** A lift line as a frame: `at(s, t)` is the map point `s` meters up from its foot and `t` to the right. */
export function lineOf(k, l) {
  const faces = way(l.X, l.Z, l.toX, l.toZ);
  return { long: Math.hypot(l.toX - l.X, l.toZ - l.Z), faces, at: (s, t = 0) => k.from(l.X, l.Z, faces, s, t) };
}

const starts = () => [...spots, ...extras, ...stops, ...lifts].filter((p) => p.start).map((p) => ({ ...p.start, f: frame(p.start.X, p.start.Z, p.start.faces) }));

/** Would a post here be in nobody's way? `yard` is true close to a station, where the snow is pressed but nobody is fast. */
export function open(k, { x, z }, from, yard = false) {
  const X = gx(x);
  const Z = gz(z);
  if (!yard && groomed(X, Z) > INSIDE) return false;
  for (const a of [-2, 0, 2]) for (const b of [-2, 0, 2]) if (Math.abs(k.sea(x + a, z + b) - 2260 - ground(X + a, Z + b)) > 0.06) return false;
  for (const r of railsNear(X, Z) || []) {
    for (let i = 1; i < r.count; i++) {
      const dx = r.x[i] - r.x[i - 1];
      const dz = r.z[i] - r.z[i - 1];
      const u = Math.max(0, Math.min(1, ((X - r.x[i - 1]) * dx + (Z - r.z[i - 1]) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(X - r.x[i - 1] - dx * u, Z - r.z[i - 1] - dz * u) < 4) return false;
    }
  }
  for (const s of signs) if (Math.hypot(s.x - X, s.z - Z) < 2) return false;
  for (const { f } of from) {
    const s = f.s(X, Z);
    if (s > -6 && s < 45 && Math.abs(f.t(X, Z)) < 4) return false;
  }
  return true;
}

/** Meters along the line for every tower. */
function places(k, line, b, from) {
  const first = b.kind === 'chair' ? 19 : 11;
  const last = line.long - first;
  const count = Math.max(1, Math.round((last - first) / b.apart));
  const list = [];
  for (let i = 0; i <= count; i++) {
    const wish = first + ((last - first) * i) / count;
    const yard = i === 0 || i === count;
    const most = yard ? 9 : b.apart * 0.46;
    let best = null;
    for (let off = 0; off <= most && best === null; off += 1.5) {
      for (const s of off ? [wish - off, wish + off] : [wish]) {
        if (best === null && open(k, line.at(s), from, yard)) best = s;
      }
    }
    if (best !== null && (!list.length || best - list.at(-1) > b.apart * 0.3)) list.push(best);
  }
  return list;
}

/** Towers, arms, wheels and the cable. Returns the line with `held`: [s, meters over the sea] where the cable lies. */
export function towers(k, l, b) {
  const line = lineOf(k, l);
  const high = (s) => { const p = line.at(s); return k.sea(p.x, p.z); };
  const where = places(k, line, b, starts());
  const back = b.gauge / 2 + 1;
  const held = [[-back, high(-back) + b.wheel], ...where.map((s) => [s, high(s) + b.tower]), [line.long + back, high(line.long + back) + b.wheel]];
  // Wherever the cable comes too low in between, both towers grow.
  const near = (b.kind === 'chair' ? 34 : 20); // it has to come down at the stations
  for (let round = 0; round < 14; round++) {
    for (let i = 1; i < held.length; i++) {
      const [[s0, y0], [s1, y1]] = [held[i - 1], held[i]];
      const long = Math.hypot(s1 - s0, y1 - y0);
      let less = 0;
      for (let u = 0.06; u < 0.95; u += 0.06) {
        const s = s0 + (s1 - s0) * u;
        if (s < near || s > line.long - near) continue;
        less = Math.max(less, b.clear - (y0 + (y1 - y0) * u - SAG * long * long * 4 * u * (1 - u) - high(s)));
      }
      if (less <= 0.05) continue;
      if (i > 1) held[i - 1][1] += less * 0.6;
      if (i < held.length - 1) held[i][1] += less * 0.6;
    }
  }
  const half = b.gauge / 2;
  const chair = b.kind === 'chair';
  /** A box whose lower side is so many meters over the sea. */
  const hang = (q, low, o) => k.box({ ...q, faces: line.faces, on: low - k.sea(q.x, q.z), ...o });
  for (const [s, y] of held.slice(1, -1)) {
    const p = line.at(s);
    k.post({ name: 'lift tower', ...p, high: y + 0.3 - high(s), trunk: b.trunk });
    hang(p, y - (chair ? 0.75 : 0.46), { long: chair ? 0.4 : 0.22, wide: b.gauge + 0.7, high: chair ? 0.34 : 0.2, tone: 'steel' });
    for (const t of [-half, half]) hang(line.at(s, t), y - (chair ? 0.36 : 0.25), { long: chair ? 2.2 : 0.9, wide: 0.16, high: chair ? 0.34 : 0.23, tone: 'dark' });
    if (chair) k.box({ ...p, faces: line.faces, long: 1.05, wide: 1.05, high: 2, tone: 'dark' }); // a mat around its foot
  }
  standing.push({
    key: l.key, kind: b.kind, seats: b.seats, gauge: b.gauge, every: b.every, speed: line.long / b.ride,
    held: held.map(([s, y]) => { const p = line.at(s); return [gx(p.x), y - 2260, gz(p.z)]; }),
  });
  k.clear({ path: [[line.at(-14).x, line.at(-14).z], [line.at(line.long + 14).x, line.at(line.long + 14).z]], half: 9 });
  return Object.assign(line, { held, towers: where });
}
