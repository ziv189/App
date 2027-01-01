// What everything is painted in the gray world: one tone for each thing the ground can be made of (sim/numbers.js).
//
// A tone is one whole number, four bytes: red, green, blue, and how much of it is sand, 0 to 127, which tells the look
// (look.js) to draw ripples instead of a grid. Colors are kept as their square roots, because a byte has too few steps
// for dark ones otherwise.

import { groomed, ridgeLine, rock, snowLine } from '../sim/land/mountain.js';
import { mapX, mapZ } from '../sim/land/map.js';
import { noise } from '../sim/land/noise.js';
import { near } from '../sim/land/pieces.js';
import { SURFACE_BY_ID, SURFACES } from '../sim/numbers.js';
import { saltEdge } from '../sim/world.js';

/** Snow light gray and powder a touch darker, rock dark, sand brown, salt pale. What people built has its own grays. */
const TOPS = {
  groomed: 0xb4bac1, salted: 0xbbc0c7, powder: 0xa6adb5, hardpack: 0xadb2b8, slab: 0xaeb4bb, ice: 0x99aebf,
  loose: 0x7d746b, rippled: 0x867c72, salt: 0xc6c2bd, saltflat: 0xb5b0a9, rock: 0x585e65, tin: 0x79828a, steel: 0x545c64,
  wood: 0x85786a, concrete: 0x8e8f8c, brine: 0xa98e98, water: 0x6b7984, bag: 0x9a8c88,
};
/** Their sides, where something was cut, stacked or built. Houses have darker walls than roofs. */
const SIDES = {
  tin: 0x59616a, steel: 0x454c53, wood: 0x6c6155, concrete: 0x757672, rock: 0x50565d, loose: 0x6e655c, rippled: 0x6e655c,
  salt: 0xaaa6a1, saltflat: 0xa19d97, bag: 0x7c716d,
};
const CUT_SNOW = 0x959eaa;

/** The square root of how bright each color of a screen color really is, 0 to 255. */
function pack(hex, sand) {
  const part = (shift) => {
    const v = ((hex >> shift) & 255) / 255;
    return Math.round(Math.sqrt(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 255);
  };
  return (part(16) | (part(8) << 8) | (part(0) << 16) | (sand ? 127 << 24 : 0)) >>> 0;
}
const names = Object.entries(SURFACES);
const nameOf = (s) => names.find(([, v]) => v === s)[0];
const sandy = (s) => s.kind === 'sand';

/** By the number of the surface: the tone on top of it, and the tone of a wall cut into it. */
export const TOP = SURFACE_BY_ID.map((s) => pack(TOPS[nameOf(s)], sandy(s)));
export const SIDE = SURFACE_BY_ID.map((s) => pack(SIDES[nameOf(s)] ?? CUT_SNOW, sandy(s)));

const part = (tone, k) => (tone >>> (k * 8)) & 255;

/** From tone a to tone b, `k` 0 to 1. */
export function blend(a, b, k) {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const at = (i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * k) << (i * 8);
  return (at(0) | at(1) | at(2) | at(3)) >>> 0;
}

/** How different two tones are: 0 the same, 255 black and white. */
export const apart = (a, b) => Math.max(Math.abs(part(a, 0) - part(b, 0)), Math.abs(part(a, 1) - part(b, 1)), Math.abs(part(a, 2) - part(b, 2)));

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** 0 to 1 over `wide` meters around an edge that is `d` meters away. */
const over = (d, wide) => smooth(d / wide + 0.5);

const { groomed: run, powder, hardpack, slab, rock: stone, loose, rippled, saltflat } = Object.fromEntries(names.map(([k, s]) => [k, TOP[s.id]]));

/**
 * The tone of ground that nobody built on, much quicker than asking world.js what it is made of. `steep` is the slope,
 * squared, and `wide` is how far it is to the next point: edges are never sharper than that, or they would flicker.
 */
export function bareTone(x, z, steep, wide) {
  const X = mapX(x);
  const Z = mapZ(z);
  // 48, Costume Change: snow turns into sand over a few meters, because the wind blows both across the line.
  const sand = X < 3080 - wide ? 0 : X > 3760 + wide ? 1 : over(X - snowLine(Z), 7 + wide);
  let tone = 0;
  if (sand < 1) {
    tone = powder;
    if (X > 2600) {
      // The wind packs the snow near the ridge, and nothing stays on the rocks.
      tone = blend(tone, slab, over(X + 60 * noise(X / 90, Z / 90, 7) - ridgeLine(Z) + 110, 16 + wide));
      if (X > 3000) tone = blend(tone, stone, smooth((rock(X, Z) - 0.32) / 0.36));
    } else if (X < 1100) tone = blend(tone, hardpack, over((1 - Math.hypot((X - 640) / 330, (Z - 2080) / 420)) * 330, 30 + wide));
    tone = blend(tone, stone, smooth((steep - 1.9) / 1));
    tone = blend(tone, run, over(groomed(x, z), Math.max(0.9, wide)));
  }
  if (sand > 0) {
    let dry = blend(rippled, loose, smooth((steep - 0.12) / 0.12));
    if (X > 4500) dry = blend(dry, saltflat, over(X - saltEdge(Z), 9 + wide));
    tone = blend(tone, dry, sand);
  }
  return tone;
}

/** The same, and what was built there without bringing its own picture, or, with `soft`, without having an edge. */
export function groundTone(x, z, dx, dz, wide, soft) {
  const list = near(x, z);
  if (list) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].made || (list[i].net && !(soft && list[i].net.soft))) continue;
      const s = list[i].made(x, z, dx, dz);
      if (s) return TOP[s.id];
    }
  }
  return bareTone(x, z, dx * dx + dz * dz, wide);
}
