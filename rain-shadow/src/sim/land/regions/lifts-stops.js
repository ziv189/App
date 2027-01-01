// The fourteen stops (p.30): seven huts with a stove, seven shade sails on poles. "Reach one once, light the stove or
// raise the sail, and it is yours for good." They stand where the map says, and beside each of them is a place to arrive,
// looking down the hill at what it is for.

import { gx, gz } from '../map.js';
import { stops } from '../places.js';
import { HUT, stops as standing } from '../things.js';

const FOREVER = 1e5; // you are never brought back from a stop: this is where you set out

/** Every hut: where it stands and which way its door looks, where you arrive, and what you can do from there. */
const HUTS = {
  hollisstation: { hut: [741, 2117, 275], start: [724, 2111, 322], lines: ['Across the tracks and down The Banister, three flights of stairs in one go.', 'Behind you: Station Wall and Tunnel Lane.', 'The Nine Minute leaves for Dry Hollis whenever you take hold of it.'] },
  canteen: { hut: [2366, 1958, 268], start: [2356, 1964, 236], lines: ['Right is the run past Delicates, left is Pressed Shirt.', 'Straight down the middle are the chair and everybody on it.', 'Soup is on the stove.'] },
  shack: { hut: [2154, 3241, 270], start: null, lines: [] }, // Pour's own start is right in front of it (regions/first.js)
  marsh: { hut: [2246, 699, 250], start: [2236, 706, 226], lines: ['Fitted Sheet is right below you, The Mattress a little to the right.', 'Left, around the south, goes the long way to Thread Count.', 'In a whiteout this is the place to be.'] },
  bellhut: { hut: [3206, 1877, 84], start: [3205, 1886, 150], lines: ['Down to the left: Left Sock and Right Sock.', 'Up the last steps behind the hut is The Bell. Ring it.', 'North along the crest: The Hem, and the way into Cold Storage.'] },
  statichut: { hut: [3108, 402, 285], start: [3101, 395, 205], lines: ['Down the crest: the roof of the old station, then Long Wave.', 'Right, into the bowl: the north side of Cold Storage.', 'Keep going and you come to Loudmouth.'] },
  peghut: { hut: [3092, 2941, 160], start: [3085, 2944, 186], lines: ['South along the crest, 400 m: The Pegs.', 'Right is open snow, all the way to Button Shack.', 'The way in to Lost Sock is north of here, on nobody’s map.'] },
};
const SAILS = {
  hemline: { pole: [3697, 1988, 92], start: [3699, 1981, 94], lines: ['Straight down the Long Apron, 400 m.', 'Left, the old snow in the sand is The Loose Thread.', 'Keep your weight back. It grabs.'] },
  foremansail: { pole: [5055, 1545, 60], start: [5047, 1554, 250], lines: ['West is the steep face, 350 m long.', 'Along the crest in any direction. He has three arms.', 'South, beside the belt: Half Shift.'] },
  paydaysail: { pole: [4722, 1085, 95], start: [4710, 1079, 268], lines: ['Straight down the face when the shadow comes.', 'Along the crest first, then drop.', 'East is the gentle side. It leads to the Foreman.'] },
  horn: { pole: [5433, 1016, 92], start: [5424, 1021, 268], lines: ['Cross the face slowly and it hums.', 'Or straight down, 110 m.', 'South leads to the Picket Line.'] },
  canteensail: { pole: [5064, 2753, 262], start: [5055, 2757, 232], lines: ['The station is straight ahead, the wagons behind it.', 'Short Shift is the dune on your right.', 'Left: Pile Nine and the Gantry.'] },
  driveinsail: { pole: [5484, 3236, 150], start: [5477, 3245, 152], lines: ['The screen is straight ahead. It is 12 m tall.', 'The Hopper is behind you, on the left.'] },
  kiteshed: { pole: [5784, 2136, 175], start: [5802, 2171, 181], lines: ['Down the bank behind the shed, and then nothing but flat, as far as you like.', 'The wind is at your back out there. It pushes you all the way to the cinema.'] },
};

const find = (key) => stops.find((s) => s.key === key);

export function stands(k) {
  for (const key in HUTS) hut(k, key, HUTS[key]);
  for (const key in SAILS) sail(k, key, SAILS[key]);
}

function arrive(k, key, { start, lines }) {
  if (!start) return;
  const [x, z, faces] = start;
  k.start(key, { x, z, faces, speed: 0, end: FOREVER, lines });
  k.clear({ ...k.from(x, z, faces, 8), r: 11 });
}

function hut(k, key, o) {
  const [x, z, faces] = o.hut;
  k.clear({ x, z, r: 9 });
  const s = { key, name: find(key).name, kind: 'stove', x: gx(x), z: gz(z), y: k.sea(x, z) - 2260, faces };
  k.house({ name: 'hut', x, z, faces, long: HUT.long, wide: HUT.wide, high: HUT.high, gable: HUT.gable });
  standing.push(s);
  arrive(k, key, o);
  k.sign({ ...k.from(x, z, faces, HUT.long / 2 + 1.6, 3.6), faces, text: s.name });
}

function sail(k, key, o) {
  const [x, z, faces] = o.pole;
  const pole = k.post({ name: 'sail', x, z, high: 13.5, trunk: 0.15, tone: 'steel' });
  const tied = [[pole.x, pole.y + 5.4, pole.z]];
  for (const t of [-3.4, 3.4]) {
    const p = k.post({ name: 'sail', ...k.from(x, z, faces, 4.6, t), high: 2.3, trunk: 0.07, tone: 'wood' });
    tied.push([p.x, p.y + 2.15, p.z]);
  }
  standing.push({ key, name: find(key).name, kind: 'sail', x: pole.x, z: pole.z, y: pole.y, faces, tied });
  arrive(k, key, o);
  k.sign({ ...k.from(x, z, faces, 0.3, 5.4), faces, text: find(key).name });
}
