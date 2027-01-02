// The sheet of the park: the same paper, three times closer. Seven headings with a line each, and everything there is in
// those seven parts. Where the headings stand is chosen by hand: on both sides, where nothing is built.

import { mapX, mapZ } from '../../sim/land/map.js';
import { extras, lifts, spots, stops } from '../../sim/land/places.js';
import { pieces } from '../../sim/land/pieces.js';
import { ways } from '../../sim/secrets.js';
import { arrange } from './arrange.js';
import { entries } from './layout.js';
import { inPark, LEVELS, PARK, ZONES, zoneOf } from './zones.js';

const EDGE = { left: 30, top: 30, right: 30, bottom: 30 };
const HEAD = 56; // meters high: the headings...
const TEXT = 24; // ...and the line under them
const ROW = 27;
const UP = 32; // meters
const ROOM = 700; // pixels: on a smaller sheet only the names of one part show

/** Where the headings begin, and how they and their lines are broken. */
const AT = {
  shed: [1010, 2700, ['The Woodshed'], ['The forest. Everything is of wood, and some ways are on no map.']],
  stairs: [668, 2880, ['The Servants’', 'Stairs'], ['Rails, stairs, ledges,', 'and ways across.']],
  arena: [668, 3105, ['The Bake-Off'], ['Competitions: three runs,', 'eight names, one winner.']],
  pipes: [668, 3290, ['Deep Sink'], ['Walls of seven meters,', 'and a small pipe to learn in.']],
  lanes: [668, 3475, ['Four Lanes'], ['From your first jump to', 'the biggest, side by side.']],
  air: [2285, 3600, ['Big Air'], ['The long flights,', 'for the big points.']],
  courses: [1090, 3890, ['Seven Courses'], ['Jumps and rails in one long run.']],
};

export const ZONE_ORDER = ZONES.map((z) => z.key);

/** Everything in the park, and secrets only if somebody has found them. */
export function gatherPark(found = () => false) {
  const here = (p) => inFrame(p.X, p.Z);
  const list = [
    ...spots.filter((p) => p.region === 'park'),
    ...stops.filter(here),
    ...lifts.filter((p) => here(p) && inFrame(p.toX, p.toZ)),
    ...extras.filter((p) => inPark(p.X, p.Z) && !ways.some((w) => w.key === p.key)),
    ...ways.filter((w) => found(w.key)).map(star),
  ];
  return entries(list).map((p) => ({
    ...p, ...before(p), region: zoneOf(p.key, p.X, p.Z).key, main: ZONES.some((z) => z.main === p.key), level: LEVELS[p.key] ?? '', secret: Boolean(p.place.secret),
  }));
}
/** From so close a dot would lie on top of the jump it belongs to. So it stands a little further up, where you come from. */
function before({ name }) {
  let first = null;
  for (const p of pieces) if (p.lip && p.frame && p.name.startsWith(name) && (!first || p.lip.x > first.lip.x)) first = p;
  return first && { X: mapX(first.lip.x) - first.frame.fx * UP, Z: mapZ(first.lip.z) - first.frame.fz * UP };
}

/** A secret has a star where its beginning is. Nobody is taken there: you have to ski in yourself. */
const star = ({ key, name, text, x, z }) => ({ kind: 'extra', key, name, region: 'park', secret: true, X: mapX(x), Z: mapZ(z), text, lines: ['The star is where it begins. No map takes you there, you have to ski in.'] });
const inFrame = (X, Z) => X > PARK.x0 && X < PARK.x1 - 40 && Z > PARK.z0 && Z < PARK.z1;

/** The headings, in the form of titles.js. */
function words(dots, measure) {
  const across = {};
  for (const { key } of ZONES) {
    const [X, Z, names, texts] = AT[key];
    const heads = names.map((text, i) => ({ text, size: HEAD, lower: i * HEAD * 0.95, ...measure(text, HEAD) }));
    const last = heads.at(-1);
    const from = last.lower + (/[gjpqy]/.test(last.text) ? 54 : 38); // clear of a letter that hangs down
    const lines = [...heads, ...texts.map((text, i) => ({ text, size: TEXT, lower: from + i * ROW, plain: true, w: text.length * TEXT * 0.5, up: TEXT * 0.8, down: TEXT * 0.25 }))];
    across[key] = { lines, turn: 0, X, Z, left: true, box: [X, Z - heads[0].up, X + Math.max(...lines.map((l) => l.w)), Z + lines.at(-1).lower + 8] };
  }
  const corner = { lines: [{ text: 'downhill', size: 52, lower: 0, ...measure('downhill', 52) }], turn: 0, X: 800, Z: 3780, box: [700, 3735, 900, 3890] };
  return { across, along: [], corner };
}

export const CLOSE = { edge: EDGE, wide: PARK.x1 - PARK.x0 + EDGE.left + EDGE.right, ...PARK, words, isBig: (p, wide) => wide > ROOM };

export const arrangePark = (places, wide, measure) => arrange(places, wide, measure, CLOSE);
