export const name = 'sandbox';
export function shape(k) {
  k.run({ name: 'test run', path: [[2700, 2200], [2600, 2230], [2480, 2200], [2380, 2230]], half: 14, bank: 1.2 });
  k.level({ name: 'test yard', x: 2600, z: 2420, faces: 270, long: 260, wide: 150, blend: 30, tilt: 12, groomed: true });
  k.dig({ name: 'test creek', path: [[2720, 2300], [2640, 2320], [2560, 2300], [2460, 2330]], half: 7, deep: 2.5, up: 0.6 });
}
export function build(k) {
  const j = k.jump({ name: 'J14', x: 2640, z: 2440, faces: 270, gap: 14, lip: 25 });
  console.log('jump lip', j.lip, 'marks', Object.keys(j.marks), 'kicker', j.marks.lip.s.toFixed(1), 'm long, lip', (j.lip.y - (k.sea(2641, 2447) - 2260)).toFixed(2), 'm over the snow');
  k.pipe({ name: 'pipe', path: [[2690, 2380], [2510, 2380]], floor: 7, r: 6.2, high: 5, steep: 78, deck: 3 });
  k.block({ name: 'roof', x: 2690, z: 2470, faces: 250, long: 12, wide: 8, high: 4, gable: 25 });
  k.block({ name: 'flat roof', x: 2665, z: 2470, faces: 250, long: 10, wide: 6, high: 3, tilt: 8 });
  k.lump({ name: 'pillow', x: 2560, z: 2470, faces: 270, wide: 3, long: 2.6, high: 2.2, kind: 'pillow', front: 0.2 });
  k.lump({ name: 'dome', x: 2545, z: 2470, wide: 6, high: 3 });
  k.lump({ name: 'cone', x: 2525, z: 2470, wide: 8, high: 6, kind: 'cone' });
  k.sweep({ name: 'spine', path: [[2600, 2465], [2570, 2462]], step: 1, from: -4, section: (p) => p.arc(45, 3).lineToHeight(3.2).arc(-45, 0.5).lineToHeight(0.88).arc(0, 3), fade: 6 });
  k.sweep({ name: 'curved wall', path: [[2500, 2430], [2488, 2440], [2484, 2455], [2490, 2470]], step: 0.5, from: 0, section: (p) => p.arc(75, 3.5).lineToHeight(5).line(2, 0) });
  k.field({ name: 'moguls', x: 2560, z: 2420, faces: 270, long: 60, wide: 20, raise: (s, t, y) => y + 0.35 * (1 + Math.cos((s / 4.2) * Math.PI * 2 + (Math.floor((t + 100) / 3.4) % 2) * Math.PI) * Math.sin(((t + 100) / 3.4) * Math.PI) ** 2) });
  k.rail({ name: 'kinked', points: [[2620, 2460, 0.6], [2614, 2460, 0.6], [2609, 2460, 1.6], [2603, 2460, 1.2]] });
  k.post({ name: 'lamp', x: 2600, z: 2450, high: 8 });
  k.ridge({ name: 'dune', base: 2060, path: [[5400, 1150, 0], [5380, 1080, 24], [5375, 1020, 30], [5385, 950, 22], [5410, 890, 0]], left: 33, right: 12, toe: 5, step: 6, round: 0.5, made: 'loose' });
  for (const a of [[[5050, 1550, 190], [5000, 1830, 100], [4957, 2111, 0]], [[5050, 1550, 190], [5320, 1440, 90], [5584, 1364, 0]], [[5050, 1550, 190], [4890, 1440, 90], [4737, 1350, 0]]]) k.ridge({ name: 'arm', base: 2060, path: a, left: 32, right: 32, toe: 6, round: 0.8, step: 8, made: 'loose' });
  k.cliff({ name: 'cliff', path: [[2640, 2500], [2640, 2470], [2636, 2430], [2640, 2400]].map(([x, z]) => [x - 40, z - 300]), drop: 8, back: 45, fade: 12 });
  k.start('wringer', { x: 2660, z: 2440, faces: 270, speed: 8 });
}
