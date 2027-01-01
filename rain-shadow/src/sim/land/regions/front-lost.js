// Lost Property: a tree run between Tumble Dry and the bottom, hung with mittens.

const LINE = [[1872, 2462], [1840, 2470], [1800, 2466], [1752, 2477], [1704, 2474], [1656, 2488], [1608, 2486], [1560, 2499], [1512, 2498], [1464, 2511], [1430, 2513], [1400, 2519], [1350, 2530], [1322, 2530]];
/** The short way: where the odd mittens point. */
const SHORT = [[1712, 2474], [1680, 2466], [1640, 2461], [1595, 2465], [1555, 2480], [1512, 2498]];

/** What many skis have left behind: a firm floor with a soft bank on either side. */
function track(k, name, path, half) {
  k.sweep({
    name, path, step: 2, from: -half - 2.3, fade: 8, made: 'hardpack',
    section: (p) => p.arc(26, 2).lineToHeight(0.8).arc(-26, 1.2).lineToHeight(0.17).arc(0, 1).line(2 * half - 1.4).arc(26, 1).lineToHeight(0.72).arc(-26, 1.2).lineToHeight(0.1).arc(0, 0.4),
  });
  k.clear({ path, half: half + 2 });
}

export function buildLost(k) {
  k.thicket({ x: 1610, z: 2494, faces: 273, long: 400, wide: 84, apart: 4.2 });
  track(k, 'Lost Property', LINE, 3);
  track(k, 'the short way', SHORT, 2);
  k.clear({ path: LINE.slice(-5), half: 10 });
  k.clear({ path: [[1400, 2519], [1330, 2530], [1288, 2508]], half: 17 });
  k.clear({ x: 1306, z: 2536, r: 24 });
  // Bumps to hop from, between two bends.
  for (const [x, z] of [[1846, 2469], [1728, 2475], [1584, 2493], [1488, 2505]]) k.lump({ name: 'root', x, z, faces: 270, long: 4, wide: 2.6, high: 0.6, made: 'hardpack' });
  // Mittens on sticks, where you can nearly touch them.
  for (let i = 1; i < LINE.length - 2; i++) {
    const [x, z] = LINE[i];
    const [x1, z1] = LINE[i + 1];
    for (const u of [0.15, 0.6]) hang(k, x + (x1 - x) * u, z + (z1 - z) * u + ((i + (u > 0.5)) % 2 ? 5.1 : -5.1), 0);
  }
  // These point at the short way.
  for (const [x, z] of [[1722, 2468.5], [1704, 2465], [1682, 2460]]) hang(k, x, z, 0.5);
  k.sign({ x: 1866, z: 2456, faces: 90, number: 16, text: 'Lost Property' });
  k.start('lostproperty', {
    x: 1874, z: 2460, faces: 283, speed: 6, end: 480,
    lines: [
      'Follow the track between the banks, 50 km/h is plenty.',
      'Where three mittens point the same way, go right. It is shorter and narrower.',
      'Leave the track and pick your own gaps. They are 4 meters wide, more or less.',
      'Hop off every root without losing a mitten.',
    ],
  });
}

/** A stick with a mitten on it. `points` stretches it into a pointing one. */
function hang(k, x, z, points) {
  k.post({ name: 'stick', x, z, high: 1.5, trunk: 0.03, tone: 'wood' });
  k.box({ x, z, faces: 300, long: 0.14 + points, wide: 0.14, high: 0.24 - points * 0.2, on: 1.45, tone: 'dark' });
}
