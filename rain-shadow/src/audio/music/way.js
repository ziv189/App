// What has to be known about a piece without drawing it: its tracks, its bars, its chords, and which notes fit them.

export const TRACKS = ['bed', 'bass', 'beat', 'hats', 'tune', 'flow'];

/**
 * The chords of a piece from one line of words: bars are apart by a space, `/` cuts one in half.
 * Each is { at, long, name, bar, low, notes }, `at` and `long` in sixteenths.
 */
export function wayOf(piece) {
  const way = [];
  piece.way.trim().split(/\s+/).forEach((word, bar) => {
    const names = word.split('/');
    const long = 16 / names.length;
    names.forEach((name, i) => {
      const [low, ...notes] = piece.chords[name];
      way.push({ at: bar * 16 + i * long, long, name, bar, low, notes });
    });
  });
  return way;
}

export const barsOf = (piece) => piece.way.trim().split(/\s+/).length;
export const secondsOf = (piece) => (barsOf(piece) * 240) / piece.bpm;

/** Where a chord was written down last, at this sixteenth. */
export function chordAt(way, s) {
  for (let i = way.length - 1; i >= 0; i--) if (way[i].at <= s) return way[i];
  return way[0];
}

/**
 * The notes of a chord that may also sound an octave or two higher: all but those a semitone above another one, because that
 * is where two notes stop being a chord and start to hurt. From `low` up, `count` of them.
 */
export function highOf(chord, low, count) {
  const pcs = new Set([chord.low, ...chord.notes].map((n) => n % 12));
  const out = [];
  for (let n = low; out.length < count; n++) if (pcs.has(n % 12) && !pcs.has((n + 11) % 12)) out.push(n);
  return out;
}

/** What somebody who plays a piece has to know about it: plain things that can be sent from a worker. */
export const aboutOf = (piece) => ({
  name: piece.name, bpm: piece.bpm, swing: piece.swing ?? 0.5, seconds: secondsOf(piece), layers: piece.layers, way: wayOf(piece),
  drops: piece.drops.map((bar) => (bar * 240) / piece.bpm),
});
