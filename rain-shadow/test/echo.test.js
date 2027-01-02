// Whoever stays behind in the air in flow has fewer points than you, but is still whole: no holes, no piece missing.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { thinGear } from '../src/view/flow/thin.js';

/** A round bar out of many corners, its two ends on different bones. */
function bar(long, round) {
  const place = [];
  const normal = [];
  const index = [];
  const hold = [];
  const share = [];
  for (let i = 0; i <= long; i++) {
    for (let j = 0; j < round; j++) {
      const a = (j / round) * 2 * Math.PI;
      place.push(Math.cos(a) * 0.1, (i / long) * 0.8, Math.sin(a) * 0.1);
      normal.push(Math.round(Math.cos(a) * 127), 0, Math.round(Math.sin(a) * 127), 0);
      hold.push(i < long / 2 ? 3 : 4, 0, 0, 0);
      share.push(255, 0, 0, 0);
      if (i === long) continue;
      const o = i * round + j;
      const e = i * round + ((j + 1) % round);
      index.push(o, o + round, e, e, o + round, e + round);
    }
  }
  const list = (array) => ({ array, count: (long + 1) * round });
  return {
    attributes: { position: list(new Float32Array(place)), normal: list(new Int8Array(normal)), skinIndex: list(new Uint8Array(hold)), skinWeight: list(new Uint8Array(share)) },
    index: { array: new Uint16Array(index), count: index.length }, drawRange: { count: Infinity },
  };
}

test('thinned out it has a fraction of the triangles and no new holes', () => {
  const g = bar(80, 60);
  const { at, list, faces } = thinGear(g);
  assert.ok(faces.length < g.index.count / 5, `${faces.length / 3} of ${g.index.count / 3} triangles`);
  // Every edge inside of it belongs to two triangles. Only the two open ends have edges with one.
  const edges = new Map();
  for (let i = 0; i < faces.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) {
    const [p, q] = [list[faces[i + a]][0], list[faces[i + b]][0]].sort((x, y) => x - y);
    edges.set(`${p} ${q}`, (edges.get(`${p} ${q}`) || 0) + 1);
  }
  for (const [edge, many] of edges) {
    if (many % 2 === 0) continue;
    const [p, q] = edge.split(' ').map((i) => g.attributes.position.array[at[i] * 3 + 1]);
    assert.ok((p < 0.04 && q < 0.04) || (p > 0.76 && q > 0.76), `an open edge ${p} to ${q} m up`);
  }
});
