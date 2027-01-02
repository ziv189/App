// Every place with a name: the 64 spots, the 14 stops and the six lifts (p.28 to p.43), and what has been added since.
// Where you arrive at each of them is up to its region (regions/*.js), which also builds it.

/** number, key, name, region, map x, map z, what is there */
const SPOTS = [
  [1, 'dentist', 'The Dentist', 'hollis', 620, 1930, 'A handrail with two kinks, 14 stairs, 11 m long.'],
  [2, 'roofs', 'Boarding House Roofs', 'hollis', 530, 2100, 'Three tin roofs stepping down 2.5, 3 and 4 m into a bank.'],
  [3, 'sender', 'Return to Sender', 'hollis', 490, 1970, 'Two down rails either side of the post office steps.'],
  [4, 'stationwall', 'Station Wall', 'hollis', 790, 2180, 'A curved wall, 5 m high, around the tunnel mouth. Tap the clock.'],
  [5, 'spool', 'Spool', 'hollis', 880, 1870, 'The tow garden: eight rails and boxes.'],
  [6, 'hedge', 'Mrs. Vance’s Hedge', 'hollis', 500, 2290, 'A 3 m quarter pipe against a hedge. Never touch it.'],
  [7, 'plowgap', 'Plow Gap', 'hollis', 670, 2370, 'A 12 m gap over the main road, bank to bank.'],
  [8, 'chute', 'Laundry Chute', 'hollis', 400, 2160, 'A covered wooden chute, 40 m, down to the river dock.'],
  [9, 'shirt', 'Pressed Shirt', 'front', 2250, 2080, 'The main groomed run, 2.1 km long.'],
  [10, 'collar', 'Collar and Cuffs', 'front', 1800, 2240, 'Fourteen side hits down both edges of Pressed Shirt.'],
  [11, 'ironing', 'The Ironing Board', 'front', 2020, 2480, 'A 300 m traverse that is almost flat.'],
  [12, 'spincycle', 'Spin Cycle', 'front', 1740, 1600, 'A natural gully, 400 m long. A half pipe nobody built.'],
  [13, 'delicates', 'Delicates', 'front', 2180, 1760, 'A mogul field with three air bumps.'],
  [14, 'fold', 'The Fold', 'front', 1950, 2060, 'A wide roll where a gentle run drops away to 28 degrees.'],
  [15, 'wringer', 'Under the Wringer', 'front', 1620, 1920, 'Bumps and drops right below the chairlift.'],
  [16, 'lostproperty', 'Lost Property', 'front', 1560, 2500, 'A tree run hung with two hundred lost mittens.'],
  [17, 'pinch', 'Pinch', 'park', 1620, 3020, 'Three small jumps in a row, 7 m gaps.'],
  [18, 'shake', 'Shake', 'park', 1700, 3160, 'A 14 m gap, 1.7 seconds of air.'],
  [19, 'pour', 'Pour', 'park', 1740, 3300, 'A 22 m gap, 2.2 seconds of air.'],
  [20, 'spill', 'The Spill', 'park', 1920, 3440, 'A 32 m gap, 2.9 seconds of air.'],
  [21, 'sink', 'Deep Sink', 'park', 1420, 3288, 'The superpipe: 220 m long, 22 m wide, 7 m walls.'],
  [22, 'cutlery', 'Cutlery', 'park', 1400, 3120, 'Nine rails in a line, from the Knife to the Ladle.'],
  [23, 'bag', 'The Bag', 'park', 1620, 3440, 'An airbag behind an exact copy of Pour’s lip.'],
  [24, 'sheet', 'Fitted Sheet', 'closet', 1960, 900, 'Eleven pillows in a curve, 62 m from top to bottom.'],
  [25, 'thread', 'Thread Count', 'closet', 1680, 1160, '400 m of tight trees with gaps of 3 to 4 m.'],
  [26, 'duvet', 'The Duvet', 'closet', 1760, 760, 'One pillow, 6 m tall and as wide as a house.'],
  [27, 'corners', 'Hospital Corners', 'closet', 1620, 880, 'Two steep banks that meet at a right angle.'],
  [28, 'mattress', 'The Mattress', 'closet', 2060, 620, 'An 11 m cliff above the deepest landing on the map.'],
  [29, 'bed', 'Under the Bed', 'closet', 1480, 1060, 'A snow tunnel under a fallen spruce, over a creek.'],
  [30, 'sleeve', 'Long Sleeve', 'closet', 1520, 660, 'A fallen trunk, 24 m long, stripped of bark.'],
  [31, 'freezer', 'Freezer Door', 'cold', 3180, 1360, 'The way in: a cornice drop of 3 to 5 m.'],
  [32, 'shelves', 'Three Shelves', 'cold', 2800, 1300, 'Cliff bands of 5, 7 and 10 m, stacked.'],
  [33, 'icetray', 'Ice Tray', 'cold', 2700, 1040, 'A grid of 2 m blocks under the snow.'],
  [34, 'popsicle', 'Popsicle', 'cold', 2560, 1300, 'A lone rock pillar, 14 m tall.'],
  [35, 'leftovers', 'Leftovers', 'cold', 2860, 980, 'A side chute you can’t see from anywhere.'],
  [36, 'bestbefore', 'Best Before', 'cold', 2940, 1180, 'Five steep snow spines.'],
  [37, 'brainfreeze', 'Brain Freeze', 'cold', 2500, 960, 'A natural 34 m gap with 14 m of drop.'],
  [38, 'bell', 'The Bell', 'ridge', 3220, 1900, 'The summit, with a real bell on a post.'],
  [39, 'hungout', 'Hung Out to Dry', 'ridge', 3130, 2600, '700 m of ridge, 1 to 3 m wide.'],
  [40, 'hem', 'The Hem', 'ridge', 3300, 1580, 'A 600 m cornice over the dry side.'],
  [41, 'loudmouth', 'Loudmouth', 'ridge', 3260, 1000, 'The pass, with lips shaped by the wind.'],
  [42, 'static', 'Static', 'ridge', 3150, 400, 'An old weather station crusted in ice.'],
  [43, 'pegs', 'The Pegs', 'ridge', 3080, 3340, 'Nine rock pegs, 2 to 4 m apart.'],
  [44, 'leftsock', 'Left Sock', 'sock', 3460, 1980, '44 degrees, 8 m wide, 440 m of drop.'],
  [45, 'rightsock', 'Right Sock', 'sock', 3460, 2180, 'Its twin, 6 m wide, with a rib of rock between them.'],
  [46, 'lostsock', 'Lost Sock', 'sock', 3420, 2640, 'On nobody’s map.'],
  [47, 'needle', 'Darning Needle', 'sock', 3500, 1540, 'A chute 2.2 m wide at its tightest.'],
  [48, 'costume', 'Costume Change', 'sock', 3690, 2100, 'The line where snow becomes sand.'],
  [49, 'apron', 'The Long Apron', 'sock', 3840, 2240, 'A ramp of blown sand, 400 m at 30 degrees.'],
  [50, 'overtime', 'Overtime', 'sock', 4220, 2320, 'Five dune steps, one after another, down to the pond.'],
  [51, 'foreman', 'The Foreman', 'shift', 5050, 1550, 'A 190 m star dune with steep faces 350 m long.'],
  [52, 'payday', 'Payday', 'shift', 4720, 1080, '120 m, with a crest as sharp as a folded sheet.'],
  [53, 'quitting', 'Quitting Time', 'shift', 5420, 1020, '110 m, and it hums.'],
  [54, 'shift', 'Short Shift', 'shift', 5000, 2600, 'A 25 m practice dune beside the station.'],
  [55, 'picket', 'Picket Line', 'shift', 5520, 1660, '300 m of half-buried fence posts.'],
  [56, 'lunch', 'Lunch Table', 'shift', 4720, 1780, 'A flat-topped dune with a 15 m gap.'],
  [57, 'zebra', 'Zebra Crossing', 'shift', 4300, 880, 'Small dunes where snow and sand settle in stripes.'],
  [58, 'skim', 'Skim', 'dry', 4500, 2360, 'A brine pond, 28 m across and bright pink.'],
  [59, 'pile', 'Pile Nine', 'dry', 5280, 2760, 'A 45 m cone of white salt with loader-cut banks.'],
  [60, 'gantry', 'The Gantry', 'dry', 5120, 2940, 'A 38 m conveyor frame at 18 degrees.'],
  [61, 'hopper', 'The Hopper', 'dry', 5340, 3100, 'A steel funnel, 14 m across.'],
  [62, 'stock', 'Rolling Stock', 'dry', 4900, 2900, 'Eleven salt wagons with 3 m between the roofs.'],
  [63, 'drivein', 'The Drive-in', 'dry', 5560, 3380, 'A dead cinema with a screen 12 m tall.'],
  [64, 'flat', 'The Flat', 'dry', 5800, 2300, 'A dry lakebed as smooth as a table.'],
];

/** key, name, kind, map x, map z, meters over the sea, what it is for */
const STOPS = [
  ['hollisstation', 'Hollis Station', 'stove', 730, 2115, 1920, 'Streets, train, home.'],
  ['canteen', 'Wringer Canteen', 'stove', 2360, 1960, 2440, 'The Front, side hits, soup.'],
  ['shack', 'Button Shack', 'stove', 2140, 3240, 2260, 'The top of Salt Lick Park.'],
  ['marsh', 'Marsh Cabin', 'stove', 2240, 700, 2320, 'The Linen Closet.'],
  ['bellhut', 'Bell Hut', 'stove', 3200, 1880, 2900, 'The summit, Cold Storage, the Socks.'],
  ['statichut', 'Static Hut', 'stove', 3100, 400, 2770, 'Loudmouth, and the north side of Cold Storage.'],
  ['peghut', 'Peg Hut', 'stove', 3100, 2940, 2690, 'The south ridge, Lost Sock.'],
  ['hemline', 'Hemline Sail', 'sail', 3700, 1985, 2460, 'Where snow turns to sand.'],
  ['foremansail', 'Foreman’s Sail', 'sail', 5050, 1550, 2250, 'The top of the biggest dune.'],
  ['paydaysail', 'Payday Sail', 'sail', 4720, 1080, 2180, 'The evening dune.'],
  ['horn', 'Horn Sail', 'sail', 5420, 1020, 2170, 'The top of Quitting Time.'],
  ['canteensail', 'Canteen Sail', 'sail', 5060, 2750, 2060, 'Dry Hollis station, Short Shift.'],
  ['driveinsail', 'Drive-in Sail', 'sail', 5480, 3240, 2060, 'Saltworks, cinema.'],
  ['kiteshed', 'Kite Shed Sail', 'sail', 5780, 2140, 2060, 'The Flat, and the kites one day.'],
];

/** key, name, what it is, from x, from z, to x, to z */
const LIFTS = [
  ['wringerlift', 'The Wringer', 'chair', 980, 1965, 2330, 1945],
  ['starch', 'Starch', 'chair', 2020, 2185, 3050, 2205],
  ['clothesline', 'Clothesline', 'bar', 1945, 2585, 3045, 2885],
  ['button', 'Button', 'bar', 1100, 3205, 2110, 3205],
  ['spooltow', 'Spool', 'rope', 850, 1905, 945, 1860],
  ['conveyor', 'The Conveyor', 'belt', 5155, 2010, 5062, 1600],
];

export const REGIONS = {
  hollis: 'Hollis', front: 'The Front', park: 'Salt Lick Park', closet: 'The Linen Closet', cold: 'Cold Storage',
  ridge: 'The Ridge', sock: 'The Sock Drawer', shift: 'The Shift', dry: 'Dry Hollis and the Saltworks',
};

export const spots = SPOTS.map(([number, key, name, region, X, Z, text]) => ({ kind: 'spot', number, key, name, region, X, Z, text }));
export const stops = STOPS.map(([key, name, what, X, Z, high, text]) => ({ kind: 'stop', key, name, what, X, Z, high, text }));
export const lifts = LIFTS.map(([key, name, what, X, Z, toX, toZ]) => ({ kind: 'lift', key, name, what, X, Z, toX, toZ }));
/** Places that are not in the bible. Regions add theirs here: { kind: 'extra', key, name, region, X, Z, text }. */
export const extras = [];
/** Keys of extras that nobody has found yet (sim/secrets.js). Until then no map may show them. */
export const hidden = new Set();
