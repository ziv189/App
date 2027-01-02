// The models of everything that people built (art/things_*.py): feet of rails, lift towers, the hut, the groomer. They are
// fetched once and then put on a pile (things/pile.js) wherever one of them stands, together with everything around them.

import { model } from './files.js';
import { sheetOf } from './things-look.js';

const FILES = ['things_rails', 'things_lift', 'things_hut', 'things_park', 'things_groomer', 'things_arena', 'things_marks', 'things_wood', 'things_street', 'crowd'];
const kit = new Map(); // name: [{ sheet, drape, place, way, spot, more, shade, index }]

let asked = null;
/** Fetch all of them, once. */
export function fetchKit() {
  asked ||= Promise.all(FILES.map(model)).then((files) => {
    for (const { parts } of files) {
      for (const { material, geometry } of parts) {
        const [name, sheet, flag] = material.split('|');
        if (!kit.has(name)) kit.set(name, []);
        const { position, normal, uv, uv1, color } = geometry.attributes;
        kit.get(name).push({
          sheet: sheetOf[sheet], drape: flag === 'drape', flag,
          place: position.array, way: normal.array, spot: uv.array, more: uv1.array, shade: color.array, index: geometry.index.array,
        });
      }
    }
  });
  return asked;
}

export const has = (name) => kit.has(name);
/** The parts of one model as lists of numbers, for whoever puts them together in a way of his own (things/crowd.js). */
export const partsOf = (name) => kit.get(name) ?? [];

/**
 * Put a model on a pile. `o` says where it stands and which way it faces (pile.js: stand). `high` stretches it upward,
 * `wide` in both other directions. What lies on the ground follows it, if `height(x, z)` is given. `tint` colors what is
 * painted, as [red, green, blue] to multiply with. `bend(x, y, z, lies)` moves corners; `lies` is true for what lies on the ground. `bare` leaves out the snow on the ground around it.
 */
export function put(pile, name, o, { high = 1, wide = 1, height = null, tint = null, bend = null, bare = false } = {}) {
  for (const p of kit.get(name) ?? []) {
    if (bare && p.drape) continue;
    const first = pile.corners;
    const n = p.place.length / 3;
    const { f, u, r } = o;
    let sx = 0;
    let sz = 0;
    if (p.drape && height) {
      sx = (height(o.x + 0.5, o.z) - height(o.x - 0.5, o.z));
      sz = (height(o.x, o.z + 0.5) - height(o.x, o.z - 0.5));
    }
    for (let i = 0; i < n; i++) {
      let x = p.place[i * 3] * wide; // right
      let y = p.place[i * 3 + 1] * high; // up
      let z = -p.place[i * 3 + 2] * wide; // ahead
      if (bend) [x, y, z] = bend(x, y, z, p.drape);
      const nx = p.way[i * 4] / 127;
      const ny = p.way[i * 4 + 1] / 127;
      const nz = -p.way[i * 4 + 2] / 127;
      const X = o.x + r[0] * x + u[0] * y + f[0] * z;
      const Z = o.z + r[2] * x + u[2] * y + f[2] * z;
      let ax = r[0] * nx + u[0] * ny + f[0] * nz;
      const ay = r[1] * nx + u[1] * ny + f[1] * nz;
      let az = r[2] * nx + u[2] * ny + f[2] * nz;
      if (p.drape && height) {
        pile.places.push(X, height(X, Z) + y, Z);
        ax -= sx * ay;
        az -= sz * ay;
        const l = Math.hypot(ax, ay, az) || 1;
        pile.ways.push(ax / l, ay / l, az / l);
      } else {
        pile.places.push(X, o.y + r[1] * x + u[1] * y + f[1] * z, Z);
        pile.ways.push(ax, ay, az);
      }
      const k = i * 4;
      if (tint) pile.shades.push(Math.min(255, p.shade[k] * tint[0]), Math.min(255, p.shade[k + 1] * tint[1]), Math.min(255, p.shade[k + 2] * tint[2]), p.shade[k + 3]);
      else pile.shades.push(p.shade[k], p.shade[k + 1], p.shade[k + 2], p.shade[k + 3]);
      pile.spots.push(p.spot[i * 2], p.spot[i * 2 + 1]);
      pile.whats.push(p.sheet, p.more[i * 2] >> 8, p.more[i * 2 + 1] >> 8, pile.mark);
    }
    for (let i = 0; i < p.index.length; i++) pile.index.push(first + p.index[i]);
  }
}
