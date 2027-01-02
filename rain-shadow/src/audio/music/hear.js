// Everything there is to know about a song of the player's own, from its samples: listen.js, loop.js and key.js together.

import { listen } from './listen.js';
import { loopOf } from './loop.js';
import { keyOf } from './key.js';

export const SHORT = 45; // seconds: shorter ones go round, longer ones are played to the end

export function hear(channels, rate) {
  const n = channels[0].length;
  let x = channels[0];
  if (channels.length > 1) {
    x = new Float32Array(n);
    for (const c of channels) for (let i = 0; i < n; i++) x[i] += c[i] / channels.length;
  }
  const heard = listen(x, rate);
  const song = { seconds: n / rate, bpm: heard.bpm, first: heard.first, sure: heard.sure, drop: heard.drop, loud: heard.loud, level: heard.level, peak: 0, loop: null, notes: keyOf(x, rate) };
  for (let i = 0; i < n; i++) song.peak = Math.max(song.peak, Math.abs(x[i]));
  if (song.seconds < SHORT) song.loop = loopOf(x, rate, heard);
  return song;
}
