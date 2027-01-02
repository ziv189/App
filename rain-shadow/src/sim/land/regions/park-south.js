// The south side of Salt Lick Park: three lines of jumps in which every landing is the run-in of the next one, and one gap
// that is almost too far. None of it is in the bible.
//
// The hill decides what goes where. Its upper half falls 17 degrees, so you get faster from jump to jump whether you want
// to or not: that is where the hard line and the long gap are. Its lower half falls 10, and there the easy line and the
// medium one lie side by side. Every lane is 28 m wide or more, with 20 m of free snow to the next.

import { RAD } from '../../numbers.js';
import { mapX, mapZ } from '../map.js';
import { kicker } from './park-jumps.js';
import { gate, head, lip } from './bits.js';
import { steel, step } from './park-rails.js';

const WEST = 270;

/**
 * A lane of jumps, drawn from the side in one go. For each jump: `run` [meters, angle] down to it, `lead` how much nearly
 * level snow lies before the lip, `gap`, `lip` and `r` the kicker, `down` how steep the landing is and `land` how long.
 */
const LANES = {
  starters: {
    name: 'Starters', x: 1500, z: 3556, half: 14, speed: 8, level: -4, out: [60, -2.5],
    jumps: [
      { run: [14, -15.1], lead: 10, gap: 5, lip: 11, r: 12, down: 25, land: 20 },
      { run: [10, -6.7], lead: 11, gap: 9, lip: 10, r: 14, down: 27, land: 27 },
      { run: [10, -3], lead: 12, gap: 11, lip: 10, r: 15, down: 28, land: 29 },
      { run: [10, -3], lead: 12, gap: 12, lip: 9, r: 15, down: 28, land: 30 },
    ],
  },
  mains: {
    name: 'Main Course', x: 1776, z: 3600, half: 16, blend: 15, speed: 9, level: -3, out: [60, -0.75],
    jumps: [
      { run: [20, -21.9], lead: 14, gap: 20, lip: 18, r: 16, down: 34, land: 32 },
      { run: [10, -22], lead: 18, gap: 33, lip: 14, r: 27, down: 38, land: 46, flat: 0.4 },
      { run: [10, -3], lead: 20, gap: 40, lip: 11, r: 32, down: 40, land: 54, flat: 0.4 },
    ],
  },
  flambe: {
    name: 'Flambé', x: 2190, z: 3664, half: 19, blend: 24, speed: 8, level: -5, out: [110, -7.25],
    jumps: [
      { run: [78, -14.1], lead: 18, gap: 28, lip: 26, r: 23, down: 38, land: 40 },
      { run: [18, -3], lead: 25, gap: 50, lip: 20, r: 38, down: 42, land: 50, flat: 0.42 },
      { run: [18, -3], lead: 28, gap: 62, lip: 17, r: 50, down: 42, land: 76, flat: 0.2 },
    ],
  },
  lastcall: {
    name: 'Last Call', x: 2335, z: 3740, half: 23, blend: 34, speed: 6, level: -8, out: [120, -11], top: [85, -5],
    jumps: [
      { run: [240, -19.6], lead: 40, gap: 93, lip: 28, r: 46, down: 42, land: 58 },
    ],
  },
};

const WORDS = {
  starters: {
    text: 'Easy. Four small jumps, each landing rolls you into the next one.',
    lines: ['All four without touching anything.', 'A grab on every one.', 'A 180 on every one: forward, backward, forward, backward.', 'Start on a box instead, left or right of the first jump.'],
  },
  mains: {
    text: 'Medium. Three jumps, and every one is bigger than the last.',
    lines: ['Just roll. The speed is right by itself.', '360, 540, 720.', 'One flip, one spin, one cork.', 'Down the baguette first, then the jumps.'],
  },
  flambe: {
    text: 'Hard. Three big ones in a row, and the last one is a 60 meter flight. Pop on every one.',
    lines: ['All three, straight, on your feet.', 'A double on the second, and a bigger one on the third.', 'Spin left, spin right, then both at once.'],
  },
  lastcall: {
    text: 'Almost too far. Get into a crouch at the top, stay in it until the lip, and pop. Anything less and you come up short.',
    lines: ['Make it.', 'Make it with a grab.', 'Make it again with a backflip, so that everybody knows it was no accident.'],
  },
};

/** How hard each of them is, for the map and the gates: green, blue, red, black. First Bite (park-firstbite.js) is the green one. */
const LEVEL = { starters: 'blue', mains: 'red', flambe: 'black', lastcall: 'black' };

/** At which of its jumps a lane has its star on the map, so that no two names touch. */
const DOT = { starters: 2, mains: 0, flambe: 1, lastcall: 0 };

/** What the drawing says about each jump: meters from the start of the lane to its lip. */
const lips = {};
/** And how long all of it is. */
const ends = {};

/** Groomed ways in and out. Nobody should have to look for the next thing, or meet a tree behind a landing. */
const WAYS = [
  // From Button Shack along the top. It can't fall much, because Flambé begins only 11 m lower, so it falls evenly.
  { name: 'the long table', path: [[2138, 3300], [2143, 3370], [2150, 3440], [2155, 3510], [2166, 3570], [2182, 3625], [2192, 3658]], half: 11, blend: 18, calm: 60, even: 1 },
  // Whoever starts at the shack without any speed takes this one: down beside The Spill, and no poling.
  { name: 'the dumbwaiter', path: [[2096, 3402], [2086, 3440], [2066, 3486], [2036, 3532], [1998, 3570]], half: 10, blend: 16, calm: 40, even: 0.6 },
  // In long bends down to the two smaller lines.
  { name: 'the back stairs', path: [[2176, 3528], [2146, 3546], [2106, 3566], [2050, 3586], [1996, 3572], [1952, 3546], [1900, 3540], [1866, 3566], [1832, 3590], [1794, 3600]], half: 10, blend: 15, calm: 24 },
  { name: 'the side door', path: [[1870, 3556], [1820, 3540], [1760, 3532], [1690, 3534], [1620, 3544], [1560, 3554], [1506, 3556]], half: 9, blend: 14, calm: 24 },
  // And out: everything comes together at the foot of Button.
  { name: 'out of Last Call', path: [[1700, 3740], [1620, 3738], [1550, 3722], [1490, 3700], [1430, 3682]], half: 15, blend: 20, calm: 30 },
  { name: 'out of Flambé', path: [[1560, 3664], [1490, 3668], [1430, 3676], [1360, 3678], [1296, 3662], [1244, 3632], [1200, 3594]], half: 15, blend: 20, calm: 30 },
  { name: 'out of Main Course', path: [[1400, 3600], [1350, 3600], [1290, 3596], [1230, 3584], [1196, 3574]], half: 15, blend: 16, calm: 30 },
];

/** The last way home. It is drawn when the lanes are there, because it starts as deep as they end, and falls evenly from there. */
const HOME = { name: 'the way to Button', path: [[1214, 3577], [1190, 3566], [1154, 3536], [1128, 3470], [1116, 3390], [1110, 3310], [1108, 3262]], half: 14, blend: 18, calm: 50, even: 1 };

/** The runs as they came out, for whatever stands beside them (park-beside.js). */
export const made = {};

export function shape(k) {
  const way = (w) => {
    made[w.name] = k.run(w);
    k.clear({ path: w.path, half: w.half + 13 });
  };
  WAYS.forEach(way);
  for (const key in LANES) {
    const l = LANES[key];
    const drawn = k.line({
      name: `under ${l.name}`, x: l.x, z: l.z, faces: WEST, half: l.half, blend: l.blend ?? 20, fit: false,
      draw(p) {
        p.line(...(l.top ?? [10, l.jumps[0].run[1]]));
        l.jumps.forEach((j, i) => {
          const soft = 14 + j.gap * 0.9;
          p.arc(j.run[1], soft).line(j.run[0]).arc(j.level ?? l.level, soft).line(j.lead).mark(`lip${i}`).line(j.gap * 0.62).arc(6 - j.down, 10 + j.gap * 0.7).line(j.land);
        });
        const last = l.jumps.at(-1);
        return p.arc(l.out[1], 24 + last.gap * 0.6).line(l.out[0]);
      },
    });
    lips[key] = l.jumps.map((_, i) => drawn.marks[`lip${i}`].s);
    ends[key] = drawn.length;
    k.clear({ path: [[l.x + 20, l.z], [l.x - drawn.length - 60, l.z]], half: l.half + 12 });
  }
  way(HOME);
}

/** Steel beside the first jumps of the two smaller lines: [lane, meters from its start, meters to the right, what]. */
function steelBeside(k) {
  const s = { ...LANES.starters, faces: WEST };
  const m = { ...LANES.mains, faces: WEST };
  step(k, s, { s: 16, t: 9, half: 1.5, lip: 2 });
  steel(k, s, { name: 'the bread board', flush: true, kind: 'box', wide: 0.9, s: 16, t: 9, points: [[0, 0, 0.35], [9, 0, 0.4]] });
  step(k, s, { s: 16, t: -9, half: 1.5, lip: 2 });
  steel(k, s, { name: 'the banana', flush: true, kind: 'round', soft: true, s: 16, t: -9, points: [[0, 0, 0.42], [3, 0, 0.95], [6, 0, 0.95], [9.5, 0, 0.35]] });
  step(k, m, { s: 16, t: -10, half: 1.6, lip: 2 });
  steel(k, m, { name: 'the baguette', flush: true, kind: 'box', wide: 0.5, tone: 'dark', s: 16, t: -10, points: [[0, 0, 0.45], [5, 0, 0.5], [9, 0, 0.35], [14, 0, 0.5]] });
  step(k, m, { s: 16, t: 10, half: 1.5, lip: 2 });
  steel(k, m, { name: 'the skewer', flush: true, kind: 'round', s: 16, t: 10, points: [[0, 0, 0.42], [12, 0, 0.5]] });
}

/** Between the easy and the medium line: up one side, over, and you are in the other one. */
function divider(k) {
  const points = [];
  for (let x = 1470; x >= 1290; x -= 15) points.push([x, 3577, 2.9 * Math.min(1, (1485 - x) / 40, (x - 1275) / 40)]);
  k.ridge({ name: 'The Divider', path: points, left: 30, right: 30, round: 2.2, toe: 3, made: 'groomed' });
  k.extra({ key: 'divider', name: 'The Divider', x: 1380, z: 3577, text: 'A spine 180 m long between Starters and Main Course. Jump from one line into the other, as often as you like.' });
  k.start('divider', { x: 1500, z: 3568, faces: 262, speed: 9, end: 230, lines: [
    'Up the side, over the top, and down into the other line.',
    'There and back again, four or five times before it ends.',
    'Turn a 180 on the way over and take the next one backward.',
  ] });
}

/**
 * A second thing at every jump of the two smaller lines, for whoever wants it smaller: steel in Starters that ends where the
 * landing begins, and a low kicker in Main Course over the same landing. [lane, jump, meters to the right]
 */
const CHOICE = [['starters', 1, -10.5], ['starters', 2, 10.5], ['starters', 3, -10.5], ['mains', 0, 12], ['mains', 1, -12.5], ['mains', 2, 12.5]];

function choice(k) {
  for (const [key, i, t] of CHOICE) {
    const l = { ...LANES[key], faces: WEST };
    const j = l.jumps[i];
    const edge = lips[key][i] + j.gap * 0.62; // here the snow falls away
    if (key === 'starters') {
      const long = i === 2 ? 9 : 7.5;
      step(k, l, { s: edge + 1 - long, t, half: 1.5, lip: 3 });
      if (i === 2) steel(k, l, { name: 'the rolling stick', flush: true, kind: 'round', s: edge + 1 - long, t, points: [[0, 0, 0.42], [long, 0, 0.6]] });
      else steel(k, l, { name: 'a butter board', flush: true, kind: 'box', wide: 0.6, s: edge + 1 - long, t, points: [[0, 0, 0.35], [long, 0, 0.55]] });
    } else {
      const at = k.from(l.x, l.z, WEST, edge - j.gap * 0.16, t);
      lip(k, { name: 'a side order', ...at, faces: WEST, half: 2.4, soft: 1.6, up: 9, high: 0.75, out: 1.4, ragged: 0, size: 0.6, made: 'salted' });
    }
  }
}

/** Soft bumps along both edges of the lanes: on the first run-in, and where the last landing has let go of you. */
function edges(k) {
  for (const key in LANES) {
    const l = LANES[key];
    const first = lips[key][0];
    const last = l.jumps.at(-1);
    const list = [];
    for (let s = 14; s < first - 34; s += 24) list.push(s);
    for (let s = lips[key].at(-1) + last.gap + last.land + 26; s < ends[key] - 8; s += 24) list.push(s);
    list.forEach((s, i) => head(k, { name: 'side hit', ...k.from(l.x, l.z, WEST, s, (i % 2 ? -1 : 1) * (l.half - 3)), faces: WEST, high: 1.1, long: 11, wide: 3.6, made: 'groomed' }));
  }
}

/** Soft bumps at the edges of the ways in and out: [run, meters along it, side]. */
const BUMPS = [
  ['the back stairs', 90, 1], ['the back stairs', 170, -1], ['the back stairs', 250, 1], ['the back stairs', 330, -1],
  ['the side door', 90, 1], ['the side door', 180, -1], ['the side door', 270, 1],
  ['out of Flambé', 170, -1], ['out of Flambé', 260, 1],
];

function bumps(k) {
  for (const [run, s, side] of BUMPS) {
    const p = made[run].point(s, side * (made[run].half - 1.5));
    k.lump({ name: 'side hit', x: mapX(p.x), z: mapZ(p.z), faces: (Math.atan2(p.fx, -p.fz) / RAD + 360) % 360, long: 8.5, wide: 3.6, high: 1.2, kind: 'hill', made: 'groomed', drawn: false });
  }
}

export function build(k) {
  bumps(k);
  // Straight on from the big ones it has to stay open too: nobody steers well at 100 km/h.
  k.clear({ path: [[1700, 3740], [1240, 3740]], half: 30 });
  k.clear({ path: [[1400, 3600], [1120, 3600]], half: 28 });
  k.clear({ path: [[1600, 3664], [1240, 3664]], half: 30 });
  divider(k);
  steelBeside(k);
  edges(k);
  for (const key in LANES) {
    const l = LANES[key];
    l.jumps.forEach((j, i) => {
      const at = k.from(l.x, l.z, WEST, lips[key][i]);
      const big = j.gap / 32;
      kicker(k, {
        name: l.jumps.length > 1 ? `${l.name} ${i + 1}` : l.name, x: at.x, z: at.z, faces: WEST, gap: j.gap, lip: j.lip, r: j.r,
        half: 4 + 2.3 * big, deck: 6 + 2.8 * big, land: 9 + 3.2 * big, flat: j.gap * (j.flat ?? 0.5), round: 8 + 22 * big, down: j.down, fade: 12 + 48 * big,
      });
    });
    if (key === 'lastcall') k.brave({ x0: l.x - lips[key][0] - 12, x1: l.x + 20, z0: l.z - l.half, z1: l.z + l.half });
    k.extra({ key, name: l.name, x: l.x - lips[key][DOT[key]], z: l.z, text: WORDS[key].text }).level = LEVEL[key];
    if (key !== 'lastcall') gate(k, { ...l, faces: WEST }, 7, l.half + 5.5, LEVEL[key]);
    k.start(key, { x: l.x - 2, z: l.z, faces: WEST, speed: l.speed, end: lips[key].at(-1) + 30, lines: WORDS[key].lines });
    const sign = k.from(l.x, l.z, WEST, 4, l.half - 3);
    k.sign({ ...sign, faces: 90, text: l.name, number: 0 });
  }
  choice(k);
}
