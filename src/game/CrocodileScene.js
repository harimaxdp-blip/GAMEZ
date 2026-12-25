import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const OPEN = -1.0; // about 57 degrees
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.35, ...o });

function add(parent, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
// U-shaped jaw slab: top face at y=0, extending forward along +z
function slab(w, len, depth, bevel = 0.1) {
  const s = new THREE.Shape();
  s.moveTo(-w, 0); s.lineTo(-w, len - w);
  s.absarc(0, len - w, w, Math.PI, 0, true);
  s.lineTo(w, 0);
  return new THREE.ExtrudeGeometry(s, { depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4, curveSegments: 32 }).rotateX(Math.PI / 2);
}
// evenly spaced points along the horseshoe
function arc(n, r = 1.07, z0 = 0.8, zc = 1.6) {
  const side = zc - z0, total = side * 2 + Math.PI * r;
  return Array.from({ length: n }, (_, i) => {
    const d = (i / (n - 1)) * total;
    if (d < side) return [-r, z0 + d];
    if (d > total - side) return [r, z0 + total - d];
    const a = Math.PI - (d - side) / r;
    return [Math.cos(a) * r, zc + Math.sin(a) * r];
  });
}

export class CrocodileScene {
  constructor(el, { onPress, onHover, count = 16 }) {
    Object.assign(this, { el, onPress, onHover, teeth: [], hover: -1, locked: false, shake: 0, biteAt: 0 });
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }));
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(r.domElement);
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x17121b, 0.022);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
    const pm = new THREE.PMREMGenerator(r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04); pm.dispose();
    this.scene.environment = this.env.texture; this.scene.environmentIntensity = 0.35;
    Object.assign(this, { yaw: 0, tilt: { x: 0, y: 0 }, drag: null });
    this.lights(); this.stage(); this.croc(); this.details(); this.sparkInit(); this.setTeeth(count);
    this.ray = new THREE.Raycaster();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.move = (e) => {
      const d = this.drag;
      if (!d) {
        if (e.pointerType === 'mouse') { this.tilt = { x: e.offsetX / el.clientWidth - 0.5, y: e.offsetY / el.clientHeight - 0.5 }; this.setHover(this.pick(e)); }
        return;
      }
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) d.moved = true;
      if (d.moved) { this.setHover(-1); this.yaw = THREE.MathUtils.clamp(d.yaw + (e.clientX - d.x) * 0.007, -1.3, 1.3); }
    };
    this.down = (e) => { this.drag = { x: e.clientX, y: e.clientY, yaw: this.yaw, moved: false }; r.domElement.setPointerCapture(e.pointerId); };
    this.up = (e) => {
      const d = this.drag; this.drag = null;
      if (!d || d.moved) return;
      const i = this.pick(e); if (i >= 0) this.onPress(i);
    };
    this.cancel = () => { this.drag = null; };
    this.gyro = (e) => {
      if (e.gamma == null) return;
      const c = THREE.MathUtils.clamp;
      const wide = screen.orientation?.angle % 180 !== 0, side = screen.orientation?.angle === 270 ? -1 : 1;
      const x = wide ? e.beta * side : e.gamma, y = wide ? -e.gamma * side - 45 : e.beta - 45;
      this.tilt = { x: c(x / 40, -0.5, 0.5), y: c(y / 40, -0.5, 0.5) };
    };
        r.domElement.addEventListener('pointercancel', this.cancel);
    r.domElement.addEventListener('pointerup', this.up);
    this.leave = () => this.setHover(-1);
    r.domElement.addEventListener('pointermove', this.move);
    r.domElement.addEventListener('pointerdown', this.down);
    r.domElement.addEventListener('pointerleave', this.leave);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(el);
    this.resize();
    this.last = performance.now();
    this.tick = this.tick.bind(this);
    this.raf = requestAnimationFrame(this.tick);
  }
  lights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xdfe8ff, 0x201018, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3, 9, 6); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 });
    const rim = new THREE.PointLight(0xff3344, 40, 14); rim.position.set(-2, 3, -4);
    const fill = new THREE.PointLight(0x35d6ff, 20, 14); fill.position.set(5, 2, 1);
    s.add(key, rim, fill);
  }
  stage() {
    const g = (this.base = new THREE.Group());
    g.rotation.y = 0.4; this.scene.add(g);
    add(g, slab(2.7, 5.4, 0.55, 0.18).translate(0, 0, -2.4), mat(0x22222c, { metalness: 0.8, roughness: 0.4 }), 0, 0.1);
    const led = (c) => mat(c, { emissive: c, emissiveIntensity: 2.5 });
    const bar = new THREE.BoxGeometry(0.06, 0.09, 2.6);
    add(g, bar, led(0xff2a3c), -2.9, -0.18, -0.5);
    add(g, bar, led(0x22ccff), 2.9, -0.18, -0.5);
  }
  croc() {
    const g = this.base;
    const green = mat(0x2f8f3a, { roughness: 0.25 }), red = mat(0x9c1228), white = mat(0xf4f1e8, { roughness: 0.2 });
    const ball = new THREE.SphereGeometry(1, 24, 16), cone = new THREE.ConeGeometry(0.16, 0.3, 6);
    add(g, slab(1.45, 3.9, 0.45, 0.15), green, 0, 0.82, -1.1);
    add(g, slab(1.27, 3.55, 0.08, 0.04), red, 0, 1.03, -0.9);
    add(g, ball, mat(0xd23a4c), 0, 1.04, 0.8, 0.55, 0.16, 1.1);
    add(g, ball, green, 0, 0.8, -1.3, 1.35, 0.65, 0.9);
    for (let i = 0; i < 4; i++) add(g, cone, green, 0, 1.3 - i * 0.18, -1.75 - i * 0.2);
    for (const x of [-1, 1]) {
      add(g, ball, green, x * 1.65, 0.45, 0.6, 0.45, 0.32, 0.65);
      for (let k = -1; k <= 1; k++) add(g, ball, white, x * 1.65 + k * 0.23, 0.27, 1.2, 0.1, 0.1, 0.18);
      add(g, new THREE.CylinderGeometry(0.32, 0.32, 0.35, 24), green, x * 1.55, 1.25, -1).rotation.z = Math.PI / 2;
    }
    const jaw = (this.jaw = new THREE.Group());
    jaw.position.set(0, 1.35, -1); jaw.rotation.x = OPEN; g.add(jaw);
    add(jaw, slab(1.42, 3.1, 0.38, 0.15), green, 0, 0.56);
    add(jaw, slab(1.24, 2.9, 0.06, 0.03), red, 0, 0.04, 0.05);
    arc(14, 1.07, 0.7, 1.55).forEach(([x, z]) => add(jaw, new THREE.CapsuleGeometry(0.1, 0.12, 4, 12), white, x, -0.1, z));
    for (const x of [-0.4, 0.4]) {
      add(jaw, ball, green, x, 0.7, 2.6, 0.22, 0.16, 0.22);
      add(jaw, ball, mat(0x0c2a10), x, 0.83, 2.65, 0.1, 0.06, 0.1);
    }
    for (let i = 0; i < 4; i++) add(jaw, cone, green, 0, 0.8, 0.3 + i * 0.4);
    this.eyes = [-1, 1].map((x) => {
      const e = new THREE.Group(); e.position.set(x * 1.3, 0.6, 0.7); jaw.add(e);
      add(e, ball, green, 0, 0, 0, 0.45, 0.45, 0.45);
      add(e, ball, mat(0xff2233, { emissive: 0xd00018, emissiveIntensity: 1.6 }), 0, 0.05, 0.3, 0.26, 0.26, 0.22);
      add(e, ball, mat(0x100000), 0, 0.05, 0.51, 0.06, 0.18, 0.04);
      add(e, ball, green, 0, 0.34, 0.24, 0.44, 0.13, 0.32).rotation.z = x * 0.3;
      const look = new THREE.Group(); look.add(e.children[1], e.children[2]);
      e.add(look); e.userData.look = look;
      return e;
    });
  }
  details() {
    const bump = new THREE.SphereGeometry(1, 10, 8), skin = mat(0x276f30, { roughness: 0.45 });
    for (let row = 0; row < 7; row++) for (let k = -2; k <= 2; k++) {
      const x = k * 0.36 + (row % 2) * 0.18;
      if (Math.abs(x) < 0.85) add(this.jaw, bump, skin, x, 0.62, 0.35 + row * 0.33, 0.12, 0.09, 0.15);
    }
    for (const x of [-1, 1]) for (let i = 0; i < 9; i++) add(this.base, bump, skin, x * 1.55, 0.72 + (i % 2) * 0.12, -0.9 + i * 0.3, 0.07, 0.1, 0.13);
    add(this.scene, new THREE.CircleGeometry(14, 48).rotateX(-Math.PI / 2), mat(0x0d4a57, { roughness: 0.08, metalness: 0.6 }), 0, -0.75, 0);
    this.rings = [0, 1, 2].map(() => add(this.scene, new THREE.RingGeometry(0.98, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x8ff0ff, transparent: true, depthWrite: false }), 0, -0.68, 0));
    const pts = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 70 }, () => new THREE.Vector3((Math.random() - 0.5) * 16, Math.random() * 6, (Math.random() - 0.7) * 10)));
    this.flies = new THREE.Points(pts, new THREE.PointsMaterial({ color: 0xfff17a, size: 0.09, transparent: true, depthWrite: false }));
    this.scene.add(this.flies);
    const leaf = mat(0x1f7a4d, { roughness: 0.6 }), pink = mat(0xff8fc4);
    [[-4.2, 1.2, 1], [4.3, 0.2, 0.85], [-3.6, -3, 0.7], [3.7, -2.8, 0.9]].forEach(([x, z, s], n) => {
      add(this.scene, new THREE.CylinderGeometry(1, 1, 0.08, 32, 1, false, 0.4, 5.7), leaf, x, -0.6, z, s, 1, s).rotation.y = n * 2;
      if (n % 2 === 0) for (let p = 0; p < 7; p++) {
        const a = (p / 7) * Math.PI * 2;
        add(this.scene, bump, pink, x + Math.cos(a) * 0.2, -0.4, z + Math.sin(a) * 0.2, 0.11, 0.24, 0.11).rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
      }
    });
  }
  fx(now) {
    this.rings.forEach((r, i) => {
      const k = (now / 4000 + i / 3) % 1;
      r.scale.setScalar(3 + k * 5); r.material.opacity = (1 - k) * 0.4;
    });
    this.flies.rotation.y = now / 14000;
    this.flies.position.y = Math.sin(now / 1300) * 0.25;
  }
  setTeeth(count, pressed = []) {
    if (count !== this.teeth.length) {
      this.teeth.forEach((t) => { this.base.remove(t); t.geometry.dispose(); t.material.dispose(); });
      const rad = Math.min(0.21, 2.6 / count);
      this.teeth = arc(count).map(([x, z], i) => {
        const t = add(this.base, new THREE.CapsuleGeometry(rad, 0.3, 6, 16), mat(0xffffff, { roughness: 0.15 }), x, 1.28, z);
        t.userData.i = i;
        return t;
      });
    }
    this.teeth.forEach((t, i) => {
      t.userData.down = pressed.includes(i);
      t.material.color.set(t.userData.down ? 0x77757d : 0xffffff);
      t.material.roughness = t.userData.down ? 0.95 : 0.15;
      t.material.emissive.set(0);
    });
  }
  pick(e) {
    if (this.locked) return -1;
    const b = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), this.camera);
    const hit = this.ray.intersectObjects(this.teeth)[0];
    if (hit) return hit.object.userData.down ? -1 : hit.object.userData.i;
    let best = -1, min = e.pointerType === 'mouse' ? 14 : 52;
    this.teeth.forEach((t) => {
      if (t.userData.down) return;
      const v = t.getWorldPosition(new THREE.Vector3()).project(this.camera);
      const d = Math.hypot(((v.x + 1) / 2) * b.width + b.left - e.clientX, ((1 - v.y) / 2) * b.height + b.top - e.clientY);
      if (d < min) { min = d; best = t.userData.i; }
    });
    return best;
  }
  setHover(i) {
    if (i === this.hover) return;
    this.teeth[this.hover]?.material.emissive.set(0);
    this.hover = i;
    this.renderer.domElement.style.cursor = i < 0 ? 'default' : 'pointer';
    if (i < 0) return this.onHover(null);
    this.teeth[i].material.emissive.set(0x0e7f99);
    const v = this.teeth[i].getWorldPosition(new THREE.Vector3()).project(this.camera);
    this.onHover({ x: ((v.x + 1) / 2) * this.el.clientWidth, y: ((1 - v.y) / 2) * this.el.clientHeight });
  }
  sparkInit() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(240), 3));
    this.sparks = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffb347, size: 0.11, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparks.frustumCulled = false;
    this.vel = Array.from({ length: 80 }, () => new THREE.Vector3());
    this.scene.add(this.sparks);
  }
  bite(i) {
    this.locked = true; this.setHover(-1);
    const t = this.teeth[i];
    t.material.emissive.set(0xff0018);
    const p = t.getWorldPosition(new THREE.Vector3()), a = this.sparks.geometry.attributes.position;
    this.vel.forEach((v, k) => { a.setXYZ(k, p.x, p.y, p.z); v.set(Math.random() - 0.5, Math.random(), Math.random() - 0.3).multiplyScalar(6); });
    this.sparks.material.opacity = 1;
    this.biteAt = performance.now(); this.shake = 0.35;
  }
  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1, aspect = w / h;
    this.renderer.setSize(w, h);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.tall = aspect < 0.9;
    this.dist = this.tall ? Math.max(0.85, 0.62 / aspect) : Math.max(1, 0.88 / aspect);
  }
  tick(now) {
    const dt = Math.min((now - this.last) / 1000, 0.05); this.last = now;
    const since = now - this.biteAt, biting = this.biteAt && since < 1300;
    // fast attack with overshoot, then spring back open
    const target = biting ? (since > 110 && since < 230 ? -0.14 : -0.02) : OPEN + Math.sin(now / 900) * 0.025;
    this.jaw.rotation.x += (target - this.jaw.rotation.x) * Math.min(1, dt * (biting ? 28 : 6));
    this.eyes.forEach((e) => { e.rotation.x = -this.jaw.rotation.x; e.scale.y = now % 3200 < 130 ? 0.12 : 1; });
    this.fx(now);
    this.base.rotation.y += ((this.tall ? 0.1 : 0.4) + this.yaw + Math.sin(now / 1800) * 0.03 - this.base.rotation.y) * 0.2;
    this.teeth.forEach((t, i) => {
      const y = t.userData.down ? 1.12 : i === this.hover ? 1.35 : 1.28;
      t.position.y += (y - t.position.y) * Math.min(1, dt * 14);
    });
    const a = this.sparks.geometry.attributes.position;
    this.vel.forEach((v, k) => { v.y -= 9 * dt; a.setXYZ(k, a.getX(k) + v.x * dt, a.getY(k) + v.y * dt, a.getZ(k) + v.z * dt); });
    a.needsUpdate = true;
    this.sparks.material.opacity *= Math.exp(-3 * dt);
    this.shake *= Math.exp(-5 * dt);
    const s = this.calm ? 0 : this.shake, d = this.dist;
    this.camera.position.set((Math.random() - 0.5) * s, (this.tall ? 6.4 : 4.9) * d + (Math.random() - 0.5) * s, 9.2 * d);
    this.camera.lookAt(0, 1.6, 0);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.tick);
  }
  dispose() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    const c = this.renderer.domElement;
    c.removeEventListener('pointermove', this.move);
    c.removeEventListener('pointerdown', this.down);
    c.removeEventListener('pointerup', this.up);
    c.removeEventListener('pointercancel', this.cancel);
    removeEventListener('deviceorientation', this.gyro);
    this.env.dispose();
    c.removeEventListener('pointerleave', this.leave);
    this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); o.shadow?.dispose(); });
    this.renderer.dispose(); c.remove();
  }
}
