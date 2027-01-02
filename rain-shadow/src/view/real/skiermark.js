// The picture of the scene carries one number more than red, green and blue: one over the distance. The skier writes -1
// there instead. That is how the film knows who stays sharp (film.js), and the light that spills in the lens whom to leave
// out (glow.js).

export const SKIER = -1; // and half of that for whom flow leaves behind in the air (flow/echo.js)
/** Is this spot the skier, or the soft edge of the skier? */
export const isSkier = (a) => a.lessThan(-0.02);
/** And this one is you, the real one. */
export const isYou = (a) => a.lessThan(-0.75);
