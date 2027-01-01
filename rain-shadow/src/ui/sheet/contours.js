// Contour lines: where a net of heights passes through a certain height.

/**
 * `net` holds `cols` times `rows` heights, row after row. Answers with lists of points [x, y] counted in steps of the net.
 * A line that runs in a circle ends on the point it began with.
 */
export function trace(net, cols, rows, level) {
  // Every point of a line lies on an edge between two neighbors. Edge 2k runs from point k to the right, 2k + 1 down.
  const links = new Map();
  const link = (a, b) => {
    links.has(a) ? links.get(a).push(b) : links.set(a, [b]);
    links.has(b) ? links.get(b).push(a) : links.set(b, [a]);
  };
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < cols - 1; i++) {
      const k = j * cols + i;
      const a = net[k] > level;
      const b = net[k + 1] > level;
      const c = net[k + cols + 1] > level;
      const d = net[k + cols] > level;
      if (a === b && b === c && c === d) continue;
      const cut = [];
      if (a !== b) cut.push(2 * k);
      if (b !== c) cut.push(2 * (k + 1) + 1);
      if (c !== d) cut.push(2 * (k + cols));
      if (d !== a) cut.push(2 * k + 1);
      if (cut.length === 2) link(cut[0], cut[1]);
      else {
        // A saddle: two corners are high and two are low. The middle decides which two belong together.
        const high = (net[k] + net[k + 1] + net[k + cols] + net[k + cols + 1]) / 4 > level;
        if (high === a) {
          link(cut[0], cut[1]);
          link(cut[2], cut[3]);
        } else {
          link(cut[3], cut[0]);
          link(cut[1], cut[2]);
        }
      }
    }
  }
  const point = (edge) => {
    const k = edge >> 1;
    const down = edge & 1;
    const from = net[k];
    const u = (level - from) / (net[k + (down ? cols : 1)] - from);
    return [(k % cols) + (down ? 0 : u), Math.floor(k / cols) + (down ? u : 0)];
  };
  const lines = [];
  const walk = (start) => {
    const line = [point(start)];
    for (let at = start; ; ) {
      const next = links.get(at)?.pop();
      if (next === undefined) break;
      const back = links.get(next);
      back.splice(back.indexOf(at), 1);
      line.push(point(next));
      at = next;
    }
    if (line.length > 1) lines.push(line);
  };
  for (const [edge, ends] of links) if (ends.length === 1) walk(edge); // those that run off the net first
  for (const [edge, ends] of links) if (ends.length > 0) walk(edge);
  return lines;
}

/** Evens out a net of heights: every point becomes the mean of itself and its neighbors. */
export function calm(net, cols, rows) {
  const out = new Float32Array(net.length);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      let sum = 0;
      let all = 0;
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          if (i + a < 0 || i + a >= cols || j + b < 0 || j + b >= rows) continue;
          const w = (2 - Math.abs(a)) * (2 - Math.abs(b));
          sum += w * net[(j + b) * cols + i + a];
          all += w;
        }
      }
      out[j * cols + i] = sum / all;
    }
  }
  return out;
}
