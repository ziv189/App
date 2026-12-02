// Kinematic physics for characters on Mars: 1 unit = 1 metre, gravity 3.71 m/s².
// A body is a vertical capsule standing on its feet position (p). Colliders push it out and
// report contact normals, which the game uses for landing, sliding and wall kicks.
import * as THREE from 'three';

export const MARS_G = 3.71;           // m/s², 0.38 g
export const EARTH_G = 9.81;
const tmp = new THREE.Vector3();

export class Body {
  constructor({ radius = 0.32, height = 1.75, position = new THREE.Vector3(), mass = 75 } = {}) {
    this.p = position.clone();            // feet
    this.v = new THREE.Vector3();
    this.radius = radius; this.height = height; this.mass = mass;
    this.grounded = false; this.groundNormal = new THREE.Vector3(0, 1, 0);
    this.contacts = [];                   // [{normal, collider}]
    this.gravityScale = 1;
    this.airDrag = 0.02;                  // thin air: very little drag
    this.groundFriction = 10;
    this.enabled = true;
  }
  get speed() { return this.v.length(); }
}

// ---- colliders -------------------------------------------------------------------------------
// Each collider has collide(body) that moves body.p out of it and returns a contact normal or null.

export class GroundPlane {
  constructor(y = 0) { this.y = y; this.kind = 'ground'; }
  collide(b) { if (b.p.y < this.y) { b.p.y = this.y; return new THREE.Vector3(0, 1, 0); } return null; }
}

export class HeightField {
  // fn(x, z) -> height; normalFn optional
  constructor(fn, { eps = 0.5 } = {}) { this.fn = fn; this.eps = eps; this.kind = 'ground'; }
  normalAt(x, z) {
    const e = this.eps, f = this.fn;
    return new THREE.Vector3(f(x - e, z) - f(x + e, z), 2 * e, f(x, z - e) - f(x, z + e)).normalize();
  }
  collide(b) {
    const h = this.fn(b.p.x, b.p.z);
    if (b.p.y < h) { b.p.y = h; return this.normalAt(b.p.x, b.p.z); }
    return null;
  }
}

export class Box {
  // axis-aligned box in world space, optional rotation about Y (yaw)
  constructor(center, size, yaw = 0, kind = 'solid') {
    this.c = center.clone(); this.h = size.clone().multiplyScalar(0.5); this.yaw = yaw; this.kind = kind;
    this.cos = Math.cos(-yaw); this.sin = Math.sin(-yaw);
  }
  collide(b) {
    // to local space
    const dx = b.p.x - this.c.x, dz = b.p.z - this.c.z;
    const lx = dx * this.cos - dz * this.sin, lz = dx * this.sin + dz * this.cos;
    const ly0 = b.p.y - this.c.y, ly1 = ly0 + b.height;
    const hx = this.h.x + b.radius, hz = this.h.z + b.radius, hy = this.h.y;
    if (Math.abs(lx) >= hx || Math.abs(lz) >= hz || ly1 <= -hy || ly0 >= hy) return null;
    // penetration on each axis; resolve along the smallest
    const px = hx - Math.abs(lx), pz = hz - Math.abs(lz);
    const pyUp = hy - ly0, pyDown = ly1 + hy;
    let n;
    const m = Math.min(px, pz, pyUp, pyDown);
    if (m === pyUp) { b.p.y += pyUp; n = new THREE.Vector3(0, 1, 0); return n; }
    if (m === pyDown) { b.p.y -= pyDown; return new THREE.Vector3(0, -1, 0); }
    let nlx = 0, nlz = 0;
    if (m === px) nlx = Math.sign(lx) || 1; else nlz = Math.sign(lz) || 1;
    // back to world space (rotate the local normal by +yaw)
    n = new THREE.Vector3(nlx * this.cos + nlz * this.sin, 0, -nlx * this.sin + nlz * this.cos).normalize();
    b.p.addScaledVector(n, m);
    return n;
  }
}

export class Cylinder {
  // solid vertical cylinder (e.g. the drill's body, a tower, a column)
  constructor(x, z, radius, y0, y1, kind = 'solid') { this.x = x; this.z = z; this.r = radius; this.y0 = y0; this.y1 = y1; this.kind = kind; }
  collide(b) {
    if (b.p.y + b.height <= this.y0 || b.p.y >= this.y1) return null;
    const dx = b.p.x - this.x, dz = b.p.z - this.z, d = Math.hypot(dx, dz), R = this.r + b.radius;
    if (d >= R) return null;
    // landing on top?
    const topPen = this.y1 - b.p.y;
    if (topPen > 0 && topPen < 0.35 && b.v.y <= 0) { b.p.y = this.y1; return new THREE.Vector3(0, 1, 0); }
    const n = d > 1e-6 ? new THREE.Vector3(dx / d, 0, dz / d) : new THREE.Vector3(1, 0, 0);
    b.p.x = this.x + n.x * R; b.p.z = this.z + n.z * R;
    return n;
  }
}

export class Tube {
  // the inside of a vertical shaft: keeps bodies within radius r
  constructor(x, z, radius, y0, y1, kind = 'wall') { this.x = x; this.z = z; this.r = radius; this.y0 = y0; this.y1 = y1; this.kind = kind; }
  collide(b) {
    if (b.p.y + b.height <= this.y0 || b.p.y >= this.y1) return null;
    const dx = b.p.x - this.x, dz = b.p.z - this.z, d = Math.hypot(dx, dz), R = this.r - b.radius;
    if (d <= R) return null;
    const n = new THREE.Vector3(-dx / d, 0, -dz / d);
    b.p.x = this.x - n.x * R; b.p.z = this.z - n.z * R;
    return n;
  }
}

// ---- world -----------------------------------------------------------------------------------
export class PhysicsWorld {
  constructor({ gravity = MARS_G } = {}) { this.gravity = gravity; this.colliders = []; }
  add(c) { this.colliders.push(c); return c; }
  remove(c) { this.colliders = this.colliders.filter(x => x !== c); }
  clear() { this.colliders.length = 0; }

  // move a body by its velocity for dt seconds, resolving collisions
  step(b, dt) {
    if (!b.enabled) return;
    b.v.y -= this.gravity * b.gravityScale * dt;
    // drag: proportional to speed² in a thin atmosphere
    const sp = b.v.length();
    if (sp > 0) b.v.multiplyScalar(Math.max(0, 1 - b.airDrag * sp * dt * 0.05));
    const steps = Math.max(1, Math.ceil(sp * dt / (b.radius * 0.5)));
    const h = dt / steps;
    b.grounded = false; b.contacts.length = 0;
    for (let s = 0; s < steps; s++) {
      b.p.addScaledVector(b.v, h);
      for (let iter = 0; iter < 2; iter++) {
        for (const c of this.colliders) {
          const n = c.collide(b);
          if (!n) continue;
          const vn = b.v.dot(n);
          if (vn < 0) b.v.addScaledVector(n, -vn);          // remove motion into the surface
          if (n.y > 0.6) { b.grounded = true; b.groundNormal.copy(n); }
          if (!b.contacts.some(k => k.collider === c)) b.contacts.push({ normal: n, collider: c, kind: c.kind });
        }
      }
    }
    if (b.grounded) {
      // ground friction on horizontal velocity (the controller adds its own drive force)
      tmp.set(b.v.x, 0, b.v.z);
      const f = Math.max(0, 1 - b.groundFriction * dt);
      b.v.x = tmp.x * f; b.v.z = tmp.z * f;
    }
  }
}

// Height of a jump with launch speed v under gravity g: v² / 2g. Darrow's standing jump
// (about 4.2 m/s) reaches about 2.4 m on Mars, against about 0.9 m on Earth.
export function jumpHeight(v, g = MARS_G) { return (v * v) / (2 * g); }
export function fallSpeed(h, g = MARS_G) { return Math.sqrt(2 * g * h); }
