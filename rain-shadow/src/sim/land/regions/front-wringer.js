// Under the Wringer: bumps and drops right below the chair, where everybody can see them.

const TOP = { x: 2330, z: 1945 };
const LOW = { x: 980, z: 1965 };
const STEP = (LOW.z - TOP.z) / (TOP.x - LOW.x);
/** Map z below the chair at this map x. */
const line = (x) => TOP.z + (TOP.x - x) * STEP;

// The towers stand on the line, every 90 m or so. Nothing here comes closer to it than 3 m, and there are always two ways.
const NEAR = 3.5;
const FAR = 15.5;

/** x, side (-1 north, 1 south), how far down it goes. The biggest are in the middle, where the chair hangs lowest. */
const DROPS = [[2128, 1, 1.2], [2092, -1, 1.5], [2040, 1, 2], [1998, -1, 2.2], [1948, 1, 2.6], [1900, -1, 3], [1846, 1, 3.2], [1768, -1, 4], [1716, 1, 2], [1664, 1, 4], [1606, -1, 3], [1548, 1, 2.6]];
const BUMPS = [[2206, 1], [2200, -1], [2178, 1], [2170, -1], [2128, -1], [2000, 1], [1950, -1], [1806, 1], [1800, -1], [1716, -1], [1660, -1], [1604, 1], [1540, -1]];

export function buildWringer(k) {
  k.clear({ path: [[2250, line(2250)], [1450, line(1450)], [1330, 1940]], half: 24 });
  for (const [x, side, drop] of DROPS) {
    const z = line(x);
    const [a, b] = side < 0 ? [z - FAR, z - NEAR] : [z + NEAR, z + FAR];
    k.cliff({ name: drop > 3.5 ? 'the judges’ drop' : 'drop', path: [[x, a], [x + 1.5, (a + b) / 2], [x, b]], drop, back: 20 + drop * 5, fade: 4, step: 1.5 });
    k.dye({ points: [[x + 0.4, a + 3], [x + 1.9, (a + b) / 2], [x + 0.4, b - 3]] });
  }
  for (const [x, side] of BUMPS) {
    const z = line(x) + side * 9;
    k.lump({ name: 'bump', x, z, faces: 270, long: 5.5, wide: 5, high: 1 });
  }
  const s = { x: 2244, z: line(2244) + 8 };
  k.sign({ x: 2236, z: line(2236) + 19, faces: 90, number: 15, text: 'Under the Wringer' });
  k.start('wringer', {
    x: s.x, z: s.z, faces: 270, speed: 6, end: 740,
    lines: [
      'Left of the towers: seven drops, from 1.2 to 4 meters. It is powder down there.',
      'Right of them: five drops, and bumps to warm up on.',
      'Change sides between two towers, every time.',
      'Ride past everything in the middle and wave. They will whistle.',
    ],
  });
}
