// Keeps the player's songs for next time, in this browser and nowhere else (IndexedDB). A page in a frame may have no such
// place, or one that throws, or one that never answers. Then the songs are kept in memory until the page is closed, and
// `kept` says so.
//
//   const shelf = makeShelf();
//   await shelf.load()          every song there is: [{ id, name, blob, seconds, order, heard }]
//   await shelf.put(song)       'kept', 'memory' or 'full'
//   await shelf.remove(id)

const NAME = 'rain-shadow-radio';
const STORE = 'songs';
const WAIT = 2000; // ms until we take silence for a no

/** One request as a promise. */
const asked = (request) => new Promise((yes, no) => {
  request.onsuccess = () => yes(request.result);
  request.onerror = (e) => {
    e.preventDefault?.();
    no(request.error || new Error('refused'));
  };
  request.onblocked = () => no(new Error('blocked'));
});

const inTime = (promise) => Promise.race([promise, new Promise((_, no) => {
  const timer = setTimeout(() => no(new Error('no answer')), WAIT);
  timer.unref?.();
  const stop = () => clearTimeout(timer);
  promise.then(stop, stop);
})]);

export function makeShelf({ idb = undefined, storage = globalThis.navigator?.storage } = {}) {
  let base = null; // the open database
  let opening = null;
  let asking = true; // once: may we stay?

  const shelf = {
    /** Will they still be there tomorrow? Null while nobody has tried. */
    kept: null,

    async load() {
      try {
        const db = await open();
        const all = await inTime(asked(db.transaction(STORE, 'readonly').objectStore(STORE).getAll()));
        return all.map(unpack).sort((a, b) => a.order - b.order);
      } catch {
        shelf.kept = false;
        return [];
      }
    },

    async put(song) {
      let db;
      try {
        db = await open();
      } catch {
        shelf.kept = false;
        return 'memory';
      }
      try {
        await write(db, song);
      } catch (e) {
        if (e?.name === 'QuotaExceededError') return 'full';
        // Some browsers can't put a file away as it is, but its bytes they can.
        try {
          await write(db, { ...song, blob: null, bytes: await song.blob.arrayBuffer(), type: song.blob.type });
        } catch (again) {
          return again?.name === 'QuotaExceededError' ? 'full' : 'memory';
        }
      }
      if (asking) {
        asking = false;
        try {
          storage?.persist?.()?.catch?.(() => {});
        } catch {}
      }
      return 'kept';
    },

    async remove(id) {
      try {
        const db = await open();
        await inTime(asked(db.transaction(STORE, 'readwrite').objectStore(STORE).delete(id)));
      } catch {}
    },
  };

  function open() {
    if (base) return Promise.resolve(base);
    opening ||= inTime((async () => {
      const db = idb === undefined ? globalThis.indexedDB : idb; // even looking at it may throw
      const request = db.open(NAME, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
      base = await asked(request);
      base.onclose = base.onversionchange = () => {
        base?.close?.();
        base = opening = null;
      };
      shelf.kept = true;
      return base;
    })());
    return opening;
  }

  /** One song, one transaction: if it is too big, the others are safe. It counts when the transaction is through. */
  function write(db, song) {
    const through = new Promise((yes, no) => {
      const act = db.transaction(STORE, 'readwrite');
      act.oncomplete = yes;
      act.onabort = act.onerror = () => no(act.error || new Error('refused'));
      act.objectStore(STORE).put(song);
    });
    return through;
  }

  const unpack = (song) => (song.blob || !song.bytes ? song : { ...song, blob: new Blob([song.bytes], { type: song.type }), bytes: null });
  return shelf;
}
