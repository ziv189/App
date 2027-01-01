// Right below Marsh Cabin: Fitted Sheet, The Mattress and Pillow Fight.

import { ease } from '../shapes.js';
import { bareSea, pillow, shelf, strip } from './closet-tools.js';

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const BACK = 72; // how far before the edge of The Mattress the snow starts to rise
const LEVEL = Math.tan((16 * Math.PI) / 180);
let sheet = null;
let bed = null;
let fight = null;

// Fitted Sheet, top to bottom: meters along the curve to each nose, how far right of its middle, how tall, half width, tilt.
const ELEVEN = [
  [46, 0, 2.4, 6.5, 6], [60, -1.5, 3, 6, 5], [75, 0.5, 3.4, 6, 4], [90.5, 1.8, 3.6, 7.5, 4], [106, 1, 3, 6, 4], [121, -2, 3.8, 6, 3],
  [136.5, -1, 3.2, 6, 4], [151.5, 1, 4, 6, 3], [167, 1.5, 3.2, 6, 3], [182.5, 0, 3.8, 6.5, 2], [199, 0, 5, 8, 0],
];
// The short cut on the inside of the curve: four big ones for people who know what they are doing.
const BOLSTERS = [[68, 15.5, 3.2, 6, 6], [93, 15.5, 3.6, 6, 6], [119, 15.5, 3.8, 6, 6], [147, 15, 4.2, 6.5, 5]];

export function shape(k) {
  // The two ways down from the hut part here. Without this there would be a hole between them.
  k.hill({ name: 'below the hut', x: 2224, z: 701, wide: 13, high: 1.7 });
  sheet = shelf({
    name: 'under Fitted Sheet', sea: 2331, half: 21, blend: 20, lean: (s) => 4.5 * Math.min(1, s / 40) * Math.min(1, Math.max(0, (225 - s) / 60)),
    path: [[2220, 710], [2196, 733], [2165, 757], [2128, 776], [2088, 787], [2048, 788], [2008, 780], [1968, 770]],
    draw: (p) => p.line(24, -11).arc(-21.5, 40).lineTo(214).arc(-9, 60).line(60),
  });
  // A bench that hardly falls leads to the edge. Behind it the hill has slid away at 45 degrees: that is what makes 11 m soft.
  bed = shelf({
    name: 'under The Mattress', sea: 2331.5, blend: 30, ends: 14,
    half: (s) => 13 + 21 * smooth((s - 40) / 75) * (1 - 0.45 * smooth((s - 290) / 50)),
    path: [[2222, 684], [2180, 656], [2130, 637], [2076, 627], [2020, 617], [1965, 612], [1920, 608], [1880, 607], [1830, 617]],
    draw: (p) => p.lineTo(168, -12.6).arc(-46, 12).line(24).arc(-6, 30).lineTo(302).arc(-29, 14).line(56).arc(-18, 50).line(20),
  });
  fight = shelf({
    name: 'under Pillow Fight', sea: 2230, half: 26, blend: 18,
    path: [[1946, 838], [1900, 848], [1850, 856], [1800, 862]],
    draw: (p) => p.line(8, -10).arc(-22, 30).lineTo(95).arc(-8, 40).line(60),
  });
}

function fittedSheet(k) {
  for (const [s, t, front, wide, tilt] of ELEVEN) pillow({ name: 'Fitted Sheet', ...strip(sheet, s, t), front, wide, tilt });
  for (const [s, t, front, wide, tilt] of BOLSTERS) pillow({ name: 'the bolsters', ...strip(sheet, s, t), front, wide, tilt });
  // The hem: no drops at all, only rollers, along the outside.
  for (let s = 62; s < 205; s += 17) k.lump({ name: 'the hem', ...strip(sheet, s, -14), wide: 5, long: 4, high: 0.7, kind: 'hill' });
  k.clear({ path: sheet.along(0, 274), half: 21 });
  k.clear({ path: sheet.along(40, 250, 15), half: 15 });
  k.clear({ path: sheet.along(20, 230, -15), half: 12 });
  // Trees between the pillows and the hem, so that you have to decide.
  for (const s of [58, 84, 101, 130, 147, 176]) k.tree({ ...strip(sheet, s, -9 - (s % 3) * 0.4), tall: 8 + (s % 5) });
  k.start('sheet', {
    ...strip(sheet, 8), speed: 4, end: 205,
    lines: ['Eleven pillows down the middle, one onto the next.', 'Four big ones on the inside of the curve, twice as far apart.', 'The hem on the left has no drops, only rollers.', 'Skip every other pillow if you brought the speed.'],
  });
  k.sign({ ...strip(sheet, 20, -9), text: 'Fitted Sheet', number: 24 });
}

function mattress(k) {
  const edge = strip(bed, 162 - BACK / 2); // the middle of what rises to it
  // How tall it is, from the left (south) to the right: 3 m, 11 m, 6 m. It runs out at both ends.
  const tall = (t) => 6.3 + 4 * smooth((t + 17) / 5) - 5 * smooth((t - 13) / 5);
  const DEEP = 40; // meters behind the edge
  k.field({
    name: 'The Mattress', ...edge, long: BACK + DEEP * 2, wide: 88, made: 'powder', size: 2, cuts: [BACK / 2],
    raise(s, t, y) {
      const ends = smooth((42 - Math.abs(t)) / 9);
      // On the left the snow below the edge is 4 m deeper, which leaves 3 of the 7. Both belong to one piece: with two
      // there was a fence where they met, as thin as paper and 4 m high.
      if (s > BACK / 2) return y + 4 * (1 - smooth((s - BACK / 2) / DEEP)) * smooth((-16 - t) / 4) * ends;
      const u = s / BACK + 0.5;
      const up = s - BACK / 2 + 7;
      // The last meters level out, so that you leave it straight ahead and not nose down.
      return y + (tall(t) * smooth(u) + (up > 0 ? (up * up * LEVEL) / 14 : 0)) * ends * smooth(u * 6);
    },
  });
  for (const s of [34, 62]) k.lump({ name: 'a roller', ...strip(bed, s), long: 5, wide: 7, high: 0.6, kind: 'hill', drawn: false });
  k.clear({ path: bed.along(0, 120), half: 22 });
  k.clear({ path: bed.along(120, 290), half: 42 });
  k.clear({ path: bed.along(290, 407), half: 20 });
  k.start('mattress', {
    ...strip(bed, 92), speed: 7, end: 100,
    lines: ['Straight over the middle, 11 m.', 'The north edge is 6 m, for finding out.', 'The south edge is 3 m, for finding out first.'],
  });
  k.sign({ ...strip(bed, 100, -8), text: 'The Mattress', number: 28 });
}

// Bunk Beds: two log decks where the bench under The Mattress ends. `EDGE` is where the ground breaks away under them.
const EDGE = 302;

const LADDER = -6.1; // how far left of the middle the ladder starts

function bunks(k) {
  // Both rise one degree toward their edge, so that you leave them standing up and not nose down.
  const RISE = Math.tan(Math.PI / 180);
  /** A deck from `a` to `b` along the bench, starting at this height over the sea. Returns how high its far end is. */
  const deck = (name, a, b, t, wide, sea, made = 'wood') => {
    k.block({ name, ...strip(bed, (a + b) / 2, t), long: b - a + 1, wide, tilt: -1, made, top: sea + ((b - a) / 2) * RISE });
    return sea + (b - a) * RISE;
  };
  const at = (s, t) => strip(bed, s, t);
  const snow = (s, t) => bareSea(...bed.point(s, t).slice(0, 2));
  const first = snow(EDGE - 30, -5) + 0.03;
  // Snow has blown in under the bridge and up to the back of the top bunk, as wide as it is. Who misses the bridge still
  // gets up there, and nobody runs into the back of it.
  k.field({
    name: 'snow behind the bunks', ...at(EDGE - 18, -5), long: 24, wide: 20, made: 'powder',
    raise(a, t, y) {
      const s = a - 18; // meters before the edge
      const high = first + (s + 30) * RISE - 2260 - 0.02;
      const from = bareSea(...bed.point(EDGE + s, -5).slice(0, 2)) - 2260;
      const lane = Math.abs(t) < 1.7 ? 1 : smooth((s + 30) / 18);
      const off = Math.max(0, Math.abs(t) - 3.6);
      const ends = smooth((-6.2 - s) / 4) + (off === 0 ? 1 : 0);
      return y + ease(from + (high - from) * lane - 0.75 * off - y + 0.1, 0.2) * Math.min(1, ends);
    },
  });
  const up = deck('the log bridge', EDGE - 30, EDGE - 10, -5, 3.4, first);
  const top = deck('the top bunk', EDGE - 10, EDGE + 0.8, -5, 7, up);
  deck('the bottom bunk', EDGE - 6, EDGE + 2.6, 4.2, 7, snow(EDGE - 6, 4.2) + 0.03, 'powder');
  // The ladder: a log from the top bunk down to the snow. It begins low and in line with the left half of the bridge.
  const point = (s, t, sea) => [...bed.point(s, t).slice(0, 2), sea];
  k.rail({ name: 'the ladder', kind: 'log', sea: true, points: [point(EDGE - 7, LADDER, up + 0.16), point(EDGE - 3, LADDER, top + 0.3), point(EDGE + 1.2, LADDER, top + 0.1), point(EDGE + 17, LADDER, snow(EDGE + 17, LADDER) + 0.5)] });
  // Corner posts and a roof, so that it looks like what it is called. The roof is only there to look at.
  for (const [s, t] of [[EDGE - 9.6, -8.8], [EDGE + 0.6, -8.8], [EDGE - 9.6, -1.1], [EDGE + 0.6, -1.1]]) k.post({ name: 'bunk post', ...at(s, t), high: 5.4, trunk: 0.14, tone: 'wood', on: t < -8 ? -1 : 0 });
  k.box({ ...at(EDGE - 3.7, -5), long: 13, wide: 8, high: 0.25, on: 4.4, tone: 'wood' });
  k.box({ ...at(EDGE - 3.7, 0.6), long: 11.5, wide: 0.15, high: 0.5, on: 1.2, tone: 'wood' });
  k.extra({
    key: 'bunks', name: 'Bunk Beds', x: Math.round(at(EDGE).x), z: Math.round(at(EDGE).z),
    text: 'Two log decks, 4 m and 2 m up, and the top one is always taken.',
  });
  k.start('bunks', {
    ...at(EDGE - 62, -4), speed: 9, end: 85,
    lines: ['Over the log bridge and off the top bunk, 4 m.', 'Off the bottom bunk, 2 m, for whoever lost the toss.', 'Down the ladder: a log from the corner of the top bunk to the snow.', 'Past both of them on the right, where it only rolls over.'],
  });
  k.sign({ ...at(EDGE - 46, -10), text: 'Bunk Beds' });
}

// Pillow Fight: the same hill three times side by side. Every stack begins and ends at the same height.
const FIGHT = [
  { name: 'goose down', t: -15, noses: [18, 29.5, 41, 52.5, 64, 75.5], front: 2.1, tilt: 6, wide: 5 },
  { name: 'memory foam', t: 0, noses: [18, 37, 56, 75.5], front: 3.4, tilt: 4, wide: 5.5 },
  { name: 'the brick', t: 15, noses: [31, 75.5], front: 5, tilt: 0, wide: 6 },
];

function pillowFight(k) {
  for (const { name, t, noses, front, tilt, wide } of FIGHT) {
    for (const s of noses) pillow({ name, ...strip(fight, s, t), front, wide, tilt });
  }
  k.clear({ path: fight.along(-8, 130), half: 25 });
  for (const s of [22, 33, 46, 60, 72]) for (const t of [-7.6, 7.6]) k.tree({ ...strip(fight, s, t), tall: 8 + (s % 5) });
  // A start gate and a finish line, or nobody believes you.
  for (const t of [-22.5, -7.5, 7.5, 22.5]) {
    k.post({ name: 'gate post', ...strip(fight, 3, t), high: 1.2, trunk: 0.08, tone: 'wood' });
    k.post({ name: 'finish post', ...strip(fight, 100, t), high: 3, trunk: 0.08, tone: 'wood' });
  }
  k.wire({ points: [-22.5, -7.5, 7.5, 22.5].map((t) => [...fight.point(100, t).slice(0, 2), 2.9]), tone: 'dark' });
  k.dye({ points: [-22.5, 22.5].map((t) => fight.point(100, t).slice(0, 2)), wide: 0.25 });
  const m = strip(fight, 40);
  k.extra({ key: 'fight', name: 'Pillow Fight', x: Math.round(m.x), z: Math.round(m.z), text: 'Three stacks side by side, all the same height, and the loser carries the soup.' });
  k.start('fight', {
    ...strip(fight, 0), speed: 5, end: 105,
    lines: ['Left: six small ones, 2 m each, fast feet.', 'Middle: four of 3.4 m.', 'Right: two of 5 m with a long slope between them.', 'Bring a friend and go on three.'],
  });
  k.sign({ ...strip(fight, 2, -24.5), text: 'Pillow Fight' });
}

export function build(k) {
  fittedSheet(k);
  mattress(k);
  bunks(k);
  pillowFight(k);
}

export const parts = { get sheet() { return sheet; }, get bed() { return bed; }, get fight() { return fight; } };
