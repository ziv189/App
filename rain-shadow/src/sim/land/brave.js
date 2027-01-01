// Where Cruise must not brake for you or hold your legs back (care.js): on the way to a gap that takes everything you have,
// every bit of help would only make you come up short. Boxes in the game's own coordinates.

const boxes = [];

export const beBrave = (box) => boxes.push(box);

export function braveAt(x, z) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
  }
  return false;
}
