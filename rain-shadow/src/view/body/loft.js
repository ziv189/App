// Turns rings and bars into one solid mesh that hangs on bones. Plain numbers only, so it can be
// checked without a browser. Used once, when the game starts.

import { BONE, PLACES } from './skeleton.js';

export function makeSolid() {
  const position = [];
  const skinIndex = [];
  const skinWeight = [];
  const part = []; // which color this point wears, see looks.js
  const loose = []; // how much the wind can move the cloth here, 0 to 1
  const index = [];

  /** One point. `hold` is a list of [bone, share]; four bones at most. */
  function point(x, y, z, hold, paint, slack = 0) {
    position.push(x, y, z);
    let sum = 0;
    for (const [, w] of hold) sum += w;
    for (let i = 0; i < 4; i++) {
      skinIndex.push(hold[i] ? BONE[hold[i][0]] : 0);
      skinWeight.push(hold[i] ? hold[i][1] / sum : 0);
    }
    part.push(paint);
    loose.push(slack);
    return part.length - 1;
  }

  const flat = (a, b, c) => index.push(a, b, c);

  /**
   * A tube or a blob made of level rings, from the top down.
   * ring: { y, x, z (middle), wide, front, back, square, hold, slack, dent(angle) }
   * Angle 0 looks forward, a quarter turn is the right side. `close` caps the ends.
   */
  function tube(sides, rings, paint, close = 'both') {
    const rows = rings.map((r) => {
      const row = [];
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const s = Math.sin(a);
        const c = Math.cos(a);
        // A bit squarer than an oval. That is what padding does to a sleeve.
        const p = 2 / (r.square ?? 2);
        const u = Math.sign(s) * Math.abs(s) ** p;
        const w = Math.sign(c) * Math.abs(c) ** p;
        const k = r.dent ? r.dent(a) : 1;
        const x = (r.x ?? 0) + u * r.wide * k;
        const z = (r.z ?? 0) - w * (c > 0 ? r.front ?? r.wide : r.back ?? r.front ?? r.wide) * k;
        const y = r.y + (r.tilt ? r.tilt(a) : 0);
        const hold = typeof r.hold === 'function' ? r.hold(a) : r.hold;
        row.push(point(x, y, z, hold, typeof paint === 'function' ? paint(a, r) : paint, r.slack ?? 0));
      }
      return row;
    });
    for (let j = 0; j < rows.length - 1; j++) {
      for (let i = 0; i < sides; i++) {
        const a = rows[j][i];
        const b = rows[j][(i + 1) % sides];
        const c = rows[j + 1][i];
        const d = rows[j + 1][(i + 1) % sides];
        flat(a, b, c);
        flat(b, d, c);
      }
    }
    const lid = (row, up) => {
      const r = up ? rings[0] : rings[rings.length - 1];
      const hold = typeof r.hold === 'function' ? r.hold(0) : r.hold;
      const m = point(r.x ?? 0, r.y, r.z ?? 0, hold, typeof paint === 'function' ? paint(0, r) : paint, r.slack ?? 0);
      for (let i = 0; i < sides; i++) {
        if (up) flat(m, row[(i + 1) % sides], row[i]);
        else flat(m, row[i], row[(i + 1) % sides]);
      }
    };
    if (close === 'both' || close === 'top') lid(rows[0], true);
    if (close === 'both' || close === 'bottom') lid(rows[rows.length - 1], false);
  }

  /** A bar with crisp corners along z: a ski, a binding, a boot. section: { z, half, low, high, hold, x, soft } */
  function bar(sections, paint, topPaint = paint) {
    const face = (corner, colour, flip) => {
      const rows = sections.map((s) => corner(s).map(([x, y]) => point((s.x ?? 0) + x, y, s.z, s.hold, colour)));
      for (let j = 0; j < rows.length - 1; j++) {
        for (let i = 0; i < rows[j].length - 1; i++) {
          const a = rows[j][i];
          const b = rows[j][i + 1];
          const c = rows[j + 1][i];
          const d = rows[j + 1][i + 1];
          if (flip) {
            flat(a, c, b);
            flat(b, c, d);
          } else {
            flat(a, b, c);
            flat(b, d, c);
          }
        }
      }
    };
    // Sections run from front to back, so seen from above left comes first.
    face((s) => [[-s.half, s.high], [s.half, s.high]], topPaint, true);
    face((s) => [[-s.half, s.low], [s.half, s.low]], paint, false);
    face((s) => [[-s.half, s.low], [-s.half, s.high]], paint, true);
    face((s) => [[s.half, s.low], [s.half, s.high]], paint, false);
    for (const [s, front] of [[sections[0], true], [sections[sections.length - 1], false]]) {
      const x = s.x ?? 0;
      const a = point(x - s.half, s.low, s.z, s.hold, paint);
      const b = point(x + s.half, s.low, s.z, s.hold, paint);
      const c = point(x - s.half, s.high, s.z, s.hold, paint);
      const d = point(x + s.half, s.high, s.z, s.hold, paint);
      if (front) {
        flat(a, c, b);
        flat(b, c, d);
      } else {
        flat(a, b, c);
        flat(b, d, c);
      }
    }
  }

  function done() {
    const count = part.length;
    const normal = new Float32Array(count * 3);
    const p = position;
    // Smooth normals: every triangle votes with its size.
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3;
      const b = index[i + 1] * 3;
      const c = index[i + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      for (const o of [a, b, c]) {
        normal[o] += nx;
        normal[o + 1] += ny;
        normal[o + 2] += nz;
      }
    }
    for (let i = 0; i < count * 3; i += 3) {
      const l = Math.hypot(normal[i], normal[i + 1], normal[i + 2]) || 1;
      normal[i] /= l;
      normal[i + 1] /= l;
      normal[i + 2] /= l;
    }
    return {
      position: new Float32Array(position),
      normal,
      skinIndex: new Uint16Array(skinIndex),
      skinWeight: new Float32Array(skinWeight),
      part: new Uint8Array(part),
      loose: new Float32Array(loose),
      index: new Uint16Array(index),
    };
  }

  return { tube, bar, done, size: () => index.length };
}

/** Both sides of the body in one go: x is mirrored, and so is which way round a ring runs. */
export const SIDES = [['L', -1], ['R', 1]];

export const placeOf = (name) => PLACES[BONE[name]];
