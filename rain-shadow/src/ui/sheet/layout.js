// Where every dot and every name goes, so that nothing on the sheet lies on top of anything else. In Hollis eight spots
// lie within 300 m of each other, and on this map that is the width of a thumb.
//
// Plain arithmetic in pixels of the screen, without a page, so a test can try every size of window.

import { makeRandom } from '../../sim/random.js';
import { extras, hidden, lifts, REGIONS, spots, stops } from '../../sim/land/places.js';
import { inPark } from './zones.js';

/** Regions in the order of the bible, which is also the way you step through them. */
export const ORDER = Object.keys(REGIONS);

// Stops and lifts belong to the region of the nearest spot, but for these.
const ELSEWHERE = { canteensail: 'dry', starch: 'front', clothesline: 'front' };

/**
 * Everything you can go to, as the sheet sees it. X and Z are meters on the map, `place` is the entry in places.js. What is
 * not in the bible and lies in the park is only on the sheet of the park (park.js), or nobody could read either of them.
 */
export function gather() {
  return entries([...spots, ...stops, ...lifts, ...extras.filter((p) => !hidden.has(p.key) && !inPark(p.X, p.Z))]);
}

export function entries(list) {
  const all = list.map((p) => ({
    key: p.key, kind: p.kind, what: p.what ?? p.kind, number: p.number ?? 0, name: p.name, label: p.name, region: p.region, place: p,
    X: p.toX ?? p.X, Z: p.toZ ?? p.Z, // a lift is where it lets you off
  }));
  for (const p of all) {
    if (!REGIONS[p.region]) p.region = ELSEWHERE[p.key] ?? nearest(p).region;
    if (p.kind === 'lift' && spots.some((s) => s.name === p.name)) p.label = 'the tow'; // Spool is a garden and the rope beside it
  }
  return all;
}

const nearest = (p) => spots.reduce((best, s) => ((s.X - p.X) ** 2 + (s.Z - p.Z) ** 2 < (best.X - p.X) ** 2 + (best.Z - p.Z) ** 2 ? s : best));

// ------------------------------------------------------------------------------------------------- the dots

/**
 * Moves dots apart until none touches another. `dots` are { x, y, r, heavy }: the heavier, the less it gives way.
 * Afterwards { trueX, trueY } says where each of them really belongs.
 */
export function spread(dots, box, gap) {
  for (const d of dots) {
    d.trueX = d.x;
    d.trueY = d.y;
  }
  for (let round = 0; round < 400; round++) {
    const home = round < 300 ? 0.04 : 0; // at first a spring pulls back to the true place, in the end only the gap counts
    let moved = false;
    for (const d of dots) {
      d.x += (d.trueX - d.x) * home;
      d.y += (d.trueY - d.y) * home;
    }
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        const a = dots[i];
        const b = dots[j];
        const far = a.r + b.r + gap;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        if (Math.abs(dx) >= far || Math.abs(dy) >= far) continue;
        const d = Math.hypot(dx, dy);
        if (d >= far - 0.01) continue;
        // Two in the same place: the second one moves to the right, as on the bible's own map (p.40).
        if (d < 0.5) {
          dx = 0.98;
          dy = -0.2;
        } else {
          dx /= d;
          dy /= d;
        }
        const share = a.heavy / (a.heavy + b.heavy);
        a.x -= dx * (far - d) * (1 - share);
        a.y -= dy * (far - d) * (1 - share);
        b.x += dx * (far - d) * share;
        b.y += dy * (far - d) * share;
        moved = true;
      }
    }
    for (const d of dots) {
      d.x = Math.min(box[2] - d.r, Math.max(box[0] + d.r, d.x));
      d.y = Math.min(box[3] - d.r, Math.max(box[1] + d.r, d.y));
    }
    if (!moved && home === 0) break;
  }
}

// ------------------------------------------------------------------------------------------------ the names

/** A name in one row and, if it has more than one word, in two of about the same length. */
export function shapes(text, size, measure, rows = 2) {
  const list = [shape([text], size, measure)];
  const words = text.split(' ');
  if (rows < 2 || words.length < 2 || text.length < 11) return list;
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const two = shape([words.slice(0, i).join(' '), words.slice(i).join(' ')], size, measure);
    if (!best || two.w < best.w) best = two;
  }
  return best.w < list[0].w * 0.8 ? [...list, best] : list;
}

function shape(texts, size, measure) {
  const rows = texts.map((text, i) => ({ text, ...measure(text, size), lower: i * size * 0.84 }));
  const end = rows[rows.length - 1];
  return { rows, w: Math.max(...rows.map((r) => r.w)), up: rows[0].up, h: rows[0].up + end.lower + end.down };
}

/** Every way a name could stand near its dot: close to it first, then further off with a line leading there. */
function options(dot, list) {
  const out = [];
  const r = dot.r + 3.5;
  list.forEach((form, n) => {
    const { w, h } = form;
    const put = (x, y, side, cost, leader = null) => out.push({ box: [x, y, x + w, y + h], form, side, leader, cost: cost + n * 2 });
    // Beside it, a little higher or lower, then above and below, a little to one side.
    for (const u of [0, -0.2, 0.2, -0.45, 0.45, -0.75, 0.75]) {
      const close = Math.abs(u) > 0.5 ? r * 0.25 : 0;
      put(dot.x + r - close, dot.y - h / 2 + u * h, 1, Math.abs(u) * 3);
      put(dot.x - r - w + close, dot.y - h / 2 + u * h, -1, 1 + Math.abs(u) * 3);
    }
    for (const u of [0.5, 0.4, 0.6, 0.28, 0.72, 0.15, 0.85, 0.03, 0.97]) {
      put(dot.x - w * u, dot.y - r - h, 0, 2.5 + Math.abs(u - 0.5) * 2);
      put(dot.x - w * u, dot.y + r, 0, 2.5 + Math.abs(u - 0.5) * 2);
    }
    for (let far = dot.r + 10; far < 150; far *= 1.22) {
      for (let a = 0; a < 20; a++) {
        const cos = Math.cos((a * Math.PI) / 10);
        const sin = Math.sin((a * Math.PI) / 10);
        const x = dot.x + cos * far;
        const y = dot.y + sin * far;
        const line = [dot.x + cos * (dot.r + 1), dot.y + sin * (dot.r + 1), x, y];
        const cost = 11 + (far - dot.r) * 0.5;
        // The line ends halfway up the near end of the word, or from above and below somewhere along it.
        if (Math.abs(cos) > 0.4) put(cos > 0 ? x + 2 : x - w - 2, y - h / 2, Math.sign(cos), cost, line);
        else for (const u of [0.5, 0.2, 0.8]) put(x - w * u, sin > 0 ? y : y - h, 0, cost + Math.abs(u - 0.5) * 2, line);
      }
    }
  });
  return out;
}

const KEEP = 80; // places for one name worth comparing with the others

const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const grow = (b, by) => [b[0] - by, b[1] - by, b[2] + by, b[3] + by];
/** One thing on top of another. Even the smallest touch is ugly. */
const touch = (a, b) => {
  const area = overlap(a, b);
  return area > 0 ? 30 + area * 2 : 0;
};

/** Pixels between a box and the edge of a dot. */
const away = (b, d) => Math.hypot(Math.max(b[0] - d.x, 0, d.x - b[2]), Math.max(b[1] - d.y, 0, d.y - b[3])) - d.r;

/** How bad it is that a line runs through a box. */
function through([ax, ay, bx, by], box) {
  let from = 0;
  let to = 1;
  for (const [p, d, lo, hi] of [[ax, bx - ax, box[0], box[2]], [ay, by - ay, box[1], box[3]]]) {
    if (Math.abs(d) < 1e-6) {
      if (p < lo || p > hi) return 0;
      continue;
    }
    from = Math.max(from, Math.min((lo - p) / d, (hi - p) / d));
    to = Math.min(to, Math.max((lo - p) / d, (hi - p) / d));
  }
  return to > from ? 25 + (to - from) * Math.hypot(bx - ax, by - ay) * 3 : 0;
}

/** Do two lines cross? */
function cross(a, b) {
  const side = (px, py, l) => Math.sign((l[2] - l[0]) * (py - l[1]) - (l[3] - l[1]) * (px - l[0]));
  return side(a[0], a[1], b) !== side(a[2], a[3], b) && side(b[0], b[1], a) !== side(b[2], b[3], a);
}

function clash(a, b) {
  let cost = touch(a.wide, b.wide);
  if (a.leader) cost += through(a.leader, b.box);
  if (b.leader) cost += through(b.leader, a.box);
  if (a.leader && b.leader && cross(a.leader, b.leader)) cost += 60;
  return cost;
}

/**
 * Chooses a place for every name at once. `wanted` are { dot, forms, far } with forms from `shapes`, and `far` for those
 * that want a line to their dot in any case. `dots` are all the dots there are, `taken` boxes of words that stand
 * already, `soft` boxes of words so big that touching them does little harm, `lines` stretches better left free, `box`
 * the frame. Answers with one { box, form, side, leader } each.
 */
export function choose(wanted, { dots, taken = [], soft = [], lines = [], box }) {
  const lists = wanted.map(({ dot, forms, far }) => {
    const near = dots.filter((d) => d !== dot && Math.abs(d.x - dot.x) < 330 && Math.abs(d.y - dot.y) < 200);
    const rounds = near.map((d) => [d.x - d.r, d.y - d.r, d.x + d.r, d.y + d.r]);
    const own = [dot.x - dot.r, dot.y - dot.r, dot.x + dot.r, dot.y + dot.r];
    const list = [];
    for (const o of options(dot, forms).sort((a, b) => a.cost - b.cost)) {
      if (far && !o.leader) continue;
      if (list.length >= KEEP && o.cost >= list[KEEP - 1].cost) break; // all that follow are further away and no better
      const b = (o.wide = [o.box[0] - 4, o.box[1] - 1.5, o.box[2] + 4, o.box[3] + 1.5]); // the next word keeps its distance
      if (b[0] < box[0] || b[1] < box[1] || b[2] > box[2] || b[3] > box[3]) o.cost += 900;
      o.cost += touch(o.box, own);
      const mine = o.leader ? 9 : away(o.box, dot);
      for (let i = 0; i < near.length; i++) {
        o.cost += touch(b, rounds[i]);
        if (o.leader) o.cost += through(o.leader, grow(rounds[i], 1));
        if (away(o.box, near[i]) < mine + 2) o.cost += 9; // it would look like the name of that one
      }
      for (const t of taken) o.cost += touch(b, t) + (o.leader ? through(o.leader, t) : 0);
      for (const t of soft) o.cost += touch(b, t) * 0.25 + (o.leader ? through(o.leader, t) * 0.3 : 0);
      for (const line of lines) o.cost += through(line, b) * 0.1;
      if (list.length >= KEEP && o.cost >= list[KEEP - 1].cost) continue;
      let at = Math.min(list.length, KEEP);
      while (at > 0 && list[at - 1].cost > o.cost) at--;
      list.splice(at, 0, o);
      if (list.length > KEEP) list.pop();
    }
    return list;
  });
  if (lists.length === 0) return [];

  // Two names are compared many times, so the answer is kept.
  const many = lists.length;
  const known = new Float32Array((many * KEEP) ** 2).fill(-1);
  const both = (i, a, j, b) => {
    const at = (i * KEEP + a) * many * KEEP + j * KEEP + b;
    if (known[at] < 0) known[at] = known[(j * KEEP + b) * many * KEEP + i * KEEP + a] = clash(lists[i][a], lists[j][b]);
    return known[at];
  };
  const pain = (i, a) => {
    let cost = lists[i][a].cost;
    for (let j = 0; j < many; j++) if (j !== i) cost += both(i, a, j, now[j]);
    return cost;
  };

  // Everybody starts with the best place. Then, for a while, one after another tries a different one: moves for the
  // better are kept, moves for the worse only while it is still hot. At the end everybody looks around once more.
  const random = makeRandom(1951);
  const now = new Array(many).fill(0);
  let all = lists.reduce((sum, list, i) => sum + list[0].cost + lists.reduce((more, _, j) => more + (j > i ? both(i, 0, j, 0) : 0), 0), 0);
  let best = now.slice();
  let least = all;
  const turns = 1600 * many;
  for (let n = 0; n < turns; n++) {
    const heat = 30 * (1 - n / turns) ** 2;
    const i = Math.floor(random() * many);
    const a = Math.floor(random() ** 2 * lists[i].length);
    if (a === now[i]) continue;
    const more = pain(i, a) - pain(i, now[i]);
    if (more > 0 && random() >= Math.exp(-more / (heat + 0.01))) continue;
    now[i] = a;
    all += more;
    if (all < least - 0.01) {
      least = all;
      best = now.slice();
    }
  }
  now.splice(0, many, ...best);
  for (let moved = true; moved; ) {
    moved = false;
    for (let i = 0; i < many; i++) {
      for (let a = 0; a < lists[i].length; a++) {
        if (pain(i, a) >= pain(i, now[i]) - 0.01) continue;
        now[i] = a;
        moved = true;
      }
    }
  }
  return now.map((a, i) => lists[i][a]);
}
