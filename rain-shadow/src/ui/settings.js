// What you chose last time. Browsers may refuse to store anything, and some throw away what
// they stored (p.23), so everything here works without it.

import { HELP, LIMITS } from '../sim/numbers.js';

const KEY = 'rain-shadow';
const KNOWN = { help: HELP, limit: LIMITS }; // what a word may be. An old save can have words that are gone

export function loadSettings() {
  const settings = {
    help: 'cruise', // keyboards start on Cruise, controllers on Session (p.45)
    helpChosen: false,
    limit: 'real',
    autoCrouch: false,
    poles: false,
    points: true,
    hints: true,
    numbers: false,
    steady: matchMedia('(prefers-reduced-motion: reduce)').matches,
    sound: true,
    music: 1, // how loud, 0 to 1
    game: 1,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k in settings) {
      if (typeof saved[k] === typeof settings[k] && (!KNOWN[k] || Object.hasOwn(KNOWN[k], saved[k]))) settings[k] = saved[k];
    }
  } catch {}
  return settings;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
}
