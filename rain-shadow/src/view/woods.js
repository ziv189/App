// All trees of the mountain as one long list of numbers, and which parts of that list are worth drawing right now.
// Nothing in here draws, so it can be checked without a graphics chip (test/forest.test.js).
//
// The trees come square by square from world.js, 64 m each. The squares are strung on a line that never jumps (a
// Hilbert curve), so neighbors in the list are neighbors in the forest. What the camera sees is then a few long
// stretches of the list, and every stretch is a single call to the graphics chip.

import { gx, gz, mapX, mapZ } from '../sim/land/map.js';
import { ridgeLine } from '../sim/land/mountain.js';
import { height, trees as treesOf, WOODS } from '../sim/world.js';

const SIDE = 128; // squares along the curve, a power of two
const I0 = Math.floor(gx(-130) / WOODS);
const J0 = Math.floor(gz(-130) / WOODS);
const COLS = Math.ceil(6400 / WOODS);
const ROWS = Math.ceil(4300 / WOODS);
const GO = 64; // squares between two looks at the clock

/** How far a tree of each kind is from the camera: near, middle, far. */
export const NEAR = 150;
export const MIDDLE = 620;
/** Every tree changes its kind a little earlier or later than the next one, or a whole square would change at once. */
export const SWAY = 0.1;

export const CLOSE_KIND = 0; // near, and close enough to throw a shadow into the picture
export const NEAR_KIND = 1;
export const MIDDLE_KIND = 2;
export const FAR_KIND = 3;
const SHADOW = 32; // meters from the skier to a tree whose shadow can still reach the shadow window (stage.js)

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

export function makeWoods() {
  let d = 0; // squares done, along the curve
  let lists = [];
  let squares = 0;
  let middle = null; // x, y, z and radius of a ball around every square
  let corner = null; // its west and north edge
  let first = null; // where its trees begin in `trees`
  let want = null; // which kinds of it to draw now, a bit for each
  let crest = 0; // the lowest place on the ridge, seen from the sand it hides the whole forest

  const woods = {
    ready: false,
    count: 0,
    /** x, y, z and height of every tree. */
    trees: null,

    /** Plant for about this many milliseconds. True when every tree stands. */
    plant(ms) {
      const until = performance.now() + ms;
      while (d < SIDE * SIDE && (d % GO || performance.now() < until)) {
        along(d++);
        if (_at.i >= COLS || _at.j >= ROWS) continue;
        const list = treesOf(I0 + _at.i, J0 + _at.j);
        if (list.length) lists.push([I0 + _at.i, J0 + _at.j, list]);
      }
      if (d === SIDE * SIDE && !woods.ready) gather();
      return woods.ready;
    },

    /** Work out what the camera sees. `planes` are the four sides of its picture, `p` is the skier. */
    look(eye, planes, p) {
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
        if (p !== null) {
          const x = p.x - corner[n * 2];
          const z = p.z - corner[n * 2 + 1];
          if (x > -SHADOW && x < WOODS + SHADOW && z > -SHADOW && z < WOODS + SHADOW) {
            want[n] = 1 << CLOSE_KIND; // also when it is behind the camera: the sun may be there too
            continue;
          }
        }
        let seen = true;
        for (let k = 0; k < 4 && seen; k++) {
          const q = planes[k];
          seen = q.normal.x * middle[o] + q.normal.y * middle[o + 1] + q.normal.z * middle[o + 2] + q.constant > -r;
        }
        if (!seen) continue;
        let bits = 0;
        if (far - r < NEAR * (1 + SWAY)) bits |= 1 << NEAR_KIND;
        if (far + r > NEAR * (1 - SWAY) && far - r < MIDDLE * (1 + SWAY)) bits |= 1 << MIDDLE_KIND;
        if (far + r > MIDDLE * (1 - SWAY)) bits |= 1 << FAR_KIND;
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
  };

  /** All squares are planted: put the trees into one list, and note where each square begins. */
  function gather() {
    squares = lists.length;
    let count = 0;
    for (const [, , list] of lists) count += list.length / 5;
    woods.count = count;
    woods.trees = new Float32Array(Math.max(1, count) * 4);
    middle = new Float32Array(squares * 4);
    corner = new Float32Array(squares * 2);
    first = new Uint32Array(squares + 1);
    want = new Uint8Array(squares);
    let n = 0;
    lists.forEach(([i, j, list], k) => {
      first[k] = n;
      let low = Infinity;
      let high = -Infinity;
      for (let a = 0; a < list.length; a += 5, n++) {
        woods.trees.set([list[a], list[a + 1], list[a + 2], list[a + 3]], n * 4);
        low = Math.min(low, list[a + 1]);
        high = Math.max(high, list[a + 1] + list[a + 3]);
      }
      corner.set([i * WOODS, j * WOODS], k * 2);
      const r = Math.hypot(WOODS / 2 + 3, WOODS / 2 + 3, (high - low) / 2);
      middle.set([(i + 0.5) * WOODS, (low + high) / 2, (j + 0.5) * WOODS, r], k * 4);
    });
    first[squares] = n;
    lists = null;
    crest = Infinity;
    for (let Z = -100; Z <= 4100; Z += 20) crest = Math.min(crest, height(gx(ridgeLine(Z)), gz(Z)) - 5);
    woods.ready = true;
  }

  return woods;
}
