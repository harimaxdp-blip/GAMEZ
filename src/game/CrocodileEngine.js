import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { teethArc } from './teethArc.js';
import { loadCroc } from './loadCroc.js';

const OPEN = -0.96; // ~55 deg wide open for clear mobile & PC hit targets

function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

function radial(g, size, inner, outer) {
  const r = size / 2;
  const f = g.createRadialGradient(r, r, 0, r, r, r);
  f.addColorStop(0, inner);
  f.addColorStop(1, outer);
  g.fillStyle = f;
  g.fillRect(0, 0, size, size);
}

const mat = (color, opts = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.05, ...opts });

function add(parent, geo, material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function slab(w, len, depth, bevel = 0.12) {
  const s = new THREE.Shape();
  s.moveTo(-w, 0);
  s.lineTo(-w, len - w);
  s.absarc(0, len - w, w, Math.PI, 0, true);
  s.lineTo(w, 0);
  return new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 5,
    curveSegments: 36,
  }).rotateX(Math.PI / 2);
}

// Sharp pointed fang: lathe profile that bulges at the base and tapers
// to a genuine point (the old capsule teeth read as blunt/rounded).
// Centred on origin, tip at +height/2, base at -height/2.
function fangGeometry(radius, height) {
  const profile = [
    [0.02, 0], [0.8, 0.02], [1, 0.1], [0.93, 0.3], [0.74, 0.52],
    [0.5, 0.72], [0.27, 0.87], [0.1, 0.96], [0, 1],
  ];
  const pts = profile.map(
    ([r, y]) => new THREE.Vector2(Math.max(r * radius, 0.0001), y * height)
  );
  return new THREE.LatheGeometry(pts, 18).translate(0, -height / 2, 0);
}

function arc(n, r = 1.07, z0 = 0.72, zc = 1.56) {
  const side = zc - z0;
  const total = side * 2 + Math.PI * r;
  return Array.from({ length: n }, (_, i) => {
    const d = (i / Math.max(1, n - 1)) * total;
    if (d < side) return [-r, z0 + d];
    if (d > total - side) return [r, z0 + total - d];
    const a = Math.PI - (d - side) / r;
    return [Math.cos(a) * r, zc + Math.sin(a) * r];
  });
}

export class CrocodileEngine {
  constructor(el, { onPress, onPressStart, onHover, count = 16 }) {
    Object.assign(this, {
      el,
      onPress: onPress || (() => {}),
      onPressStart: onPressStart || (() => {}),
      onHover: onHover || (() => {}),
      angle: OPEN,
      jawOpen: 0,
      jawRest: 0,
      teeth: [],
      hover: -1,
      locked: false,
      shake: 0,
      biteAt: 0,
      waveScale: 0.001,
      dead: false,
      dist: 1,
      tip: null,
      openAngle: OPEN,
      suspenseAt: 0, // last tooth-press time -> horror tremble
      suspenseTooth: -1,
      yaw: 0.34, yawTarget: 0.34, drag: null, pending: -1,
      proxies: [],
      frameMs: 16,
      qualityDropped: false,
    });
    // Adaptive quality: phones / weak GPUs skip bloom + big shadows so
    // the press reaction never lags. Strong devices get the full look.
    const weak =
      (navigator.hardwareConcurrency || 8) <= 4 ||
      /Android|iPhone|iPad/i.test(navigator.userAgent) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4);
    this.quality = weak ? 'low' : 'high';

    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(devicePixelRatio || 1, this.quality === 'high' ? 2 : 1.5));
    r.shadowMap.enabled = this.quality === 'high';
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.18;
    r.setClearColor(0x000000, 0); // transparent: forest plate shows through
    el.appendChild(r.domElement);
    r.domElement.style.touchAction = 'none';

    this.scene = new THREE.Scene();
    this.scene.fog = null; // background is a painted plate, no fog wash


    const pm = new THREE.PMREMGenerator(r);
    const room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.04);
    pm.dispose();
    room.dispose();

    this.scene.background = null;
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.35;

    const scales = canvasTex(256, (g, s) => {
      g.fillStyle = '#181818';
      g.fillRect(0, 0, s, s);
      const step = 16;
      for (let y = 0; y <= s / step; y++) {
        for (let x = 0; x <= s / step; x++) {
          const cx = x * step + (y % 2) * (step / 2);
          const cy = y * step;
          const grad = g.createRadialGradient(cx, cy, 1, cx, cy, step * 0.58);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.65, '#7a7a7a');
          grad.addColorStop(1, '#000000');
          g.fillStyle = grad;
          g.beginPath();
          g.arc(cx, cy, step * 0.55, 0, Math.PI * 2);
          g.fill();
        }
      }
    });
    scales.wrapS = scales.wrapT = THREE.RepeatWrapping;
    scales.repeat.set(4, 4);

    this.scales = scales;
    this.textures = [scales, this.env];

    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.16, 0.22, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x35d6ff, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
    );
    this.ring.visible = false;

    this.shockwave = new THREE.Mesh(
      new THREE.RingGeometry(0.15, 0.28, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff3b5c, side: THREE.DoubleSide, transparent: true, opacity: 0 })
    );
    this.shockwave.visible = false;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.pointer = { x: 0, y: 0 };

    this.lights();
    this.stage();
    this.base.add(this.ring, this.shockwave);
    this.croc();
    this.sparkInit();
    this.setTeeth(count);

    loadCroc(this);

    this.ray = new THREE.Raycaster();
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.move = (e) => {
      const b = r.domElement.getBoundingClientRect();
      this.pointer.x = (e.clientX - b.left) / Math.max(1, b.width) - 0.5;
      this.pointer.y = (e.clientY - b.top) / Math.max(1, b.height) - 0.5;
      const d = this.drag;
      if (d && d.id === e.pointerId) {
        const dx = e.clientX - d.x;
        if (Math.abs(dx) > 9 || Math.abs(e.clientY - d.y) > 14) d.moved = true;
        if (d.moved) { this.pending = -1; this.setHover(-1); this.yawTarget = Math.max(-0.75, Math.min(1.25, d.yaw + dx * 0.006)); }
        return;
      }
      if (e.pointerType === 'mouse') this.setHover(this.pick(e));
    };
    // Instant feedback on pointerDOWN (tooth sinks, jaw fake-out starts,
    // sound via onPress preview is deferred): commit on pointerUP only if
    // it was a tap, so drag-to-rotate never presses a tooth by accident.
    this.down = (e) => {
      r.domElement.setPointerCapture?.(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, id: e.pointerId, yaw: this.yawTarget, moved: false, t: performance.now() };
      const i = this.pick(e);
      this.pending = i;
      this.setHover(i);
      if (i >= 0) {
        this.suspense(i);
        this.onPressStart(i);
      }
    };
    this.up = (e) => {
      const d = this.drag;
      if (!d || d.id !== e.pointerId) return;
      this.drag = null;
      if (!d.moved && this.pending >= 0 && performance.now() - d.t < 600) {
        const i = this.pick(e);
        if (i === this.pending) this.onPress(i);
      }
      this.pending = -1;
    };
    this.leave = (e) => { if (e.pointerType === 'mouse' && !this.drag) this.setHover(-1); };
    this.key = (e) => {
      if (this.locked || e.repeat || e.target?.closest?.('input,select,button,textarea')) return;
      const dir = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (dir) {
        e.preventDefault();
        const n = this.teeth.length;
        if (!n) return;
        let i = this.hover < 0 ? (dir > 0 ? -1 : n) : this.hover;
        for (let k = 0; k < n; k++) {
          i = (i + dir + n) % n;
          if (!this.teeth[i].userData.down) return this.setHover(i);
        }
      } else if ((e.key === 'Enter' || e.key === ' ') && this.hover >= 0) {
        e.preventDefault();
        this.suspense(this.hover);
        this.onPressStart(this.hover);
        this.onPress(this.hover);
      }
    };

    this.events = {
      pointermove: this.move,
      pointerdown: this.down,
      pointerup: this.up,
      pointerleave: this.leave,
    };
    Object.entries(this.events).forEach(([n, f]) => r.domElement.addEventListener(n, f));
    addEventListener('keydown', this.key);

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(el);
    this.resize();

    this.last = performance.now();
    this.tick = this.tick.bind(this);
    this.raf = requestAnimationFrame(this.tick);
  }

  lights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xcfe6d8, 0x1a2a16, 1.05));

    const key = new THREE.DirectionalLight(0xfff1d6, 2.4); // moonlight
    key.position.set(4, 10, 7);
    key.castShadow = this.quality === 'high';
    key.shadow.mapSize.set(this.quality === 'high' ? 2048 : 1024, this.quality === 'high' ? 2048 : 1024);
    key.shadow.bias = -0.0005;
    Object.assign(key.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 25 });

    const rim = new THREE.PointLight(0xffb45a, 18, 16);
    rim.position.set(-3.5, 3.2, -3.5);

    const fill = new THREE.PointLight(0x7fd4c0, 12, 16);
    fill.position.set(5.2, 2.5, 2.2);

    this.throatLight = new THREE.PointLight(0xff1e38, 0, 6);
    this.throatLight.position.set(0, 1.5, 0.2);

    s.add(key, rim, fill, this.throatLight);
  }

  stage() {
    const g = (this.base = new THREE.Group());
    g.rotation.y = 0.34;
    g.position.y = -0.32;
    this.scene.add(g);

    // Muddy bank the croc rests on
    const bank = add(
      g,
      slab(2.15, 4.7, 0.42, 0.16).translate(0, 0, -2.1),
      mat(0x4c5844, { roughness: 0.95 }),
      0, 0.08
    );
    bank.castShadow = false;

    // Fireflies (one Points cloud, animated in tick)
    const nFlies = this.quality === 'high' ? 90 : 40;
    const pos = new Float32Array(nFlies * 3);
    for (let i = 0; i < nFlies; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = 0.4 + Math.random() * 3.4;
      pos[i * 3 + 2] = (Math.random() - 0.7) * 14;
    }
    const flyGeo = new THREE.BufferGeometry();
    flyGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.flies = new THREE.Points(
      flyGeo,
      new THREE.PointsMaterial({
        color: 0xd8ff8a, size: 0.09, transparent: true, opacity: 0.85,
        blending: THREE.AdditiveBlending, depthWrite: false,
      })
    );
    this.scene.add(this.flies);


    const shade = canvasTex(256, (c, sz) => radial(c, sz, 'rgba(0,0,0,0.72)', 'rgba(0,0,0,0)'));
    this.textures.push(shade);
    const shadowPlane = add(
      g,
      new THREE.PlaneGeometry(4.4, 5.0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
      0, 0.28, 0.15
    );
    shadowPlane.castShadow = false;
  }

  croc() {
    const g = (this.proc = new THREE.Group());
    this.base.add(g);

    const green = new THREE.MeshPhysicalMaterial({
      color: 0x22702c,
      roughness: 0.3,
      metalness: 0.02,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
      bumpMap: this.scales,
      bumpScale: 0.045,
    });

    const gum = new THREE.MeshPhysicalMaterial({
      color: 0x8e1226,
      roughness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });

    const ivory = mat(0xe6d9b8, { roughness: 0.38 });
    const ball = new THREE.SphereGeometry(1, 28, 20);
    const cone = new THREE.ConeGeometry(0.16, 0.34, 7);

    // Lower jaw & tongue
    add(g, slab(1.46, 3.95, 0.46, 0.16), green, 0, 0.82, -1.12);
    add(g, slab(1.28, 3.55, 0.09, 0.04), gum, 0, 1.03, -0.92);
    add(g, ball, new THREE.MeshPhysicalMaterial({ color: 0xc2243f, roughness: 0.2, clearcoat: 0.9 }), 0, 1.05, 0.78, 0.58, 0.18, 1.15);
    add(g, ball, green, 0, 0.82, -1.35, 1.38, 0.7, 0.95);

    for (let i = 0; i < 5; i++) {
      add(g, cone, green, 0, 1.36 - i * 0.18, -1.78 - i * 0.22);
    }

    // Limbs + claws + hinges
    for (const x of [-1, 1]) {
      add(g, ball, green, x * 1.72, 0.44, 0.58, 0.48, 0.34, 0.7);
      for (let k = -1; k <= 1; k++) {
        add(g, ball, ivory, x * 1.72 + k * 0.24, 0.26, 1.24, 0.1, 0.1, 0.2);
      }
      add(g, new THREE.CylinderGeometry(0.34, 0.34, 0.38, 24), green, x * 1.56, 1.26, -1.0).rotation.z = Math.PI / 2;
    }

    // Upper hinged jaw
    const jaw = (this.jaw = new THREE.Group());
    jaw.position.set(0, 1.35, -1.0);
    jaw.rotation.x = OPEN;
    g.add(jaw);

    add(jaw, slab(1.44, 3.15, 0.38, 0.16), green, 0, 0.56);
    add(jaw, slab(1.25, 2.92, 0.07, 0.03), gum, 0, 0.04, 0.05);

    const upperFang = fangGeometry(0.105, 0.44);
    arc(14, 1.07, 0.7, 1.55).forEach(([x, z], i) => {
      const t = add(jaw, upperFang, ivory, x, -0.14, z);
      t.rotation.x = Math.PI; // tip pointing down
      t.rotation.z = x * 0.08; // slight outward splay
      t.scale.y = 0.86 + ((i * 37) % 5) * 0.09; // irregular croc lengths
    });

    // Nostrils & ridges
    for (const x of [-0.42, 0.42]) {
      add(jaw, ball, green, x, 0.72, 2.62, 0.23, 0.17, 0.23);
      add(jaw, ball, mat(0x09240d, { roughness: 0.7 }), x, 0.85, 2.68, 0.1, 0.06, 0.1);
    }
    for (let i = 0; i < 4; i++) add(jaw, cone, green, 0, 0.82, 0.35 + i * 0.42);

    // Sculpted snout dome
    const snout = new THREE.SphereGeometry(1, 96, 48, 0, Math.PI * 2, 0, Math.PI / 2);
    const v = snout.attributes.position;
    for (let i = 0; i < v.count; i++) {
      const x = v.getX(i), y = v.getY(i), z = v.getZ(i);
      const ridge = 1 + 0.2 * Math.exp(-((Math.abs(x) - 0.45) ** 2) * 28) * y + 0.04 * Math.sin(z * 16) * y;
      v.setXYZ(i, x, y * ridge, z);
    }
    snout.computeVertexNormals();
    add(jaw, snout, green, 0, 0.55, 1.55, 1.32, 0.36, 1.62);

    for (const x of [-1, 1]) {
      add(jaw, new THREE.CylinderGeometry(0.13, 0.13, 0.22, 8), mat(0xb4bac8, { metalness: 0.9, roughness: 0.25 }), x * 1.71, -0.1, 0).rotation.z = Math.PI / 2;
    }

    // Glowing eyes
    this.eyes = [-1, 1].map((x) => {
      const e = new THREE.Group();
      e.position.set(x * 0.98, 0.82, 0.45);
      jaw.add(e);
      add(e, ball, green, 0, 0, 0, 0.46, 0.46, 0.46);
      add(e, ball, mat(0xf2a81d, { emissive: 0x8a4d00, emissiveIntensity: 0.45 }), 0, 0.05, 0.3, 0.27, 0.27, 0.22);
      add(e, ball, mat(0x100000), 0, 0.05, 0.52, 0.06, 0.19, 0.04);
      add(e, ball, green, 0, 0.34, 0.24, 0.45, 0.14, 0.33).rotation.z = x * 0.3;
      return e;
    });
  }

  setTeeth(count, pressed = []) {
    this.setHover(-1);
    if (count !== this.teeth.length) this.buildTeeth(count);
    this.teeth.forEach((t, i) => {
      const down = (t.userData.down = pressed.includes(i));
      const m = t.userData.mat;
      m.color.set(down ? 0x6b6250 : 0xe9dcbc);
      m.roughness = down ? 0.92 : 0.36;
      m.emissive.set(0);
      t.position.y = t.userData.y - (down ? 0.21 : 0);
    });
  }

  buildTeeth(count) {
    this.teeth.forEach((t) => {
      this.base.remove(t);
      t.traverse((o) => {
        if (o.isMesh) {
          if (!o.userData.shared) o.geometry.dispose();
          o.material.dispose();
        }
      });
    });

    const custom = this.custom?.length === count ? this.custom : null;
    this.custom?.forEach((c) => { c.mesh.visible = false; });

    const { slots, radius, hit } = teethArc(count);
    this.teeth = slots.map((slot, i) => {
      const g = new THREE.Group();
      const c = custom?.[i];
      g.position.copy(c?.position || slot.position);
      g.quaternion.copy(c?.quaternion || slot.quaternion);

      // Sharp ivory fang (no emissive glow). A loaded GLB only supplies
      // tooth positions — its mesh stays hidden so teeth are never blunt.
      const visual = add(
        g,
        fangGeometry(radius * 1.1, 0.58),
        new THREE.MeshPhysicalMaterial({
          color: 0xe9dcbc, roughness: 0.42, clearcoat: 0.15, emissive: 0x000000,
        })
      );
      visual.scale.y = 0.9 + ((i * 29) % 5) * 0.07; // irregular lengths
      visual.rotation.z = -g.position.x * 0.09; // splay outward
      visual.rotation.x = Math.max(0, g.position.z - 1.5) * 0.07; // front teeth lean fwd

      const proxy = add(
        g,
        new THREE.CapsuleGeometry(hit, 0.42, 6, 10),
        new THREE.MeshBasicMaterial({ visible: false }),
        0,
        0.08
      );
      proxy.castShadow = false;
      proxy.userData.i = i;

      g.userData = { proxy, mat: visual.material, y: g.position.y, down: false };
      this.base.add(g);
      return g;
    });
    this.proxies = this.teeth.map((t) => t.userData.proxy);
  }

  screen(i) {
    const t = this.teeth[i];
    if (!t) return { x: 0, y: 0 };
    if (!this._v) this._v = new THREE.Vector3();
    const v = t.localToWorld(this._v.set(0, 0.28, 0)).project(this.camera);
    return {
      x: ((v.x + 1) / 2) * this.el.clientWidth,
      y: ((1 - v.y) / 2) * this.el.clientHeight,
    };
  }

  pick(e) {
    if (this.locked || !this.teeth.length) return -1;
    const b = this.renderer.domElement.getBoundingClientRect();
    const x = e.clientX - b.left;
    const y = e.clientY - b.top;

    this.ray.setFromCamera(
      new THREE.Vector2((x / Math.max(1, b.width)) * 2 - 1, 1 - (y / Math.max(1, b.height)) * 2),
      this.camera
    );

    const hit = this.ray.intersectObjects(this.proxies, false)[0];
    if (hit) {
      const idx = hit.object.userData.i;
      return this.teeth[idx]?.userData.down ? -1 : idx;
    }

    let best = -1;
    let min = e.pointerType === 'mouse' ? 18 : 38;
    this.teeth.forEach((t, i) => {
      if (t.userData.down) return;
      const p = this.screen(i);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < min) {
        min = d;
        best = i;
      }
    });
    return best;
  }

  setHover(i) {
    if (i === this.hover) return;
    this.teeth[this.hover]?.userData.mat.emissive.set(0);
    this.hover = i;
    this.tip = null;
    this.renderer.domElement.style.cursor = i < 0 ? 'default' : 'pointer';
    this.ring.visible = i >= 0;
    if (i < 0) return this.onHover(null);
    // hover feedback is the ring + lift; teeth stay plain ivory, no glow
  }

  sparkInit() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(300), 3));
    this.sparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xffb347,
        size: 0.13,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.sparks.frustumCulled = false;
    this.vel = Array.from({ length: 100 }, () => new THREE.Vector3());
    this.scene.add(this.sparks);
  }

  // Horror tremble on EVERY press (safe or fault): tooth sinks, jaw
  // shivers, eyes flare, tiny camera shake. Bite adds the full slam.
  suspense(i) {
    this.suspenseAt = performance.now();
    this.suspenseTooth = i;
    const t = this.teeth[i];
    if (t) {
      t.position.y = t.userData.y - 0.21;
      t.userData.mat.color.set(0x8f8062); // pressed tooth darkens
    }
    if (!this.calm) this.shake = Math.max(this.shake, 0.1);
  }

  bite(i) {
    this.locked = true;
    this.setHover(-1);
    const t = this.teeth[i];
    if (!t) return;
    t.userData.mat.color.set(0x6e4a38); // bitten tooth darkens, no glow
    this.biteAt = performance.now();
    this.impact = t;
    this.clip?.reset().play();
  }

  burst(t) {
    if (!this._v) this._v = new THREE.Vector3();
    const p = t.getWorldPosition(this._v);
    const attr = this.sparks.geometry.attributes.position;
    this.vel.forEach((v, k) => {
      attr.setXYZ(k, p.x, p.y, p.z);
      v.set((Math.random() - 0.5) * 7, Math.random() * 6 + 1, (Math.random() - 0.5) * 7);
    });
    attr.needsUpdate = true;
    this.sparks.material.opacity = 1;

    this.shockwave.position.set(p.x, p.y - 0.04, p.z);
    this.shockwave.visible = true;
    this.shockwave.material.opacity = 0.95;
    this.waveScale = 0.4;

    this.shake = 0.42;
    this.throatLight.intensity = 14;
  }

  resize() {
    const w = this.el.clientWidth || 1;
    const h = this.el.clientHeight || 1;
    const aspect = w / h;
    this.renderer.setSize(w, h);
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.dist = aspect < 0.8 ? 2.05 : aspect < 1.15 ? 1.62 : 1.42; this.aspect = aspect;
  }

  tick(now) {
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;

    const since = now - this.biteAt;
    const biting = this.biteAt && since < 1300;
    const t = biting ? since : -1;

    if (t >= 0) {
      this.angle =
        t < 100
          ? OPEN - 0.16 * Math.sin(((t / 100) * Math.PI) / 2)
          : t < 190
          ? (OPEN - 0.16) * (1 - ((t - 100) / 90) ** 3)
          : t < 370
          ? -0.13 * Math.sin(((t - 190) / 180) * Math.PI)
          : 0;
      if (t >= 190 && this.impact) {
        this.burst(this.impact);
        this.impact = null;
      }
    } else {
      // Idle breathing + horror tremble for ~450ms after any press:
      // jaw shivers like it might snap, then settles. Safe teeth too.
      const sAge = now - this.suspenseAt;
      // Fake-out: jaw lunges toward a bite, trembles, stops short, reopens.
      const dip = sAge < 700 ? Math.sin(Math.min(1, sAge / 700) * Math.PI) * 0.42 : 0;
      const tremble = !this.calm && sAge < 700 ? Math.sin(now / 24) * 0.03 * (1 - sAge / 700) : 0;
      const target = OPEN + dip + Math.sin(now / 900) * 0.02 + tremble;
      this.angle += (target - this.angle) * Math.min(1, dt * (dip ? 22 : 6));
    }
    if (this.flies) {
      this.flies.rotation.y = now / 26000;
      this.flies.position.y = Math.sin(now / 1400) * 0.22;
      this.flies.material.opacity = 0.6 + Math.sin(now / 700) * 0.3;
    }
    // Adaptive: if frames stay slow, drop pixel ratio once (never mid-bite jank loop)
    this.frameMs = this.frameMs * 0.95 + dt * 1000 * 0.05;
    if (!this.qualityDropped && this.frameMs > 26 && now > 4000) {
      this.qualityDropped = true;
      this.renderer.setPixelRatio(1);
      this.resize();
    }

    this.mixer?.update(dt);
    if (!this.clip) this.jaw.rotation.x = this.jawRest + this.angle - this.jawOpen;
    this.eyes?.forEach((e) => { e.rotation.x = -this.angle; });

    this.yaw += (this.yawTarget - this.yaw) * Math.min(1, dt * 10);
    this.base.rotation.y = this.yaw + Math.sin(now / 1900) * 0.012;
    const bgx = 50 - (this.yaw - 0.34) * 16;
    if (Math.abs(bgx - (this._bgx ?? 50)) > 0.15) { this._bgx = bgx; this.el.style.backgroundPosition = `${bgx}% 50%`; }

    this.teeth.forEach((tooth, i) => {
      const u = tooth.userData;
      if (i === this.suspenseTooth && !u.down && now - this.suspenseAt > 700) {
        u.mat.color.set(0xe9dcbc);
        this.suspenseTooth = -1;
      }
      const y = u.y + (u.down ? -0.21 : i === this.hover ? 0.08 : 0);
      tooth.position.y += (y - tooth.position.y) * Math.min(1, dt * 14);
    });

    if (this.hover >= 0 && this.teeth[this.hover]) {
      const h = this.teeth[this.hover];
      this.ring.position.copy(h.position);
      this.ring.position.y -= 0.06;
      const pulse = 1 + Math.sin(now / 140) * 0.14;
      this.ring.scale.set(pulse, pulse, 1);

      const p = this.screen(this.hover);
      if (!this.tip || Math.hypot(p.x - this.tip.x, p.y - this.tip.y) > 1.5) {
        this.tip = p;
        this.onHover({ ...p, n: this.hover + 1, w: this.el.clientWidth, top: this.el.offsetTop });
      }
    }

    if (this.shockwave.visible) {
      this.waveScale += dt * 7.5;
      this.shockwave.scale.setScalar(this.waveScale);
      this.shockwave.material.opacity = Math.max(0, this.shockwave.material.opacity - dt * 2.2);
      if (this.shockwave.material.opacity <= 0) this.shockwave.visible = false;
    }

    const attr = this.sparks.geometry.attributes.position;
    this.vel.forEach((v, k) => {
      v.y -= 10 * dt;
      attr.setXYZ(k, attr.getX(k) + v.x * dt, attr.getY(k) + v.y * dt, attr.getZ(k) + v.z * dt);
    });
    attr.needsUpdate = true;
    this.sparks.material.opacity *= Math.exp(-3.2 * dt);

    this.throatLight.intensity *= Math.exp(-5 * dt);
    this.shake *= Math.exp(-5.5 * dt);

    const k = this.calm ? 0 : this.shake;
    const d = this.dist;
    const m = this.calm ? 0 : 1;

    this.camera.position.set(
      Math.sin(now / 19) * k * 0.65,
      4.9 * d + Math.cos(now / 23) * k * 0.65,
      9.4 * d
    );
    this.camera.lookAt(0, 1.35, 0);

    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.observer.disconnect();
    const c = this.renderer.domElement;
    this.dead = true;
    Object.entries(this.events).forEach(([n, f]) => c.removeEventListener(n, f));
    removeEventListener('keydown', this.key);
    this.textures.forEach((x) => x.dispose());
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
      o.shadow?.dispose();
    });
    this.renderer.dispose();
    c.remove();
  }
}