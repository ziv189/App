// The trees live: a branch you brush gives way and springs back, the whole tree shivers, and its snow comes down and stays
// down for the rest of the run. Only a few trees are ever busy at the same time, so there is a fixed number of places.

import { withSnow } from '../woods.js';

const BUSY = 10; // trees at once
const STIFF = 42; // 1/s²: how quickly a branch comes back
const TIRED = 3.1; // 1/s: and how quickly it stops swinging
const FALLS = 0.9; // seconds until the snow is down
const LEFT = 0.12; // and how much of it stays up there

export function makeLife(woods, onSnow) {
  const list = Array.from({ length: BUSY }, () => ({ tree: -1, x: 0, z: 0, vx: 0, vz: 0, shiver: 0, snow: 1, falls: false }));
  const bare = new Set(); // the trees that have lost their snow in this run
  let next = 0;

  const find = (tree) => {
    for (let i = 0; i < BUSY; i++) if (list[i].tree === tree) return list[i];
    return null;
  };
  /** The place of this tree, or the one that has been quiet for longest. */
  function take(tree) {
    const known = find(tree);
    if (known) return known;
    let best = list[next];
    for (let i = 0; i < BUSY; i++) if (list[i].tree < 0 || (!list[i].falls && list[i].shiver < 0.02)) best = list[i];
    next = (next + 1) % BUSY;
    if (best.falls) put(best, LEFT);
    best.tree = tree;
    best.x = best.z = best.vx = best.vz = best.shiver = 0;
    best.falls = false;
    best.snow = bare.has(tree) ? LEFT : 1;
    return best;
  }
  function put(b, snow) {
    b.snow = snow;
    woods.habits[b.tree * 2 + 1] = withSnow(woods.habits[b.tree * 2 + 1], snow);
    onSnow(b.tree);
  }

  return {
    /** Somebody has touched the tree at x, z with this speed. */
    brush(x, z, vx, vz) {
      const tree = woods.at(x, z);
      if (tree < 0) return;
      const b = take(tree);
      b.vx += vx * 0.32;
      b.vz += vz * 0.32;
      b.shiver = 1;
      if (!bare.has(tree)) {
        bare.add(tree);
        b.falls = true;
      }
    },

    /** Passing close by is enough to make the tips tremble. */
    pass(tree, near) {
      const b = take(tree);
      if (b.shiver < near) b.shiver = near;
    },

    update(dt) {
      for (let i = 0; i < BUSY; i++) {
        const b = list[i];
        if (b.tree < 0) continue;
        for (let left = Math.min(dt, 0.1); left > 1e-5; left -= 1 / 120) {
          const h = Math.min(left, 1 / 120);
          b.vx += (-STIFF * b.x - TIRED * b.vx) * h;
          b.vz += (-STIFF * b.z - TIRED * b.vz) * h;
          b.x += b.vx * h;
          b.z += b.vz * h;
        }
        const l = Math.hypot(b.x, b.z);
        if (l > 0.7) {
          b.x *= 0.7 / l;
          b.z *= 0.7 / l;
        }
        b.shiver *= Math.exp(-1.9 * dt);
        if (b.falls) {
          put(b, Math.max(LEFT, b.snow - dt / FALLS));
          if (b.snow <= LEFT) b.falls = false;
        } else if (b.shiver < 0.004 && l < 0.002) b.tree = -1;
      }
    },

    /** Write what the busy trees are doing into the places of the models. */
    write(slots, used) {
      for (let i = 0; i < BUSY; i++) {
        const b = list[i];
        if (b.tree < 0) continue;
        for (let s = 0; s < used; s++) {
          if (slots[s * 4] !== b.tree) continue;
          slots[s * 4 + 1] = b.x;
          slots[s * 4 + 2] = b.z;
          slots[s * 4 + 3] = b.shiver;
        }
      }
    },

    /** A new run: all snow is back. */
    again() {
      for (const b of list) {
        if (b.tree >= 0) put(b, 1);
        b.tree = -1;
        b.falls = false;
      }
      for (const tree of bare) {
        woods.habits[tree * 2 + 1] = withSnow(woods.habits[tree * 2 + 1], 1);
        onSnow(tree);
      }
      bare.clear();
    },
  };
}
