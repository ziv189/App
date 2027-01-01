// Which place comes next when you push a stick or press an arrow: the nearest one in that direction, where being a
// little off to the side counts as being further away.

/** How far `p` is from `from` in the direction (dx, dy), y pointing down. Infinity if it lies somewhere else. */
function distance(from, p, dx, dy) {
  const l = Math.hypot(dx, dy);
  const x = p.x - from.x;
  const y = p.y - from.y;
  const on = (x * dx + y * dy) / l;
  const off = Math.abs(x * dy - y * dx) / l;
  return p === from || on < 1 || off > on * 1.25 ? Infinity : (on * on + off * off) / on;
}

/** The next of `list`, things with x and y in pixels, seen from one of them. Or null. */
export function next(list, from, dx, dy) {
  let best = null;
  let least = Infinity;
  for (const p of list) {
    const far = distance(from, p, dx, dy);
    if (far < least) {
      least = far;
      best = p;
    }
  }
  return best;
}

export const ARROWS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Everything that can be reached from `start` with the steps of `web`. */
export function reach(web, start) {
  const seen = new Set([start]);
  for (const p of seen) for (const q of web.get(p)) if (q) seen.add(q);
  return seen;
}

/**
 * For every place the next one to the right, to the left, below and above. The nearest would do, but where places stand
 * close together one of them can hide behind its neighbors from all four sides. Then somebody sends you there instead.
 */
export function makeWeb(list) {
  const web = new Map(list.map((p) => [p, ARROWS.map(([dx, dy]) => next(list, p, dx, dy))]));
  const home = list[0];
  const counts = () => {
    const back = new Map(list.map((p) => [p, []]));
    for (const [p, steps] of web) for (const q of steps) if (q) back.get(q).push(p);
    const there = reach(web, home);
    const here = reach(back, home);
    return { there, here, all: there.size + here.size };
  };
  for (let round = 0; round < list.length; round++) {
    const { there, here, all } = counts();
    if (all === list.length * 2) break;
    // Either some cannot be reached, or from some there is no way back.
    const lost = there.size < list.length;
    const ideas = [];
    for (const p of list) {
      if (lost ? !there.has(p) : here.has(p)) continue;
      for (const q of list) {
        if (lost ? there.has(q) : !here.has(q)) continue;
        ARROWS.forEach(([dx, dy], i) => ideas.push([distance(p, q, dx, dy), p, i, q]));
      }
    }
    const good = ideas.filter((idea) => idea[0] < Infinity).sort((a, b) => a[0] - b[0]).find(([, p, i, q]) => {
      const steps = web.get(p);
      const before = steps[i];
      steps[i] = q;
      if (counts().all > all) return true;
      steps[i] = before;
      return false;
    });
    if (!good) break;
  }
  return web;
}
