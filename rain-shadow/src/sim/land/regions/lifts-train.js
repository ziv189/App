// The Nine Minute (p.31): "4.3 km, 3.5 km of it in the tunnel, at 29 km/h." Here are the parts you can see: a station on
// either side with a short train in it, the tracks to both mouths of the tunnel, and the siding to the brine pond.
//
// The town has bricked up the old mouth next to Station Wall (hollis-south.js). This is the new one, further up.

import { curve, way } from '../frames.js';
import { mapX, mapZ } from '../map.js';
import { tracks } from '../things.js';

const WEST = { path: [[701, 2100], [860, 2110], [1021, 2120]], train: [737, 3], mouth: [1021, 2120] };
const EAST = { path: [[4400, 2760], [4560, 2782], [4780, 2812], [4987, 2840]], train: [4966, 3], mouth: [4400, 2760] };
const SIDING = [[4470, 2769], [4530, 2762], [4570, 2724], [4584, 2660], [4584, 2560], [4580, 2470], [4575, 2392]];
const WAGON = { long: 9.6, wide: 2.7, high: 3.5, apart: 10.8 };

export function shapeTrain() {}

export function buildTrain(k) {
  const west = lay(k, 'the Nine Minute', WEST.path);
  const east = lay(k, 'the Nine Minute', EAST.path);
  lay(k, 'the siding', SIDING);
  mouth(k, { at: WEST.mouth, out: 270, made: 'groomed' });
  mouth(k, { at: EAST.mouth, out: 98, made: 'rippled' });
  train(k, west, WEST.train, 1);
  train(k, east, EAST.train, -1);
}

/**
 * Where the hill is not steep enough for a hole, somebody piled one up: a mound of snow over the first meters of the
 * tunnel, cut off square in front. `out` is the way the train comes out.
 */
function mouth(k, { at: [x, z], out, made }) {
  const back = 42;
  const from = k.from(x, z, out, -back);
  const top = k.sea(x, z) + 6;
  const rise = (Math.atan2(top - k.sea(from.x, from.z), back) * 180) / Math.PI;
  k.ramp({ name: 'over the tunnel', ...from, faces: out, half: 4.4, wall: 6, made, draw: (p) => p.line(back / Math.cos((rise * Math.PI) / 180), rise) });
  const box = (s, t, o) => k.box({ ...k.from(x, z, out, s, t), faces: out, ...o });
  box(0.1, 0, { long: 0.2, wide: 4.6, high: 4.9, tone: 'dark' });
  for (const t of [-2.95, 2.95]) box(0.35, t, { long: 0.9, wide: 1.3, high: 5.6, tone: 'rock' });
  box(0.35, 0, { long: 0.9, wide: 7.2, high: 1, on: 4.9, tone: 'rock' });
  for (const t of [-4.9, 4.9]) box(0.1, t, { long: 0.5, wide: 2.8, high: 3.2, tone: 'rock' });
  k.clear({ x, z, r: 12 });
}

/** Tracks along map points: as level as steel can be, so they bridge what is hollow. */
function lay(k, name, path) {
  const c = curve(path, 2);
  const ground = c.x.map((x, i) => k.sea(mapX(x), mapZ(c.z[i])) - 2260);
  const y = ground.map((own, i) => {
    let most = own;
    for (let a = 1; a < 26; a++) {
      const b = Math.min(a, 25);
      if (i - a < 0 || i + b >= ground.length) break;
      most = Math.max(most, (ground[i - a] + ground[i + b]) / 2 - 0.0016 * a * a);
    }
    return most;
  });
  const calm = y.map((own, i) => {
    let sum = 0;
    let all = 0;
    for (let a = -8; a <= 8; a++) if (y[i + a] !== undefined) { sum += y[i + a] * (9 - Math.abs(a)); all += 9 - Math.abs(a); }
    return Math.max(sum / all, own - 0.3, ground[i]) + 0.05;
  });
  const t = { name, x: c.x, y: calm, z: c.z, fx: c.fx, fz: c.fz };
  tracks.push(t);
  // Where it crosses a hollow it stands on steel legs.
  for (let i = 4; i < c.count - 4; i += 4) {
    const over = calm[i] - ground[i];
    if (over < 0.9) continue;
    for (const side of [-1, 1]) {
      const x = mapX(c.x[i] - c.fz[i] * side * 1.15);
      const z = mapZ(c.z[i] + c.fx[i] * side * 1.15);
      const tall = calm[i] - 0.35 - (k.sea(x, z) - 2260);
      if (tall > 0.3) k.post({ name: 'bridge', x, z, high: tall, trunk: 0.14, tone: 'steel' });
    }
  }
  return t;
}

/** An engine and two wagons. You can stand on their roofs. */
function train(k, t, [near, count], ahead) {
  let at = 0;
  t.x.forEach((x, i) => { if (Math.abs(mapX(x) - near) < Math.abs(mapX(t.x[at]) - near)) at = i; });
  for (let n = 0; n < count; n++) {
    const engine = n === count - 1;
    const long = engine ? WAGON.long - 2 : WAGON.long;
    const s = ahead * (n * (WAGON.long + 1) - (engine ? 1 : 0)); // along the track, which has a point every 2 m
    const i = Math.round(at + s / 2);
    const faces = way(0, 0, t.fx[i], t.fz[i]);
    const p = k.from(mapX(t.x[i]), mapZ(t.z[i]), faces, s - 2 * (i - at));
    k.block({ name: 'the Nine Minute', ...p, faces, long, wide: WAGON.wide, high: WAGON.high, made: 'tin' });
    const on = (along, side, o) => k.box({ ...k.from(p.x, p.z, faces, along, side), faces, ...o });
    for (const side of [-1, 1]) {
      on(0, side * (WAGON.wide / 2 + 0.02), { long: long - 1.2, wide: 0.06, high: 0.95, on: 1.75, tone: 'dark' });
      on(0, side * (WAGON.wide / 2 + 0.04), { long: long - 0.2, wide: 0.1, high: 0.3, on: 0.75, tone: 'steel' });
    }
    if (engine) for (const [side, high] of [[-0.8, 0.9], [0.8, 0.9], [0, 2.7]]) on(ahead * (long / 2 + 0.04), side, { long: 0.08, wide: 0.3, high: 0.3, on: high, tone: 'snow' });
  }
}
