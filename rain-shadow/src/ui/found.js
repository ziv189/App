// Which secret ways somebody has found (sim/secrets.js), kept in the browser from one visit to the next.

const KEY = 'rain-shadow-found';

export function remembered() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(list) ? list.filter((key) => typeof key === 'string') : [];
  } catch {
    return []; // a browser that keeps nothing, or somebody has been in there
  }
}

export function remember(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // then only until you leave
  }
}
