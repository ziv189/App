// A real controller, through the browser's Gamepad API: reading it, and deciding what it should
// feel like. Which motor does what is in rumble.js.

import { makeRumble } from './rumble.js';

// Sticks never rest exactly in the middle. On a Mac the system has already taken care of most of
// that, so take away as little as possible.
const DEAD = /Mac/.test(navigator.userAgent) ? 0.06 : 0.1;
const BUTTON = { push: 0, bail: 1, hold: 3, lb: 4, rb: 5, lt: 6, rt: 7, start: 9, up: 12, down: 13, left: 14, right: 15 };

export function makeController() {
  const rumble = makeRumble();
  navigator.getGamepads?.(); // browsers only start listening at the first call, and swallow a press right after it
  let feeling = false;
  const was = new Uint8Array(20);
  const c = {
    touched: 0, connected: false, menu: '', step: 0, pick: false,
    wayX: 0, wayY: 0, // the same step as a direction, for the map. y points down
    page: 0, turn: false, // the bumpers, and Y or Triangle, on the map
    steering: false, // the stick is still pushed from skiing, so it doesn't walk through the words yet
  };
  const stick = { x: 0, y: 0 };
  let gamepad = null;
  let stepWait = 0;
  let stepped = false; // the stick has led somewhere since it was last in the middle

  function readStick(x, y) {
    const l = Math.hypot(x, y);
    if (l < DEAD) {
      stick.x = stick.y = 0;
      return false;
    }
    // Start from nothing at the edge of the dead zone, and be gentle around the middle.
    const k = Math.pow(Math.min(1, (l - DEAD) / (0.96 - DEAD)), 1.2) / l;
    stick.x = x * k;
    stick.y = -y * k; // the browser counts down as positive, we count forward
    return true;
  }

  const held = (i) => {
    const b = gamepad.buttons[i];
    return b ? b.value || (b.pressed ? 1 : 0) : 0;
  };
  /** True once, at the moment a button goes down. */
  const pressed = (i) => {
    const now = held(i) > 0.5 ? 1 : 0;
    const edge = now && !was[i];
    was[i] = now;
    return Boolean(edge);
  };

  c.read = (pad, dt) => {
    c.menu = '';
    c.step = c.wayX = c.wayY = c.page = 0;
    c.pick = c.turn = false;
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    gamepad = null;
    for (let i = 0; i < list.length; i++) {
      const g = list[i];
      if (g && g.connected && (g.mapping === 'standard' || !gamepad)) gamepad = g;
    }
    c.connected = gamepad !== null;
    if (!gamepad) return;

    let busy = readStick(gamepad.axes[0] || 0, gamepad.axes[1] || 0);
    pad.lx += stick.x;
    pad.ly += stick.y;
    const menuY = stick.y;
    const menuX = stick.x;
    busy = readStick(gamepad.axes[2] || 0, gamepad.axes[3] || 0) || busy;
    pad.rx += stick.x;
    pad.ry += stick.y;
    const lt = held(BUTTON.lt);
    const rt = held(BUTTON.rt);
    pad.lt = Math.max(pad.lt, lt < 0.03 ? 0 : lt);
    pad.rt = Math.max(pad.rt, rt < 0.03 ? 0 : rt);
    if (held(BUTTON.lb) > 0.5) pad.lb = 1;
    if (held(BUTTON.rb) > 0.5) pad.rb = 1;
    if (held(BUTTON.push) > 0.5) pad.push = 1;
    if (held(BUTTON.bail) > 0.5) pad.bail = 1;
    if (held(BUTTON.hold) > 0.5) pad.hold = 1;
    if (held(BUTTON.up) > 0.5) pad.drop = 1;
    if (held(BUTTON.down) > 0.5) pad.back = 1;

    for (let i = 0; i < gamepad.buttons.length; i++) if (held(i) > 0.3) busy = true;
    if (busy) c.touched = performance.now();

    // The same buttons, for the few words there are.
    if (pressed(BUTTON.start)) c.menu = 'toggle';
    if (pressed(BUTTON.push)) c.pick = true;
    if (pressed(BUTTON.bail)) c.menu = c.menu || 'back';
    if (pressed(3)) c.turn = true; // Y or Triangle
    c.page = (pressed(BUTTON.rb) ? 1 : 0) - (pressed(BUTTON.lb) ? 1 : 0);
    stepWait = Math.max(0, stepWait - dt);
    c.wayX = (pressed(BUTTON.right) ? 1 : 0) - (pressed(BUTTON.left) ? 1 : 0);
    c.wayY = (pressed(BUTTON.down) ? 1 : 0) - (pressed(BUTTON.up) ? 1 : 0);
    if (c.wayX === 0 && c.wayY === 0 && stepWait === 0 && !c.steering && Math.hypot(menuX, menuY) > 0.6) {
      c.wayX = menuX;
      c.wayY = -menuY;
      stepWait = stepped ? 0.2 : 0.4; // a nudge is one step. Holding on means: further
      stepped = true;
    }
    c.step = Math.sign(Math.abs(c.wayX) > Math.abs(c.wayY) ? c.wayX : c.wayY);
    if (Math.abs(menuY) < 0.3 && Math.abs(menuX) < 0.3) {
      stepWait = 0;
      stepped = c.steering = false;
    }
  };

  // ------------------------------------------------------------------------------- feeling it

  /** Shake each side by what its own ski is doing. Every signal has a sound as well (p.46). */
  c.feel = (shot, dt, on) => {
    if (!on) {
      if (feeling) rumble.stop(gamepad);
      feeling = false;
      return;
    }
    feeling = true;
    let left = 0;
    let right = 0;
    if (shot.mode === 0 && shot.speed > 0.8) {
      const fast = Math.min(1, shot.speed / 18);
      // Snow buzzes with the edge, powder goes silent, sand drags.
      const ground = shot.surface === 2 ? 0 : shot.sand ? 0.14 + 0.1 * fast : 0.02 + 0.05 * fast;
      const bite = shot.sand ? 0.12 * Math.abs(shot.lean) : 0.34 * fast;
      const slide = shot.sand ? 0 : 0.055;
      // The ramp pressing on your legs, twice before the lip. The third beat is the pop.
      const load = 0.32 * Math.min(1, Math.max(0, (shot.press - 13) / 20));
      left = ground + load + bite * Math.abs(shot.edgeL) * shot.loadL * 1.6 + slide * Math.min(6, Math.abs(shot.slipL));
      right = ground + load + bite * Math.abs(shot.edgeR) * shot.loadR * 1.6 + slide * Math.min(6, Math.abs(shot.slipR));
      // About to lose an edge: that side goes loose a moment before, so you can catch it.
      left *= 1 - shot.looseL;
      right *= 1 - shot.looseR;
      // Riding away shaky: one side, the other side, dying down.
      const side = Math.sin(shot.time * 26);
      left += 0.6 * shot.shaky * Math.max(0, side);
      right += 0.6 * shot.shaky * Math.max(0, -side);
    }
    // In the air your hands are quiet, and that is how you know you are up there.
    rumble.skis(Math.min(1, left), Math.min(1, right));
    rumble.update(gamepad, dt);
  };

  c.tell = (type, a, b) => {
    if (type === 'pop') {
      const clean = Math.abs(b) < 0.05; // a perfect pop is one crisp click, a bad one is mush
      if (b === 0.1) rumble.knock(0.12 * a, 0.18 * a, 0.08); // just a hop, no lip under it
      else rumble.knock(clean ? 0.5 * a : 0.3 * a, clean ? 0.85 * a : 0.2 * a, clean ? 0.07 : 0.16);
    } else if (type === 'land') {
      if (a < 0.05) return;
      const hard = Math.min(1, 0.25 + a * 0.3);
      const scrappy = b === 'sketchy' || b === 'hand drag';
      rumble.knock(hard, hard * (b === 'stomped' ? 0.45 : 0.8), scrappy ? 0.42 : 0.24);
    } else if (type === 'fall' || type === 'thump') {
      const hard = Math.min(1, 0.35 + a * 0.08);
      rumble.knock(hard, hard, 0.3);
    } else if (type === 'push') rumble.knock(0.1, 0.16, 0.1);
    else if (type === 'pivot') rumble.knock(0.2, 0.2, 0.25);
    else if (type === 'plant') rumble.knock(a < 0 ? 0.45 : 0.2, a < 0 ? 0.2 : 0.45, 0.14);
  };
  return c;
}
