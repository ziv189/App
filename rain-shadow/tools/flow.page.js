// The page side of flow.mjs: the pictures of flow, without the mountain.

import { LONG, SHORT } from '../src/view/flow/when.js';
import { makeDive } from '../src/view/flow/dive.js';
import { setUp } from './skier.page.js';

const thump = (t) => (t < 0 ? 0 : Math.min(1, t / 0.06) * Math.exp(-Math.max(0, t - 0.06) / 0.11));

export async function start() {
  await setUp({});
  const { studio } = window;
  const { stage, body } = studio;
  const { renderer } = stage;
  studio.size(innerWidth, innerHeight);
  const dive = makeDive(renderer);
  dive.warmUp();
  body.echo.warmUp();
  const done = () => renderer.backend.device.queue.onSubmittedWorkDone();

  /** The dive, `t` seconds in. */
  const shot = async (t, short) => {
    const shots = short ? SHORT : LONG;
    const lub = shots.end - 0.85;
    const beat = Math.max(thump(t - lub), 0.62 * thump(t - lub - 0.27));
    renderer.setClearColor(0x9fa8c8, 1); // where the mountain would be
    renderer.clear();
    dive.draw(t, shots, beat, t > lub + 0.27 ? t - lub - 0.27 : t > lub ? t - lub : 9, innerWidth / innerHeight);
    await done();
  };

  /** A jump, `t` seconds into the run of a bot, with everybody who has stayed behind until then. */
  const jump = async (t, { bot = 'hit', options = { y: -1 }, from = [-1.5, 0.6, 6.4], at = [-1.6, 0, 0], fov = 62 } = {}) => {
    const { echo } = body;
    const moment = { at: body.group.position, v: null };
    echo.clear();
    for (let k = 0; k <= t * 60; k++) {
      studio.run({ bot, options }, k / 60);
      const { shot: s } = studio;
      moment.v = s.v;
      stage.camera.position.set(s.p.x + 6, s.p.y + 0.6, s.p.z - 6.4);
      echo.update(body.all, moment, stage.camera, 1 / 60, s.mode === 1 && s.airTime + s.landIn > 1);
    }
    await studio.look({ from, at, fov });
  };
  return { shot, jump, echo: body.echo.count };
}
