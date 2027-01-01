// A hand with a pen. Its lines are a little unsure of themselves, and a little thicker where it pressed harder.
// Everything is in meters on the map, so the drawing is the same at every size.

import { noise } from '../../sim/land/noise.js';

const PAPER = [239, 231, 214];
const INKS = { ink: [34, 44, 54], red: [172, 36, 44], pink: [207, 63, 122], orange: [217, 83, 30] };

/** Ink that is thinned down to a strength from 0 to 1. Mixed, not see-through, so strokes that cross don't get darker. */
export function tone(strong, ink = 'ink') {
  return `rgb(${PAPER.map((p, i) => Math.round(p + (INKS[ink][i] - p) * strong)).join(' ')})`;
}

/** `random` is only asked by those who scatter things. */
export function makePen(g, random) {
  g.lineCap = g.lineJoin = 'round';
  const aside = (x, z, by, kind) => by * noise(x / 70, z / 70, kind) + by * 0.5 * noise(x / 23, z / 23, kind + 2);

  const pen = {
    g,
    between: (a, b) => a + (b - a) * random(),

    /** A line through points [x, z]. `press` is how much its width changes along the way. */
    line(points, { wide = 6, color = tone(1), shake = 6, press = 0.35 } = {}) {
      const p = points.map(([x, z]) => [x + aside(x, z, shake, 3), z + aside(x, z, shake, 4)]);
      g.strokeStyle = color;
      if (p.length === 2) p.splice(1, 0, [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2]);
      let [x, z] = p[0];
      for (let i = 1; i < p.length - 1; i++) {
        const last = i === p.length - 2;
        const [nx, nz] = last ? p[i + 1] : [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2];
        g.lineWidth = wide * (1 + press * noise(x / 160, z / 160, 6));
        g.beginPath();
        g.moveTo(x, z);
        g.quadraticCurveTo(p[i][0], p[i][1], nx, nz);
        g.stroke();
        x = nx;
        z = nz;
      }
    },

    /** Many short strokes at once: [x, z, to x, to z, ...]. */
    strokes(list, { wide = 5, color = tone(1) } = {}) {
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      for (let i = 0; i < list.length; i += 4) {
        g.moveTo(list[i], list[i + 1]);
        g.lineTo(list[i + 2], list[i + 3]);
      }
      g.stroke();
    },

    /** Dots of ink: [x, z, size, ...]. */
    dots(list, color) {
      g.fillStyle = color;
      g.beginPath();
      for (let i = 0; i < list.length; i += 3) {
        g.moveTo(list[i] + list[i + 2], list[i + 1]);
        g.arc(list[i], list[i + 1], list[i + 2], 0, 7);
      }
      g.fill();
    },

    /** Lettering. `turn` in degrees, `lower` how far below (x, z) it stands after that, `bold` thickens a thin pen. */
    word(text, x, z, size, { color = tone(1), turn = 0, lower = 0, align = 'center', bold = 0 } = {}) {
      g.save();
      g.translate(x, z);
      g.rotate((turn * Math.PI) / 180);
      g.font = `${size}px Odile, cursive`;
      g.textAlign = align;
      g.textBaseline = 'alphabetic';
      g.fillStyle = g.strokeStyle = color;
      g.fillText(text, 0, lower);
      if (bold) {
        g.lineWidth = bold;
        g.strokeText(text, 0, lower);
      }
      g.restore();
    },
  };
  return pen;
}

/** Points along straight legs, no further apart than `step`, so that the hand can shake between them. */
export function legs(points, step = 60) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
    for (let q = 1; q <= n; q++) out.push([ax + ((bx - ax) * q) / n, az + ((bz - az) * q) / n]);
  }
  return out;
}
