// All trees of the mountain as one long list of numbers, and which of them are worth drawing right now, and how.
// Nothing in here draws, so it can be checked without a graphics chip (test/forest.test.js).
//
// The trees come square by square from world.js, 64 m each. The squares are strung on a line that never jumps (a
// Hilbert curve), so neighbors in the list are neighbors in the forest. What the camera sees from further off is then a few
// long stretches of the list, and every stretch is a single call to the graphics chip. The few trees close to the camera are
// models, and those are picked one by one.

import { gx, gz, mapX, mapZ } from '../sim/land/map.js';
import { ridgeLine } from '../sim/land/mountain.js';
import { height, trees as treesOf, WOODS } from '../sim/world.js';

const SIDE = 128; // squares along the curve, a power of two
const I0 = Math.floor(gx(-130) / WOODS);
const J0 = Math.floor(gz(-130) / WOODS);
const COLS = Math.ceil(6400 / WOODS);
const ROWS = Math.ceil(4300 / WOODS);
const GO = 64; // squares between two looks at the clock

/** How far a tree of each kind is from the camera: a model up to here, then a picture, then a simple shape. */
export const NEAR = 45;
export const MIDDLE = 620;
/** And up to here it is the finest model. */
export const FINE = 20;
/** Every tree turns into a simple shape a little earlier or later than the next one, or a whole square would change at once. */
export const SWAY = 0.1;
/** Over so many meters one kind dissolves into the next. */
export const BLEND = { fine: 4, near: 7, middle: 40, sharp: 2.5 };

export const MIDDLE_KIND = 2;
export const FAR_KIND = 3;

/** The models: five different trees, in the order of art/spruce.py. */
export const SORTS = 5;
/** Which copy of a model: what throws shadows, the light one, the fine one. */
export const SHADOWS = 0;
export const LIGHT = 1;
export const FINEST = 2;
const LEVELS = 3;
/** And one more: a very light tree for soft shadows, the same for all sorts. */
export const SOFT = LEVELS * SORTS;
const DRAWS = SOFT + 1;
/** How many of each there should be at most in a picture, and how many there can be for a moment. */
export const MANY = { [SHADOWS]: 8, [LIGHT]: 42, [FINEST]: 8 };
const ROOM = { [SHADOWS]: 8, [LIGHT]: 68, [FINEST]: 13, [SOFT]: 140 };
export const SLOTS = ROOM[SHADOWS] + ROOM[LIGHT] + ROOM[FINEST] + ROOM[SOFT];
const MOST = 640; // trees around the camera that are looked at

/** The level way to the sun, and how much it climbs on a meter of that (real/light.js). */
const SUN_X = -0.96129;
const SUN_Z = 0.27566;
const CLIMB = 0.03322;
// Which trees throw a shadow while you play: those within 25 m of a place that the shadow map around the skier shows
// (real/shadows.js). All others were baked into the ground.
const BEHIND = 46; // meters away from the sun
const BEFORE = 62; // toward it
const ASIDE = 26;
/** Meters from the skier, up to where a shadow shows its needles, and over how many of them it turns into a soft one. */
export const SHARP = 9;
const DEADS = 2; // places among the sharp ones that are kept for dead trees
export const DEAD = 4; // the sort without needles: nothing soft looks like it
const CROWN = 0.125; // of a tree's height: half of its crown, where it is widest

const _at = { i: 0, j: 0 };

/** The square this far along the curve. */
function along(d) {
  let x = 0;
  let y = 0;
  for (let s = 1, t = d; s < SIDE; s *= 2, t >>= 2) {
    const a = 1 & (t >> 1);
    const b = 1 & (t ^ a);
    if (b === 0) {
      if (a === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      const swap = x;
      x = y;
      y = swap;
    }
    x += s * a;
    y += s * b;
  }
  _at.i = x;
  _at.j = y;
}

/** A number from 0 to 1 for a place, the same here and in Blender (`dice` in art/spruce.py). */
export function diceAt(x, z, k) {
  let t = (Math.imul(Math.floor(x * 2) & 0xffff, 374761393) + Math.imul(Math.floor(z * 2) & 0xffff, 668265263) + Math.imul(k, 1274126177)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), 2246822519);
  t = Math.imul(t ^ (t >>> 13), 3266489917);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

/** Which of the five stands here. Small ones carry more snow, tall ones are old, and now and then there is a dead one. */
export function sortOf(x, z, tall) {
  let d = diceAt(x, z, 1);
  if (d < 0.035) return 4;
  d = (d - 0.035) / 0.965;
  const s = Math.min(1, Math.max(0, (tall - 7) / 9));
  if (d < 0.34 + 0.06 * s) return 0;
  d -= 0.34 + 0.06 * s;
  if (d < 0.08 + 0.4 * s) return 1;
  d -= 0.08 + 0.4 * s;
  return d < 0.42 - 0.36 * s ? 2 : 3;
}

/**
 * Everything about a tree that the graphics chip wants in one number: its sort, whether it is seen in a mirror, how much of its
 * snow it has, and how much of the sky its neighbors take from its foot.
 */
const habit = (sort, mirror) => sort | (mirror ? 8 : 0) | (255 << 8);
export const withSnow = (old, snow) => ((old & ~0xff00) | (Math.round(snow * 255) << 8)) >>> 0;

/** `plant` answers the trees of a square, as world.js does. */
export function makeWoods(plant = treesOf) {
  let d = 0; // squares done, along the curve
  let lists = [];
  let squares = 0;
  let middle = null; // x, y, z and radius of a ball around every square
  let first = null; // where its trees begin in `trees`
  let want = null; // which kinds of it to draw now, a bit for each
  let where = null; // the number of the square at this place, or -1
  let crest = 0; // the lowest place on the ridge, seen from the sand it hides the whole forest
  let shading = null; // while it is worked out which tree stands in whose shade
  let lit = 0; // trees done with that

  const around = { n: 0, tree: new Uint32Array(MOST), away: new Float32Array(MOST) };
  const last = { x: 1e9, y: 0, z: 0 };
  const counts = new Uint16Array(DRAWS);
  const close = { n: 0, tree: new Uint32Array(ROOM[SHADOWS]), away: new Float32Array(ROOM[SHADOWS] + 1) }; // what throws a shadow with needles,
  const wide = { n: 0, tree: new Uint32Array(ROOM[SOFT]), away: new Float32Array(ROOM[SOFT]) }; // and a soft one

  const woods = {
    ready: false,
    count: 0,
    /** x, y, z and height of every tree. */
    trees: null,
    /** How many squares there are, and where the trees of each begin in that list. */
    squares: 0,
    first: null,
    /** Two numbers for every tree: how high up it stands in the shade of others, at four places across it, and `habit`. */
    habits: null,

    /** From here on trees are the light model, and from there on pictures. Less than FINE and NEAR where they stand close. */
    fine: FINE,
    near: NEAR,
    most: { near: NEAR, fine: FINE }, // and never further than this. Less of it saves time
    /** Shadows up to here show their needles. Less than SHARP where many trees stand around the skier. */
    sharp: SHARP,
    /** For each model in use: the number of its tree, and three that treelife.js writes. */
    slots: new Float32Array(SLOTS * 4),
    /** For each level and sort, and for SOFT: the first slot, and how many. */
    from: new Uint16Array(DRAWS),
    many: new Uint16Array(DRAWS),
    used: 0,

    /** Plant for about this many milliseconds. True when every tree stands. */
    plant(ms) {
      const until = performance.now() + ms;
      while (d < SIDE * SIDE && (d % GO || performance.now() < until)) {
        along(d++);
        if (_at.i >= COLS || _at.j >= ROWS) continue;
        const list = plant(I0 + _at.i, J0 + _at.j);
        if (list.length) lists.push([I0 + _at.i, J0 + _at.j, list]);
      }
      if (d < SIDE * SIDE) return false;
      if (!woods.trees) gather();
      while (lit < woods.count && performance.now() < until) for (let n = 0; n < 200 && lit < woods.count; n++) shade(lit++);
      if (lit === woods.count) {
        shading = null;
        woods.ready = true;
      }
      return woods.ready;
    },

    /** Work out which squares the camera sees. `planes` are the four sides of its picture. */
    look(eye, planes) {
      // Below the crest on the sand side, all of this is behind the mountain.
      const hidden = eye.y < crest && mapX(eye.x) > ridgeLine(mapZ(eye.z)) + 20;
      for (let n = 0; n < squares; n++) {
        want[n] = 0;
        if (hidden) continue;
        const o = n * 4;
        const r = middle[o + 3];
        const dx = middle[o] - eye.x;
        const dy = middle[o + 1] - eye.y;
        const dz = middle[o + 2] - eye.z;
        const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
        let seen = true;
        for (let k = 0; k < 4 && seen; k++) {
          const q = planes[k];
          seen = q.normal.x * middle[o] + q.normal.y * middle[o + 1] + q.normal.z * middle[o + 2] + q.constant > -r;
        }
        if (!seen) continue;
        let bits = 0;
        if (far - r < MIDDLE * (1 + SWAY) + BLEND.middle) bits |= 1 << MIDDLE_KIND;
        if (far + r > MIDDLE * (1 - SWAY) - BLEND.middle) bits |= 1 << FAR_KIND;
        want[n] = bits;
      }
    },

    /**
     * Write the stretches of trees of this kind into `out`, first and last, and return how many there are, `most` at most.
     * If that is not enough, stretches with a small gap between them become one: what is in the gap is drawn for nothing.
     */
    stretches(kind, most, out) {
      const bit = 1 << kind;
      for (let gap = 0; ; gap = gap * 2 + 60) {
        let n = 0;
        let to = -1;
        for (let k = 0; k < squares && n <= most; k++) {
          if (!(want[k] & bit)) continue;
          if (to >= 0 && first[k] - to <= gap) out[n * 2 - 1] = first[k + 1];
          else if (n < most) {
            out[n * 2] = first[k];
            out[n * 2 + 1] = first[k + 1];
            n++;
          } else n = most + 1;
          to = first[k + 1];
        }
        if (n <= most) return n;
      }
    },

    /**
     * Pick the trees that are models now, and share them out among `slots`. `p` is the skier, whose trees throw shadows, or
     * null. Where the forest is thick the models end earlier, so there are never too many of them. That border moves slowly,
     * unless the camera has jumped.
     */
    models(eye, planes, p) {
      gatherAround(eye, planes, NEAR + BLEND.near);
      const { n, tree, away } = around;
      const jumped = Math.abs(eye.x - last.x) + Math.abs(eye.y - last.y) + Math.abs(eye.z - last.z) > 6;
      last.x = eye.x;
      last.y = eye.y;
      last.z = eye.z;
      const room = (k, blend, most) => Math.min(most, k < n ? away[k] - blend / 2 - 0.1 : most);
      const near = Math.max(8, room(MANY[LIGHT] + MANY[FINEST], BLEND.near, woods.most.near));
      const fine = Math.min(near - 3, room(MANY[FINEST], BLEND.fine, woods.most.fine));
      woods.near = Math.min(jumped ? near : toward(woods.near, near, 0.25), Math.max(4, room(ROOM[LIGHT] + 2, BLEND.near, NEAR)));
      woods.fine = Math.min(jumped ? fine : toward(woods.fine, fine, 0.2), woods.near - 2, room(ROOM[FINEST], BLEND.fine, FINE));

      counts.fill(0);
      const nearest = woods.fine + BLEND.fine / 2;
      const second = woods.fine - BLEND.fine / 2;
      const third = woods.near + BLEND.near / 2;
      for (let k = 0; k < n; k++) {
        const sort = woods.habits[tree[k] * 2 + 1] & 7;
        if (away[k] < nearest) counts[FINEST * SORTS + sort]++;
        if (away[k] > second && away[k] < third) counts[LIGHT * SORTS + sort]++;
      }
      throwers(p);
      for (let k = 0; k < close.n; k++) counts[SHADOWS * SORTS + (woods.habits[close.tree[k] * 2 + 1] & 7)]++;
      counts[SOFT] = wide.n;

      let slot = 0;
      for (let k = 0; k < counts.length; k++) {
        woods.from[k] = slot;
        woods.many[k] = 0;
        slot += counts[k];
      }
      woods.used = Math.min(slot, SLOTS);
      for (let k = 0; k < n; k++) {
        const sort = woods.habits[tree[k] * 2 + 1] & 7;
        if (away[k] < nearest) put(FINEST * SORTS + sort, tree[k]);
        if (away[k] > second && away[k] < third) put(LIGHT * SORTS + sort, tree[k]);
      }
      for (let k = 0; k < close.n; k++) put(SHADOWS * SORTS + (woods.habits[close.tree[k] * 2 + 1] & 7), close.tree[k]);
      for (let k = 0; k < wide.n; k++) put(SOFT, wide.tree[k]);
    },

    /** Call `each` with the number of every square that is closer to this place than `reach`. */
    squaresNear(x, z, reach, each) {
      const i1 = Math.min(COLS - 1, Math.floor((x + reach) / WOODS) - I0);
      const j1 = Math.min(ROWS - 1, Math.floor((z + reach) / WOODS) - J0);
      for (let i = Math.max(0, Math.floor((x - reach) / WOODS) - I0); i <= i1; i++) {
        for (let j = Math.max(0, Math.floor((z - reach) / WOODS) - J0); j <= j1; j++) if (where[i * ROWS + j] >= 0) each(where[i * ROWS + j]);
      }
    },

    /** Call `each` with every tree whose trunk is closer than `reach`, and how close it is: 1 touches, 0 is out of reach. */
    passing({ x, y, z }, reach, each) {
      const i1 = Math.min(COLS - 1, Math.floor((x + reach) / WOODS) - I0);
      const j1 = Math.min(ROWS - 1, Math.floor((z + reach) / WOODS) - J0);
      for (let i = Math.max(0, Math.floor((x - reach) / WOODS) - I0); i <= i1; i++) {
        for (let j = Math.max(0, Math.floor((z - reach) / WOODS) - J0); j <= j1; j++) {
          const q = where[i * ROWS + j];
          if (q < 0) continue;
          for (let t = first[q]; t < first[q + 1]; t++) {
            const dx = woods.trees[t * 4] - x;
            const dz = woods.trees[t * 4 + 2] - z;
            const far = Math.sqrt(dx * dx + dz * dz);
            if (far < reach && y < woods.trees[t * 4 + 1] + woods.trees[t * 4 + 3]) each(t, 1 - far / reach);
          }
        }
      }
    },

    /** The number of the tree that stands closest to this place, within two meters, or -1. */
    at(x, z) {
      const i = Math.floor(x / WOODS) - I0;
      const j = Math.floor(z / WOODS) - J0;
      let best = 4;
      let found = -1;
      const k = i < 0 || j < 0 || i >= COLS || j >= ROWS ? -1 : where[i * ROWS + j];
      if (k < 0) return -1;
      for (let t = first[k]; t < first[k + 1]; t++) {
        const a = (woods.trees[t * 4] - x) ** 2 + (woods.trees[t * 4 + 2] - z) ** 2;
        if (a < best) {
          best = a;
          found = t;
        }
      }
      return found;
    },
  };

  function put(draw, tree) {
    const slot = woods.from[draw] + woods.many[draw];
    if (slot >= SLOTS) return;
    woods.slots[slot * 4] = tree;
    woods.slots[slot * 4 + 1] = woods.slots[slot * 4 + 2] = woods.slots[slot * 4 + 3] = 0;
    woods.many[draw]++;
  }

  /** All trees within `reach` that can be in the picture, the closest first. */
  function gatherAround(eye, planes, reach) {
    const { tree, away } = around;
    const t = woods.trees;
    let n = 0;
    const i1 = Math.floor((eye.x + reach) / WOODS) - I0;
    const j1 = Math.floor((eye.z + reach) / WOODS) - J0;
    for (let i = Math.max(0, Math.floor((eye.x - reach) / WOODS) - I0); i <= Math.min(i1, COLS - 1); i++) {
      for (let j = Math.max(0, Math.floor((eye.z - reach) / WOODS) - J0); j <= Math.min(j1, ROWS - 1); j++) {
        const q = where[i * ROWS + j];
        if (q < 0) continue;
        for (let k = first[q]; k < first[q + 1]; k++) {
          const dx = t[k * 4] - eye.x;
          const dz = t[k * 4 + 2] - eye.z;
          const low = t[k * 4 + 1];
          const dy = Math.max(0, low - eye.y, eye.y - low - t[k * 4 + 3]);
          const a = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (a >= reach) continue;
          const half = t[k * 4 + 3] / 2;
          let seen = true;
          for (let s = 0; s < 4 && seen; s++) {
            const { normal, constant } = planes[s];
            // A tree is a tall post: the ball around it would reach far to both sides.
            const tall = Math.abs(normal.y) * half + Math.sqrt(1 - normal.y * normal.y) * (half * 0.34 + 0.5);
            seen = normal.x * t[k * 4] + normal.y * (t[k * 4 + 1] + half) + normal.z * t[k * 4 + 2] + constant > -tall;
          }
          if (!seen) continue;
          // Sort it in. Few are ever moved, because neighbors come after each other.
          let at = n < MOST ? n++ : MOST - 1;
          if (at === MOST - 1 && away[at] < a && n === MOST) continue;
          for (; at > 0 && away[at - 1] > a; at--) {
            away[at] = away[at - 1];
            tree[at] = tree[at - 1];
          }
          away[at] = a;
          tree[at] = k;
        }
      }
    }
    around.n = n;
  }

  /**
   * The trees whose shadow falls on the snow around the skier. Nobody there, no shadows. The closest ones show their needles,
   * and on the last meters up to `sharp` a tree is in both lists: one shadow dissolves into the other (real/treelook.js).
   */
  function throwers(p) {
    close.n = wide.n = 0;
    if (p === null) return;
    const t = woods.trees;
    const { tree, away } = close;
    const most = ROOM[SHADOWS] - DEADS;
    const reach = BEFORE;
    let n = 0; // living trees among the close ones
    let dead = 0;
    let next = SHARP; // how far away the first one is that finds no place
    const i1 = Math.min(COLS - 1, Math.floor((p.x + reach) / WOODS) - I0);
    const j1 = Math.min(ROWS - 1, Math.floor((p.z + reach) / WOODS) - J0);
    for (let i = Math.max(0, Math.floor((p.x - reach) / WOODS) - I0); i <= i1; i++) {
      for (let j = Math.max(0, Math.floor((p.z - reach) / WOODS) - J0); j <= j1; j++) {
        const q = where[i * ROWS + j];
        if (q < 0) continue;
        for (let k = first[q]; k < first[q + 1]; k++) {
          const dx = t[k * 4] - p.x;
          const dz = t[k * 4 + 2] - p.z;
          const on = dx * SUN_X + dz * SUN_Z;
          if (on < -BEHIND || on > BEFORE || Math.abs(dx * SUN_Z - dz * SUN_X) > ASIDE) continue;
          if ((woods.habits[k * 2 + 1] & 7) === DEAD) {
            if (dead < DEADS) tree[most + dead++] = k;
            continue;
          }
          const far = Math.hypot(dx, dz);
          if (wide.n < ROOM[SOFT]) {
            wide.away[wide.n] = far;
            wide.tree[wide.n++] = k;
          }
          if (far >= next) continue;
          // Sort it in. The last one may have to go.
          if (n === most) next = Math.max(far, away[n - 1]);
          let at = n < most ? n++ : far < away[n - 1] ? n - 1 : -1;
          if (at < 0) continue;
          for (; at > 0 && away[at - 1] > far; at--) {
            away[at] = away[at - 1];
            tree[at] = tree[at - 1];
          }
          away[at] = far;
          tree[at] = k;
        }
      }
    }
    woods.sharp = next;
    while (n > 0 && away[n - 1] >= next) n--;
    let all = 0;
    for (let k = 0; k < wide.n; k++) if (wide.away[k] > next - BLEND.sharp) wide.tree[all++] = wide.tree[k];
    wide.n = all;
    for (let k = 0; k < dead; k++) tree[n + k] = tree[most + k];
    close.n = n + dead;
  }

  /** All squares are planted: put the trees into one list, and note where each square begins. */
  function gather() {
    squares = lists.length;
    let count = 0;
    for (const [, , list] of lists) count += list.length / 5;
    woods.count = count;
    woods.trees = new Float32Array(Math.max(1, count) * 4);
    woods.habits = new Uint32Array(Math.max(1, count) * 2);
    middle = new Float32Array(squares * 4);
    first = new Uint32Array(squares + 1);
    want = new Uint8Array(squares);
    where = new Int32Array(COLS * ROWS).fill(-1);
    shading = { head: new Int32Array(COLS * ROWS * 64).fill(-1), next: new Int32Array(count) };
    let n = 0;
    lists.forEach(([i, j, list], k) => {
      first[k] = n;
      where[(i - I0) * ROWS + j - J0] = k;
      let low = Infinity;
      let high = -Infinity;
      for (let a = 0; a < list.length; a += 5, n++) {
        const [x, y, z, tall] = [list[a], list[a + 1], list[a + 2], list[a + 3]];
        woods.trees.set([x, y, z, tall], n * 4);
        woods.habits[n * 2 + 1] = habit(sortOf(x, z, tall), diceAt(x, z, 2) < 0.5);
        const c = cell(x, z);
        shading.next[n] = shading.head[c];
        shading.head[c] = n;
        low = Math.min(low, y);
        high = Math.max(high, y + tall);
      }
      const r = Math.hypot(WOODS / 2 + 3, WOODS / 2 + 3, (high - low) / 2);
      middle.set([(i + 0.5) * WOODS, (low + high) / 2, (j + 0.5) * WOODS, r], k * 4);
    });
    first[squares] = n;
    woods.squares = squares;
    woods.first = first;
    lists = null;
    crest = Infinity;
    for (let Z = -100; Z <= 4100; Z += 20) crest = Math.min(crest, height(gx(ridgeLine(Z)), gz(Z)) - 5);
  }

  /** The trees are also sorted into fields of 8 m, for as long as their shade is worked out. */
  function cell(x, z) {
    const i = Math.floor(x / 8) - I0 * 8;
    const j = Math.floor(z / 8) - J0 * 8;
    return i < 0 || j < 0 || i >= COLS * 8 || j >= ROWS * 8 ? -1 : i * ROWS * 8 + j;
  }

  /**
   * The sun stands so low that most trees of a forest are in the shade of others, up to some height. For four places across
   * this tree, seen from the sun, note how high that is.
   */
  function shade(n) {
    const t = woods.trees;
    const [x, y, z, tall] = [t[n * 4], t[n * 4 + 1], t[n * 4 + 2], t[n * 4 + 3]];
    _line.fill(0);
    for (let on = 2; on < 130; on += 7) {
      for (let aside = -4; aside <= 4; aside += 8) {
        const c = cell(x + SUN_X * on - SUN_Z * aside, z + SUN_Z * on + SUN_X * aside);
        for (let k = c < 0 ? -1 : shading.head[c]; k >= 0; k = shading.next[k]) {
          const dx = t[k * 4] - x;
          const dz = t[k * 4 + 2] - z;
          const far = dx * SUN_X + dz * SUN_Z;
          if (far < 1) continue;
          const side = dz * SUN_X - dx * SUN_Z;
          const foot = t[k * 4 + 1] - far * CLIMB - y;
          const other = t[k * 4 + 3];
          for (let q = 0; q < 4; q++) {
            const off = Math.abs(side - (q - 1.5) * 0.5 * CROWN * tall) / (CROWN * other);
            const top = Math.abs(side) < 8 ? foot : 0; // the ground that other one stands on is in the way as well
            _line[q] = Math.max(_line[q], top, off < 1 ? foot + other * (1 - off ** 1.4) : 0);
          }
        }
      }
    }
    // And how much of the sky those close by take from its foot: one after the other, each from what the last one has left.
    let open = 1;
    for (let i = -8; i <= 8; i += 8) {
      for (let j = -8; j <= 8; j += 8) {
        const c = cell(x + i, z + j);
        for (let k = c < 0 ? -1 : shading.head[c]; k >= 0; k = shading.next[k]) {
          if (k === n) continue;
          const far = Math.max(1.5, Math.hypot(t[k * 4] - x, t[k * 4 + 2] - z));
          const high = Math.max(0, t[k * 4 + 1] + t[k * 4 + 3] - y);
          open *= 1 - (Math.atan((CROWN * t[k * 4 + 3]) / far) / Math.PI) * ((high * high) / (high * high + far * far));
        }
      }
    }
    woods.habits[n * 2 + 1] = (woods.habits[n * 2 + 1] | (Math.round((1 - open) * 255) << 16)) >>> 0;
    let word = 0;
    for (let q = 0; q < 4; q++) word |= Math.round(Math.min(1, _line[q] / tall) * 255) << (8 * q);
    woods.habits[n * 2] = word >>> 0;
  }

  return woods;
}

const _line = new Float64Array(4);
const toward = (a, b, step) => (a < b ? Math.min(b, a + step) : Math.max(b, a - step));
