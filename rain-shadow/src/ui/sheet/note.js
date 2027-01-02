// What the margin says about one place: its name, where it is, what is there, and what there is to do.

import { REGIONS } from '../../sim/land/places.js';
import { gx, gz } from '../../sim/land/map.js';
import { height, PLACES } from '../../sim/world.js';
import { nice } from '../points.js';
import { LEVEL_WORDS } from './zones.js';

const STOPS = new Set(['stove', 'chair', 'bar', 'rope']);
const $ = (q) => document.querySelector(q);
const SEA = 2260; // the game's own zero, in meters over the sea
const WHAT = { stove: 'Stove', sail: 'Sail', chair: 'Chairlift', bar: 'Drag lift', rope: 'Handle tow', belt: 'Salt belt', extra: 'Extra, not in the bible' };

const up = (X, Z) => Math.round(height(gx(X), gz(Z)) + SEA);
/** The square of Odile's grid (p.29): letters from west to east, numbers from north to south. */
export const square = (X, Z) => `${'ABCDEFGHIJKL'[Math.min(11, Math.max(0, Math.floor(X / 500)))]}${Math.min(8, Math.max(1, Math.floor(Z / 500) + 1))}`;

/** `zone` is the part of the park it belongs to (zones.js), or null, and `best(key)` the best combination somebody made there. */
export function writeNote(p, hands, zone = null, best = () => 0) {
  const { place } = p;
  const high = up(p.X, p.Z);
  $('#note').classList.toggle('sand', p.sand);
  $('#who').textContent = p.name;
  $('#who').className = p.name.length > 15 ? 'long' : '';
  $('#where').textContent = zone && !STOPS.has(p.what)
    ? `${p.secret ? 'You found it' : LEVEL_WORDS[p.level] ?? zone.name}, ${high.toLocaleString('en-US')} m`
    : `${p.number ? `Spot ${p.number}` : (WHAT[p.what] ?? 'Lift')}, ${square(p.X, p.Z)}, ${high.toLocaleString('en-US')} m`;
  $('#about').textContent = p.kind === 'lift' ? `Lets you off ${high - up(place.X, place.Z)} m further up.` : place.text;
  $('#do').replaceChildren(
    ...(PLACES[p.key] || p.secret ? (place.lines ?? []) : ['Nobody has built this yet.']).map((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      return li;
    }),
  );
  $('#region').textContent = zone ? zone.name : REGIONS[p.region];
  const most = best(zone ? zone.key : p.region);
  $('#most').textContent = most > 0 ? `Best here ${nice(most)}` : '';
  $('#how').textContent = hands === 'pad'
    ? 'A or Cross takes you there. The bumpers change the region, Y or Triangle turns the sheet over.'
    : zone
      ? 'Click or press Enter to go. Arrows move, Q and E lead to the next part.'
      : 'Click or press Enter to go. Arrows move, Q and E change the region, or type a number.';
}
