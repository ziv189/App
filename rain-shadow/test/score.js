// Reads the notes of a piece and says which of them rub against each other. Nobody has to hear it for that: two notes a
// semitone apart, or that plus whole octaves, sound wrong if they last, unless the chord they belong to wants them so.

import { read } from '../src/audio/music/draw.js';
import { barsOf, chordAt, TRACKS, wayOf } from '../src/audio/music/way.js';

export const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const say = (n) => NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
export const where = (s) => `bar ${Math.floor(s / 16)} step ${(s % 16).toFixed(0)}`;

export function notesOf(piece) {
  const all = [];
  for (const name of TRACKS) all.push(...read(piece, name));
  return all.filter((n) => n.note !== undefined).map((n) => ({ ...n, end: n.at + n.long * 0.95 })).sort((a, b) => a.at - b.at);
}

/** Pairs that sound together for longer than `most` sixteenths and rub. */
export function clashes(piece, most = 1.5) {
  const way = wayOf(piece);
  const all = notesOf(piece);
  const found = [];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length && all[j].at < all[i].end; j++) {
      const a = all[i].note < all[j].note ? all[i] : all[j];
      const b = a === all[i] ? all[j] : all[i];
      const far = b.note - a.note;
      if (far % 12 !== 1) continue;
      const from = Math.max(a.at, b.at);
      const together = Math.min(a.end, b.end) - from;
      if (together <= most) continue;
      const chord = chordAt(way, from);
      const mine = [chord.low, ...chord.notes];
      if (far === 1 && mine.includes(a.note) && mine.includes(b.note)) continue; // written like that, close together
      if ((piece.rub?.[chord.name] || []).some(([x, y]) => a.note % 12 === x && b.note % 12 === y)) continue;
      found.push(`${where(from)} ${chord.name}: ${a.track} ${say(a.note)} under ${b.track} ${say(b.note)} for ${together.toFixed(1)}`);
    }
  }
  return found;
}

/** Notes that are neither in the key nor in the chord, and stay long enough to be noticed. */
export function strangers(piece, most = 2) {
  const way = wayOf(piece);
  return notesOf(piece).filter((n) => {
    const chord = chordAt(way, n.at);
    const pc = n.note % 12;
    return n.long > most && !piece.key.includes(pc) && !chord.notes.some((c) => c % 12 === pc) && chord.low % 12 !== pc;
  }).map((n) => `${where(n.at)} ${chordAt(way, n.at).name}: ${n.track} ${say(n.note)} for ${n.long}`);
}

/** The bass of every chord has to say what chord it is: its first note is the one written down. */
export function floats(piece) {
  const low = notesOf(piece).filter((n) => n.track === 'bass');
  return wayOf(piece).filter((c) => {
    const first = low.find((n) => n.at >= c.at - 0.01 && n.at < c.at + c.long);
    return !first || (first.note - c.low) % 12 !== 0;
  }).map((c) => `${where(c.at)} ${c.name}`);
}

/** What each bar of a track is, in words, to see whether two are the same. */
export function bars(piece, name) {
  const out = Array.from({ length: barsOf(piece) }, () => []);
  for (const n of read(piece, name)) out[Math.min(out.length - 1, Math.floor(n.at / 16 + 1e-6))].push(`${(n.at % 16).toFixed(1)}:${n.drum || n.voice}:${n.note ?? ''}:${n.v.toFixed(1)}:${(n.long ?? 0).toFixed(1)}`);
  return out.map((b) => b.sort().join(' '));
}
