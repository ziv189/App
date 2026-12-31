// "Let it fix itself. If frames run late for two seconds, draw 10% smaller." (p.22)
//
// Not every slow frame is our fault. A laptop low on battery is held at 30 frames a second, and
// drawing smaller does nothing for that. So if smaller doesn't help, put the picture back.

const LATE = 1000 / 60 + 3; // milliseconds: 60 a second, with a little patience
const WINDOW = 2000;
const SMALLEST = 0.5;

export function makePace(resize) {
  let scale = 1;
  let spent = 0;
  let late = 0;
  let frames = 0;
  let before = 0; // the usual frame before we last drew smaller
  let tries = 0;
  let given = false; // it isn't the drawing

  return (ms) => {
    if (ms > 250) {
      spent = late = frames = 0; // a hidden tab, not a slow frame
      return;
    }
    spent += ms;
    frames++;
    if (ms > LATE) late++;
    if (spent < WINDOW) return;
    const usual = spent / frames;
    if (late > frames * 0.5 && !given) {
      if (tries >= 2 && usual > before * 0.96) {
        given = true;
        scale = 1;
        resize(scale);
      } else if (scale > SMALLEST) {
        if (tries === 0) before = usual;
        tries++;
        scale = Math.max(SMALLEST, scale * 0.9);
        resize(scale);
      }
    } else if (late < frames * 0.1) tries = 0;
    spent = late = frames = 0;
  };
}
