// The shelf with our own pieces. They are drawn by a worker, one track at a time, and poured into the browser's own memory in
// small portions, so that the picture never waits for it. The piece you hear and the one after it are kept, no more: one of
// them is about 120 MB.
//
//   const tapes = makeTapes();
//   tapes.want([2, 3]);                 these, in this order, and forget the others
//   tapes.on = (i, track, tape) => {}   one more track can be played
//
// A browser may refuse a worker. Then there are no pieces, and the game goes on without music of its own.

import { TRACKS } from './way.js';

const PORTION = 1 << 17; // samples in one go: about a tenth of a millisecond
const PAUSE = 12; // ms between two of them

export const hireWorker = () => new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const makeBuffer = (channels, length, rate) => new AudioBuffer({ numberOfChannels: channels, length, sampleRate: rate });
const nobody = () => globalThis.document?.hidden === true || globalThis.document === undefined;

/** The arguments are for tests. */
export function makeTapes({ hire = hireWorker, make = makeBuffer } = {}) {
  let worker = null;
  let wanted = [];
  let asked = null; // { i, track } the worker is at it
  const shelf = new Map();

  const tapes = {
    pieces: [], dead: false, on: () => {}, started: () => {},
    get: (i) => shelf.get(i) || null,
    /** All of it is here. */
    full: (i) => Boolean(shelf.get(i)?.full),
    want(list) {
      wanted = list;
      for (const i of shelf.keys()) if (!list.includes(i)) shelf.delete(i);
      next();
    },
    get asked() {
      return asked;
    },
  };

  try {
    worker = hire();
    worker.onmessage = ({ data }) => {
      if (data.pieces) {
        tapes.pieces = data.pieces;
        tapes.started();
        next();
      } else if (data.track) {
        const { piece, track } = data;
        pour(data, (buffer) => {
          asked = null;
          if (wanted.includes(piece)) { // or somebody skipped it in the meantime
            const tape = tapeOf(piece);
            tape.buffers[track] = buffer;
            tape.full = TRACKS.every((name) => tape.buffers[name]);
            tapes.on(piece, track, buffer, tape);
          }
          next();
        });
      }
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      tapes.dead = true;
      asked = null;
    };
  } catch {
    tapes.dead = true;
  }

  function tapeOf(i) {
    if (!shelf.has(i)) {
      const about = tapes.pieces[i];
      shelf.set(i, { i, about, name: about.name, seconds: about.seconds, buffers: {}, full: false });
    }
    return shelf.get(i);
  }

  /** Ask for the most important thing that is missing. */
  function next() {
    if (asked || tapes.dead || !tapes.pieces.length) return;
    for (const i of wanted) {
      const have = shelf.get(i)?.buffers || {};
      const track = TRACKS.find((name) => !have[name]);
      if (!track) continue;
      asked = { i, track };
      worker.postMessage({ draw: i, track });
      return;
    }
  }

  function pour({ channels, rate }, done) {
    const { length } = channels[0];
    let buffer;
    try {
      buffer = make(channels.length, length, rate);
    } catch { // no room for it
      tapes.dead = true;
      return;
    }
    let c = 0;
    let at = 0;
    const some = () => {
      do {
        buffer.copyToChannel(channels[c].subarray(at, at + PORTION), c, at);
        at += PORTION;
        if (at >= length) {
          at = 0;
          c++;
        }
      } while (c < channels.length && nobody()); // while nobody is looking there is no need for portions
      if (c < channels.length) setTimeout(some, PAUSE);
      else done(buffer);
    };
    some();
  }

  return tapes;
}
