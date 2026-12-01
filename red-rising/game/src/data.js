// World data for the valley: places, paintings, geography. Positions are in percent of the world (x east, y south).
const WORLD_W = 6000, WORLD_H = 7600;

// Every place the player can visit. shots: [painting id, caption]. All text here is written for the game.
const PLACES = {
  mars: { name: 'Castle Mars', blurb: 'A gray keep on a crag in the northern highlands, home of the House of the wolf. One bridge over the Metas guards the road to its gate.',
    shots: [['EN-062', 'By day'], ['EN-063', 'Night fog'], ['EN-064', 'Winter'], ['EN-067', 'The courtyard'], ['EN-068', 'The great hall'], ['EN-069', 'The war room'], ['EN-072', 'The glen below'], ['EN-066', 'Under siege'], ['EN-120', "The besiegers' camp"], ['EN-065', 'The bonfire on the hill']] },
  bridge: { name: 'The Metas Bridge', blurb: 'The only dry crossing below Castle Mars. Whoever holds it holds the road south.', shots: [['EN-073', 'The bridge']] },
  phobos: { name: 'Phobos Tower', blurb: 'A square watchtower on a rocky summit southwest of the castle. On a clear day the whole valley lies open below it.', shots: [['EN-075', 'The tower'], ['EN-061', 'The valley from the top']] },
  deimos: { name: 'Deimos Tower', blurb: 'The round tower that watches the hills to the northwest.', shots: [['EN-076', 'The tower at dusk']] },
  northfort: { name: 'The Northfort', blurb: 'A leaning, lichen-covered tower above a ravine, deep in the mist. A good place to hide a tribe.', shots: [['EN-077', 'The leaning tower'], ['EN-078', 'Highland lochs and gulches']] },
  hillfort: { name: 'The Hill Fort', blurb: 'Weathered walls guarding a pass in the highlands. Whoever searches it first eats first.', shots: [['EN-078', 'The highlands around it']] },
  cairn: { name: "Lea's Cairn", blurb: 'A pile of stones in a quiet highland gulch, raised for a friend.', shots: [['EN-122', 'The cairn']] },
  minerva: { name: "Minerva's Fortress", blurb: 'Warm sandstone walls among olive groves and wildflowers, under the banner of the owl. A field of mud rings the gate.',
    shots: [['EN-086', 'The fortress'], ['EN-087', 'The killing field'], ['EN-089', 'Olive and wildflower hills']] },
  picnic: { name: 'The Picnic Plain', blurb: 'A table laid out in open grass on the first day. In a war game, free food is never free.', shots: [['EN-085', 'The picnic']] },
  greatwoods: { name: 'The Greatwoods', blurb: 'Ancient trees as wide as towers, with undergrowth so thick it has to be cut.', shots: [['EN-090', "The forest's edge"], ['EN-091', 'Among the godTrees']] },
  diana: { name: "Diana's Tree Fortress", blurb: 'Platforms and lodges high in the godTrees. The hunters of Diana vanish into the leaves.', shots: [['EN-093', 'The fortress in the trees']] },
  ceres: { name: 'Ceres, the Bread Fortress', blurb: 'High walls around ovens, orchards and fields, beside the Argos. Every hungry House wants it.', shots: [['EN-094', 'In summer'], ['EN-096', 'The ice plain in winter']] },
  argos: { name: 'The Argos', blurb: 'The great river that runs south through the middle of the valley. In winter it freezes hard enough to march on.', shots: [['EN-098', 'In summer'], ['EN-099', 'Frozen']] },
  apollo: { name: 'Castle Apollo', blurb: 'Six white towers in the far south, flying the pennant of the archer.', shots: [['EN-102', 'The six towers'], ['EN-103', 'The plaza']] },
  jupiter: { name: "Jupiter's Castle", blurb: 'Three walls across a mountain pass, with the keep built into the cliff behind them.', shots: [['EN-105', 'The castle in the pass'], ['EN-107', 'The passes in a storm']] },
  juno: { name: "Juno's Fortress", blurb: 'A compact fortress on a mountain stream, ringed by peaks.', shots: [['EN-108', 'The fortress']] },
  bacchus: { name: "Bacchus's Burnt Castle", blurb: 'A ruin of scorched stone. Its cellars still hold barrels worth the walk.', shots: [['EN-109', 'The ruin']] },
  pluto: { name: "Pluto's Stronghold", blurb: 'A doorway into the mountain, hung with bones. Whatever lives below stays out of sight.', shots: [['EN-110', 'The entrance']] },
  vulcan: { name: "Vulcan's Forge", blurb: 'Chimneys, a waterwheel and the ring of hammers in the western mountains.', shots: [['EN-111', 'The forge']] },
  venus: { name: 'The Castle of Venus', blurb: 'Rose-colored stone and quiet pools in the far south.', shots: [['BL-021', 'The castle']] },
  mercury: { name: 'The Castle of Mercury', blurb: 'Slim pale towers in the southwest, built for the quick.', shots: [['BL-022', 'The castle']] },
  northwoods: { name: 'The Northwoods', blurb: 'Snowbound pines north of the highlands, far from every castle. A cave here can hide someone for a whole winter.', shots: [['EN-114', 'The snowy pines'], ['EN-115', 'The cave']] },
  camp: { name: 'The Army Camp', blurb: 'Tents, cook fires and wolf-pelt standards: an army that chose its own leader.', shots: [['EN-118', 'The camp at night']] },
  olympus: { name: 'Olympus', blurb: 'A mountain that floats above the Argos. From its marble halls the Proctors watch the whole game.',
    shots: [['EN-123', 'By day'], ['EN-124', 'By night'], ['EN-129', 'The gilded halls'], ['EN-127', 'The baths'], ['EN-131', 'The armory'], ['EN-132', 'The dining hall']] },
  seasons: { name: 'The Valley Through the Year', blurb: 'The same valley in spring, summer, autumn and winter, and under its two moons.',
    shots: [['EN-136', 'Spring'], ['EN-137', 'Summer'], ['EN-138', 'Autumn'], ['EN-139', 'Winter'], ['EN-135', 'The night sky'], ['EN-140', 'A battle in the fog']] },
  // Atlas only: places outside the valley
  mine: { name: 'The Deep Mine', blurb: 'Kilometers under the surface of Mars, drill crews cut helium-3 out of the rock. The deepest job belongs to the Helldiver.',
    shots: [['EN-002', "The Helldiver's shaft"], ['EN-003', 'The cutting face'], ['EN-004', 'The K-strip and the gravLift'], ['EN-005', 'The staging depot']] },
  township: { name: 'Lambda Township', blurb: 'Homes carved into cavern walls under a tangle of cables, around a giant screen that is never switched off.', shots: [['EN-007', 'The township'], ['EN-009', 'A family home']] },
  common: { name: 'The Common', blurb: "The colony's meeting ground: taverns at the bottom, the guards' dome overhead, and a gallows in the middle.",
    shots: [['EN-012', 'The Common'], ['EN-013', 'On Laureltide'], ['EN-014', 'The gallows plaza'], ['EN-015', 'The Soggy Drop'], ['EN-016', 'The Pot']] },
  garden: { name: 'The Silk Works and the Hidden Garden', blurb: 'Above the silk works, a forgotten duct leads to a domed garden with real grass and a view of the stars.', shots: [['EN-018', 'The silk works'], ['EN-021', 'The garden at night'], ['EN-022', 'Sunrise']] },
  oldmines: { name: 'The Old Mines', blurb: 'Abandoned tunnels where the wind moans. A good place to practice a dance that is against the law.', shots: [['EN-023', 'The old mines']] },
  sons: { name: 'The Sons of Ares', blurb: "The rebels' road runs from the mine tunnels up to a room with a window, and a first sight of the sky.",
    shots: [['EN-025', 'The tunnel highway'], ['EN-026', 'The warehouse lane'], ['EN-030', 'The surface room'], ['EN-031', 'First sight of the city']] },
  yorkton: { name: 'Yorkton', blurb: 'A city of towers and painted lanes, where every Color keeps to its own stripe of pavement.',
    shots: [['EN-032', 'The high-tech sector'], ['EN-033', 'The red stripe'], ['EN-034', 'The lowColor district'], ['EN-035', 'The Bazaar'], ['EN-037', 'The dragon door'], ['EN-038', 'Inside the club']] },
  carving: { name: 'The Carving', blurb: 'A hidden workshop where a body is rebuilt bone by bone, then trained until it can pass for something else.',
    shots: [['EN-039', 'The surgery room'], ['EN-040', 'The gym under the club'], ['EN-041', 'A training world'], ['EN-044', 'The penthouse']] },
  before: { name: 'Before the Institute', blurb: 'Riding lessons by the sea, a testing hall, and the capital glittering in the dark.', shots: [['EN-046', 'The stables by the sea'], ['EN-048', 'The test chamber'], ['EN-051', 'Agea at night']] },
  institute: { name: 'The Institute', blurb: 'White columns over the great canyon. A school for rulers that opens with a speech and a locked stone room.',
    shots: [['EN-052', 'The canyon approach'], ['EN-053', 'The white columns'], ['EN-054', 'The marble square'], ['EN-001', 'The great hall'], ['EN-056', 'The Draft hall'], ['EN-057', 'The dining hall'], ['EN-058', 'A dorm room'], ['EN-059', 'The stone cell']] },
};

const ATLAS = [
  { title: 'Lykos', note: 'Act 1 · the mines under Mars', places: ['mine', 'township', 'common', 'garden', 'oldmines'] },
  { title: 'The surface', note: 'Act 2 · the Sons of Ares, Yorkton and the road to the Institute', places: ['sons', 'yorkton', 'carving', 'before', 'institute'] },
  { title: 'The valley', note: 'Acts 3 and 4 · the war game', places: ['mars', 'bridge', 'phobos', 'deimos', 'northfort', 'hillfort', 'cairn', 'minerva', 'picnic', 'greatwoods', 'diana', 'ceres', 'argos', 'apollo', 'jupiter', 'juno', 'bacchus', 'pluto', 'vulcan', 'venus', 'mercury', 'northwoods', 'camp', 'seasons'] },
  { title: 'Olympus', note: 'Act 4 · the floating mountain', places: ['olympus'] },
];

// Buildings and points of interest on the valley map. at = where the sprite's base stands.
const LANDMARKS = [
  { place: 'mars', sprite: 'BL-012', at: [46, 28.5], w: 640 },
  { place: 'bridge', sprite: 'BL-034', at: [44.7, 35.5], w: 400, flip: true, ground: true },
  { place: 'phobos', sprite: 'BL-024', at: [38.5, 38.4], w: 250 },
  { place: 'deimos', sprite: 'BL-025', at: [29, 18], w: 300 },
  { place: 'northfort', sprite: 'BL-026', at: [53, 15.5], w: 250 },
  { place: 'hillfort', sprite: 'BL-027', at: [63.5, 21.5], w: 360 },
  { place: 'cairn', sprite: 'BL-036', at: [56.2, 24], w: 130 },
  { place: 'minerva', sprite: 'BL-013', at: [78, 34.5], w: 600 },
  { place: 'diana', sprite: 'BL-014', at: [80, 69.5], w: 430 },
  { place: 'ceres', sprite: 'BL-015', at: [43, 66.5], w: 640 },
  { place: 'apollo', sprite: 'BL-016', at: [50, 89], w: 600 },
  { place: 'venus', sprite: 'BL-021', at: [70, 91.5], w: 520 },
  { place: 'mercury', sprite: 'BL-022', at: [30.5, 92.5], w: 480 },
  { place: 'jupiter', sprite: 'BL-017', at: [15, 58.5], w: 520 },
  { place: 'juno', sprite: 'BL-019', at: [16, 68], w: 440 },
  { place: 'bacchus', sprite: 'BL-023', at: [22, 79], w: 420 },
  { place: 'pluto', sprite: 'BL-018', at: [13.3, 39.5], w: 430 },
  { place: 'vulcan', sprite: 'BL-020', at: [14.2, 49], w: 470 },
  { place: 'northwoods', sprite: 'BL-039', at: [50, 6.6], w: 320 },
  { place: 'camp', sprite: 'BL-032', at: [59.5, 47.5], w: 380 },
  { place: 'olympus', sprite: 'BL-041', at: [52.3, 54], w: 660, sky: true },
  { place: 'picnic', at: [35, 47] },
  { place: 'greatwoods', at: [64.5, 53] },
  { place: 'argos', at: [47.5, 59.5] },
  // scenery only
  { sprite: 'BL-029', at: [84.5, 37.5], w: 300 },
  { sprite: 'BL-030', at: [41, 41.5], w: 170 },
  { sprite: 'BL-035', at: [49.6, 30.6], w: 100 },
  { sprite: 'BL-033', at: [31, 55], w: 230 },
  { sprite: 'BL-028', at: [49.3, 64.3], w: 300 },
  { sprite: 'BL-037', at: [37.6, 68.3], w: 90 },
];

// Ground regions, painted in this order over grass. pts are smoothed into curves.
const REGIONS = [
  { name: 'westwall', tex: 'snow', pts: [[-2, -2], [10, -2], [9, 12], [11, 24], [8.5, 36], [10, 48], [8.5, 60], [10, 72], [8.5, 84], [9.5, 97], [9, 102], [-2, 102]] },
  { name: 'eastwall', tex: 'rock', pts: [[102, -2], [102, 102], [92, 102], [93, 86], [91.5, 72], [94, 58], [92, 44], [94, 30], [92, 16], [93, -2]] },
  { name: 'north', tex: 'snow', pts: [[-2, -2], [102, -2], [102, 9], [88, 11], [74, 9], [60, 12], [46, 10], [32, 12], [18, 10], [8, 13], [-2, 12]] },
  { name: 'highlands', tex: 'heather', pts: [[22, 13.5], [36, 12], [50, 13], [64, 12], [72, 16], [70, 26], [66, 34], [58, 40], [48, 41.5], [38, 40.5], [28, 37], [21, 30], [19, 21]] },
  { name: 'foothills', tex: 'dirt', pts: [[9, 34], [18, 33], [24, 40], [25, 52], [24, 64], [26, 76], [22, 85], [10, 86], [8, 72], [10, 60], [8, 48]] },
  { name: 'greatwoods', tex: 'forest', pts: [[62, 50], [74, 47], [88, 49], [93, 58], [92, 72], [90, 84], [78, 86], [66, 84], [60, 74], [58, 62]] },
  { name: 'autumn', tex: 'leaves', pts: [[70, 56], [82, 55], [86, 64], [80, 74], [70, 72], [66, 63]] },
  { name: 'marsh', tex: 'mud', pts: [[30, 79.5], [44, 77.5], [58, 78.5], [68, 80.5], [66, 85], [52, 86], [38, 86], [29, 84]] },
  { name: 'killingfield', tex: 'mud', pts: [[72.5, 33], [75, 30.2], [81, 30.2], [83.6, 33], [83, 36.2], [78, 37.2], [73, 36.2]] },
  { name: 'marsyard', tex: 'cobble', pts: [[41.6, 27], [43.5, 24.2], [48.5, 24.2], [50.4, 27], [49.6, 29.6], [46, 30.4], [42.4, 29.6]] },
  { name: 'sea', tex: 'water', pts: [[-2, 96], [20, 95.3], [40, 96.6], [60, 95.6], [80, 96.6], [102, 95.6], [102, 103], [-2, 103]] },
];

const RIVERS = [
  { name: 'Metas', w: 92, pts: [[8, 17.5], [18, 21], [28, 25], [37, 30], [42, 33.6], [47, 37.2], [52, 40], [55, 42.5]] },
  { name: 'Furor', w: 80, pts: [[62, -1], [64, 8], [65, 16], [63, 25], [60, 33], [57, 38.5], [55, 42.5]] },
  { name: "Juno's stream", w: 58, pts: [[9, 65.5], [20, 71.5], [32, 72.5], [43, 72.8], [51.5, 74]] },
  { name: 'Argos', w: 150, pts: [[55, 42.5], [53.2, 50], [51.3, 58], [50.3, 66], [52, 74], [51, 82], [54.5, 90], [57.5, 97.5]] },
];

const ROADS = [
  { w: 46, pts: [[46, 29.2], [45.7, 32], [44.7, 35.3], [43.2, 37.6], [40.2, 38.6]] },
  { w: 46, pts: [[43.4, 37.4], [44, 45], [45, 55], [44.2, 63.4]] },
  { w: 42, pts: [[45, 68.2], [47, 76], [49, 83.5], [50, 87]] },
  { w: 40, pts: [[47.2, 25], [50, 20], [52.6, 16.2]] },
];

const ZONE_NAMES = {
  north: 'The Northwoods', highlands: 'The Highlands of Mars', foothills: 'The Western Mountains', greatwoods: 'The Greatwoods',
  autumn: 'The Greatwoods', marsh: 'The Southern Marshes', hills: 'The Hills of Minerva', south: 'The South', plains: 'The Plains of the Argos',
};
const START = [46, 30.6];
