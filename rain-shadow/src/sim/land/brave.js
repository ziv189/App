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

// And where flow goes no faster than on its first level (rush.js), because on both sides there is something you would hit before
// you are round the bend. You still go higher there.
const narrow = [];

export const beNarrow = (box) => narrow.push(box);

export function narrowAt(x, z) {
  for (let i = 0; i < narrow.length; i++) {
    const b = narrow[i];
    if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) return true;
  }
  return false;
}
