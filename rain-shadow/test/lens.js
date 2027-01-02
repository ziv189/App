// A lens made of numbers, for tests of the camera.

import { height } from '../src/sim/world.js';

const DEG = 180 / Math.PI;

export const triple = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } });

/** Where a point is in the picture, 0 to 1 from the left and from the top. */
export function inPicture(c, p) {
  const { x: tip, y: yaw, z: roll } = c.rotation;
  const dx = p.x - c.position.x;
  const dy = p.y - c.position.y;
  const dz = p.z - c.position.z;
  const x1 = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const z1 = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  const y2 = dy * Math.cos(tip) + z1 * Math.sin(tip);
  const ahead = dy * Math.sin(tip) - z1 * Math.cos(tip);
  const tall = 2 * Math.tan(c.fov / DEG / 2);
  return {
    x: 0.5 + (x1 * Math.cos(roll) + y2 * Math.sin(roll)) / ahead / (tall * c.aspect),
    y: 0.5 - (y2 * Math.cos(roll) - x1 * Math.sin(roll)) / ahead / tall,
    ahead,
  };
}

/** Is there snow between the lens and that point? */
export function hidden(c, p) {
  for (let i = 1; i < 40; i++) {
    const k = i / 40;
    const x = c.position.x + (p.x - c.position.x) * k;
    const z = c.position.z + (p.z - c.position.z) * k;
    if (height(x, z) > c.position.y + (p.y - c.position.y) * k) return true;
  }
  return false;
}
