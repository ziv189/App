// A skier that stays behind in the air is small in the picture, and there are up to fourteen of them. So they get by with a third of
// the points: all that lie within a few centimeters of each other, on the same piece of cloth and facing the same way, become
// one. It is worked out once, behind the opening photo.

const CLOTH = 0.045; // meters
const GEAR = 0.03;

/** Which corners hang together, over triangles that share one. */
function pieces(many, index) {
  const up = Int32Array.from({ length: many }, (_, i) => i);
  const top = (i) => {
    while (up[i] !== i) i = up[i] = up[up[i]];
    return i;
  };
  for (let i = 0; i < index.length; i += 3) {
    const a = top(index[i]);
    up[top(index[i + 1])] = a;
    up[top(index[i + 2])] = a;
  }
  return Int32Array.from(up, (_, i) => top(i));
}

/**
 * `place(i, k)` and `normal(i, k)` of a corner, and `own(i)`: numbers that have to be the same for two corners to become one.
 * Two corners at one place on different parts of the picture share the place, so that no seam opens up. Answers the list of places
 * (each a corner that stands for it), the new corners as [place, corner], and the triangles.
 */
function thin({ many, index, size, place, normal, own }) {
  const island = pieces(many, index);
  const spots = new Map();
  const corners = new Map();
  const at = [];
  const list = [];
  const to = new Int32Array(many);
  for (let i = 0; i < many; i++) {
    let spot = own(i);
    for (let k = 0; k < 3; k++) spot += `,${Math.floor(place(i, k) / size)}`;
    for (let k = 0; k < 3; k++) spot += normal(i, k) > 0 ? '+' : '-';
    if (!spots.has(spot)) spots.set(spot, at.push(i) - 1);
    const s = spots.get(spot);
    const corner = `${s} ${island[i]}`;
    if (!corners.has(corner)) corners.set(corner, list.push([s, i]) - 1);
    to[i] = corners.get(corner);
  }
  const faces = [];
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [to[index[i]], to[index[i + 1]], to[index[i + 2]]];
    const [x, y, z] = [list[a][0], list[b][0], list[c][0]];
    if (x !== y && y !== z && z !== x) faces.push(a, b, c);
  }
  return { at, list, faces };
}

/**
 * The clothes, as real/skiercloth.js draws them: `net` is their geometry, and `p` how they hang in the first pose, four numbers
 * for each point. Answers also the four neighbors of every point that is left, and what every corner is made of: 0 jersey, 1 denim, 2 fleece.
 */
export function thinCloth(net, p) {
  const { sides, around, ahead, part } = net.attributes;
  const corners = sides.count;
  const point = new Uint32Array(corners);
  const next = new Uint32Array((p.length / 4) * 4);
  for (let i = 0; i < corners; i++) {
    point[i] = sides.array[i * 4];
    for (let k = 0; k < 4; k++) next[point[i] * 4 + k] = around.array[i * 4 + k];
  }
  const kind = (i) => (ahead.array[i * 4 + 1] ? 1 : ahead.array[i * 4 + 2] ? 2 : 0);
  // A sleeve that hangs beside the trunk is not part of it, or the cloth would stretch between them when the arm goes up.
  const limb = (i) => part.array.subarray(i * 4, i * 4 + 4).findIndex((v) => v > 127);
  // Out of the cloth, from the four neighbors of a point.
  const out = new Float32Array((p.length / 4) * 3);
  for (const i of new Set(point)) {
    const [e, w, u, d] = [0, 1, 2, 3].map((k) => next[i * 4 + k] * 4);
    const ax = p[e] - p[w], ay = p[e + 1] - p[w + 1], az = p[e + 2] - p[w + 2];
    const bx = p[u] - p[d], by = p[u + 1] - p[d + 1], bz = p[u + 2] - p[d + 2];
    out[i * 3] = ay * bz - az * by;
    out[i * 3 + 1] = az * bx - ax * bz;
    out[i * 3 + 2] = ax * by - ay * bx;
  }
  const t = thin({
    many: corners, index: net.index.array, size: CLOTH, own: (i) => `${kind(i)}${limb(i)}`,
    place: (i, k) => p[point[i] * 4 + k], normal: (i, k) => out[point[i] * 3 + k],
  });
  t.at = t.at.map((i) => point[i]);
  return { ...t, kind, next };
}

/** Helmet, gloves, boots, skis, without the poles, as real/skiergear.js draws them: `net` is their geometry. */
export function thinGear(net) {
  const [place, normal, hold, share] = ['position', 'normal', 'skinIndex', 'skinWeight'].map((k) => net.attributes[k].array);
  const bone = (i) => {
    let most = 0;
    for (let k = 1; k < 4; k++) if (share[i * 4 + k] > share[i * 4 + most]) most = k;
    return hold[i * 4 + most];
  };
  return thin({
    many: net.attributes.position.count, index: net.index.array.subarray(0, Math.min(net.index.count, net.drawRange.count)), size: GEAR, own: (i) => `${bone(i)}`,
    place: (i, k) => place[i * 3 + k], normal: (i, k) => normal[i * 4 + k],
  });
}
