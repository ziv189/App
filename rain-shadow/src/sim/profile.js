// A side profile drawn the way a shaper would: straight pieces and arcs, joined smoothly.
// Angles are in degrees, uphill positive. s is horizontal distance, y is height.
// Everything is exact (no lookup error), and the slope is exact too.

import { RAD } from './numbers.js';

const LINE = 0;
const ARC = 1;

export function drawProfile(startS, startY, startAngle) {
  const parts = []; // { kind, s0, s1, y0, a, tan | cs, cy, r, bend }
  const marks = {};
  let s = startS;
  let y = startY;
  let a = startAngle * RAD;

  const pen = {
    /** Straight on for this many metres, measured along the surface. */
    line(length, angle) {
      if (angle !== undefined) a = angle * RAD;
      const dx = length * Math.cos(a);
      parts.push({ kind: LINE, s0: s, s1: s + dx, y0: y, tan: Math.tan(a), cs: 0, cy: 0, r: 0, bend: 0 });
      s += dx;
      y += length * Math.sin(a);
      return pen;
    },
    /** Straight on until this horizontal position. */
    lineTo(targetS, angle) {
      if (angle !== undefined) a = angle * RAD;
      return pen.line((targetS - s) / Math.cos(a));
    },
    /** Straight on until this height. */
    lineToHeight(targetY, angle) {
      if (angle !== undefined) a = angle * RAD;
      return pen.line((targetY - y) / Math.sin(a));
    },
    /** Bend to a new angle with this radius. */
    arc(angle, r) {
      const b = angle * RAD;
      const bend = b > a ? 1 : -1;
      const cs = s - bend * r * Math.sin(a);
      const cy = y + bend * r * Math.cos(a);
      const s1 = cs + bend * r * Math.sin(b);
      const y1 = cy - bend * r * Math.cos(b);
      parts.push({ kind: ARC, s0: s, s1, y0: y, tan: 0, cs, cy, r, bend });
      s = s1;
      y = y1;
      a = b;
      return pen;
    },
    /** A clean vertical edge. */
    drop(height) {
      y -= height;
      return pen;
    },
    mark(name) {
      marks[name] = { s, y, angle: a / RAD };
      return pen;
    },
    done() {
      return makeProfile(parts, marks);
    },
  };
  return pen;
}

function makeProfile(parts, marks) {
  const first = parts[0];
  const last = parts[parts.length - 1];
  const startS = first.s0;
  const endS = last.s1;
  const cells = Math.ceil(endS - startS) + 1;
  // One bin per metre holding the first part that can cover it, so lookups never search far.
  const bin = new Uint16Array(cells);
  for (let i = 0, p = 0; i < cells; i++) {
    while (p < parts.length - 1 && parts[p].s1 < startS + i) p++;
    bin[i] = p;
  }

  /** out.y and out.slope (rise per metre) at horizontal position s. */
  function at(s, out) {
    if (s <= startS) {
      const slope = slopeOf(first, startS);
      out.y = first.y0 + slope * (s - startS);
      out.slope = slope;
      return out;
    }
    if (s >= endS) {
      const slope = slopeOf(last, endS);
      out.y = heightOf(last, endS) + slope * (s - endS);
      out.slope = slope;
      return out;
    }
    let p = bin[(s - startS) | 0];
    while (p < parts.length - 1 && s > parts[p].s1) p++;
    out.y = heightOf(parts[p], s);
    out.slope = slopeOf(parts[p], s);
    return out;
  }

  return { at, marks, startS, endS, parts };
}

function heightOf(p, s) {
  if (p.kind === LINE) return p.y0 + p.tan * (s - p.s0);
  const d = s - p.cs;
  return p.cy - p.bend * Math.sqrt(Math.max(0, p.r * p.r - d * d));
}

function slopeOf(p, s) {
  if (p.kind === LINE) return p.tan;
  const d = s - p.cs;
  return (p.bend * d) / Math.sqrt(Math.max(1e-9, p.r * p.r - d * d));
}
