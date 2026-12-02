// The Institute valley, for the 3D game. The map data is copied from the 2D prototype
// (../game/src/data.js): positions are in percent of the 6000 x 7600 px map, x east, y south.
// The 3D world uses 6 m per map pixel, so the valley is 36 km wide and 45.6 km long.

export const M_PER_PX = 6;
export const MAP_W = 6000 * M_PER_PX, MAP_H = 7600 * M_PER_PX;          // 36,000 m x 45,600 m
export const toWorld = (px, py) => [(px - 50) * MAP_W / 100, (py - 50) * MAP_H / 100];
export const toMap = (x, z) => [x * 100 / MAP_W + 50, z * 100 / MAP_H + 50];

export const PLACE_NAMES = {
  mars: 'Castle Mars', bridge: 'The Metas Bridge', phobos: 'Phobos Tower', deimos: 'Deimos Tower', northfort: 'The Northfort',
  hillfort: 'The Hill Fort', cairn: "Lea's Cairn", minerva: "Minerva's Fortress", picnic: 'The Picnic Plain', greatwoods: 'The Greatwoods',
  diana: "Diana's Tree Fortress", ceres: 'Ceres, the Bread Fortress', argos: 'The Argos', apollo: 'Castle Apollo', jupiter: "Jupiter's Castle",
  juno: "Juno's Fortress", bacchus: "Bacchus's Burnt Castle", pluto: "Pluto's Stronghold", vulcan: "Vulcan's Forge", venus: 'The Castle of Venus',
  mercury: 'The Castle of Mercury', northwoods: 'The Northwoods', camp: 'The Army Camp', olympus: 'Olympus',
};

// Buildings and points of interest (from the 2D map). at = where the building's base stands.
export const LANDMARKS = [
  { place: 'mars', at: [46, 28.5] },
  { place: 'bridge', at: [44.7, 35.5] },
  { place: 'phobos', at: [38.5, 38.4] },
  { place: 'deimos', at: [29, 18] },
  { place: 'northfort', at: [53, 15.5] },
  { place: 'hillfort', at: [63.5, 21.5] },
  { place: 'cairn', at: [56.2, 24] },
  { place: 'minerva', at: [78, 34.5] },
  { place: 'diana', at: [80, 69.5] },
  { place: 'ceres', at: [43, 66.5] },
  { place: 'apollo', at: [50, 89] },
  { place: 'venus', at: [70, 91.5] },
  { place: 'mercury', at: [30.5, 92.5] },
  { place: 'jupiter', at: [15, 58.5] },
  { place: 'juno', at: [16, 68] },
  { place: 'bacchus', at: [22, 79] },
  { place: 'pluto', at: [13.3, 39.5] },
  { place: 'vulcan', at: [14.2, 49] },
  { place: 'northwoods', at: [50, 6.6] },
  { place: 'camp', at: [59.5, 47.5] },
  { place: 'olympus', at: [52.3, 54], sky: true },
  { place: 'picnic', at: [35, 47] },
  { place: 'greatwoods', at: [64.5, 53] },
  { place: 'argos', at: [47.5, 59.5] },
];

// Ground regions (closed outlines, smoothed into curves like the 2D map).
export const REGIONS = [
  { name: 'westwall', pts: [[-2, -2], [10, -2], [9, 12], [11, 24], [8.5, 36], [10, 48], [8.5, 60], [10, 72], [8.5, 84], [9.5, 97], [9, 102], [-2, 102]] },
  { name: 'eastwall', pts: [[102, -2], [102, 102], [92, 102], [93, 86], [91.5, 72], [94, 58], [92, 44], [94, 30], [92, 16], [93, -2]] },
  { name: 'north', pts: [[-2, -2], [102, -2], [102, 9], [88, 11], [74, 9], [60, 12], [46, 10], [32, 12], [18, 10], [8, 13], [-2, 12]] },
  { name: 'highlands', pts: [[22, 13.5], [36, 12], [50, 13], [64, 12], [72, 16], [70, 26], [66, 34], [58, 40], [48, 41.5], [38, 40.5], [28, 37], [21, 30], [19, 21]] },
  { name: 'foothills', pts: [[9, 34], [18, 33], [24, 40], [25, 52], [24, 64], [26, 76], [22, 85], [10, 86], [8, 72], [10, 60], [8, 48]] },
  { name: 'greatwoods', pts: [[62, 50], [74, 47], [88, 49], [93, 58], [92, 72], [90, 84], [78, 86], [66, 84], [60, 74], [58, 62]] },
  { name: 'autumn', pts: [[70, 56], [82, 55], [86, 64], [80, 74], [70, 72], [66, 63]] },
  { name: 'marsh', pts: [[30, 79.5], [44, 77.5], [58, 78.5], [68, 80.5], [66, 85], [52, 86], [38, 86], [29, 84]] },
  { name: 'killingfield', pts: [[72.5, 33], [75, 30.2], [81, 30.2], [83.6, 33], [83, 36.2], [78, 37.2], [73, 36.2]] },
  { name: 'marsyard', pts: [[41.6, 27], [43.5, 24.2], [48.5, 24.2], [50.4, 27], [49.6, 29.6], [46, 30.4], [42.4, 29.6]] },
  { name: 'sea', pts: [[-2, 96], [20, 95.3], [40, 96.6], [60, 95.6], [80, 96.6], [102, 95.6], [102, 103], [-2, 103]] },
];

// The edges of the canyon as lines (derived from the outlines above and the 2D game's walkable bounds).
export const EDGES = {
  westFoot: [[10, -8], [10, -2], [9, 12], [11, 24], [8.5, 36], [10, 48], [8.5, 60], [10, 72], [8.5, 84], [9.5, 97], [9, 102], [9, 110]],   // x as a function of y
  eastFoot: [[93, -8], [93, -2], [92, 16], [94, 30], [92, 44], [94, 58], [91.5, 72], [93, 86], [92, 102], [92, 110]],
  northFoot: [[-10, 3.4], [-2, 3.2], [15, 4.2], [30, 3.4], [45, 4.0], [60, 3.3], [75, 4.1], [90, 3.5], [102, 3.8], [110, 3.8]],         // y as a function of x
  northBand: [[-10, 12], [-2, 12], [8, 13], [18, 10], [32, 12], [46, 10], [60, 12], [74, 9], [88, 11], [102, 9], [110, 9]],              // south edge of the snowy pines
  seaEdge: [[-10, 96], [-2, 96], [20, 95.3], [40, 96.6], [60, 95.6], [80, 96.6], [102, 95.6], [110, 95.6]],
};

export const RIVERS = [
  { name: 'Metas', w: 92, depth: [10, 13], pts: [[8, 17.5], [18, 21], [28, 25], [37, 30], [42, 33.6], [47, 37.2], [52, 40], [55, 42.5]] },
  { name: 'Furor', w: 80, depth: [8, 11], pts: [[62, -1], [64, 8], [65, 16], [63, 25], [60, 33], [57, 38.5], [55, 42.5]] },
  { name: "Juno's stream", w: 58, depth: [8, 9], pts: [[9, 65.5], [20, 71.5], [32, 72.5], [43, 72.8], [51.5, 74]], joins: 'Argos' },
  { name: 'Argos', w: 150, depth: [12, 14], pts: [[55, 42.5], [53.2, 50], [51.3, 58], [50.3, 66], [52, 74], [51, 82], [54.5, 90], [57.5, 97.5]], main: true },
];

export const ROADS = [
  { w: 46, pts: [[46, 29.2], [45.7, 32], [44.7, 35.3], [43.2, 37.6], [40.2, 38.6]] },
  { w: 46, pts: [[43.4, 37.4], [44, 45], [45, 55], [44.2, 63.4]] },
  { w: 42, pts: [[45, 68.2], [47, 76], [49, 83.5], [50, 87]] },
  { w: 40, pts: [[47.2, 25], [50, 20], [52.6, 16.2]] },
];

export const ZONE_NAMES = {
  north: 'The Northwoods', highlands: 'The Highlands of Mars', foothills: 'The Western Mountains', greatwoods: 'The Greatwoods',
  autumn: 'The Greatwoods', marsh: 'The Southern Marshes', hills: 'The Hills of Minerva', south: 'The South', plains: 'The Plains of the Argos',
  // 3D only: the canyon walls and the sea
  westwall: 'The Western Wall', eastwall: 'The Eastern Wall', northwall: 'The Northern Wall', sea: 'The Southern Sea',
};

export const START = [46, 30.6];

// How each place is built in 3D. model: a Tripo id (assets/models); size: largest dimension in metres;
// face: a map point the gate (the model's +X side) turns toward; pad: flatten the ground (r, blend in m,
// raise: metres above the local ground, or alt: an absolute height); sink: metres pushed into the ground;
// at: a moved position (the Hill Fort sits beside the Furor in 3D, not on it).
export const PLACES_3D = {
  mars: { model: 'castle_mars', size: 220, face: [45.7, 32.5], pad: { r: 125, blend: 420, raise: 24 }, sink: 10, kind: 'castle', color: 0x8b8f96, banner: 0x1a1a1a },
  minerva: { model: 'castle_minerva', size: 200, face: [68, 35], pad: { r: 120, blend: 500 }, sink: 3, kind: 'castle', color: 0xc9a36a, banner: 0xd8b13a },
  diana: { model: 'castle_diana', size: 160, face: [70, 69], pad: { r: 70, blend: 300 }, sink: 2, kind: 'treefort', color: 0x6f6a4a, banner: 0xd9d9e6 },
  ceres: { model: 'castle_ceres', size: 220, face: [47.5, 65], pad: { r: 130, blend: 450 }, sink: 3, kind: 'castle', color: 0xc8b07a, banner: 0xe6c04a },
  apollo: { model: 'castle_apollo', size: 220, face: [49.6, 84], pad: { r: 120, blend: 450 }, sink: 3, kind: 'castle', color: 0xeeeae0, banner: 0xf0c030 },
  venus: { model: 'castle_venus', size: 190, face: [65, 88], pad: { r: 110, blend: 400 }, sink: 3, kind: 'castle', color: 0xd7a3a0, banner: 0xd86a8a },
  mercury: { model: 'castle_mercury', size: 180, face: [35, 89], pad: { r: 105, blend: 400 }, sink: 3, kind: 'castle', color: 0xc9cdd4, banner: 0x5a8fd0 },
  jupiter: { model: 'castle_jupiter', size: 200, face: [24, 58.5], pad: { r: 140, blend: 1400, alt: 520, stretch: 2.6 }, sink: 4, kind: 'castle', color: 0x9b958c, banner: 0x6a3fa0 },
  juno: { model: 'castle_juno', size: 170, face: [24, 69], pad: { r: 110, blend: 1300, alt: 260 }, sink: 3, kind: 'castle', color: 0xb9b2a4, banner: 0x3f8f6a },
  bacchus: { model: 'castle_bacchus', size: 160, face: [30, 78], pad: { r: 100, blend: 900, alt: 120 }, sink: 3, kind: 'ruin', color: 0x55504a, banner: 0x6b2a5a },
  pluto: { model: 'castle_pluto', size: 160, face: [24, 40], pad: { r: 100, blend: 1200, alt: 380 }, sink: 3, kind: 'castle', color: 0x4c4a4e, banner: 0x202020 },
  vulcan: { model: 'castle_vulcan', size: 170, face: [24, 49], pad: { r: 110, blend: 1300, alt: 420 }, sink: 3, kind: 'castle', color: 0x7a6b60, banner: 0xc0501a },
  phobos: { model: 'phobos_tower', size: 40, face: [40.2, 38.6], pad: { r: 26, blend: 520, raise: 85 }, sink: 2, kind: 'tower', color: 0x8d8a86, banner: 0x1a1a1a },
  deimos: { model: 'deimos', size: 80, face: [36, 25], pad: { r: 45, blend: 380, raise: 40 }, sink: 3, kind: 'tower', color: 0x8d8a86, banner: 0x1a1a1a },
  northfort: { model: 'northfort', size: 70, face: [52, 20], pad: { r: 40, blend: 260, raise: 6 }, sink: 3, kind: 'tower', color: 0x7f8a78, banner: 0x1a1a1a },
  hillfort: { model: 'hillfort', size: 110, at: [60.6, 22.2], face: [58, 26], pad: { r: 65, blend: 300, raise: 8 }, sink: 2, kind: 'fort', color: 0x8f8a80 },
  camp: { model: 'camp', size: 120, face: [55, 47], pad: { r: 70, blend: 260 }, sink: 0.5, kind: 'camp', color: 0x9a8064 },
  bridge: { model: 'bridge', size: 90, kind: 'bridge', color: 0x8d8880 },
  cairn: { kind: 'cairn', pad: { r: 8, blend: 40 }, color: 0x8a8580 },
  olympus: { model: 'olympus', size: 1600, kind: 'sky', alt: 1250, color: 0xf2efe8 },
};

// Trees and rocks: Tripo ids with fallbacks, height ranges in metres and trunk radius per metre of height.
export const FLORA = {
  giant: { model: 'tree_giant', h: [26, 44], trunk: 0.045, fallback: 'broadleaf' },
  pine: { model: 'tree_pine', h: [13, 24], trunk: 0.022, fallback: 'pine' },
  olive: { model: 'tree_olive', h: [4.5, 7.5], trunk: 0.05, fallback: 'olive' },
  boulder: { model: 'boulder', h: [1.6, 5], trunk: 0.36, fallback: 'rock' },
};
