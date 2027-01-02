// Every number the bible gives for stage 1 lives here, so tuning happens in one file.
// Page numbers are pages of the Rain Shadow bible (31 Dec 2026).

export const STEP = 1 / 240; // p.22: physics runs at 240 steps a second, always the same size
export const GRAVITY = 9.81; // p.46: on every setting
export const MASS = 85; // skier, clothes, boots, skis. Fits the 5 kW heating figure on p.49

export const RAD = Math.PI / 180;

// Air drag per meter travelled. 0.0025 reproduces p.49: 175 m to stop on snow, 35 m on sand,
// and 100 km/h straight down the Foreman (p.42). A crouch is a smaller hole in the air.
export const DRAG_STANDING = 0.0025;
export const DRAG_CROUCHED = 0.0015;

// p.46, "Three physics limits". The mountain never changes, only the legs do.
export const LIMITS = {
  real: { name: 'Real', pop: 1.5, spin: 760, save: 15, legs: 1.0 },
  pushed: { name: 'Pushed', pop: 3.0, spin: 850, save: 25, legs: 2.4 },
  unreal: { name: 'Unreal', pop: 5.5, spin: 950, save: 35, legs: 3.2 },
};

// In flow (score.js) everything on the snow goes a fifth faster, and the legs push harder and take more. That is the first
// level, and on the next ones it is one and a half times, twice and two and a half times as much of all three.
export const FLOW = { speed: 1.2, pop: 1.5, legs: 2.4 };

/** What legs take and push now, next to what they do on Real. `s.rush` is how much of the flow you have, 0 to 2.5. */
export const legsOf = (s) => LIMITS[s.limit].legs * (1 + (FLOW.legs - 1) * s.rush);

/** How many m/s the best pop is worth now. Nearly standing still there is no flow in it, or you would go straight up and come down crooked. */
export const popOf = (s) => LIMITS[s.limit].pop + FLOW.pop * s.rush * Math.min(1, Math.max(0, (s.speed - 2) / 4));

// p.45, "Control help". About thumbs, separate from the physics limit.
export const HELP = {
  cruise: { name: 'Cruise', landing: 25, groundSticks: 1, airSticks: 1, pickGrab: true },
  session: { name: 'Session', landing: 10, groundSticks: 1, airSticks: 2, pickGrab: false },
  feet: { name: 'Both Feet', landing: 0, groundSticks: 2, airSticks: 2, pickGrab: false },
};

// p.47 and p.50. Friction, grip out of ten, and the hardest drop you can ride away from on Real. The last ones are not
// in the bible's tables: what things are made of that people built.
export const SURFACES = {
  groomed: { id: 0, kind: 'snow', friction: 0.04, grip: 8, absorbs: 3 },
  salted: { id: 1, kind: 'snow', friction: 0.035, grip: 8, absorbs: 2.5 },
  powder: { id: 2, kind: 'snow', friction: 0.06, grip: 2, absorbs: 9, deep: 0.004, bank: 0.55 }, // deep: "more when deep", drag on top of the air for every meter. bank: no edge holds in it, but a ski laid over pushes against the snow beside it
  loose: { id: 3, kind: 'sand', friction: 0.38, grip: 0, absorbs: 5 },
  rippled: { id: 4, kind: 'sand', friction: 0.4, grip: 1, absorbs: 3 },
  hardpack: { id: 5, kind: 'snow', friction: 0.035, grip: 6, absorbs: 2.5 },
  slab: { id: 6, kind: 'snow', friction: 0.05, grip: 5, absorbs: 4, deep: 0.004 }, // so 44 degrees top out near 110 km/h (p.63)
  ice: { id: 7, kind: 'snow', friction: 0.02, grip: 2, absorbs: 1.5 },
  salt: { id: 8, kind: 'salt', friction: 0.05, grip: 7, absorbs: 4 }, // Pile Nine "skis like firm spring snow in any weather" (p.43)
  saltflat: { id: 9, kind: 'salt', friction: 0.22, grip: 6, absorbs: 2.5 },
  rock: { id: 10, kind: 'hard', friction: 0.32, grip: 3, absorbs: 1.2 },
  tin: { id: 11, kind: 'hard', friction: 0.05, grip: 2, absorbs: 2 }, // roofs, and a little snow on them
  steel: { id: 12, kind: 'hard', friction: 0.045, grip: 1.5, absorbs: 1.8 },
  wood: { id: 13, kind: 'hard', friction: 0.07, grip: 2.5, absorbs: 2 },
  concrete: { id: 14, kind: 'hard', friction: 0.09, grip: 3, absorbs: 1.5 },
  brine: { id: 15, kind: 'water', friction: 0.02, grip: 1, absorbs: 3 },
  water: { id: 16, kind: 'water', friction: 0.02, grip: 1, absorbs: 3 },
  bag: { id: 17, kind: 'bag', friction: 0.5, grip: 2, absorbs: 60 }, // the airbag behind The Bag
  // Raked by hand and never rolled. The faster you are, the more it holds you back, so behind a jump everybody gets to the
  // next rail at nearly the same speed, whoever brakes and whoever doesn't.
  sugar: { id: 18, kind: 'snow', friction: 0.05, grip: 7, absorbs: 4, deep: 0.011 },
  // A flight of steps. Skis ride on their edges, which shakes you and eats your speed, and nothing in it is soft.
  stairs: { id: 19, kind: 'hard', friction: 0.35, grip: 2, absorbs: 2.2, deep: 0.11, rough: 1 },
};
export const SURFACE_BY_ID = Object.values(SURFACES).sort((a, b) => a.id - b.id);

// p.44, "One trick from start to finish".
export const WIND_FULL = 0.7; // seconds to a full wind-up
export const WIND_SLIP = 1.2; // past this your edges start to slip
// Within 50 ms of the lip is perfect. In meters that is about 0.72 at Pour's speed: a ski is
// 1.8 m long, so part of it really is still on the lip. Slower, the same meters take longer.
export const POP_PERFECT = 0.05;
export const POP_REACH = 0.72;
export const POP_LATE = 0.25; // this long after the perfect moment a pop is worth nothing
export const POP_EARLY = 0.2; // this long before it, you hop on the ramp instead

export const MARKER_TIME = 1.5; // p.29 and p.68: back on the marker in 1.5 seconds
export const MARKER_HOLD = 0.35; // hold this long and the marker keeps your speed too

// p.69. No. 4 does a bit of everything; the Countertop is the only ski that belongs on sand.
export const SKIS = {
  no4: { name: 'No. 4', length: 1.81, width: 0.098, weight: 1.9 },
  countertop: { name: 'Countertop', length: 1.78, width: 0.11, weight: 2.4 },
};
