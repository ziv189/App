// The airways of both lungs (art/blood_lungs.py), thousands of ends: fine as frost, until a breath fills them with light, from the
// windpipe to all ends at once.

import * as THREE from 'three/webgpu';
import { abs, attribute, cross, dot, exp, float, Fn, length, max, mix, normalize, positionView, pow, saturate, smoothstep, sqrt, uniform, varying, vec3, vec4 } from 'three/tsl';
import { list } from '../real/loose.js';
import { hills } from './dots.js';

const FROST = vec3(0.78, 0.9, 1);
const HILUM = [-0.018, 0.012, -0.04]; // meters, where everything enters a lung: a breath makes them larger from there

export function makeAirways({ parts: [part] }) {
  const fours = (a, Kind, fourth) => {
    const out = new Kind((a.length / 3) * 4);
    for (let i = 0, o = 0; i < a.length; i += 3, o += 4) {
      for (let j = 0; j < 3; j++) out[o + j] = a[i + j];
      out[o + 3] = fourth;
    }
    return out;
  };
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(fours(list(part.place, Uint16Array), Uint16Array, 0), 4, true));
  g.setAttribute('normal', new THREE.BufferAttribute(fours(list(part.normal, Int8Array), Int8Array, 0), 4, true));
  g.setAttribute('kind', new THREE.BufferAttribute(list(part.kind, Uint8Array).slice(), 4, true));
  g.setIndex(new THREE.BufferAttribute(list(part.index, part.corners > 65535 ? Uint32Array : Uint16Array).slice(), 1));

  const set = {
    fill: uniform(0), // how far the light has come, 0 to 1
    breath: uniform(0), // how much larger they are than before it
    eye: uniform(new THREE.Vector3()), // the camera, in meters of the body
    hair: uniform(0), // how wide half a pixel is, one meter away
  };
  const look = new THREE.NodeMaterial();
  look.side = THREE.DoubleSide;
  const kind = attribute('kind', 'vec4');
  const still = attribute('position', 'vec4').xyz.mul(part.size).add(vec3(...part.low));
  const way = attribute('normal', 'vec4').xyz;
  const thick = kind.y.mul(255 / 20 / 1000); // meters
  const edge = kind.z.mul(2).sub(1); // 0 on the skin of the wide ones, -1 and 1 on the edges of a ribbon
  const ribbon = abs(edge).greaterThan(0.5);
  const middle = mix(still, vec3(...HILUM), set.breath.negate()).toVar();
  const seenBy = Fn(() => normalize(set.eye.sub(middle)));
  const across = Fn(() => normalize(cross(way, seenBy())));
  /** Nothing is thinner than a pixel. What should be is dimmer instead. */
  const shown = max(thick, length(set.eye.sub(middle)).mul(set.hair));
  look.positionNode = ribbon.select(middle.add(across().mul(edge).mul(shown)), middle);
  look.fragmentNode = Fn(() => {
    const k = varying(kind, 'airKind').toVar();
    const e = varying(ribbon.select(edge, 0), 'airEdge').toVar();
    const band = varying(ribbon.select(float(1), 0), 'airBand').toVar();
    const v = normalize(varying(seenBy(), 'airSeen')).toVar();
    const a = varying(ribbon.select(across(), way), 'airSide').toVar();
    const thin = varying(ribbon.select(thick.div(shown), 1), 'airThin').toVar();
    const p = varying(still, 'airPlace').toVar();
    const n = normalize(mix(a, normalize(a).mul(e).add(v.mul(sqrt(max(e.mul(e).oneMinus(), 0)))), band)).toVar();
    const facing = saturate(abs(dot(n, v))).toVar();
    const r = k.y.mul(255 / 20).toVar(); // millimeters
    const fine = smoothstep(4, 0.5, r).toVar();
    const grain = hills(p.xy.mul(900).add(p.z.mul(500))).x.sub(0.5).mul(fine.mul(0.35).add(0.15)).add(1).toVar();

    // Frost: bright where it turns away from you, and a cold light from above.
    const rim = pow(facing.oneMinus(), 1.7).toVar();
    const sky = saturate(n.y.mul(0.5).add(n.x.mul(-0.25)).add(0.5)).toVar();
    const deep = smoothstep(-0.11, 0.035, p.z).mul(0.75).add(0.25).toVar(); // what lies further back is dimmer
    const gray = rim.mul(0.55).add(sky.mul(sky).mul(0.3)).add(0.03).add(fine.mul(0.16)).mul(grain).toVar();

    // The light arrives a little earlier here, a little later there.
    const late = k.w.sub(0.5).mul(0.07).mul(fine).toVar();
    const past = set.fill.sub(k.x.mul(0.94)).sub(late).toVar();
    const lit = smoothstep(-0.02, 0.035, past).toVar();
    const head = exp(past.sub(0.02).div(0.045).pow(2).negate()).toVar();
    // It is inside: it shines through the middle of the wide ones, dark red, and the ends are hot.
    const core = facing.mul(facing).toVar();
    const wide = mix(vec3(0.5, 0.025, 0.008), vec3(1, 0.2, 0.028), core).mul(core.mul(0.8).add(0.16));
    const ends = mix(vec3(0.9, 0.16, 0.022), vec3(1, 0.4, 0.085), smoothstep(0.5, 1, k.x)).mul(facing.mul(0.5).add(0.5));
    const hot = mix(wide, ends, fine).mul(grain).toVar();
    hot.addAssign(vec3(1, 0.5, 0.17).mul(head).mul(core.mul(0.8).add(0.2)).mul(1.1));
    const cold = mix(gray, rim.mul(0.4).mul(fine.mul(-0.8).add(1)), lit); // of the frost only the glass remains
    const c = FROST.mul(cold).add(hot.mul(lit).mul(mix(vec3(1, 0.5, 0.4), vec3(1), deep)).mul(1.35)).mul(thin.mul(0.85).add(0.15)).mul(deep).mul(smoothstep(0.23, 0.165, p.y)); // the windpipe comes out of the dark
    return vec4(c, float(1).div(max(positionView.z.negate(), 0.05)));
  })();
  const mesh = new THREE.Mesh(g, look);
  mesh.frustumCulled = false;
  const at = new THREE.Vector3();
  return {
    mesh, set,
    triangles: part.faces,
    /** After the camera and the tree know where they are. `high`: of the picture, in pixels. */
    look(camera, high) {
      mesh.updateMatrixWorld();
      set.eye.value.copy(mesh.worldToLocal(at.setFromMatrixPosition(camera.matrixWorld)));
      set.hair.value = (0.55 * Math.tan((camera.fov * Math.PI) / 360)) / (high / 2);
    },
  };
}
