import * as THREE from 'three';
import { CrocodileScene } from './game/CrocodileScene.js';
const POINTS = [
  [-1.02, 0.72],
  [-1.10, 1.48],
  [-0.86, 2.26],
  [0.0,   2.68],
  [0.86,  2.26],
  [1.10,  1.48],
  [1.02,  0.72],
].map(([x, z]) => new THREE.Vector3(x, 1.28, z));

const curve = new THREE.CatmullRomCurve3(POINTS, false, 'catmullrom', 0.45);

export function teethArc(n) {
  const safeN = Math.max(2, n);
  const gap = curve.getLength() / (safeN - 1);
  const up = new THREE.Vector3(0, 1, 0);

  const slots = Array.from({ length: safeN }, (_, i) => {
    const u = i / (safeN - 1);
    const pos = curve.getPointAt(u);
    const tan = curve.getTangentAt(u);
    return {
      position: pos,
      quaternion: new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(tan.x, tan.z)),
    };
  });

  return {
    slots,
    radius: Math.min(0.135, gap * 0.42),
    hit: Math.max(0.18, gap * 0.62),
  };
}