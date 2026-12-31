// What each part of the body is painted like, in both outfits (p.24): black on snow, white on sand.
// "That is why you can always see yourself." The jacket is a shade lighter than the pants and the
// helmet shines a little, so arms and legs still separate when everything is black.

export const PARTS = [
  'jacket', 'pants', 'helmet', 'goggles', 'mask', 'hood', 'glove', 'boot', 'ski', 'base', 'pole', 'grip',
];
export const PART = Object.fromEntries(PARTS.map((name, i) => [name, i]));

// [color, roughness]
export const BLACK = {
  jacket: [0x2b2d31, 0.82],
  pants: [0x17181b, 0.88],
  helmet: [0x1b1c1f, 0.34],
  goggles: [0x4a4f57, 0.16],
  mask: [0x101113, 0.9],
  hood: [0x26282c, 0.86],
  glove: [0x111214, 0.7],
  boot: [0x1d1e21, 0.42],
  ski: [0x33363b, 0.4],
  base: [0x0f1012, 0.5],
  pole: [0x3c4046, 0.4],
  grip: [0x101113, 0.7],
};

export const WHITE = {
  jacket: [0xdedcd8, 0.86],
  pants: [0xd0cdc8, 0.9],
  helmet: [0xdedcd8, 0.8],
  goggles: [0x15161a, 0.16],
  mask: [0x17181b, 0.9],
  hood: [0xe2e0dc, 0.88],
  glove: [0x141518, 0.7],
  boot: [0x1a1b1e, 0.45],
  ski: [0xdcdbd8, 0.45],
  base: [0xb9b8b5, 0.5],
  pole: [0xd6d4d0, 0.45],
  grip: [0x141518, 0.7],
};
