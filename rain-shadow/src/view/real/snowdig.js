// Grooves that are really there (p.20). Around the skier lies a square of 20 by 20 meters that is 1024 by 1024 heights
// fine, two centimeters apart. It lives on the graphics chip, and only the part that something touches is ever worked on.
//
// Snow is kept in two heaps for every spot: how high the firm snow is, measured from the untouched ground, and how much
// loose snow lies on top. A ski presses the firm snow down to its sole, deeper under the edge that carries you. What it
// takes away is never lost: some of it is squeezed together, the rest is thrown over the side the ski slides to, where it
// makes a bank and crumbs. Loose snow that is too steep runs down until it holds.
//
// The square wraps around. A spot of ground always has the same place in it, and what falls out behind you is wiped before
// it comes in again in front.

import * as THREE from 'three/webgpu';
import {
  Fn, If, Loop, abs, atomicAdd, atomicLoad, atomicStore, atomicSub, clamp, dot, float, floor, globalId, hash, instancedArray, int, ivec2, max, min,
  mix, select, sign, smoothstep, step, textureStore, uint, uniform, uniformArray, uvec2, vec2, vec4,
} from 'three/tsl';
import { TO_SUN } from './light.js';

export const SIZE = 1024; // heights along a side
export const WIDE = 20; // meters along a side. Four of them are ORIGIN in look.js
export const CELL = WIDE / SIZE;
const WRAP = SIZE - 1;
const UNIT = 100000; // loose snow is counted in hundredths of a millimeter, because only whole numbers can be added by many at once
export const MANY = 24; // things that can touch the snow at once
const EACH = 4; // vec4 for each of them
const GROUP = 8; // the chip works on blocks of 8 by 8
const JUMP = 32; // the square moves this many heights at a time
const MOST = 384; // and never more than this is worked on at once, along a side
const SHADE = 112; // heights behind a touched spot, seen from the sun, that it can throw its shadow on
const SPREAD = 0.34; // meters along the ski that what it throws aside is spread over
const CREEP = 0.035; // the part of any difference in height that loose snow evens out each time
const STEP = 0.0014; // meters
const REST = 24; // pictures that loose snow goes on sliding after the last touch

/** What the snow looks like there: slope along x and z, the tangent the sun has to clear, and the height. */
export const field = new THREE.StorageTexture(SIZE, SIZE);
field.type = THREE.HalfFloatType;
field.format = THREE.RGBAFormat;
field.wrapS = field.wrapT = THREE.RepeatWrapping;
field.minFilter = THREE.LinearMipmapLinearFilter;
field.magFilter = THREE.LinearFilter;
field.generateMipmaps = true;
field.anisotropy = 4;

const middle = uniform(new THREE.Vector2(1e7, 1e7)); // of the square, in the world
/** 1 where the square is, 0 outside of it, with a soft edge. */
export const inside = /*@__PURE__*/ Fn(([p]) => {
  const off = abs(p.sub(middle));
  return smoothstep(WIDE * 0.47, WIDE * 0.42, max(off.x, off.y));
});

const long = Math.hypot(TO_SUN.x, TO_SUN.z);
const SIDE = [TO_SUN.x / long, TO_SUN.z / long];

/** `renderer` has to be ready. */
export function makeDig(renderer) {
  const firm = instancedArray(SIZE * SIZE, 'float');
  const loose = instancedArray(SIZE * SIZE, 'int').toAtomic();
  /** Where a spot is kept. */
  const spot = (at) => uint(at.y.bitAnd(WRAP)).mul(SIZE).add(uint(at.x.bitAnd(WRAP)));
  const height = (at) => {
    const k = spot(at).toVar();
    return firm.element(k).add(float(atomicLoad(loose.element(k))).div(UNIT));
  };

  const corner = uniform(new THREE.Vector2(), 'ivec2'); // the first spot that is worked on
  const size = uniform(new THREE.Vector2(), 'ivec2');
  const shapes = uniformArray(Array.from({ length: MANY * EACH }, () => new THREE.Vector4()), 'vec4');
  const many = uniform(0, 'int');
  const dice = uniform(0, 'uint'); // so that no two pictures throw crumbs to the same places
  const holds = uniform(0.8); // the steepest slope loose snow keeps, as a tangent
  const stands = uniform(4); // and the steepest wall of firm snow
  const here = () => ivec2(globalId.xy).toVar();

  /** Slow chance, 0 to 1: about the same a finger further on, and something else after a hand. */
  const uneven = (at) => {
    const p = vec2(at).div(5.3).toVar();
    const i = ivec2(floor(p)).toVar();
    const f = p.sub(floor(p)).toVar();
    const k = f.mul(f).mul(f.mul(-2).add(3)).toVar();
    const [a, b, c, d] = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, z]) => hash(spot(i.add(ivec2(x, z)))));
    return mix(mix(a, b, k.x), mix(c, d, k.x), k.y);
  };

  const wipe = Fn(() => {
    const at = here();
    If(at.x.lessThan(size.x).and(at.y.lessThan(size.y)), () => {
      const k = spot(at.add(corner)).toVar();
      firm.element(k).assign(0);
      atomicStore(loose.element(k), int(0));
      textureStore(field, uvec2(at.add(corner).bitAnd(WRAP)), vec4(0, 0, 0, 0)).toWriteOnly();
    });
  })().computeKernel([GROUP, GROUP]);

  const press = Fn(() => {
    const at = here();
    const p = vec2(at).add(0.5).mul(CELL).toVar(); // meters from the corner
    const k = spot(at.add(corner)).toVar();
    const hard = firm.element(k).toVar();
    const first = atomicLoad(loose.element(k)).toVar();
    const light = float(first).div(UNIT).toVar();
    Loop({ start: int(0), end: many, type: 'int' }, ({ i }) => {
      const a = shapes.element(i.mul(EACH)).toVar(); // where its middle is, and which way it points
      const b = shapes.element(i.mul(EACH).add(1)).toVar(); // how far it has come since the last picture, half its length, half its width
      const c = shapes.element(i.mul(EACH).add(2)).toVar(); // how deep, how much it leans, where the snow goes, how far
      const d = shapes.element(i.mul(EACH).add(3)).toVar(); // how much of the snow goes there, how soft its ends are, how far it has turned
      const ahead = a.zw;
      const right = vec2(a.w.negate(), a.z).toVar();
      const rel = p.sub(a.xy).toVar();
      const u = dot(rel, ahead).toVar();
      const v = dot(rel, right).toVar();
      // It slid here along a straight line, and turned a little. From when to when was this spot under it?
      const du = dot(b.xy, ahead).toVar();
      const dv = dot(b.xy, right).add(u.mul(d.z)).toVar();
      du.assign(select(abs(du).lessThan(1e-4), 1e-4, du));
      dv.assign(select(abs(dv).lessThan(1e-4), 1e-4, dv));
      const wide = b.w.add(CELL * 0.35).toVar();
      const u0 = u.sub(b.z).div(du).toVar();
      const u1 = u.add(b.z).div(du).toVar();
      const v0 = v.sub(wide).div(dv).toVar();
      const v1 = v.add(wide).div(dv).toVar();
      const from = max(max(min(u0, u1), min(v0, v1)), 0).toVar();
      const to = min(min(max(u0, u1), max(v0, v1)), 1).toVar();
      If(from.lessThanEqual(to), () => {
        // It went as deep here as in the worst of those moments. The first, the last and the one between them tell.
        const lean = sign(c.y).toVar();
        const at_ = (t) => {
          const ends = smoothstep(b.z, b.z.sub(d.y), abs(u.sub(t.mul(du))));
          const aside = v.sub(t.mul(dv)).toVar();
          const rim = smoothstep(-0.6 * CELL, 1.5 * CELL, wide.sub(abs(aside))); // no harder than the grid can show
          return max(c.x.sub(abs(c.y).mul(wide.sub(lean.mul(aside)))), 0).mul(ends).mul(rim);
        };
        const middle_ = from.add(to).mul(0.5).toVar();
        const deep = max(at_(middle_), max(at_(from), at_(to))).toVar();
        const across = v.sub(middle_.mul(dv)).toVar();
        const sole = deep.negate().toVar();
        If(hard.add(light).greaterThan(sole).and(deep.greaterThan(0.0004)), () => {
          const before = hard.add(light).toVar();
          hard.assign(min(hard, sole));
          light.assign(clamp(sole.sub(hard), 0, light));
          const gone = before.sub(hard).sub(light).mul(d.x).toVar();
          // Over the side with it: most of it right beside the ski, a few crumbs further.
          const r1 = hash(k.add(dice)).toVar();
          const r2 = hash(k.mul(3).add(dice).add(17)).toVar();
          const way = select(r1.lessThan(c.z.mul(0.5).add(0.5)), float(1), float(-1)).toVar();
          const far = b.w.sub(way.mul(across)).add(CELL * 0.6).add(r2.mul(0.045)).add(r2.pow(7).mul(c.w)).toVar();
          // Spread along the way it goes too, or every picture would leave a tooth of its own.
          const r3 = hash(k.mul(7).add(dice.mul(3)).add(5)).toVar();
          const goal = p.add(right.mul(way).mul(far)).add(ahead.mul(r3.sub(0.5).mul(SPREAD))).toVar();
          const q = spot(ivec2(floor(goal.div(CELL))).add(corner));
          atomicAdd(loose.element(q), int(gone.mul(UNIT)));
        });
      });
    });
    firm.element(k).assign(hard);
    atomicAdd(loose.element(k), int(light.mul(UNIT)).sub(first));
  })().computeKernel([GROUP, GROUP]);

  /** Loose snow runs down to the lower ones of its four neighbors. Too steep a wall of firm snow breaks off and is loose. */
  const settle = Fn(() => {
    const at = here();
    const k = spot(at.add(corner)).toVar();
    const hard = firm.element(k).toVar();
    const have = float(atomicLoad(loose.element(k))).div(UNIT).toVar();
    const broken = float(0).toVar();
    const around = float(0).toVar();
    // No wall is equally strong everywhere: a hand further on it may already give way.
    const strong = stands.mul(uneven(at.add(corner)).mul(1.1).add(0.5)).toVar();
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = spot(at.add(corner).add(ivec2(x, z))).toVar();
      const below = firm.element(q).toVar();
      around.addAssign(below);
      const other = below.add(float(atomicLoad(loose.element(q))).div(UNIT)).toVar();
      // What is too steep slides. And what stands out by itself crumbles, or every spot would keep a little tower.
      const over = hard.add(have).sub(other).toVar();
      const much = min(max(over.sub(holds.mul(CELL)), 0).mul(0.2).add(over.mul(CREEP)), have.mul(0.24)).toVar();
      If(much.greaterThan(0.00003), () => {
        const n = int(much.mul(UNIT)).toVar();
        atomicAdd(loose.element(q), n);
        atomicSub(loose.element(k), n);
      });
      broken.assign(max(broken, hard.sub(other).sub(strong.mul(CELL)).mul(0.25)));
    }
    // Steps of a millimeter, which only come from the grid, wear off. In this light every one of them would throw a shadow.
    hard.addAssign(clamp(around.div(4).sub(hard), -STEP, STEP).mul(0.35));
    If(broken.greaterThan(0.0002), () => {
      hard.subAssign(broken);
      atomicAdd(loose.element(k), int(broken.mul(UNIT)));
    });
    firm.element(k).assign(hard);
  })().computeKernel([GROUP, GROUP]);

  /** From heights to what the eye needs: slopes, and how high the sun has to stand to get down there. */
  const paint = Fn(() => {
    const at = here().add(corner).toVar();
    const near = (x, z) => height(at.add(ivec2(x, z)));
    const h = near(0, 0).toVar();
    const [nw, n, ne, w, e, sw, s, se] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([x, z]) => near(x, z).toVar());
    const sx = ne.add(e.mul(2)).add(se).sub(nw).sub(w.mul(2)).sub(sw).div(8 * CELL);
    const sz = sw.add(s.mul(2)).add(se).sub(nw).sub(n.mul(2)).sub(ne).div(8 * CELL);
    const soft = h.mul(4).add(n.add(s).add(w).add(e).mul(2)).add(nw).add(ne).add(sw).add(se).div(16);
    const high = float(0).toVar();
    for (const d of [1.5, 3, 5, 8, 12, 17, 24, 34, 48, 68, 96]) {
      const q = at.add(ivec2(Math.round(SIDE[0] * d), Math.round(SIDE[1] * d)));
      high.assign(max(high, height(q).sub(h).div(d * CELL)));
    }
    textureStore(field, uvec2(at.bitAnd(WRAP)), vec4(sx, sz, high, soft)).toWriteOnly();
  })().computeKernel([GROUP, GROUP]);

  // ---------------------------------------------------------------------------------- on this side

  const groups = [1, 1, 1];
  const box = [0, 0, 0, 0]; // what is touched: first and last spot along x, then along z
  let ci = 1e9; // the spot in the middle
  let cj = 1e9;
  let used = 0;
  let awake = 0;

  function work(kernel, i, j, wide, tall) {
    corner.value.set(i, j);
    size.value.set(wide, tall);
    groups[0] = Math.ceil(wide / GROUP);
    groups[1] = Math.ceil(tall / GROUP);
    renderer.compute(kernel, groups);
  }

  const fresh = []; // what came in new with the last step, as [from x, to x, from z, to z] in meters
  const came = (n, i, j, wide, tall) => {
    const r = (fresh[n] ||= [0, 0, 0, 0]);
    r[0] = i * CELL;
    r[1] = (i + wide) * CELL;
    r[2] = j * CELL;
    r[3] = (j + tall) * CELL;
    work(wipe, i, j, wide, tall);
    return n + 1;
  };
  /**
   * The square comes along with the skier. What is new in it starts untouched. Answers how many pieces of `fresh` are new
   * ground now.
   */
  function follow(x, z) {
    const i = Math.round(x / CELL / JUMP) * JUMP;
    const j = Math.round(z / CELL / JUMP) * JUMP;
    const di = i - ci;
    const dj = j - cj;
    if (di === 0 && dj === 0) return 0;
    const half = SIZE / 2;
    let n = 0;
    if (Math.abs(di) >= SIZE || Math.abs(dj) >= SIZE) n = came(n, i - half, j - half, SIZE, SIZE);
    else {
      if (di !== 0) n = came(n, di > 0 ? ci + half : i - half, j - half, Math.abs(di), SIZE);
      if (dj !== 0) n = came(n, i - half, dj > 0 ? cj + half : j - half, SIZE, Math.abs(dj));
    }
    ci = i;
    cj = j;
    middle.value.set(i * CELL, j * CELL);
    return n;
  }

  function begin() {
    used = 0;
    box[0] = box[2] = Infinity;
    box[1] = box[3] = -Infinity;
  }

  /**
   * Something touches the snow. It is a box `half` long and `thin` wide to each side of (x, z) that points to (ax, az), and
   * it came from (x + bx, z + bz). Its sole goes `deep` under the untouched ground at the edge, and rises from there by
   * `lean` for every meter: more than 0 if the right edge is the deep one. `share` of the snow it takes away goes over the
   * side, `to` the right (1), the left (-1) or both (0), and a few crumbs of it as far as `far`. Its ends are soft over
   * `tips` meters. Since the last picture it has turned by `turned`, as a sine.
   */
  function touch(x, z, ax, az, bx, bz, half, thin, deep, lean, share, to, far, tips, turned = 0) {
    if (used === MANY || deep <= 0) return;
    const l = Math.hypot(ax, az) || 1;
    const o = used++ * EACH;
    const list = shapes.array;
    list[o].set(x, z, ax / l, az / l);
    list[o + 1].set(bx, bz, half, thin);
    list[o + 2].set(deep, lean, to, far);
    list[o + 3].set(share, tips, turned, 0);
    const r = Math.min(half, 1) + 0.24;
    box[0] = Math.min(box[0], x + Math.min(bx, 0) - r);
    box[1] = Math.max(box[1], x + Math.max(bx, 0) + r);
    box[2] = Math.min(box[2], z + Math.min(bz, 0) - r);
    box[3] = Math.max(box[3], z + Math.max(bz, 0) + r);
  }

  const last = { i: 0, j: 0, wide: 0, tall: 0 };
  /** Work on everything that `touch` was told since `begin`. `old` is true for lines that are only put back. */
  function end(old = false) {
    let spot_ = last;
    if (used === 0) {
      if (old || awake === 0) return;
      awake--;
    } else {
      if (old) spot_ = patch;
      else awake = REST;
      spot_.i = Math.floor(box[0] / CELL);
      spot_.j = Math.floor(box[2] / CELL);
      spot_.wide = Math.min(MOST, Math.ceil(box[1] / CELL) - spot_.i);
      spot_.tall = Math.min(MOST, Math.ceil(box[3] / CELL) - spot_.j);
      // The chip has few digits, so it hears everything in meters from the corner.
      const list = shapes.array;
      for (let n = 0; n < used; n++) {
        list[n * EACH].x -= spot_.i * CELL;
        list[n * EACH].y -= spot_.j * CELL;
      }
      many.value = used;
      dice.value = (dice.value + 7919) % 1000003;
      work(press, spot_.i, spot_.j, spot_.wide, spot_.tall);
    }
    // What is put back all at once has to slide as long in one go as it did back then, picture by picture.
    for (let n = old ? 16 : 2; n > 0; n--) work(settle, spot_.i, spot_.j, spot_.wide, spot_.tall);
    const far = Math.round(SHADE * 0.3);
    work(paint, spot_.i - 2, spot_.j - far, spot_.wide + SHADE, spot_.tall + far + 2);
  }
  const patch = { i: 0, j: 0, wide: 0, tall: 0 };
  /** Would something here still fit into the same piece of work? */
  const fits = (x, z) => used === 0 || (used < MANY && Math.max(box[1], x + 1.2) - Math.min(box[0], x - 1.2) < MOST * CELL && Math.max(box[3], z + 1.2) - Math.min(box[2], z - 1.2) < MOST * CELL);

  return {
    follow, begin, touch, end, fits, fresh,
    /** How steep loose snow stays, and how steep firm snow does, as tangents. */
    strength(a, b) {
      holds.value = a;
      stands.value = b;
    },
    clear() {
      ci = cj = 1e9;
      awake = 0;
    },
  };
}
