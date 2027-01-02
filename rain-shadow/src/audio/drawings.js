// Drawing all the sounds takes about a tenth of a second. Done at the click it would stall the
// very first moment of the game, so it is done bit by bit while the photo is still up. Whatever
// is missing when somebody clicks early is drawn then.

import * as Loops from './loops.js';
import * as Hard from './hardloops.js';
import * as Hits from './hits.js';
import * as Strikes from './music/strikes.js';
import * as Voices from './voices.js';
import { makeRandom } from '../sim/random.js';

const LOOPS = ['hiss', 'wind', 'zip', 'rain', 'grains', 'flap', 'rattle', 'hum'];
const HITS = ['thump', 'slap', 'crisp', 'dull', 'clack', 'ring', 'knock', 'tick', 'plant', 'pat'];
const HARD = ['steel', 'plastic', 'timber', 'tin', 'stone', 'clang', 'thunk']; // rails, roofs and roads
const STRIKES = ['heart', 'sub', 'boot', 'boom', 'crackle', 'climb', 'crash', 'ping', 'sag']; // what belongs to the music
const CROWD = ['murmur', 'roar', 'claps', 'ooh', 'bell']; // the people at the Bake-Off
const FLOW = ['blood', 'breath', 'threadLow', 'threadMid', 'threadHigh', 'throb']; // and only to the higher levels of flow
const NAMES = [...LOOPS, ...HITS, ...HARD, ...STRIKES, ...CROWD, ...FLOW];

export function makeDrawings(ahead) {
  const done = {};

  function get(name) {
    // Every sound has a seed of its own, so it comes out the same whenever it is drawn.
    if (!done[name]) done[name] = (Loops[name] || Hits[name] || Hard[name] || Strikes[name] || Voices[name])(makeRandom(100 + NAMES.indexOf(name)));
    return done[name];
  }

  if (ahead) {
    const later = globalThis.requestIdleCallback || ((fn) => setTimeout(fn, 30));
    let i = 0;
    const next = () => {
      get(NAMES[i++]);
      if (i < NAMES.length) later(next);
    };
    later(next);
  }

  return { get };
}
