// Freezer Burn: five cracks in the ice across the south slope, each wider than the one before. The far side always lies
// lower than the near one. How fast you have to be for each is set by how far it is and how deep you may fall:
// about 6, 9, 11, 13 and 16 m/s. Nobody has to: there is snow on both sides.

const X = 2629;
const Z = 1474;
const FACES = 322;
const EDGES = [12, 32, 55, 82, 112]; // where the cracks begin, in both lanes
const ICE = [18, 17.5, 16, 14, 12]; // how steep the ice is above each of them
const THIN = [20, 21, 20, 18, 16];
const FAR = 0.9; // how high the far side stands over the floor of the crack
const LANES = [
  // The real one, and a lane beside it where every crack is half as wide.
  { name: 'Freezer Burn', t: 0, half: 11, ice: ICE, wide: [3, 5, 8, 11, 15], down: [2, 3.2, 5.2, 7, 9.2] },
  { name: 'Freezer Burn, the thin side', t: 33, half: 6, ice: THIN, wide: [1.5, 2.5, 4, 5.5, 7.5], down: [1.5, 2.3, 3.4, 4.6, 6] },
];

export function build(k) {
  const at = (s, t = 0) => k.from(X, Z, FACES, s, t);
  for (const lane of LANES) {
    k.ramp({
      name: lane.name, ...at(0, lane.t), faces: FACES, half: lane.half, calm: 0.3,
      wall: 6, // the sides are slopes, not walls: ride off wherever you like
      // Blown snow lies where you land, bare ice where you leave.
      made: (s) => (EDGES.some((e) => s > e - 5 && s <= e) ? 'ice' : 'powder'),
      draw(pen) {
        let s = 0;
        let y = 0;
        EDGES.forEach((e, i) => {
          y -= (e - s) * Math.tan((lane.ice[i] * Math.PI) / 180);
          pen.lineTo(e, -lane.ice[i]).mark(`crack ${i + 1}`).drop(lane.down[i] + FAR - 0.1);
          s = e + lane.wide[i];
          y -= lane.down[i];
          // The floor, and a bank up to the far side that you can ride out over.
          const floor = lane.wide[i] - 1.1;
          pen.lineTo(e + floor, -Math.atan(0.1 / floor) / (Math.PI / 180)).lineToHeight(y, 39.3);
          s = e + floor + FAR / Math.tan((39.3 * Math.PI) / 180);
        });
        return pen.line(11, -20).line(10, -27);
      },
    });
    for (const e of EDGES) k.dye({ points: [-0.9, -0.3, 0.3, 0.9].map((u) => { const p = at(e - 0.4, lane.t + u * lane.half); return [p.x, p.z]; }), wide: 0.2 });
  }
  const mid = at(60);
  k.extra({ key: 'burn', name: 'Freezer Burn', x: Math.round(mid.x), z: Math.round(mid.z), text: 'Five cracks in the ice: 3, 5, 8, 11 and 15 m.' });
  const p = at(-20);
  k.start('burn', {
    x: p.x, z: p.z, faces: FACES, speed: 4, end: 135,
    lines: ['Straight on. Each crack is wider than the last, and each time you are faster.', 'The right lane has the same cracks at half the size.', 'Stop on the ice between two and ride off to either side.', 'Left of it all there is only snow.'],
  });
}
