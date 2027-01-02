// The Woodshed: the forest north of Cutlery, where everything is made of wood. One way runs through it that everybody finds.
// Four more begin behind something, and nobody tells you about them.
//
// The hill falls 18 degrees here. So the way goes down in long bends, or you would come to every trunk at 90 km/h.

import { RAD } from '../../numbers.js';
import { hidden } from '../places.js';
import { head, onRun, smooth, wall } from './bits.js';

/** Half a circle around (x, z), from its east side to its west side. `side` is 1 when it goes around the south. */
const around = (x, z, side, r = 63, to = 180) => {
  const list = [];
  for (let a = 0; a <= to; a += 20) list.push([x + r * Math.cos(a * RAD), z + side * r * Math.sin(a * RAD)]);
  return list;
};
/** The way everybody finds: the Long Grain. Half circles, as round as people can hold them at 75 km/h. */
export const TRAIL = [[1860, 2834], ...around(1779, 2860, 1), ...around(1653, 2850, -1), ...around(1527, 2860, 1), ...around(1401, 2850, -1), ...around(1275, 2860, 1, 63, 80), [1246, 2924]];
/** And out of the forest, around the Servants' Stairs (park-stairs.js) and into their way to Button. */
const OUT = [[1246, 2924], [1210, 2933], [1174, 2952], [1144, 2984], [1124, 3024], [1113, 3068], [1109, 3112]];
/** In from the top of Pinch. */
const IN = [[1836, 3000], [1818, 2976], [1802, 2948], [1778, 2925]];
/** In from Kindling (pantry.js), across the back door. */
const SIDE = [[1908, 2902], [1882, 2894], [1858, 2886], [1842, 2882]];
/** Over to the Servants' Stairs. */
const OVER = [[1524, 2922], [1492, 2926], [1462, 2930], [1438, 2941], [1424, 2960], [1412, 2984]];

/** The four that nobody tells you about. `half` is how wide the gate is, and how far you may leave the way. */
export const SECRETS = [
  {
    key: 'mousehole', name: 'The Mousehole', half: 5,
    text: 'Behind the first thicket, and then only for people who weigh less than a cheese.',
    lines: ['Past the stack, and keep your elbows in.', 'Slide the cheese knife, hop the trap.', 'Come out on top of the hut without anybody having seen you.'],
    path: [[1849, 2846], [1820, 2828], [1786, 2812], [1752, 2802], [1718, 2792], [1686, 2784], [1652, 2786]],
  },
  {
    key: 'crawl', name: 'The Crawl Space', half: 5,
    text: 'Under the floor. Two hollow trees, and whatever fell down between the boards.',
    lines: ['Through both holes without touching the walls.', 'Around the inside of the second one.', 'Out of the last one with a half turn. It is dark in there, nobody will know.'],
    path: [[1752, 2918], [1720, 2915], [1684, 2910], [1645, 2911], [1604, 2918], [1568, 2922], [1534, 2923]],
  },
  {
    key: 'attic', name: 'The Attic', half: 5,
    text: 'Two beams above the snow. The second one ends where the hill has gone away.',
    lines: ['Off the roof of the hut and straight on.', 'Slide the lookout to its end, and then look down.', 'A flip off the last beam. It is what attics are for.'],
    path: [[1626, 2786], [1592, 2780], [1555, 2772], [1518, 2766], [1480, 2765], [1440, 2773], [1408, 2786]],
    rolls: (s) => -3 * smooth((s - 94) / 34) + 3 * smooth((s - 130) / 60), // a landing under the lookout,
  },
  {
    key: 'sparekey', name: 'The Spare Key', half: 5,
    text: 'Three teeth and a long shaft. It opens the back door.',
    lines: ['One trick for every tooth.', 'The long key from end to end.', 'Out through the back door and down to Button.'],
    path: [[1388, 2786], [1354, 2776], [1316, 2770], [1280, 2781], [1254, 2806], [1240, 2842], [1232, 2882], [1216, 2922]],
  },
];

/** Where the creek crosses the Long Grain. */
const CREEK = 882;

/** The carved one, as tall as a house. */
const MARTEN = { x: 1822, z: 2868 };

export const made = {};

export function shape(k) {
  // The way everybody takes comes last, so nobody notices on it where the others leave.
  for (const r of SECRETS) made[r.key] = k.run({ name: r.name, path: r.path, half: 3.5, blend: 10, calm: 22, groomed: false, rolls: r.rolls });
  made.grainin = k.run({ name: 'from Pinch into the Woodshed', path: IN, half: 7, blend: 13, calm: 24 });
  made.grainside = k.run({ name: 'from Kindling into the Woodshed', path: SIDE, half: 6, blend: 11, calm: 24 });
  made.over = k.run({ name: 'from the Woodshed to the stairs', path: OVER, half: 7, blend: 11, calm: 24 });
  made.grainout = k.run({ name: 'out of the Woodshed', path: OUT, half: 9, blend: 14, calm: 40, even: 0.6 });
  made.grain = k.run({ name: 'the Long Grain', path: TRAIL, half: 8, blend: 13, calm: 24 });
  k.clear({ path: [[1515, 2763], [1440, 2766]], half: 12 }); // whoever jumps off the lookout comes down somewhere here
  k.clear({ path: [[1352, 2774], [1312, 2770], [1284, 2778], [1258, 2800]], half: 12 });
  k.clear({ path: TRAIL, half: 12.5 });
  k.hedge({ path: TRAIL, near: 12, far: 23, apart: 4.4 }); // or nobody would believe that it is a forest
  k.hedge({ path: OUT.slice(0, 4), near: 14, far: 24, apart: 4.8 });
  for (const path of [IN, SIDE, OVER]) k.clear({ path, half: 9 });
  k.clear({ path: OUT, half: 14 });
  k.clear({ x: MARTEN.x, z: MARTEN.z, r: 15 });
  for (const r of SECRETS) {
    k.clear({ path: r.path, half: 7 });
    // Somebody has been here before you, often enough to leave a rut. It steers, and it holds an edge.
    k.dig({ name: 'a rut', path: r.path.slice(0, -1), half: 4.6, deep: 0.6, flat: 0.45, up: 0.25, fade: 14, groomed: true });
  }
  // A creek nobody hears in winter. The bridge goes over it, and whoever misses the bridge goes through it.
  const [a, b] = [at('grain', CREEK, -28), at('grain', CREEK, 28)];
  k.dig({ name: 'the quiet creek', path: [[a.x, a.z], [b.x, b.z]], half: 9, deep: (u) => 2.6 - 1.8 * Math.exp(-(((u - 28) / 11) ** 2)), flat: 0.2, fade: 12 });
}

/** A place on one of the ways: `s` meters along, `t` to the right, and the way it goes there. */
const at = (way, s, t = 0) => onRun(made[way], s, t);

/** A kicker of planks: it bends up to `up` degrees over the level and ends there. What you land on is the hill. */
function planks(k, place, { name, up, r = 9, half = 2.2 }) {
  const before = (d) => k.from(place.x, place.z, place.faces, -d);
  const a = before(3);
  const b = before(2);
  const back = r * (Math.sin(up * RAD) - Math.sin(Math.atan(k.sea(b.x, b.z) - k.sea(a.x, a.z))));
  const foot = before(back);
  const p = k.ramp({ name, x: foot.x, z: foot.z, faces: place.faces, half, wall: 1.5, made: 'wood', draw: (pen) => pen.arc(up, r).mark('lip') });
  p.cut = () => false; // snow lies against both sides, so nobody runs into them
  p.kind = 'planks'; // no jump of the park, so nobody draws blue lines on it
  return p;
}

/** A trunk you can slide. It lies in the snow along the way from `s` for `long` meters, `t` to the right, low enough
 * to ride onto it, and over it from the side. `lift` lets it rise in between: [share of the way, height]. */
function trunk(k, way, s, long, t, { name, wide = 0.42, high = 0.26, t2 = t, lift = null, kind = 'log' }) {
  const f = at(way, s, t);
  const e = at(way, s + long, t2);
  const points = [[f.x, f.z, 0.08]];
  if (lift) for (const [u, h] of lift) { const p = at(way, s + long * u, t + (t2 - t) * u); points.push([p.x, p.z, h]); }
  points.push([e.x, e.z, high]);
  return k.rail({ name, kind, wide, points, soft: Boolean(lift), made: 'wood', tone: 'bark' });
}

/** A wall of boards along the outside of a bend, from `s0` to `s1`. `side` is -1 on the left and 1 on the right. */
function boards(k, way, s0, s1, side, { name, r = 4.6, steep = 64, top = 1 }) {
  const path = [];
  for (let s = s0; s <= s1; s += 6) { const p = at(way, s, side * (made[way].half - 0.5)); path.push([p.x, p.z]); }
  if (side < 0) path.reverse();
  return wall(k, name, path, { r, steep, top, fade: 9, made: 'wood' });
}

/** A bank of snow along the outside of a bend, for everybody who comes too fast. */
function bank(k, way, s0, s1, side, name) {
  const path = [];
  for (let s = s0; s <= s1; s += 6) { const p = at(way, s, side * (made[way].half + 0.5)); path.push([p.x, p.z]); }
  if (side < 0) path.reverse();
  return wall(k, name, path, { r: 5.5, steep: 52, top: 1.2, fade: 10 });
}

/** A hollow trunk to ski through: two round walls that grow out of the snow, and a roof that is only a picture. */
function hollow(k, way, s, long, t, { name, r = 2.5, high = 1.2 }) {
  const a = at(way, s, t);
  const b = at(way, s + long, t);
  const steep = Math.acos(1 - high / r) / RAD;
  const run = r * Math.sin(steep * RAD);
  const drift = high / Math.tan(38 * RAD); // the snow that lies against it on the outside
  const p = k.sweep({
    name, path: [[a.x, a.z], [b.x, b.z]], step: 1, from: -run - 0.3 - drift, made: (_, u) => (Math.abs(u) < run + 0.3 ? 'wood' : 'groomed'), fade: 5,
    section: (pen) => pen.lineToHeight(high, 38).line(0.3, 0).line(0, -steep).arc(steep, r).line(0.3, 0).lineToHeight(0, -38),
  });
  const m = k.from(a.x, a.z, a.faces, long / 2);
  const faces = (Math.atan2(b.x - a.x, a.z - b.z) / RAD + 360) % 360;
  k.box({ x: m.x, z: m.z, faces, long: long - 3, wide: 2 * run + 1, high: 0.5, on: 3.2, tone: 'bark' }).name = `the roof of ${name}`;
  return p;
}

export function build(k) {
  grain(k);
  secrets(k);
  beside(k);
  hide(k);
  k.extra({ key: 'woodshed', name: 'The Woodshed', x: 1560, z: 2885, text: 'The forest north of Cutlery. Trunks to slide, a hut to ride over, a hollow tree to ride through. And it is said to have four more ways than people tell you.' });
  k.start('woodshed', { ...at('grain', 4), speed: 7, end: 940, lines: [
    'The Long Grain, from the doormats to the woodpecker, without touching anything that isn’t made of wood.',
    'Up the paneling, over the hut, through the hollow trunk.',
    'Look behind things.',
    'Out to the left after the axe, and you are at the top of the stairs.',
  ] });
}

function grain(k) {
  const g = (s, t) => at('grain', s, t);
  // Two doormats, for wiping your skis.
  trunk(k, 'grain', 34, 10, 3.4, { name: 'the doormat' });
  trunk(k, 'grain', 48, 10, -3.4, { name: 'the other doormat' });
  boards(k, 'grain', 76, 142, -1, { name: 'the paneling' });
  planks(k, g(298, -2.5), { name: 'the chopping block', up: 3 });
  hut(k);
  bank(k, 'grain', 374, 432, 1, 'the armchair');
  trunk(k, 'grain', 446, 18, -3, { name: 'the long trunk', wide: 0.6 });
  trunk(k, 'grain', 474, 11, 5.8, { name: 'the rocking chair', lift: [[0.3, 0.85], [0.6, 0.95]] });
  planks(k, g(518, 2.5), { name: 'the axe', up: -6, r: 11, half: 2.6 }); // in the middle of a bend, so it must not throw anybody in flow farther than the trees
  bank(k, 'grain', 580, 632, -1, 'the sofa cushion');
  hollow(k, 'grain', 644, 18, 0, { name: 'the hollow trunk' });
  pile(k, g(712, 4.5));
  boards(k, 'grain', 772, 838, 1, { name: 'the other paneling', r: 4.2, steep: 60 });
  bridge(k);
  planks(k, g(926, 0), { name: 'the woodpecker', up: 0, r: 12, half: 3 });
}

/** Snow up to the eaves on the side of the hill, and nothing under them on the other: over the roof, and off it. */
function hut(k) {
  const f = at('grain', 334, 6);
  const p = k.ramp({
    name: 'the woodcutter’s hut', x: f.x, z: f.z, faces: f.faces, half: 3, wall: 2.4, // the snow has drifted up against its sides
    made: (s) => (s < 4.5 ? 'groomed' : 'tin'),
    draw: (pen) => pen.arc(-7, 18).lineTo(12).mark('lip'),
  });
  p.kind = 'hut';
}

/** Split logs, stacked as high as your hip, with a board to ride up on. Tap the top one, or slide all of it. */
function pile(k, f) {
  k.ramp({ name: 'the wood pile', x: f.x, z: f.z, faces: f.faces, half: 1.7, wall: 0.4, made: 'wood', draw: (pen) => pen.arc(5, 8).line(1.2).arc(-8, 5).line(4) });
}

/** One wide board from one side of the creek to the other. */
function bridge(k) {
  const a = at('grain', CREEK - 13, 6);
  const b = at('grain', CREEK + 13, 6);
  k.rail({ name: 'the bridge', kind: 'box', wide: 1.5, made: 'wood', tone: 'wood', points: [[a.x, a.z, 0.06], [b.x, b.z, 0.1]] });
}

function secrets(k) {
  // The Mousehole
  trunk(k, 'mousehole', 40, 9, 0, { name: 'the cheese knife' });
  planks(k, at('mousehole', 82), { name: 'a mousetrap', up: 1, half: 1.8 });
  trunk(k, 'mousehole', 122, 12, 0, { name: 'the whisker' });
  planks(k, at('mousehole', 172), { name: 'the other mousetrap', up: -5, half: 1.8 });
  // The Crawl Space
  hollow(k, 'crawl', 30, 12, 0, { name: 'the first hole', r: 2.1, high: 1 });
  planks(k, at('crawl', 56), { name: 'the loose floorboard', up: 0, half: 1.8 });
  hollow(k, 'crawl', 128, 16, 0, { name: 'the second hole', r: 2.1, high: 1 });
  trunk(k, 'crawl', 102, 10, 0, { name: 'the drain' });
  // The Attic
  shelf(k, 'attic', 26, 6.5, { name: 'the first beam' }); // short enough that somebody who only steers can stand what comes after it
  shelf(k, 'attic', 76, 11, { name: 'the lookout' });
  planks(k, at('attic', 140), { name: 'the skylight', up: -6, half: 1.8 });
  // The Spare Key
  planks(k, at('sparekey', 30), { name: 'the first tooth', up: 0, half: 2 });
  planks(k, at('sparekey', 64), { name: 'the second tooth', up: 0, half: 2 });
  planks(k, at('sparekey', 160), { name: 'the third tooth', up: 4, half: 2 });
  bank(k, 'sparekey', 92, 150, 1, 'the bow of the key');
  trunk(k, 'sparekey', 194, 24, 0, { name: 'the long key', wide: 0.55 });
}

/** A beam that starts on the snow and stays nearly level while the hill falls away under it. At its end you drop. */
function shelf(k, way, s, long, { name }) {
  const a = at(way, s);
  const b = at(way, s + long);
  const high = k.sea(a.x, a.z) + 0.08;
  k.rail({ name, kind: 'box', wide: 1.1, made: 'wood', tone: 'wood', sea: true, points: [[a.x, a.z, high], [b.x, b.z, high - long * 0.12]] });
}

/** Small soft things between the big ones: [way, meters along it, side]. There is always one within the next four
 * seconds. In the bends they lie on the inside, so they throw you along the way and not out of it. */
const HITS = [
  ['grain', 24, 1], ['grain', 44, 1], ['grain', 66, 1], ['grain', 84, 1], ['grain', 104, 1], ['grain', 124, 1], ['grain', 148, 1], ['grain', 176, 1], ['grain', 196, 1],
  ['grain', 218, 1], ['grain', 238, -1], ['grain', 256, -1], ['grain', 272, -1], ['grain', 290, -1], ['grain', 312, -1], ['grain', 330, -1], ['grain', 352, -1], ['grain', 374, -1],
  ['grain', 396, -1], ['grain', 420, -1], ['grain', 438, -1], ['grain', 462, 1], ['grain', 492, 1], ['grain', 512, 1], ['grain', 536, 1], ['grain', 556, 1], ['grain', 576, 1],
  ['grain', 600, 1], ['grain', 620, 1], ['grain', 672, -1], ['grain', 690, -1], ['grain', 708, -1], ['grain', 730, -1], ['grain', 746, -1], ['grain', 768, -1], ['grain', 788, -1],
  ['grain', 808, -1], ['grain', 830, -1], ['grain', 848, -1], ['grain', 866, 1], ['grain', 898, 1], ['grain', 912, 1], ['grain', 934, 1], ['grain', 952, 1], ['grain', 974, 1],
  ['over', 24, 1], ['over', 44, -1], ['over', 66, 1], ['over', 88, -1], ['over', 110, 1], ['grainin', 24, 1], ['grainin', 40, -1], ['grainin', 58, 1], ['grainside', 20, 1], ['grainside', 46, -1],
  ...Array.from({ length: 17 }, (_, i) => ['grainout', 14 + i * 15, i % 2 ? -1 : 1]),
];

function beside(k) {
  HITS.forEach(([way, s, side], i) => {
    const slow = way === 'grainout' || way === 'grainside';
    // Nobody has put them there, so they don't stand in a row, and no two are alike.
    const far = [0.88, 0.66, 0.8, 0.58, 0.84, 0.7][i % 6]; // and the closer to the middle, the lower
    const out = made[way].half * far;
    const high = (slow ? 0.9 : 1.15) * far + 0.2 * [0.9, 0.1, 0.5, 0, 1, 0.3, 0.7][i % 7];
    head(k, { name: 'a snowed-in stump', ...at(way, s + [0, 4, -3, 2, -5][i % 5], side * out), high, long: high * (slow ? 7 : 8.6), wide: 2.6 + high, made: 'groomed' });
  });
  k.post({ name: 'the big marten', x: MARTEN.x, z: MARTEN.z, high: 6, trunk: 0.75, tone: 'wood' });
  k.sign({ ...at('grain', 10, 9), faces: 40, text: 'The Woodshed', number: 0 });
  k.sign({ ...at('grainin', 4, 8), faces: 130, text: 'The Woodshed', number: 0 });
  k.sign({ ...at('over', 6, -8), faces: 90, text: 'The Servants’ Stairs', number: 0 });
}

/**
 * What stands in front of the four beginnings. From the Long Grain you see the thing, and the trees behind it. You do not
 * see that there is room between them. At every one a small carved marten sits and looks the right way.
 */
function hide(k) {
  // A stack of split logs in front of the Mousehole, and trees so close that nobody looks for a way in there.
  k.block({ name: 'the long stack', ...at('grain', 17, -11), long: 7, wide: 1.4, high: 1.7, made: 'wood' }).unseen = true; // a model shows it (view/things/zones.js)
  k.thicket({ x: 1806, z: 2850, faces: 0, long: 26, wide: 30, apart: 3.5, also: true });
  k.thicket({ x: 1838, z: 2822, faces: 300, long: 30, wide: 12, apart: 3.5, also: true });
  // The stump of the tree that the hollow trunk was. The Crawl Space begins behind it.
  const stump = { x: 1721.5, z: 2906.5 };
  k.post({ name: 'the great stump', x: stump.x, z: stump.z, high: 2.6, trunk: 1.5, tone: 'bark' });
  k.thicket({ x: 1694, z: 2886, faces: 270, long: 40, wide: 26, apart: 3.5, also: true });
  k.thicket({ x: 1716, z: 2932, faces: 285, long: 44, wide: 18, apart: 3.5, also: true });
  // The Attic begins behind the hut, straight on from its roof. The trees leave just enough room.
  k.thicket({ x: 1598, z: 2766, faces: 270, long: 46, wide: 14, apart: 3.5, also: true });
  k.thicket({ x: 1566, z: 2796, faces: 285, long: 34, wide: 18, apart: 3.5, also: true });
  // The Spare Key: under the mat, behind the smallest house in the forest.
  const loo = at('grain', 750, 14.5);
  k.house({ name: 'the outhouse', x: loo.x, z: loo.z, faces: loo.faces, long: 1.9, wide: 1.7, high: 2.3, gable: 30 }).unseen = true;
  k.thicket({ x: 1352, z: 2792, faces: 285, long: 34, wide: 16, apart: 3.5, also: true });
  k.thicket({ x: 1374, z: 2764, faces: 285, long: 40, wide: 14, apart: 3.5, also: true });
  for (const r of SECRETS) {
    const p = at(r.key, 26, 4.6);
    k.post({ name: 'a small marten', x: p.x, z: p.z, high: 1.1, trunk: 0.12, tone: 'wood' });
    Object.assign(k.extra({ key: r.key, name: r.name, ...pick(at(r.key, made[r.key].length * 0.45)), text: r.text }), { level: 'black', secret: true });
    hidden.add(r.key);
    k.start(r.key, { ...at(r.key, 3), speed: 8, end: made[r.key].length - 10, lines: r.lines });
  }
}

const pick = ({ x, z }) => ({ x, z });
