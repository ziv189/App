// The big words: the nine regions written across the map, and the corner with the name of the mountain. Each has a few
// places where it looks good, and takes the one where it covers the fewest dots, lifts and runs.

import { gx, gz } from '../../sim/land/map.js';
import { groomed } from '../../sim/land/mountain.js';
import { lifts } from '../../sim/land/places.js';

/**
 * Lines of [text, size, how far below the first], in meters on the map, and the middle of the first line, best place
 * first. `turn` is in degrees.
 */
const ACROSS = {
  hollis: { lines: [['Hollis', 250, 0]], at: [[630, 1650], [640, 2660]] },
  front: { lines: [['The Front', 250, 0]], at: [[1380, 2740], [1640, 2760], [1270, 2440]] },
  park: { lines: [['Salt Lick Park', 250, 0]], at: [[1520, 3870], [1560, 2860], [2000, 3870]] },
  closet: { lines: [['The Linen Closet', 250, 0]], at: [[1330, 400], [1500, 400], [1000, 800]] },
  cold: { lines: [['Cold', 250, 0], ['Storage', 250, 215]], at: [[2640, 440], [2680, 560], [2660, 1560]] },
  ridge: { lines: [['The Ridge', 220, 0]], turn: -87, at: [[2880, 3480], [2860, 3300]] },
  sock: { lines: [['The Sock Drawer', 230, 0]], turn: 86, at: [[3830, 1230], [3880, 1000]] },
  shift: { lines: [['The Shift', 260, 0]], at: [[5300, 270], [4250, 340]] },
  dry: { lines: [['Dry Hollis', 250, 0], ['and the Saltworks', 150, 190]], at: [[5240, 3620], [4900, 3600]] },
};

/** The corner with the name of the mountain, and Odile's own. An arrow to the north goes beside the last line (paper.js). */
const CORNER = {
  lines: [['Mount Bellwether', 180, 0], ['O. Marsh, 1951', 106, 145], ['squares are 500 m', 90, 360]],
  at: [[4060, 3230], [3980, 3100], [4060, 3400]],
};

/** Small words that belong to a line: the train under the mountain, and the river at the edge. */
const ALONG = {
  train: { lines: [['the Nine Minute', 105, 0]], turn: 10.7, at: [[3960, 2770], [3990, 2640], [2780, 2545], [2800, 2420]] },
  river: { lines: [['Coldwater', 115, 0]], turn: -88, at: [[108, 3330], [108, 900], [108, 1500]] },
};

const SHIFTS = [0, -70, 70, -140, 140]; // meters it may move from there to get out of the way

const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));

/** How many of some points in a box lie on groomed snow. */
function busy(box) {
  let hits = 0;
  for (let i = 0; i <= 24; i++) {
    for (let j = 0; j <= 6; j++) if (groomed(gx(box[0] + ((box[2] - box[0]) * i) / 24), gz(box[1] + ((box[3] - box[1]) * j) / 6)) > 0) hits++;
  }
  return hits;
}

function crossed(line, box) {
  let hits = 0;
  for (let i = 0; i <= 120; i++) {
    const x = line[0] + ((line[2] - line[0]) * i) / 120;
    const z = line[1] + ((line[3] - line[1]) * i) / 120;
    if (x > box[0] && x < box[2] && z > box[1] && z < box[3]) hits++;
  }
  return hits;
}

/** The box around lines of words, { w, up, down } each, when the middle of the first one sits at (x, z), turned. */
function boxOf(words, x, z, turn) {
  const a = (turn * Math.PI) / 180;
  const xs = [];
  const zs = [];
  for (const { w, up, down, lower } of words) {
    for (const [p, q] of [[-w / 2, lower - up], [w / 2, lower - up], [w / 2, lower + down], [-w / 2, lower + down]]) {
      xs.push(x + p * Math.cos(a) - q * Math.sin(a));
      zs.push(z + p * Math.sin(a) + q * Math.cos(a));
    }
  }
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
}

/**
 * `dots` are { X, Z, far } in meters with `far` the meters to keep away. `measure(text, size)` tells { w, up, down } in
 * the same unit as the size. Answers with { across: { region: word }, along: [word, ...], corner }, where a word is
 * { lines: [{ text, size, lower }], turn, X, Z, box }.
 */
export function settle(dots, measure) {
  const lines = [...lifts.map((l) => [l.X, l.Z, l.toX, l.toZ]), [1020, 2120, 4400, 2760], [4400, 2760, 4985, 2840]];
  const taken = [];
  const best = (at, box, shifts) => {
    let pick = null;
    let least = Infinity;
    at.forEach(([X0, Z0], i) => {
      for (const a of shifts) {
        for (const b of shifts) {
          const c = box(X0 + a, Z0 + b);
          let cost = i * 9000 + (Math.abs(a) + Math.abs(b)) * 12;
          if (c[0] < 15 || c[1] < 30 || c[2] > 5970 || c[3] > 3970) cost += 1e6;
          for (const d of dots) cost += overlap(c, [d.X - d.far, d.Z - d.far, d.X + d.far, d.Z + d.far]) * 4;
          for (const t of taken) cost += overlap(c, t) * 20;
          for (const l of lines) cost += crossed(l, c) * 900;
          if (cost < least) cost += busy(c) * 700;
          if (cost < least) {
            least = cost;
            pick = { X: X0 + a, Z: Z0 + b, box: c };
          }
        }
      }
    });
    taken.push(pick.box);
    return pick;
  };
  const write = ({ lines: texts, turn = 0, at }, by) => {
    const words = texts.map(([text, size, lower]) => ({ text, size, lower, ...measure(text, size) }));
    return { lines: words, turn, ...best(at, (x, z) => boxOf(words, x, z, turn), by) };
  };
  const across = {};
  for (const key in ACROSS) across[key] = write(ACROSS[key], SHIFTS);
  return { across, corner: write(CORNER, SHIFTS), along: Object.values(ALONG).map((l) => write(l, [0])) };
}
