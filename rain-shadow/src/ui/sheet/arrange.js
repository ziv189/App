// The whole sheet laid out for one size of window: where the dots sit, the big words, the names that always show, and
// for each region the names of its spots. Only numbers. sheet.js writes them on the page.

import { EDGE, WIDE } from '../paper.js';
import { choose, shapes, spread } from './layout.js';
import { settle } from './titles.js';

const BIG = new Set(['bell']); // besides the stops, whose names always show
const SMALLEST = { dot: 8.4, name: 15.5 }; // pixels, below which nobody can read or hit them

/**
 * `places` are from `gather`. They get x, y and r in pixels on a sheet `wide` pixels across, and `always` if their name
 * shows at all times. `measure(text, size)` tells { w, left, up, down } of a word.
 */
export function arrange(places, wide, measure) {
  const k = wide / WIDE; // pixels for a meter
  const u = k * 5; // 1 on a map 1,200 pixels wide
  const X = (x) => (EDGE.left + x) * k;
  const Y = (z) => (EDGE.top + z) * k;
  const toX = (x) => x / k - EDGE.left;
  const toZ = (y) => y / k - EDGE.top;
  const inPixels = (b) => [X(b[0]), Y(b[1]), X(b[2]), Y(b[3])];
  const r = Math.max(SMALLEST.dot, 9.6 * u);
  const size = Math.max(SMALLEST.name, 17.6 * u);
  const bold = Math.max(1, u * 1.1); // lines get thicker with the sheet, but never thinner than on a laptop
  const box = [X(0) + 3, Y(0) + 3, X(6000) - 3, Y(4000) - 3];

  const KINDS = { spot: [r, 10], stop: [r * 1.12, 6], lift: [r * 0.6, 4], extra: [r, 5] }; // how big, how heavy
  for (const p of places) {
    [p.r, p.heavy] = KINDS[p.kind];
    p.x = X(p.X);
    p.y = Y(p.Z);
    p.always = p.kind === 'stop' || BIG.has(p.key);
  }
  spread(places, box, 2);

  const { across, along, corner } = settle(places.map((p) => ({ X: toX(p.x), Z: toZ(p.y), far: p.r / k + 14 })), measure);
  const titles = Object.entries(across).map(([region, t]) => ({
    region, x: X(t.X), y: Y(t.Z), turn: t.turn, box: inPixels(t.box), rows: t.lines.map((l) => ({ text: l.text, size: l.size * k, lower: l.lower * k })),
  }));
  const soft = titles.map((t) => t.box);
  const taken = [inPixels(corner.box), ...along.map((l) => inPixels(l.box))];
  // A name should rather not cover one of the red lines.
  const lines = places.filter((p) => p.kind === 'lift').map(({ place: l }) => [X(l.X), Y(l.Z), X(l.toX), Y(l.toZ)]);

  /** Names for some dots, all chosen at once: { p, box, leader, rows: [{ text, x, y }] }. */
  function write(some, { rows = 2, far = false } = {}, more = []) {
    const wanted = some.map((p) => ({ dot: p, forms: shapes(p.label, size, measure, rows), far }));
    return choose(wanted, { dots: places, taken: [...taken, ...more], soft, lines, box }).map(({ box: b, form, side, leader }, i) => ({
      p: some[i], box: b, leader,
      // Words beside a dot line up on the side of the dot.
      rows: form.rows.map((row) => ({ text: row.text, y: b[1] + form.up + row.lower, x: row.left + (side > 0 ? b[0] : side < 0 ? b[2] - row.w : (b[0] + b[2] - row.w) / 2) })),
    }));
  }

  const always = write(places.filter((p) => p.always), { rows: 1 });
  taken.push(...always.map((n) => n.box));

  const still = (word, more) => word.lines.map((l) => ({ text: l.text, size: l.size, lower: l.lower, X: word.X, Z: word.Z, turn: word.turn, ...more }));
  return {
    r, size, bold, titles, always, corner,
    /** Every word that stands still, in meters, for the drawing to keep clear of. Those with `ink` are drawn there, too. */
    letters: [
      ...Object.values(across).flatMap((w) => still(w)),
      ...along.flatMap((w) => still(w, { ink: 0.9 })),
      ...still(corner, { ink: 0.95 }),
      ...always.flatMap((n) => n.rows.map((l) => ({ text: l.text, size: size / k, X: toX(l.x), Z: toZ(l.y), align: 'left' }))),
    ],
    /** The word "you", with a line to where you are on the map. */
    point(atX, atZ) {
      const you = { r: 7, label: 'you', x: Math.min(box[2], Math.max(box[0], X(atX))), y: Math.min(box[3], Math.max(box[1], Y(atZ))) };
      return write([you], { far: true })[0];
    },
    /** The names of one region, clear of the word "you" if it is there. */
    names: (region, you) => write(places.filter((p) => p.region === region && !p.always), {}, you ? [you.box] : []),
  };
}
