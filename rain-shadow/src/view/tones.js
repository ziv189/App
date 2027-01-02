// What the ground is made of, as one tone for each thing it can be made of (sim/numbers.js).
//
// A tone is one whole number, four bytes: red, green, blue, and its kind, 0 to 127: from groomed snow, over hard and
// skied snow to powder, then everything that isn't snow, and sand at the end. Two kinds that often lie beside each other
// are neighbors in that row, because halfway between them has to make sense: the edge of a run is skied hard. Snow gets its
// color from the light (real/snow.js), everything else is painted in these tones (look.js). Colors are kept as their square
// roots, because a byte has too few steps for dark ones otherwise.

import { forest } from '../sim/land/forest.js';
import { groomed, ridgeLine, rock, snowLine } from '../sim/land/mountain.js';
import { mapX, mapZ, RIVER } from '../sim/land/map.js';
import { noise } from '../sim/land/noise.js';
import { near } from '../sim/land/pieces.js';
import { SURFACE_BY_ID, SURFACES } from '../sim/numbers.js';
import { saltEdge } from '../sim/world.js';

/**
 * Pressed snow is the lightest and powder a clear step darker and bluer, ice is blue, rock dark, sand brown, salt warm
 * and pale. What people built has its own grays. Each has to be told from the next one at 50 km/h.
 */
const TOPS = {
  groomed: 0xc9ced4, salted: 0xd2d5d8, powder: 0xadb7c3, hardpack: 0xbcc1c7, slab: 0xb7bfc8, ice: 0x83aac6,
  loose: 0xb59c80, rippled: 0xbba387, salt: 0xd5cfc6, saltflat: 0xc6bcae, rock: 0x5b6067, tin: 0x77818b, steel: 0x4d565f,
  wood: 0x92795c, concrete: 0x9b9c98, brine: 0xb08c98, water: 0x5c7080, bag: 0x8e7f8e, sugar: 0xc4cad1, stairs: 0x9b9c98,
};
/** Their sides, where something was cut, stacked or built. Houses have darker walls than roofs. */
const SIDES = {
  tin: 0x59636e, steel: 0x3f474f, wood: 0x705c46, concrete: 0x7b7c79, stairs: 0x7b7c79, rock: 0x53585f, loose: 0xa98f73, rippled: 0xa98f73,
  salt: 0xb0aaa1, saltflat: 0xa59f96, bag: 0x716471,
};
const CUT_SNOW = 0x8a97a7;
/** The kinds. Up to POWDER it is snow. Rock, water and trees seen from far away get a faint grid, what was built a clear one. */
export const KIND = { groomed: 0, hard: 14, powder: 32, plain: 56, built: 72, salt: 98, sand: 127 };
const KINDS = {
  groomed: KIND.groomed, salted: KIND.groomed, sugar: KIND.groomed, hardpack: KIND.hard, ice: KIND.hard, slab: 22, powder: KIND.powder,
  rock: KIND.plain, water: KIND.plain, brine: KIND.plain, salt: KIND.salt, saltflat: KIND.salt, loose: KIND.sand, rippled: KIND.sand,
};
/** What a forest looks like from so far away that nobody sees trees any more. */
const FOREST = 0x3d4543;

/** The square root of how bright each color of a screen color really is, 0 to 255. `kind` is 0 to 127. */
function pack(hex, kind) {
  const part = (shift) => {
    const v = ((hex >> shift) & 255) / 255;
    return Math.round(Math.sqrt(v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 255);
  };
  return (part(16) | (part(8) << 8) | (part(0) << 16) | (kind << 24)) >>> 0;
}
const names = Object.entries(SURFACES);
const nameOf = (s) => names.find(([, v]) => v === s)[0];

/** By the number of the surface: the tone on top of it, and the tone of a wall cut into it. */
export const TOP = SURFACE_BY_ID.map((s) => pack(TOPS[nameOf(s)], KINDS[nameOf(s)] ?? KIND.built));
export const SIDE = SURFACE_BY_ID.map((s) => pack(SIDES[nameOf(s)] ?? CUT_SNOW, KINDS[nameOf(s)] ?? KIND.built));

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

const { groomed: run, powder, hardpack, slab, rock: stone, loose, rippled, saltflat, water } = Object.fromEntries(names.map(([k, s]) => [k, TOP[s.id]]));
const woods = pack(FOREST, KIND.plain);

/** How many meters this is inside the Coldwater. */
function river(X, Z) {
  const u = Math.min(RIVER.length - 1.001, Math.max(0, Z / 200));
  const i = Math.floor(u);
  return 13 - Math.abs(X - RIVER[i] - (RIVER[i + 1] - RIVER[i]) * (u - i));
}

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
    } else if (X < 1100) {
      tone = blend(tone, hardpack, over((1 - Math.hypot((X - 640) / 330, (Z - 2080) / 420)) * 330, 30 + wide));
      if (X < 260) tone = blend(tone, water, over(river(X, Z), 3 + wide * 0.5));
    }
    tone = blend(tone, stone, smooth((steep - 1.9) / 1));
    // From where points lie this far apart, trees are specks. So the ground between them gets dark as well, and the
    // forest under the ridge is one dark carpet instead of pepper and salt.
    if (wide > 6) tone = blend(tone, woods, 0.88 * smooth((wide - 6) / 26) * smooth(forest(x, z) / 0.45));
    tone = blend(tone, run, over(groomed(x, z), Math.max(0.7, wide * 0.7)));
  }
  if (sand > 0) {
    let dry = blend(rippled, loose, smooth((steep - 0.12) / 0.12));
    if (X > 4500) dry = blend(dry, saltflat, over(X - saltEdge(Z), 9 + wide));
    tone = blend(tone, dry, sand);
  }
  return tone;
}

/** Four tones in one. */
export function even(a, b, c, d) {
  if (a === b && a === c && a === d) return a;
  const at = (i) => ((part(a, i) + part(b, i) + part(c, i) + part(d, i) + 2) >> 2) << (i * 8);
  return (at(0) | at(1) | at(2) | at(3)) >>> 0;
}

/** The same, and what was built there without bringing its own picture, or, with `soft`, without having an edge. */
export function groundTone(x, z, dx, dz, wide, soft) {
  const list = near(x, z);
  if (list) {
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].made || list[i].unseen || (list[i].net && !(soft && list[i].net.soft))) continue;
      const s = list[i].made(x, z, dx, dz);
      if (s) return TOP[s.id];
    }
  }
  return bareTone(x, z, dx * dx + dz * dz, wide);
}
