// How far everything moves in the picture while the shutter of the camera is open. Nearly all of it comes from the camera
// itself: it flies over the snow. So no second picture of movements has to be drawn. From where a spot is in this picture
// and how far away it is, three numbers and a small matrix tell where it was in the last one.

import { Matrix3, Matrix4, Vector3 } from 'three/webgpu';

const SECONDS = 1 / 75; // it stands open so long, however many pictures a second there are

export function makeShutter() {
  const last = new Matrix4(); // from a direction in the world to the last picture
  const face = new Matrix4(); // the camera without its place
  const held = new Matrix4();
  const seat = new Vector3();
  const now = new Vector3();
  const way = new Vector3();
  let known = false;

  const shutter = {
    /** (x, y, 1) of this picture, from -1 to 1, to where that direction was in the last one: x, y and w. */
    turned: new Matrix3(),
    /** What the camera's own way adds to that, for something 1 m away. Divide by the distance. */
    gone: new Vector3(),
    /** How much of the way between two pictures the shutter sees. */
    open: 0,
    /** Nothing is blurred at all, to save time. */
    off: false,

    /** Once for every picture. `dt` is how long ago the last one was. After a cut nothing is blurred. */
    roll(camera, dt) {
      now.setFromMatrixPosition(camera.matrixWorld);
      way.copy(now).sub(seat);
      const cut = !known || dt <= 0 || way.lengthSq() > (80 * dt + 0.2) ** 2;
      shutter.open = cut || shutter.off ? 0 : Math.min(3, SECONDS / dt);
      face.copy(camera.matrixWorld).setPosition(0, 0, 0);
      const p = camera.projectionMatrix.elements;
      const m = face.elements;
      const l = last.elements;
      const t = shutter.turned.elements;
      for (let r = 0; r < 3; r++) {
        const R = r === 2 ? 3 : r; // x, y and w
        for (let c = 0; c < 3; c++) {
          // One step to the right in the picture, one up, and straight ahead: as directions that are 1 m deep.
          const k = c === 0 ? 1 / p[0] : c === 1 ? 1 / p[5] : -1;
          t[c * 3 + r] = (l[R] * m[c * 4] + l[R + 4] * m[c * 4 + 1] + l[R + 8] * m[c * 4 + 2]) * k;
        }
      }
      shutter.gone.set(l[0] * way.x + l[4] * way.y + l[8] * way.z, l[1] * way.x + l[5] * way.y + l[9] * way.z, l[3] * way.x + l[7] * way.y + l[11] * way.z);
      last.copy(face).invert().premultiply(camera.projectionMatrix);
      held.copy(camera.matrixWorld);
      seat.copy(now);
      known = true;
    },

    /** If the camera is not where `roll` has seen it, somebody else has taken it away. Then nothing is blurred. */
    still(camera) {
      if (!held.equals(camera.matrixWorld)) shutter.roll(camera, 0);
    },
  };
  return shutter;
}
