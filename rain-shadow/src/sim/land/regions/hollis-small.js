// What lies about between the spots, so that no street is only a way to the next one.

import { axis, kicker, lamp, rail } from './hollis-kit.js';
import { CORNER, HEDGE, PLOW, SOAP, STATION } from './hollis-streets.js';

/** A bump across the street, to pump or to jump. */
function roller(k, a, s, t, { half = 4, up = 11, r = 13, name = 'roller' } = {}) {
  const p = a.at(s, t);
  k.ramp({ name, x: p.x, z: p.z, faces: a.faces, half, wall: 2.5, calm: 0.2, draw: (pen, lean) => pen.arc(lean + up, r).arc(lean - up, r).arc(lean, r) });
}

/** A kicker and something to slide on behind it. */
function slide(k, a, name, kind, s, t, long, high, o = {}) {
  kicker(k, a, s - 0.8, t, { up: high - 0.08, steep: 16 });
  rail(k, a, name, kind, [[s, t, high], [s + long, t, high]], o);
}

const lump = (k, a, s, t, o) => { const p = a.at(s, t); k.lump({ x: p.x, z: p.z, faces: a.faces, ...o }); };

export function build(k) {
  // Soap Street, on the way to the dentist and on the way to the post office.
  roller(k, SOAP, 18, -3);
  slide(k, SOAP, 'a bench', 'box', 48, -5, 5, 0.45, { wide: 0.5, made: 'wood' });
  slide(k, SOAP, 'another bench', 'box', 62, -5, 5, 0.45, { wide: 0.5, made: 'wood' });
  roller(k, SOAP, 84, 1);
  slide(k, SOAP, 'a drain pipe', 'round', 104, 4, 8, 0.42);
  roller(k, SOAP, 204, 2);
  slide(k, SOAP, 'the bus stop bench', 'box', 222, -4, 7, 0.45, { wide: 0.5, made: 'wood' });
  for (const s of [24, 70, 112, 212, 262]) lamp(k, SOAP, s, -12);

  // The corner below the post office has a bank on the outside, so you can keep your speed.
  k.sweep({
    name: 'the bank in the corner', path: [[548, 1949], [531, 1954.5], [518, 1968], [512.5, 1987], [513, 2008]], step: 2, from: 0, fade: 9,
    section: (p) => p.arc(36, 7).lineToHeight(2.2).line(1, 0).lineToHeight(0, -34),
  });
  // Whoever goes straight on flies over it, down to the lower town. The plow tips its snow there, so that is all right.
  k.field({ name: 'where the plow tips its snow', x: 486, z: 1975, faces: 180, long: 96, wide: 68, raise: (s, t, y) => y + 0.25 * Math.max(0, 1 - (s / 48) ** 2) * Math.max(0, 1 - (t / 34) ** 2), made: (s, t) => ((s / 48) ** 2 + (t / 34) ** 2 < 1 ? 'powder' : null) });
  slide(k, CORNER, 'the mail sled', 'box', 10, -1, 6, 0.42, { wide: 0.7, made: 'wood' });
  lamp(k, CORNER, 24, -9);

  // Station Street, above the square and below the stairs.
  for (const s of [46, 58, 70]) roller(k, STATION, s, -3, { up: 10 });
  slide(k, STATION, 'the snow fence', 'flat', 106, 5, 12, 0.5);
  slide(k, STATION, 'a plank on two barrels', 'box', 140, -4, 7, 0.55, { wide: 0.5, made: 'wood' });
  roller(k, STATION, 160, 2);
  for (const s of [20, 62, 104, 146, 188]) lamp(k, STATION, s, 13);
  roller(k, STATION, 322, 0, { half: 6 });
  slide(k, STATION, 'the coal shute, retired', 'box', 346, 4, 8, 0.5, { wide: 0.6, made: 'steel' });
  lamp(k, STATION, 350, -11);

  // Down to the hedge, past it, and below the plow.
  lump(k, HEDGE, 20, 2, { name: 'a buried car', long: 4, wide: 2.6, high: 1.1, kind: 'hill', made: 'hardpack' });
  slide(k, axis(778, 2264, 263), 'somebody’s firewood', 'log', 10, 0, 9, 0.45);
  k.lump({ name: 'a boat, upside down', x: 484, z: 2212, faces: 200, long: 4, wide: 2, high: 0.9, kind: 'dome', made: 'wood' });
  k.lump({ name: 'snow off the laundry roof', x: 470, z: 2166, faces: 190, long: 4.5, wide: 3, high: 1, kind: 'hill', made: 'powder' });
  for (const s of [376, 390, 404]) roller(k, PLOW, s, 0, { half: 6, up: 10 });
  slide(k, PLOW, 'the snow stakes', 'flat', 434, 4, 14, 0.5);
  lump(k, PLOW, 470, -3, { name: 'the last of the plowed snow', long: 6, wide: 5, high: 1.4, kind: 'hill', made: 'powder' });
}
