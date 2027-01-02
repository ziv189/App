// The whole sheet laid out for one size of window: where the dots sit, the big words, the names that always show, and
// for each region the names of its spots. Only numbers. sheet.js writes them on the page.

import { EDGE, WIDE } from '../paper.js';
import { choose, shapes, spread } from './layout.js';
import { settle } from './titles.js';

const BIG = new Set(['bell']); // besides the stops, whose names always show
const SIZE = 1239; // pixels: a sheet so wide is drawn with the sizes below as they are

/** The whole mountain. Another sheet of the same shape can show a part of it closer (park.js). All in meters on the map. */
export const MOUNTAIN = { edge: EDGE, wide: WIDE, x0: 0, z0: 0, x1: 6000, z1: 4000, words: settle, isBig: (p) => p.kind === 'stop' || BIG.has(p.key) };
const SMALLEST = { dot: 8.4, name: 15.5 }; // pixels, below which nobody can read or hit them

/**
 * `places` are from `gather`. They get x, y and r in pixels on a sheet `wide` pixels across, and `always` if their name
 * shows at all times. `measure(text, size)` tells { w, left, up, down } of a word. `sheet` is what part of the mountain it is.
 */
export function arrange(places, wide, measure, sheet = MOUNTAIN) {
  const { edge, x0, z0 } = sheet;
  const k = wide / sheet.wide; // pixels for a meter
  const u = wide / SIZE;
  const X = (x) => (edge.left + x - x0) * k;
  const Y = (z) => (edge.top + z - z0) * k;
  const toX = (x) => x / k - edge.left + x0;
  const toZ = (y) => y / k - edge.top + z0;
  const inPixels = (b) => [X(b[0]), Y(b[1]), X(b[2]), Y(b[3])];
  const r = Math.max(SMALLEST.dot, 9.6 * u);
  const size = Math.max(SMALLEST.name, 17.6 * u);
  const bold = Math.max(1, u * 1.1); // lines get thicker with the sheet, but never thinner than on a laptop
  const box = [X(x0) + 3, Y(z0) + 3, X(sheet.x1) - 3, Y(sheet.z1) - 3];

  const KINDS = { spot: [r, 10], stop: [r * 1.12, 6], lift: [r * 0.6, 4], extra: [r, 5] }; // how big, how heavy
  for (const p of places) {
    [p.r, p.heavy] = KINDS[p.kind];
    p.x = X(p.X);
    p.y = Y(p.Z);
    p.always = sheet.isBig(p, wide);
  }
  spread(places, box, 2);

  const { across, along, corner } = sheet.words(places.map((p) => ({ X: toX(p.x), Z: toZ(p.y), far: p.r / k + 14 })), measure);
  const titles = Object.entries(across).map(([region, t]) => ({
    region, x: X(t.X), y: Y(t.Z), turn: t.turn, left: Boolean(t.left), box: inPixels(t.box), rows: t.lines.map((l) => ({ text: l.text, size: l.size * k, lower: l.lower * k, plain: l.plain })),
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

  const still = (word, more) => word.lines.map((l) => ({ text: l.text, size: l.size, lower: l.lower, X: word.X, Z: word.Z, turn: word.turn, ...(word.left && { align: 'left' }), ...more }));
  return {
    r, size, bold, titles, always, corner,
    has: (atX, atZ) => atX > x0 && atX < sheet.x1 && atZ > z0 && atZ < sheet.z1,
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
