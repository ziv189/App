// Delicates, then Spin Cycle, then The Lint Trap: the north side of The Front, one after the other.

import { bump, drawn, on } from './front-tools.js';

const FIELD = { x: 2096, z: 1721, faces: 265, long: 124, wide: 31 };
const GULLY = [[1956, 1676], [1922, 1652], [1870, 1634], [1800, 1616], [1730, 1604], [1660, 1598], [1590, 1590], [1522, 1582]];
const TRAP = { x: 1504, z: 1582 };
const WEST = 270;

export function shapeSpin(k, made) {
  k.run({ name: 'the way into Delicates', path: [[2214, 1806], [2216, 1762], [2204, 1728], [2176, 1715]], half: 6, blend: 20, calm: 40 });
  made.bed = k.run({ name: 'under Delicates', path: [[2194, 1713.5], [2170, 1715], [2132, 1717.8], [2096, 1721], [2034, 1715], [1990, 1708], [1965, 1684]], half: 15, blend: 24, calm: 40 });
  // The shoulder between the two ways down, taken off so nobody gets thrown across both.
  k.hill({ name: 'shoulder', x: 2204, z: 1768, wide: 15, long: 36, high: -5, top: 0.15 });
  // The gully was there before the resort. Somebody only took the bumps out of its floor.
  made.gully = drawn(k, { name: 'under Spin Cycle', path: GULLY, half: 8, blend: 32, groomed: false, draw: (p, long) => p.line(20, -14).arc(-18, 80).line(long) });
  k.dig({ name: 'Spin Cycle', path: GULLY, half: 16, deep: 3.1, up: 3.4, flat: 0.22, fade: 24, groomed: true });
  k.level({ name: 'under The Lint Trap', ...TRAP, faces: WEST, long: 46, wide: 48, blend: 20, tilt: 3, lift: 4, groomed: true });
  made.trapOut = k.line({ name: 'out of The Lint Trap', x: TRAP.x - 23, z: TRAP.z, faces: WEST, half: 12, blend: 18, draw: (p) => p.line(3, -3).arc(-30, 12).mark('landing').line(62).arc(-15, 70).line(12) });
  // ...and back to the others.
  k.run({ name: 'the way out of The Lint Trap', path: [[1412, 1584], [1375, 1612], [1345, 1680], [1315, 1770], [1275, 1850], [1228, 1926]], half: 7, blend: 11, rolls: (s, long) => 0.5 * (1 - Math.cos((Math.round(long / 34) * 2 * Math.PI * s) / long)) });
}

export function buildSpin(k, made) {
  buildDelicates(k);
  buildHits(k, made.gully);
  buildTrap(k);
}

// --------------------------------------------------------------------------------------------- Delicates

const BUMPS = [-34, 4, 42]; // where the three air bumps are, along the field

function buildDelicates(k) {
  const long = 4.8;
  const wide = 3.8;
  k.field({
    name: 'Delicates', ...FIELD, made: 'hardpack', size: 0.8,
    raise(s, t, y) {
      const off = Math.abs(t);
      if (off < 2) return y;
      const edge = Math.min(1, (off - 2) / 1.2) * Math.min(1, (FIELD.wide / 2 - off) / 1.5) * Math.min(1, (FIELD.long / 2 - Math.abs(s)) / 8);
      const u = t / wide;
      const row = Math.floor(u) & 1;
      const across = Math.sin((u - Math.floor(u)) * Math.PI);
      return y + 0.2 * edge * across * across * (1 + Math.cos((s / long) * Math.PI * 2 + row * Math.PI));
    },
  });
  BUMPS.forEach((s, i) => {
    // Straight on from the last bump leads back to the run.
  k.clear({ path: [[2000, 1712], [1930, 1708], [1860, 1712], [1780, 1745]], half: 27 });
  const p = k.from(FIELD.x, FIELD.z, FIELD.faces, s);
    const up = 13 + i * 3;
    const bump = k.ramp({ name: 'air bump', x: p.x, z: p.z, faces: FIELD.faces, half: 2, wall: 1.1, draw: (pen, a) => pen.arc(a + up, 8).mark('lip').line(0.4).arc(a - 26, 1.6).line(8) });
    const lip = (t) => {
      const q = k.from(p.x, p.z, FIELD.faces, bump.marks.lip.s, t);
      return [q.x, q.z];
    };
    k.dye({ points: [lip(-2), lip(2)] });
  });
  k.sign({ x: 2176, z: 1696, faces: 90, number: 13, text: 'Delicates' });
  const p = k.from(FIELD.x, FIELD.z, FIELD.faces, -96, 0);
  k.start('delicates', {
    x: p.x, z: p.z, faces: FIELD.faces, speed: 5, end: 160,
    lines: [
      'Zip the lane in the middle, over all three air bumps.',
      'Left or right of it: nothing but moguls, all the way down.',
      'Throw a daffy off the last bump for the old-timers on the chair.',
      'The groomed run goes past on the left. Nobody will say anything.',
    ],
  });
}

// --------------------------------------------------------------------------------------------- Spin Cycle

function buildHits(k, gully) {
  for (let i = 0; i < 8; i++) {
    const big = i % 4 === 3;
    bump(k, gully, 50 + i * 48, i % 2 ? -8.8 : 8.8, { name: `Spin Cycle ${i + 1}`, up: big ? 14 : 12, r: 46, half: 1.9, side: 3.4, turn: 20 });
  }
  const sign = on(gully, 8, 15);
  k.sign({ x: sign.x, z: sign.z, faces: 90, number: 12, text: 'Spin Cycle' });
  k.clear({ path: GULLY, half: 32 });
  const p = on(gully, 4);
  k.start('spincycle', {
    x: p.x, z: p.z, faces: p.faces, speed: 7, end: 390,
    lines: [
      'Swing from bank to bank, as high as you like. They are round.',
      'Link all eight hits: right, left, right, left. Each one throws you at the next.',
      'Stay on the floor and watch the walls go by.',
      'It all ends up in The Lint Trap. So do you.',
    ],
  });
}

// --------------------------------------------------------------------------------------------- The Lint Trap

const FOOT = 14; // from the middle of the bowl to where its walls begin

/** Part of the round wall, from one compass way to another as seen from the middle. */
function wall(k, from, to) {
  const path = [];
  for (let i = 0; i <= 10; i++) {
    const a = ((from + ((to - from) * i) / 10) * Math.PI) / 180;
    path.push([TRAP.x + Math.sin(a) * FOOT, TRAP.z - Math.cos(a) * FOOT]);
  }
  k.sweep({
    name: 'The Lint Trap', path, step: 0.5, from: 0, fade: 11,
    section: (p) => p.arc(66, 6.5).mark('lip').lineToHeight(4.2).arc(0, 0.3).line(2).lineToHeight(0, -40),
  });
}

function buildTrap(k) {
  // Seen along its path a wall is on the right, so one runs clockwise backward and the other forward.
  wall(k, 62, -66);
  wall(k, 246, 118);
  k.ramp({ name: 'the way out', x: TRAP.x - 7, z: TRAP.z, faces: WEST, half: 5, wall: 4, draw: (p, a) => p.arc(a + 12, 50).mark('lip') });
  const LINES = [
    'Drop in over the waterfall and carve the wall all the way round.',
    'Straight across and out over the lip. The landing is long and steep.',
    'Pump from wall to wall until you are out of speed. Nobody is waiting.',
    'Come in on the right, take the wall, and leave over the lip sideways.',
  ];
  k.extra({ key: 'trap', name: 'The Lint Trap', ...TRAP, text: 'A round snow bowl at the bottom of Spin Cycle. Everything that comes out of it ends up in here.', lines: LINES });
  k.sign({ x: TRAP.x + 24, z: TRAP.z - 22, faces: 90, text: 'The Lint Trap' });
  k.clear({ ...TRAP, r: 36 });
  k.start('trap', { x: 1572, z: 1591, faces: 290, speed: 6, end: 120, lines: LINES });
}
