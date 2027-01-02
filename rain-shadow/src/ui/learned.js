// What somebody has been told or has found out (hints.js), kept for next time, so that nobody is taught the same twice.

const KEY = 'rain-shadow-learned';

export function makeLearned() {
  const known = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (Array.isArray(saved)) for (const key of saved) if (typeof key === 'string') known.add(key);
  } catch {}
  return {
    known,
    learned() {
      try {
        localStorage.setItem(KEY, JSON.stringify([...known]));
      } catch {}
    },
  };
}
