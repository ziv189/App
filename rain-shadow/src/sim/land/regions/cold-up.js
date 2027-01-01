// The upper half of the Cold Wash: Freezer Door (31), Three Shelves (32) and Best Before (36).

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** How far along a path of map points you are at this map z. The paths here all run south. */
function along(path, z) {
  let s = 0;
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1];
    const [bx, bz] = path[i];
    const l = Math.hypot(bx - ax, bz - az);
    if (z <= bz) return s + (l * (z - az)) / (bz - az);
    s += l;
  }
  return s;
}

/** Nearly nothing within `half` meters of `at`, 1 further away: the aisle through a cliff. */
const aisle = (s, at, half) => smooth((Math.abs(s - at) - half) / 9);

export function build(k) {
  door(k);
  shelves(k);
  spines(k);
}

function door(k) {
  // Walk along a cliff and the drop is on your right, so these run from north to south.
  // The main door: 3 m at its ends, 5 m in the middle. The side door north of it is a step of 1.5 m.
  k.cliff({ name: 'Freezer Door', path: [[3176, 1322], [3168, 1345], [3165, 1372], [3170, 1400], [3180, 1424]], drop: 5, back: 34, fade: 7, scale: (s, l) => 0.6 + 0.4 * Math.sin((Math.PI * s) / l) });
  k.cliff({ name: 'side door', path: [[3163, 1278], [3164, 1296], [3170, 1312]], drop: 1.5, back: 20, fade: 7 });
  // What blew over the edge lies deep below it.
  k.field({ name: 'below the door', x: 3140, z: 1355, faces: 272, long: 64, wide: 170, made: 'powder', raise: (a, b, y) => y });
  k.start('freezer', {
    x: 3199, z: 1368, faces: 272, speed: 3, end: 150,
    lines: ['The middle is 5 m down. Leave it slowly and you still land moving.', 'Either end of the door is 3 m.', 'The side door, to the right, is a step of 1.5 m.', 'Straight on below it: Three Shelves. Right: Best Before. Left: Freezer Burn.'],
  });
}

function shelves(k) {
  // At the north end the first two stand so close together that you clear both at once. Further south there is room to
  // turn between them. The gaps stand in one line from top to bottom: an aisle you can see from below and find again
  // from above.
  const shelf = (name, path, drop, back, gap, low) => {
    const at = along(path, gap);
    const from = along(path, 1268);
    k.cliff({ name, path, drop, back, fade: 11, scale: (s) => (low + (1 - low) * smooth((s - from) / 24)) * aisle(s, at, 7) });
  };
  shelf('top shelf', [[2936, 1230], [2937, 1262], [2954, 1300], [2968, 1345], [2974, 1382]], 5, 42, 1320, 0.8);
  shelf('middle shelf', [[2926, 1228], [2924, 1290], [2918, 1340], [2916, 1382]], 6.8, 44, 1315, 0.8);
  shelf('bottom shelf', [[2862, 1226], [2858, 1285], [2858, 1340], [2862, 1386]], 10, 45, 1310, 0.78);
  const place = k.start('shelves', {
    x: 3000, z: 1313, faces: 264, speed: 4, end: 170,
    lines: ['Left of the aisle: one at a time, 5 m, then 7, then 10.', 'Far right the first two stand close together. Clear both at once.', 'The aisle goes through all three without a drop.', 'The edges run low beside the aisle. Pick your own height.'],
  });
  Object.assign(place, { X: 2909, Z: 1306 }); // the number on the map shows where they really are
}

function spines(k) {
  const Z = [1146, 1163, 1180, 1197, 1214];
  const HIGH = [6.2, 7.6, 8.6, 7.2, 6];
  const FROM = [2982, 2990, 2996, 2988, 2978];
  Z.forEach((z, i) => {
    const h = HIGH[i];
    const x = FROM[i];
    // Dead straight, or the sides get creases where the line bends.
    k.ridge({
      name: 'Best Before', left: 48, right: 48, round: 0.7, toe: 1.6, step: 3,
      path: [[x, z, 0], [x - 16, z, h * 0.6], [x - 32, z, h], [x - 55, z, h * 0.95], [x - 74, z, h * 0.55], [x - 86, z, 0]],
    });
  });
  k.start('bestbefore', {
    x: 3024, z: 1181, faces: 271, speed: 5, end: 130,
    lines: ['Ride one from top to bottom, along the edge.', 'Cross them: up one side, over the top, down the other, four times.', 'Stay in a valley between two. It is a half pipe with snow for walls.'],
  });
}
