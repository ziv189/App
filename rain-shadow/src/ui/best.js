// The best combination you ever made at each place, kept for next time. Browsers may refuse to keep anything, so all of it
// also works without that, until the page is closed.

const KEY = 'rain-shadow-best';
export const MOST = 99999999; // what the screen has room for

const fine = (n) => Number.isFinite(n) && n > 0;

export function makeBest(store = safeStore()) {
  const best = {};
  const saved = store.get();
  for (const place in saved) if (fine(saved[place])) best[place] = Math.min(MOST, Math.round(saved[place]));

  return {
    of: (place) => best[place] ?? 0,
    /** True if this is more than there ever was. */
    try(place, points) {
      if (!place || !fine(points) || points <= (best[place] ?? 0)) return false;
      best[place] = Math.min(MOST, Math.round(points));
      store.set(best);
      return true;
    },
  };
}

function safeStore() {
  return {
    get() {
      try {
        const all = JSON.parse(localStorage.getItem(KEY) || '{}');
        return all && typeof all === 'object' ? all : {};
      } catch {
        return {};
      }
    },
    set(all) {
      try {
        localStorage.setItem(KEY, JSON.stringify(all));
      } catch {}
    },
  };
}
