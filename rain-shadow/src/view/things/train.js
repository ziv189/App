// Tracks of the Nine Minute (p.31), and the big wheels the lift cables run around.

const SLEEPER = { long: 2.3, wide: 0.24, high: 0.16, apart: 1.1 };
const GAUGE = 1.44; // meters between the rails
const RAIL = { wide: 0.075, high: 0.14 };

/** Put a railway on the piles: `pileAt(x, z)` says which one belongs to a place. */
export function drawTrack(t, pileAt) {
  const n = t.x.length;
  const point = (i, side, up) => [t.x[i] - t.fz[i] * side, t.y[i] + up, t.z[i] + t.fx[i] * side];
  const step = Math.hypot(t.x[1] - t.x[0], t.z[1] - t.z[0]);
  for (let s = 0.5; s < (n - 1) * step; s += SLEEPER.apart) {
    const i = Math.min(n - 2, Math.floor(s / step));
    const u = s / step - i;
    const [x, y, z] = [t.x, t.y, t.z].map((list) => list[i] + (list[i + 1] - list[i]) * u);
    const rise = (t.y[i + 1] - t.y[i]) / step;
    const l = Math.hypot(1, rise);
    const o = { x, y, z, f: [t.fx[i] / l, rise / l, t.fz[i] / l], u: [(-t.fx[i] * rise) / l, 1 / l, (-t.fz[i] * rise) / l], r: [-t.fz[i], 0, t.fx[i]] };
    pileAt(x, z).box(o, -SLEEPER.wide / 2, SLEEPER.wide / 2, -0.1, SLEEPER.high - 0.1, -SLEEPER.long / 2, SLEEPER.long / 2, 'dark');
  }
  // Steel in pieces of 60 m, so that every square of the map gets its own.
  const w = RAIL.wide / 2;
  const top = SLEEPER.high - 0.1 + RAIL.high;
  const section = [[-w, 0], [w, 0], [w, -RAIL.high], [-w, -RAIL.high]];
  for (let from = 0; from < n - 1; from += 30) {
    const to = Math.min(n - 1, from + 30);
    for (const side of [-GAUGE / 2, GAUGE / 2]) {
      const points = [];
      for (let i = from; i <= to; i += i + 3 <= to ? 3 : Math.max(1, to - i)) points.push(point(i, side, top));
      pileAt(t.x[from], t.z[from]).bar(points, section, 'rail');
    }
  }
}

/** A flat wheel at either end of a lift. */
export function drawWheels(l, pileAt) {
  if (l.kind === 'belt') return;
  for (const [x, y, z] of [l.held[0], l.held.at(-1)]) {
    const r = l.gauge / 2 - 0.03;
    pileAt(x, z).pole([x, y - 0.14, z], [x, y + 0.04, z], r, 'steel', 14);
    pileAt(x, z).pole([x, y + 0.04, z], [x, y + 0.2, z], r * 0.3, 'dark', 8);
  }
}
