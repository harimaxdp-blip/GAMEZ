import * as THREE from 'three';

// Horseshoe layout of the lower teeth, matching the procedural croc head
// in CrocodileEngine (jaw slab centred near z=0, snout toward +z).
const POINTS = [
  [-1.02, 0.72],
  [-1.1, 1.48],
  [-0.86, 2.26],
  [0.0, 2.68],
  [0.86, 2.26],
  [1.1, 1.48],
  [1.02, 0.72],
].map(([x, z]) => new THREE.Vector3(x, 1.28, z));

const curve = new THREE.CatmullRomCurve3(POINTS, false, 'catmullrom', 0.45);

/**
 * Evenly spaced tooth slots along the jaw.
 * Returns { slots: [{position, quaternion}], radius, hit }
 *  - radius: visual tooth radius (shrinks as teeth count grows)
 *  - hit:    invisible touch-proxy radius (big, for fat-finger phone taps)
 */
export function teethArc(n) {
  const safeN = Math.max(2, Math.min(32, n | 0));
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
    hit: Math.max(0.2, gap * 0.66),
  };
}
