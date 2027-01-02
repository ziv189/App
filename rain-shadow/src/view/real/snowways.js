// Which way the groomer went. Its ribs lie along the run, so the snow has to know at every point how far down the run it
// is, how far from the middle, and how far from the edge. That is worked out once, every 2 meters, and only in those squares
// of the map that have a run in them. The whole mountain fits into one small picture that way.
//
// Where two runs meet nobody can say which way the ribs should go. There they end, in a strip of skied snow.

import * as THREE from 'three/webgpu';
import { Fn, If, abs, dot, exp, float, floor, int, ivec2, max, min, mix, round, sin, smoothstep, struct, texture, textureLoad, vec2, vec4 } from 'three/tsl';
import * as Pour from '../../sim/pour.js';
import { nearest, stretch } from '../../sim/land/frames.js';
import { groomed, shaping } from '../../sim/land/mountain.js';
import { TO_SUN } from './light.js';

const CELL = 2; // meters between two points of the picture
const SIZE = 32; // points along a square, and one more on each side belongs to the next square
const SIDE = SIZE + 1;
const ROW = 24; // squares beside each other in the picture
const [X0, Z0, WIDE, HIGH] = [-2688, -3776, 112, 80]; // squares of 64 m, from this corner of the mountain on
const OUT = 7; // meters past the edge of a run that are still worked out
export const AGAIN = 80; // every pattern on the snow starts anew after so many meters (look.js)
const NONE = 60; // as far from any edge: here somebody else draws the edge (snow_run.webp)

const empty = () => {
  const t = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.needsUpdate = true;
  return t;
};
const squares = texture(empty()); // the number of each square, 0 for those without a run
const points = texture(empty()); // along the run and across it, meters to the edge, and 1 or, where two runs meet, 0
const size = new THREE.Vector2(WIDE, HIGH);

/** Every groomed run: a box, and `at(x, z, out)`, which gives s, t and how many meters it is inside. */
function runs() {
  const list = [];
  const away = (fx, fz) => (fx * TO_SUN.x + fz * TO_SUN.z > 0 ? -1 : 1); // all patterns were made for a sun that stands at their beginning
  for (const { way, x0, x1, z0, z1 } of shaping) {
    if (!way) continue;
    const { half } = way;
    const box = { x0, x1, z0, z1 };
    if (way.frame) {
      const { frame: f, long } = way;
      const turn = away(f.fx, f.fz);
      list.push({ ...box, turn, at: () => (x, z, out) => {
        out.s = f.s(x, z);
        out.t = f.t(x, z);
        out.in = half - Math.abs(out.t) - Math.max(0, -out.s, out.s - long) * 2;
      } });
    } else {
      const c = way.curve;
      const last = c.count - 1;
      const turn = away(c.x[last] - c.x[0], c.z[last] - c.z[0]);
      const o = {};
      list.push({ ...box, turn, at: (square) => {
        const part = stretch(c, square, half + OUT);
        return part && ((x, z, out) => {
          nearest(c, x, z, part[0], part[1], o);
          out.s = o.s;
          out.t = o.t;
          out.in = half - Math.abs(o.t) - Math.max(0, -o.s, o.s - c.length) * 2;
        });
      } });
    }
  }
  // Pour's run is older than all of them (sim/pour.js). It has its own picture of a whole day, with its edges in it.
  const long = Pour.RUN_END;
  list.push({ x0: -long, x1: 0, z0: -32, z1: 32, turn: -1, own: true, at: () => (x, z, out) => {
    out.s = -x;
    out.t = -z - Pour.center(-x);
    out.in = Math.min(Pour.GROOMED_HALF - Math.abs(out.t), -x, long + x);
  } });
  return list;
}

const half = THREE.DataUtils.toHalfFloat;
const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

/** Make the picture. Once, behind the opening photo. */
export async function drawWays() {
  const all = runs();
  const numbers = new Uint16Array(WIDE * HIGH);
  const tiles = [];
  const o = { s: 0, t: 0, in: 0 };
  const best = new Float32Array(SIDE * SIDE);
  const second = new Float32Array(SIDE * SIDE);
  const who = new Int16Array(SIDE * SIDE);
  const across = new Float32Array(SIDE * SIDE * 2);
  let until = performance.now() + 30;
  for (let j = 0; j < HIGH; j++) {
    for (let i = 0; i < WIDE; i++) {
      if (performance.now() > until) {
        await new Promise((done) => setTimeout(done)); // the page still has to listen
        until = performance.now() + 30;
      }
      const x0 = X0 + i * SIZE * CELL;
      const z0 = Z0 + j * SIZE * CELL;
      const box = { x0, z0, x1: x0 + SIZE * CELL, z1: z0 + SIZE * CELL };
      best.fill(-1e3);
      second.fill(-1e3);
      who.fill(-1);
      across.fill(0);
      let any = false;
      for (let n = 0; n < all.length; n++) {
        const run = all[n];
        if (run.x1 < box.x0 || run.x0 > box.x1 || run.z1 < box.z0 || run.z0 > box.z1) continue;
        const at = run.at(box);
        if (!at) continue;
        for (let b = 0, k = 0; b < SIDE; b++) {
          for (let a = 0; a < SIDE; a++, k++) {
            at(x0 + a * CELL, z0 + b * CELL, o);
            if (o.in < -OUT) continue;
            any = true;
            if (o.in > best[k]) {
              second[k] = best[k];
              best[k] = o.in;
              who[k] = n;
              across[k * 2] = o.s * run.turn;
              across[k * 2 + 1] = o.t * run.turn;
            } else second[k] = Math.max(second[k], o.in);
          }
        }
      }
      if (!any) continue;
      const tile = new Uint16Array(SIDE * SIDE * 4);
      for (let b = 0, k = 0; b < SIDE; b++) {
        for (let a = 0; a < SIDE; a++, k++) {
          // Between two points that belong to different runs there is nothing to go by.
          let torn = false;
          for (const [p, q] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
            const [u, v] = [a + p, b + q];
            if (u < 0 || v < 0 || u >= SIDE || v >= SIDE) continue;
            const other = who[v * SIDE + u];
            if (who[k] >= 0 && other >= 0 && other !== who[k] && best[k] > -4) torn = true;
          }
          const edge = who[k] < 0 ? -OUT : all[who[k]].own ? (best[k] > -2 ? NONE : -OUT) : Math.max(-OUT, Math.min(16, groomed(x0 + a * CELL, z0 + b * CELL)));
          const s = across[k * 2];
          tile.set([half(s - Math.round(s / AGAIN) * AGAIN), half(across[k * 2 + 1]), half(edge), half(torn ? 0 : smooth((best[k] - second[k]) / 5))], k * 4);
        }
      }
      tiles.push(tile);
      numbers[j * WIDE + i] = half(tiles.length);
    }
  }
  const wide = ROW * SIDE;
  const high = Math.ceil(tiles.length / ROW) * SIDE;
  const data = new Uint16Array(wide * high * 4);
  tiles.forEach((tile, n) => {
    const at = (Math.floor(n / ROW) * SIDE * wide + (n % ROW) * SIDE) * 4;
    for (let b = 0; b < SIDE; b++) data.set(tile.subarray(b * SIDE * 4, (b + 1) * SIDE * 4), at + b * wide * 4);
  });
  const put = (node, list, w, h, format) => {
    const t = new THREE.DataTexture(list, w, h, format, THREE.HalfFloatType);
    t.needsUpdate = true;
    node.value = t;
  };
  put(squares, numbers, WIDE, HIGH, THREE.RedFormat);
  put(points, data, wide, high, THREE.RGBAFormat);
  return tiles.length;
}

/** What the picture says about a place. `along` and `across` are in meters, and they know which way they go in the world. */
const Way = struct({ at: 'vec2', along: 'vec2', across: 'vec2', edge: 'float', inward: 'vec2', on: 'float' });

/** `p`: a place in the world, x and z. */
export const way = /*@__PURE__*/ Fn(([p]) => {
  const q = p.sub(vec2(X0, Z0)).div(CELL).toVar();
  const i = floor(q).toVar();
  const f = q.sub(i).toVar();
  const square = floor(i.div(SIZE)).toVar();
  const at = p.toVar();
  const along = vec2(1, 0).toVar();
  const across = vec2(0, 1).toVar();
  const edge = float(-OUT).toVar();
  const inward = vec2(0).toVar();
  const on = float(0).toVar();
  const inside = min(min(square.x, square.y), min(float(size.x - 1).sub(square.x), float(size.y - 1).sub(square.y)));
  If(inside.greaterThanEqual(0), () => {
    const n = int(round(textureLoad(squares, ivec2(square)).x)).toVar();
    If(n.greaterThan(0), () => {
      const own = ivec2(n.sub(1).mod(ROW).mul(SIDE), n.sub(1).div(ROW).mul(SIDE)).add(ivec2(i.sub(square.mul(SIZE)))).toVar();
      const a = textureLoad(points, own).toVar();
      const next = (x, z) => {
        const v = textureLoad(points, own.add(ivec2(x, z))).toVar();
        v.x.subAssign(round(v.x.sub(a.x).div(AGAIN)).mul(AGAIN)); // the run goes on where the pattern starts anew
        return v;
      };
      const [b, c, d] = [next(1, 0), next(0, 1), next(1, 1)];
      const all = mix(mix(a, b, f.x), mix(c, d, f.x), f.y).toVar();
      on.assign(smoothstep(-4.6, -3.4, all.z));
      If(on.greaterThan(0), () => {
        const east = mix(b.sub(a), d.sub(c), f.y).div(CELL).toVar();
        const south = mix(c.sub(a), d.sub(b), f.x).div(CELL).toVar();
        at.assign(all.xy);
        along.assign(vec2(east.x, south.x));
        across.assign(vec2(east.y, south.y));
        inward.assign(vec2(east.z, south.z));
        edge.assign(all.z);
        on.assign(all.w.mul(on));
      });
    });
  });
  return Way(at, along, across, edge, inward, on);
});

const level = Math.hypot(TO_SUN.x, TO_SUN.z);
const SIDE_OF_SUN = vec2(TO_SUN.x / level, TO_SUN.z / level);
const around = (n) => (2 * Math.PI * n) / AGAIN;

/**
 * A long low ridge of loose snow. `off`: meters to it, `to` which way that gets more, `tall` and `thin` its height and half
 * its width. Answers like a layer of snow.js: slopes, and the tangent the sun has to clear behind it.
 */
const ridge = (off, to, tall, thin) => {
  const h = tall.mul(exp(off.div(thin).pow(2).negate())).toVar();
  const slope = to.mul(h.mul(off).mul(-2).div(thin.mul(thin)));
  const r = off.negate().div(dot(to, SIDE_OF_SUN)).toVar(); // so far toward the sun lies the top of it
  const sun = max(tall.mul(0.9).sub(h), 0).div(max(r, thin)).mul(smoothstep(0, 0.1, r));
  return vec4(slope, sun, h);
};

/**
 * What the groomer leaves: a small ridge wherever two of its ways meet, every 5 m, and along both edges the windrow that
 * ran off its blade, now thin, now full. `wide` is how many meters one pixel is. The last number is how high it is.
 */
export const ridges = /*@__PURE__*/ Fn(([w, wide]) => {
  const made = vec4(0).toVar();
  const edge = w.get('edge').toVar();
  const on = w.get('on').toVar();
  If(on.greaterThan(0.01).and(edge.lessThan(30)), () => {
    const at = w.get('at').toVar();
    If(abs(edge).lessThan(4).and(wide.lessThan(1.2)).and(dot(w.get('inward'), w.get('inward')).lessThan(3)), () => {
      const side = smoothstep(-0.5, 0.5, at.y).mul(2).sub(1).toVar();
      const full = sin(at.x.mul(around(11)).add(side)).add(sin(at.x.mul(around(5)).add(side.mul(2))).mul(0.8)).add(0.35).clamp(0, 1.3);
      const wander = sin(at.x.mul(around(9)).add(side)).mul(0.12);
      const off = edge.add(0.45).add(wander).toVar();
      const thin = mix(float(0.42), 0.2, smoothstep(-0.05, 0.05, off)).max(wide.mul(0.8));
      made.assign(ridge(off, w.get('inward'), full.mul(0.062).add(0.05), thin).mul(smoothstep(1.2, 0.3, wide)));
    });
    If(edge.greaterThan(0.8).and(wide.lessThan(0.16)), () => {
      const k = at.y.div(5).add(0.5).toVar();
      const off = k.sub(round(k)).mul(5).add(sin(at.x.mul(around(3)).add(floor(k).mul(2))).mul(0.13)).toVar();
      const tall = sin(at.x.mul(around(17)).add(floor(k))).mul(0.007).add(0.02);
      made.addAssign(ridge(off, w.get('across'), tall, float(0.075).max(wide.mul(0.7))).mul(smoothstep(0.16, 0.05, wide)).mul(smoothstep(0.8, 2, edge)));
    });
    made.mulAssign(on);
  });
  return made;
});
