// The picture of the scene carries one number more than red, green and blue: one over the distance. The skier writes -1
// there instead. That is how the film knows who stays sharp (film.js), and the light that spills in the lens whom to leave
// out (glow.js).

export const SKIER = -1;
/** Is this spot the skier, or the soft edge of the skier? */
export const isSkier = (a) => a.lessThan(-0.02);
