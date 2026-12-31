// What you chose last time. Browsers may refuse to store anything, and some throw away what
// they stored (p.23), so everything here works without it.

const KEY = 'rain-shadow';

export function loadSettings() {
  const settings = {
    help: 'cruise', // keyboards start on Cruise, controllers on Session (p.45)
    helpChosen: false,
    limit: 'real',
    autoCrouch: false,
    numbers: false,
    steady: matchMedia('(prefers-reduced-motion: reduce)').matches,
    sound: true,
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    for (const k in settings) if (typeof saved[k] === typeof settings[k]) settings[k] = saved[k];
  } catch {}
  return settings;
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {}
}
