// Everything that stands on the mountain and can be skied on or into: kickers, walls, roofs, pillows, dunes.
//
// A piece only ever adds height to the ground it is given. In the game's own coordinates it has a box
// { x0, z0, x1, z1 } and two answers:
//
//   at(x, z, y)     the height here, when everything before it makes it y
//   made(x, z)      what it is made of here (numbers.js), or null if you are still on whatever is under it
//
// and optional ones: cut(x, z) says you are on a side wall that is cut square, part(box) gives a quicker version of
// itself for one square, and `net` says how it is drawn (view/nets.js). With `unseen` it is only felt, because something
// else shows it: the line over the edges of a flight of steps. Pieces are asked in the order they were added.

const SIZE = 32; // meters along a square
const X0 = -2640;
const Z0 = -3760;
const COLS = 224;
const ROWS = 160;

export const pieces = [];
const squares = new Array(COLS * ROWS).fill(null);

export function add(piece) {
  const order = pieces.push(piece);
  const i0 = Math.max(0, Math.floor((piece.x0 - X0) / SIZE));
  const i1 = Math.min(COLS - 1, Math.floor((piece.x1 - X0) / SIZE));
  const j0 = Math.max(0, Math.floor((piece.z0 - Z0) / SIZE));
  const j1 = Math.min(ROWS - 1, Math.floor((piece.z1 - Z0) / SIZE));
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const x = X0 + i * SIZE;
      const z = Z0 + j * SIZE;
      const here = piece.part ? piece.part({ x0: x, z0: z, x1: x + SIZE, z1: z + SIZE }) : piece;
      if (!here) continue;
      // Who draws it, and what it stands on, is the same for every part of it.
      here.net = piece.net;
      here.order = order;
      (squares[j * COLS + i] ||= []).push(here);
    }
  }
  return piece;
}

/** The pieces that may reach this point, or null. */
export function near(x, z) {
  const i = ((x - X0) / SIZE) | 0;
  const j = ((z - Z0) / SIZE) | 0;
  return i < 0 || j < 0 || i >= COLS || j >= ROWS ? null : squares[j * COLS + i];
}
