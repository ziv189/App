// Whatever is in your hands, turned into one pad. Both can be used at once; whichever moved
// last decides which help level you start on (p.45: keyboards on Cruise, controllers on Session).

import { makeKeys } from './keys.js';
import { makeController } from './controller.js';
import { PAD_FIELDS } from '../sim/hands.js';

export function makeDevices(target) {
  let frame = 1 / 60;
  const keys = makeKeys(target);
  const controller = makeController();
  const devices = {
    controller,
    using: 'keys',
    /** What the menus should do this frame: 'toggle', 'back', 'map' or nothing, a step, a pick. */
    menu: '',
    step: 0,
    pick: false,
    wayX: 0, // the step as a direction, y pointing down
    wayY: 0,
    page: 0, // one region on, or back
    turn: false, // turn the sheet over
    set playing(on) {
      keys.playing = on;
      controller.steering = true;
    },
    read(pad, dt) {
      for (let i = 0; i < PAD_FIELDS.length; i++) pad[PAD_FIELDS[i]] = 0;
      // The picture is a frame or two old by the time you see it, and your thumbs answer to the
      // picture. Judge a pop by what you saw: about 30 ms ago at 60 frames, 20 at 120.
      frame += (Math.min(0.034, dt) - frame) * 0.05;
      pad.lag = 0.01 + frame * 1.2;
      keys.read(pad, dt);
      controller.read(pad, dt);
      pad.lx = Math.max(-1, Math.min(1, pad.lx));
      pad.ly = Math.max(-1, Math.min(1, pad.ly));
      pad.rx = Math.max(-1, Math.min(1, pad.rx));
      pad.ry = Math.max(-1, Math.min(1, pad.ry));
      if (keys.touched !== controller.touched) devices.using = keys.touched > controller.touched ? 'keys' : 'pad';
      devices.menu = keys.menu || controller.menu;
      devices.step = controller.step;
      devices.pick = controller.pick;
      devices.wayX = controller.wayX;
      devices.wayY = controller.wayY;
      devices.page = controller.page;
      devices.turn = controller.turn;
      keys.menu = '';
    },
  };
  return devices;
}
