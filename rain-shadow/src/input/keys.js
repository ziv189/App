// A keyboard pretending to be a controller (p.45). Keys are read by where they sit, not by
// what is printed on them, so WASD is the same four keys on any layout. Ctrl and Command are
// off limits (p.23): Ctrl+W closes the tab.

const STICKS = {
  KeyA: ['lx', -1], KeyD: ['lx', 1], KeyW: ['ly', 1], KeyS: ['ly', -1],
  ArrowLeft: ['rx', -1], ArrowRight: ['rx', 1], ArrowUp: ['ry', 1], ArrowDown: ['ry', -1],
};
const BUTTONS = {
  KeyQ: 'lb', KeyE: 'rb', ShiftLeft: 'push', ShiftRight: 'push', KeyC: 'push', KeyB: 'bail', Digit1: 'drop', Digit2: 'back',
};
const MENU = { Escape: 'toggle', KeyP: 'toggle' };
const USED = new Set([...Object.keys(STICKS), ...Object.keys(BUTTONS), 'Space', 'KeyZ', 'KeyX', 'KeyF', 'KeyG', 'Digit3', 'Digit4']);

const EASE = 1 / 0.1; // "ease each one in over a tenth of a second. Without that, every turn snaps."
const BOTH = 0.85; // Space makes you as small as you can get without taking hold of a ski

export function makeKeys(target) {
  const down = {};
  const eased = { lx: 0, ly: 0, rx: 0, ry: 0 };
  const hands = { both: 0, left: 0, right: 0 };
  const keys = { touched: 0, menu: '', playing: false };

  const letGo = () => {
    for (const code in down) down[code] = false;
  };

  target.addEventListener('keydown', (e) => {
    // While Command is down a Mac never says that other keys were let go.
    if (e.metaKey) letGo();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (MENU[e.code]) {
      if (!e.repeat) keys.menu = MENU[e.code];
      if (keys.playing) e.preventDefault();
      return;
    }
    if (!USED.has(e.code) || !keys.playing) return;
    e.preventDefault(); // or Space scrolls and arrows walk through the page
    if (!e.repeat && !down[e.code]) {
      down[e.code] = true;
      keys.touched = performance.now();
    }
  });
  target.addEventListener('keyup', (e) => {
    down[e.code] = false;
  });
  // A key let go while another window has the focus never says so either.
  target.addEventListener('blur', letGo);
  target.addEventListener('contextmenu', (e) => {
    if (keys.playing) e.preventDefault();
  });

  function toward(value, goal, step) {
    return value < goal ? Math.min(goal, value + step) : Math.max(goal, value - step);
  }

  /** Add what the keys are doing to the pad. */
  keys.read = (pad, dt) => {
    let lx = 0, ly = 0, rx = 0, ry = 0;
    if (down.KeyA) lx--;
    if (down.KeyD) lx++;
    if (down.KeyW) ly++;
    if (down.KeyS) ly--;
    if (down.ArrowLeft) rx--;
    if (down.ArrowRight) rx++;
    if (down.ArrowUp) ry++;
    if (down.ArrowDown) ry--;
    const step = EASE * dt;
    eased.lx = toward(eased.lx, lx, step);
    eased.ly = toward(eased.ly, ly, step);
    eased.rx = toward(eased.rx, rx, step);
    eased.ry = toward(eased.ry, ry, step);
    // Squeezing eases in. Letting go is the pop, and that has to be now.
    hands.both = down.Space ? toward(hands.both, BOTH, step) : 0;
    hands.left = down.KeyZ ? toward(hands.left, 1, step) : 0;
    hands.right = down.KeyX ? toward(hands.right, 1, step) : 0;

    // Two keys on one stick point into the corner of a round gate, not a square one.
    const l = Math.max(1, Math.hypot(eased.lx, eased.ly));
    const r = Math.max(1, Math.hypot(eased.rx, eased.ry));
    pad.lx += eased.lx / l;
    pad.ly += eased.ly / l;
    pad.rx += eased.rx / r;
    pad.ry += eased.ry / r;
    pad.lt = Math.max(pad.lt, hands.both, hands.left);
    pad.rt = Math.max(pad.rt, hands.both, hands.right);
    if (down.KeyQ) pad.lb = 1;
    if (down.KeyE) pad.rb = 1;
    if (down.ShiftLeft || down.ShiftRight || down.KeyC) pad.push = 1; // C, for computers where five Shifts open a dialog
    if (down.KeyB) pad.bail = 1;
    if (down.Digit1) pad.drop = 1;
    if (down.Digit2) pad.back = 1;
  };
  return keys;
}
