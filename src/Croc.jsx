import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// snout half-width from back (t=0) to tip (t=1)
const PROFILE = new THREE.SplineCurve([[0, 2.1], [0.2, 1.85], [0.45, 1.45], [0.65, 1.3], [0.82, 1.4], [0.94, 1.1], [1, 0.3]].map(([a, b]) => new THREE.Vector2(a, b)));
const width = (t) => PROFILE.getPoint(t).y;
const LEN = 6.1;
const ARCH = new THREE.CatmullRomCurve3([[-1.6, -0.3], [-1.15, 1], [-0.95, 2.1], [-0.98, 2.9], [-0.6, 3.45], [0, 3.6], [0.6, 3.45], [0.98, 2.9], [0.95, 2.1], [1.15, 1], [1.6, -0.3]].map(([x, z]) => new THREE.Vector3(x, 0, z)));

// lofted jaw with wrinkled hide; flat on the mouth side. dir: -1 lower, 1 upper
function jawGeo(dir, height) {
  const g = new THREE.CylinderGeometry(1, 1, 1, 96, 96, false), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5, cx = p.getX(i), cz = p.getZ(i), w = width(t);
    const bumps = 1 + 0.035 * Math.sin(t * 90) * Math.sin(Math.atan2(cz, cx) * 22);
    const up = cz * dir > 0 ? Math.abs(cz) ** 0.65 : 0;
    p.setXYZ(i, cx * w * bumps, dir * up * height * (1 - 0.45 * t) * bumps, t * LEN);
  }
  g.computeVertexNormals();
  return g;
}

export default function Croc(props) {
  const host = useRef(null), live = useRef(props);
  live.current = props;

  useEffect(() => {
    const el = host.current;
    const ren = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    ren.setPixelRatio(Math.min(devicePixelRatio, 2));
    ren.shadowMap.enabled = true;
    ren.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(ren.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(48, 1, 0.1, 100);
    const pm = new THREE.PMREMGenerator(ren), env = pm.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = env.texture; pm.dispose();
    const sun = new THREE.DirectionalLight(0xfff2d0, 2.4);
    sun.position.set(4, 9, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 7, bottom: -5 });
    scene.add(sun, new THREE.HemisphereLight(0xcfefff, 0x223311, 0.6));

    const mat = (color, roughness = 0.5, clearcoat = 0.3) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat, envMapIntensity: 0.6, side: THREE.DoubleSide });
    const hide = mat(0x3f5d24, 0.55), belly = mat(0x9a9b55), gum = mat(0x9e2f3f, 0.25, 1), ivory = mat(0xf1e8cc, 0.2, 1), black = mat(0x0b0b06, 0.1, 1);
    const add = (parent, geo, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = o.receiveShadow = true;
      parent.add(o); return o;
    };
    const ball = new THREE.SphereGeometry(1, 32, 20), fang = new THREE.ConeGeometry(0.17, 0.6, 16), scute = new THREE.ConeGeometry(0.2, 0.3, 4);
    const croc = new THREE.Group(); croc.rotation.y = 0.12; scene.add(croc);

    function jaw(parent, dir, z0) {
      add(parent, jawGeo(dir, dir < 0 ? 1 : 0.85), hide, 0, 0, z0);
      const s = new THREE.Shape();
      for (let i = 0; i <= 40; i++) s[i ? 'lineTo' : 'moveTo'](width(i / 40) * 0.88, (i / 40) * LEN * 0.98);
      for (let i = 40; i >= 0; i--) s.lineTo(-width(i / 40) * 0.88, (i / 40) * LEN * 0.98);
      add(parent, new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), gum, 0, -dir * 0.03, z0);
    }
    jaw(croc, -1, -2.2);
    add(croc, ball, mat(0xc25562, 0.35, 1), 0, 0, 0.9, 0.55, 0.2, 1.8);
    add(croc, ball, mat(0x26060b), 0, 0.2, -1.9, 1.4, 0.7, 0.4);
    add(croc, ball, hide, 0, -0.4, -2.7, 2.3, 1.2, 1.5);
    for (const x of [-1, 1]) {
      add(croc, ball, hide, x * 2.4, -0.8, -0.6, 0.6, 0.5, 1);
      for (let k = -1; k <= 1; k++) add(croc, fang, ivory, x * 2.4 + k * 0.28, -1.05, 0.4, 0.5).rotation.x = Math.PI / 2;
    }

    const upper = new THREE.Group(); upper.position.set(0, 0.95, -2.2); croc.add(upper);
    jaw(upper, 1, 0);
    for (let i = 0; i < 24; i++) {
      const u = (i + 0.5) / 24, pt = ARCH.getPointAt(u);
      add(upper, fang, ivory, pt.x * 1.08, -0.18, pt.z + 2.25, 0.8, i % 3 ? 0.65 : 1, 0.8).rotation.x = Math.PI;
    }
    for (let r = 0; r < 8; r++) for (const x of [-0.45, 0.45]) add(upper, scute, hide, x, 0.82 - r * 0.045, 0.4 + r * 0.55).rotation.y = Math.PI / 4;
    for (const x of [-0.42, 0.42]) { add(upper, ball, hide, x, 0.5, 5.55, 0.3); add(upper, ball, black, x, 0.77, 5.6, 0.12, 0.06, 0.17); }
    const iris = mat(0xf2b705, 0.1, 1);
    const eyes = [-1, 1].map((x) => {
      const e = new THREE.Group(); e.position.set(x * 2.05, 0.6, 0.6); upper.add(e);
      add(e, ball, hide, 0, 0, -0.1, 0.55);
      const look = new THREE.Group(); e.add(look);
      add(look, ball, iris, 0, 0, 0.2, 0.36);
      add(look, ball, black, 0, 0, 0.54, 0.06, 0.25, 0.04);
      add(e, ball, hide, 0, 0.34, 0.14, 0.55, 0.17, 0.45).rotation.z = x * 0.35;
      return { e, look };
    });

    let teeth = [], hover = -1, pointer = { x: 0, y: 0 }, angle = -0.85, lunge = 0, raf;
    const toothGeo = new THREE.LatheGeometry([[0.001, 0], [0.24, 0], [0.22, 0.25], [0.15, 0.55], [0.07, 0.72], [0.001, 0.76]].map(([a, b]) => new THREE.Vector2(a, b)), 24);
    const build = (n) => {
      teeth.forEach((t) => { croc.remove(t); t.material.dispose(); });
      teeth = Array.from({ length: n }, (_, i) => {
        const pt = ARCH.getPointAt(i / (n - 1));
        return add(croc, toothGeo, ivory.clone(), pt.x, 0, pt.z, n > 13 ? 0.85 : 1);
      });
    };
    const screen = (t) => {
      const v = t.localToWorld(new THREE.Vector3(0, 0.5, 0)).project(cam);
      return [((v.x + 1) / 2) * el.clientWidth, ((1 - v.y) / 2) * el.clientHeight];
    };
    const free = (i) => !live.current.pressed.includes(i);
    const pick = (ev) => {
      const b = el.getBoundingClientRect();
      pointer = { x: (ev.clientX - b.left) / b.width - 0.5, y: (ev.clientY - b.top) / b.height - 0.5 };
      let best = -1, min = 42;
      teeth.forEach((t, i) => {
        const [x, y] = screen(t), d = Math.hypot(ev.clientX - b.left - x, ev.clientY - b.top - y);
        if (free(i) && d < min) { min = d; best = i; }
      });
      return live.current.locked ? -1 : best;
    };
    const move = (ev) => { hover = pick(ev); el.style.cursor = hover < 0 ? 'default' : 'pointer'; };
    const up = (ev) => { const i = pick(ev); if (i >= 0) live.current.onPress(i); };
    const key = (ev) => {
      if (live.current.locked || ev.target.closest?.('button,input')) return;
      const dir = { ArrowLeft: -1, ArrowRight: 1 }[ev.key], n = teeth.length;
      if (dir) for (let k = 0, i = hover < 0 ? (dir > 0 ? -1 : n) : hover; k < n; k++) {
        i = (i + dir + n) % n;
        if (free(i)) { hover = i; break; }
      }
      else if (ev.key === 'Enter' && hover >= 0) live.current.onPress(hover);
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerdown', move); el.addEventListener('pointerup', up);
    addEventListener('keydown', key);
    const resize = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      ren.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix();
    };
    const obs = new ResizeObserver(resize); obs.observe(el);

    const loop = (now) => {
      const { total, shut, bitten } = live.current;
      if (teeth.length !== total) { build(total); hover = -1; }
      angle += ((shut ? 0 : -0.85 + Math.sin(now / 800) * 0.025) - angle) * (shut ? 0.4 : 0.08);
      lunge += ((shut ? 1 : 0) - lunge) * (shut ? 0.25 : 0.08);
      upper.rotation.x = angle;
      croc.position.set(shut ? Math.sin(now / 35) * 0.08 : 0, lunge * 0.5, lunge * 1.3);
      croc.rotation.y = 0.12 + (shut ? Math.sin(now / 90) * 0.12 : 0);
      eyes.forEach(({ e, look }) => { e.rotation.x = -angle; look.rotation.set(pointer.y * 0.6, pointer.x * 0.8, 0); });
      iris.color.set(bitten ? 0xff2200 : 0xf2b705);
      teeth.forEach((t, i) => {
        const down = !free(i);
        t.position.y += ((down ? -0.45 : i === hover ? 0.14 : 0) - t.position.y) * 0.25;
        t.material.color.set(down ? 0x8d8570 : 0xf1e8cc);
        t.material.emissive.set(i === hover && !down ? 0x6b4a00 : 0);
      });
      const d = Math.max(1, 0.85 / cam.aspect);
      cam.position.set(0, 1 + 5 * d, 0.5 + 10.5 * d);
      cam.lookAt(0, 1, 0.5);
      ren.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); obs.disconnect();
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerdown', move); el.removeEventListener('pointerup', up);
      removeEventListener('keydown', key);
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      toothGeo.dispose(); env.dispose(); ren.dispose(); ren.domElement.remove();
    };
  }, []);

  return <div ref={host} className="h-full w-full touch-none" />;
}
