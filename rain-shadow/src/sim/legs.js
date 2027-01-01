// The skier's legs in numbers, and the four things they can be doing.

export const GROUND = 0;
export const AIR = 1;
export const DOWN = 2; // fell over
export const RAIL = 3; // sliding on one (rail.js)

// Height of your middle above the skis, in meters.
export const STAND = 0.92;
export const LOW = 0.55;
export const LANDED = 0.5; // how far down a big landing takes you
export const SAND_STAND = 0.8; // on sand you ride with your knees bent all the time (Video 3)
export const FOLDED = 0.36; // knees in your chest, nothing left to give

// How strongly they push back, for every kilo of you.
export const LEG_K = 260;
export const LEG_B = 26;
export const LEG_MOST = 52; // m/s²: with half a meter of travel this just survives a 2.5 m drop
