// Short files, like the sound of a clip, are over before the jump is. This finds the piece of one that can go round:
// from where the bass comes in, a whole number of bars, and the place where the music after the seam is most like the
// music at the start. Produced music repeats itself to the sample, so the seam can be that exact.
//
//   loopOf(samples, rate, heard) -> { from, to, like } in seconds, or null. `like` is 0 to 1, below 0.35 crossfade long.

/** How alike two places in the sound are, over `n` samples. */
function alike(x, a, b, n, hop) {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < n; i += hop) {
    const p = x[a + i];
    const q = x[b + i];
    ab += p * q;
    aa += p * p;
    bb += q * q;
  }
  return ab / Math.sqrt(aa * bb + 1e-12);
}

export function loopOf(samples, rate, heard) {
  if (heard.sure < 0.25) return null;
  const end = samples.length - Math.round(0.05 * rate);
  const beat = 60 / heard.bpm;
  // Only what is below 400 Hz: the kick and the bass say where the seam is, and a voice would only confuse it.
  const low = new Float32Array(samples.length);
  const k = 1 - Math.exp((-2 * Math.PI * 400) / rate);
  let s1 = 0;
  let s2 = 0;
  for (let i = 0; i < low.length; i++) {
    s1 += (samples[i] - s1) * k;
    s2 += (s1 - s2) * k;
    low[i] = s2;
  }
  // Where it may start: where the bass comes in, where a loud part begins, or on the first beat there is.
  const starts = [heard.drop !== null && heard.rise > 12 ? heard.drop : heard.first, ...heard.loud.map((l) => l[0]), heard.first];
  let found = null;
  starts.forEach((from, i) => {
    if (found && (found.like > 0.5 || starts.indexOf(from) < i)) return;
    const l = around(Math.round(from * rate));
    if (l && (!found || l.like > found.like + 0.1)) found = l;
  });
  return found;

  function around(a) {
    let best = null;
    for (let bars = Math.floor((end - a) / rate / beat / 4); bars >= 1; bars--) {
      const want = bars * 4 * beat * rate;
      for (let look = -0.03; look <= 0.03; look += 1 / 2000) { // the speed may be a little off, but hardly ever so much
        const b = Math.round(a + want * (1 + look));
        const n = Math.min(Math.round(1.2 * rate), end - b);
        if (n < 0.2 * rate) continue;
        const v = alike(low, a, b, n, 6) * (1 + 0.04 * Math.min(4, bars)) * (1 - 2 * Math.abs(look)); // longer is nicer
        if (!best || v > best.v) best = { v, b, n };
      }
    }
    if (!best) return null;
    let top = [-1, best.b];
    for (let b = best.b - Math.round(0.012 * rate); b <= best.b + Math.round(0.012 * rate); b++) {
      if (b + best.n > end) break;
      const v = alike(low, a, b, best.n, 3);
      if (v > top[0]) top = [v, b];
    }
    return { from: a / rate, to: top[1] / rate, like: Math.round(top[0] * 100) / 100 };
  }
}
