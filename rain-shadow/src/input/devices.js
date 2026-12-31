// Whatever is in your hands, turned into one pad. Both can be used at once; whichever moved
// last decides which help level you start on (p.45: keyboards on Cruise, controllers on Session).

import { makeKeys } from './keys.js';
import { makeController } from './controller.js';
import { PAD_FIELDS } from '../sim/hands.js';

export function makeDevices(target) {
  const keys = makeKeys(target);
  const controller = makeController();
  const devices = {
    controller,
    using: 'keys',
    /** What the menus should do this frame: 'toggle', 'back' or nothing, a step, a pick. */
    menu: '',
    step: 0,
    pick: false,
    set playing(on) {
      keys.playing = on;
    },
    read(pad, dt) {
      for (let i = 0; i < PAD_FIELDS.length; i++) pad[PAD_FIELDS[i]] = 0;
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
      keys.menu = '';
    },
  };
  return devices;
}
