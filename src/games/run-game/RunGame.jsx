import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { audio } from '../../shared/audio.js';

const LANE = 1.7;

export default function RunGame({ onHome }) {
  const host = useRef(null), api = useRef(null);
  const [hud, setHud] = useState({ over: true, score: 0, coins: 0, note: '' });

  useEffect(() => {
    const el = host.current;
    const ren = new THREE.WebGLRenderer({ antialias: true });
    ren.setPixelRatio(Math.min(devicePixelRatio, 2));
    ren.shadowMap.enabled = true;
    el.appendChild(ren.domElement);
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, 0.1, 120);
    scene.background = new THREE.Color(0x2b2d6e);
    scene.fog = new THREE.Fog(0x2b2d6e, 25, 75);
    const sun = new THREE.DirectionalLight(0xffe2b0, 2);
    sun.position.set(5, 10, 4); sun.castShadow = true;
    scene.add(sun, new THREE.HemisphereLight(0xbfd8ff, 0x332244, 1.4));

    const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.SphereGeometry(0.5, 20, 14), ring = new THREE.TorusGeometry(0.28, 0.09, 8, 20);
    const mats = {};
    const mat = (c) => (mats[c] ||= new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
    const add = (parent, geo, c, x, y, z, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat(c));
      m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = m.receiveShadow = true;
      parent.add(m); return m;
    };

    add(scene, box, 0x3a3548, 0, -0.55, -45, 6, 1, 110);
    for (const x of [-2.55, -0.85, 0.85, 2.55]) add(scene, box, 0xb8c0d0, x, -0.02, -45, 0.08, 0.06, 110);
    // moving scenery: sleepers and city blocks
    const scenery = [];
    for (let i = 0; i < 40; i++) scenery.push(add(scene, box, 0x5b4636, 0, -0.04, -i * 2.2, 5.6, 0.04, 0.4));
    const city = [0xff6b6b, 0x4dabf7, 0xffd43b, 0x9775fa, 0x38d9a9];
    for (let i = 0; i < 32; i++) {
      const h = 3 + ((i * 7) % 6), side = i % 2 ? 1 : -1;
      const b = add(scene, box, city[i % 5], side * (6 + (i % 3)), h / 2 - 1, -Math.floor(i / 2) * 5.5, 2.5, h, 3.5);
      for (let w = 0; w < 3; w++) add(b, box, 0xfff3bf, -side * 0.51, -0.25 + w * 0.25, 0, 0.02, 0.08, 0.6);
      scenery.push(b);
    }

    function runner(shirt) {
      const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
      add(body, box, shirt, 0, 0.95, 0, 0.65, 0.7, 0.4);
      add(body, ball, 0xffc9a0, 0, 1.6, 0, 0.55, 0.55, 0.55);
      add(body, ball, shirt, 0, 1.78, 0.03, 0.6, 0.3, 0.6);
      const legs = [-0.18, 0.18].map((x) => {
        const leg = new THREE.Group(); leg.position.set(x, 0.62, 0); body.add(leg);
        add(leg, box, 0x22304a, 0, -0.28, 0, 0.24, 0.58, 0.26);
        return leg;
      });
      scene.add(g);
      return { g, body, legs };
    }
    const players = [runner(0xff4d6d), runner(0x22d3ee)];
    let items = [], state = { over: true }, raf, last = performance.now();

    const publish = (note = '') => setHud({ over: state.over, score: Math.floor(state.dist), coins: state.coins, note });
    const start = (count) => {
      audio.unlock();
      items.forEach((o) => scene.remove(o.m)); items = [];
      state = { over: false, dist: 0, coins: 0, bank: 0, spawn: 0, count };
      players.forEach((p, i) => Object.assign(p, { lane: count === 1 ? 0 : i ? 1 : -1, y: 0, vy: 0, slide: 0, alive: i < count, safe: 0 }));
      publish();
    };
    const act = (i, move) => {
      const p = players[i];
      if (state.over || !p.alive) return;
      if (move === 'left') p.lane = Math.max(-1, p.lane - 1);
      if (move === 'right') p.lane = Math.min(1, p.lane + 1);
      if (move === 'up' && p.y === 0) { p.vy = 9; p.slide = 0; audio.playHover(); }
      if (move === 'down') { p.slide = 0.7; p.vy = Math.min(p.vy, -8); }
    };
    api.current = { start };

    const spawn = () => {
      const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
      // at most two lanes blocked, the third carries coins
      for (let k = 0; k < (Math.random() < 0.5 ? 1 : 2); k++) {
        const type = ['train', 'barrier', 'beam'][Math.floor(Math.random() * 3)], m = new THREE.Group();
        if (type === 'train') { add(m, box, 0xe8590c, 0, 1.2, 0, 1.4, 2.4, 3); add(m, box, 0xd0ebff, 0, 1.7, 1.51, 1.1, 0.6, 0.02); }
        if (type === 'barrier') add(m, box, 0xfcc419, 0, 0.4, 0, 1.4, 0.8, 0.3);
        if (type === 'beam') { add(m, box, 0xf03e3e, 0, 1.75, 0, 1.5, 0.8, 0.3); for (const x of [-0.75, 0.75]) add(m, box, 0x868e96, x, 1.1, 0, 0.1, 2.2, 0.1); }
        m.position.set(lanes[k] * LANE, 0, -60); scene.add(m); items.push({ m, type, lane: lanes[k] });
      }
      for (let c = 0; c < 4; c++) {
        const m = add(scene, ring, 0xffd43b, lanes[2] * LANE, 0.9, -60 - c * 1.3);
        items.push({ m, type: 'coin', lane: lanes[2] });
      }
    };

    const step = (dt, now) => {
      const speed = Math.min(30, 13 + state.dist / 60), move = speed * dt;
      state.dist += move; state.spawn -= move;
      if (state.spawn <= 0) { spawn(); state.spawn = 13; }
      scenery.forEach((s) => { s.position.z += move; if (s.position.z > 8) s.position.z -= 88; });
      players.forEach((p) => {
        if (!p.alive) return;
        p.vy -= 26 * dt; p.y = Math.max(0, p.y + p.vy * dt); if (!p.y) p.vy = 0;
        p.slide -= dt; p.safe -= dt;
      });
      for (const o of items) {
        o.m.position.z += move;
        if (o.type === 'coin') o.m.rotation.y += dt * 5;
        const reach = o.type === 'train' ? 1.7 : 0.45;
        for (const p of players) {
          if (!p.alive || o.gone || Math.abs(o.m.position.z) > reach || Math.abs(p.g.position.x - o.lane * LANE) > 0.8) continue;
          if (o.type === 'coin') {
            if (p.y > 1.2) continue;
            o.gone = true; state.coins++; state.bank++; audio.playClick();
            const down = players.find((q, i) => i < state.count && !q.alive);
            if (down && state.bank >= 10) { Object.assign(down, { alive: true, safe: 2, y: 0, vy: 0 }); state.bank = 0; }
            publish(down && !down.alive ? `Friend revive: ${state.bank}/10 coins` : '');
          } else if (p.safe <= 0 && !(o.type === 'barrier' && p.y > 0.75) && !(o.type === 'beam' && p.slide > 0)) {
            p.alive = false; state.bank = 0; audio.playChomp(); navigator.vibrate?.(200);
            state.over = !players.some((q) => q.alive);
            publish(state.over ? 'Game over' : 'Friend down! Collect 10 coins to revive');
          }
        }
      }
      items = items.filter((o) => { const keep = !o.gone && o.m.position.z < 8; if (!keep) scene.remove(o.m); return keep; });
      if (Math.floor(state.dist) % 10 === 0) setHud((h) => ({ ...h, score: Math.floor(state.dist) }));
    };

    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!state.over) step(dt, now);
      players.forEach((p, i) => {
        p.g.visible = !!p.alive && !(p.safe > 0 && Math.floor(now / 100) % 2);
        const offset = players[0].lane === players[1].lane && state.count === 2 ? (i ? 0.35 : -0.35) : 0;
        p.g.position.x += ((p.lane || 0) * LANE + offset - p.g.position.x) * Math.min(1, dt * 14);
        p.g.position.y = p.y || 0;
        p.body.scale.y = p.slide > 0 ? 0.5 : 1;
        p.legs.forEach((leg, k) => { leg.rotation.x = Math.sin(now / 80 + k * Math.PI) * 0.8; });
      });
      ren.render(scene, cam);
      raf = requestAnimationFrame(loop);
    };

    const KEYS = { a: [0, 'left'], d: [0, 'right'], w: [0, 'up'], s: [0, 'down'], arrowleft: [1, 'left'], arrowright: [1, 'right'], arrowup: [1, 'up'], arrowdown: [1, 'down'] };
    const key = (e) => {
      const k = KEYS[e.key.toLowerCase()];
      if (!k) return;
      e.preventDefault();
      act(state.count === 1 ? 0 : k[0], k[1]);
    };
    // phone: left half is player 1, right half is player 2
    const touches = new Map();
    const down = (e) => touches.set(e.pointerId, { x: e.clientX, y: e.clientY, p: state.count === 2 && e.clientX > innerWidth / 2 ? 1 : 0 });
    const move = (e) => {
      const t = touches.get(e.pointerId);
      if (!t) return;
      const dx = e.clientX - t.x, dy = e.clientY - t.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
      act(t.p, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
      touches.delete(e.pointerId);
    };
    const end = (e) => touches.delete(e.pointerId);
    addEventListener('keydown', key);
    const events = { pointerdown: down, pointermove: move, pointerup: end, pointercancel: end };
    Object.entries(events).forEach(([n, f]) => el.addEventListener(n, f));
    const obs = new ResizeObserver(() => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      ren.setSize(w, h); cam.aspect = w / h;
      const far = Math.max(1, 0.8 / cam.aspect);
      cam.position.set(0, 4.2 * far, 6.5 * far); cam.lookAt(0, 0.8, -6); cam.updateProjectionMatrix();
    });
    obs.observe(el);
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf); obs.disconnect(); removeEventListener('keydown', key);
      Object.entries(events).forEach(([n, f]) => el.removeEventListener(n, f));
      box.dispose(); ball.dispose(); ring.dispose(); Object.values(mats).forEach((m) => m.dispose());
      ren.dispose(); ren.domElement.remove();
    };
  }, []);

  return (
    <div className="run">
      <div ref={host} className="run-view" />
      <div className="run-top"><button onClick={onHome}>🏠</button><b>{hud.score} m</b><b>🪙 {hud.coins}</b></div>
      {hud.note && !hud.over && <div className="run-note">{hud.note}</div>}
      {hud.over && (
        <div className="panel run-menu">
          <h2>{hud.note || 'Metro Dash'}</h2>
          {hud.score > 0 && <p>{hud.score} m, {hud.coins} coins</p>}
          <button onClick={(e) => { e.currentTarget.blur(); api.current.start(2); }}>Co-op (2 players)</button>
          <button onClick={(e) => { e.currentTarget.blur(); api.current.start(1); }}>Solo</button>
          <small>Laptop: P1 W A S D, P2 arrows. Phone: P1 swipes left half, P2 right half.</small>
        </div>
      )}
    </div>
  );
}
