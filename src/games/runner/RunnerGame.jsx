// Metro Dash — endless 3-lane railway runner (canvas pseudo-3D, 60fps).
// Sunset city like the GAMEZ reference art: colourful buildings, neon
// signs, 3 railway tracks, red-hoodie runner. WASD/arrows + swipe/tap.
// Sounds come from src/game/audio.js (WebAudio synth, no files).
import { useEffect, useRef, useState } from 'react';
import { audio } from '../../shared/audio.js';
import { Home, Play, Pause, Volume2, VolumeX, Coins, Trophy, TrainFront, Keyboard, Smartphone, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, RotateCw, PartyPopper, Flame, Footprints } from 'lucide-react';
import './RunnerGame.css';

const HIGH_KEY = 'gamez-runner-high';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
// Deterministic hash so buildings/windows don't flicker between frames.
const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const BUILDING_COLORS = ['#e4572e', '#2a9d8f', '#e9c46a', '#4361ee', '#9b5de5', '#ef476f', '#118ab2', '#f4845f'];
const NEON = ['GAMEZ', 'RUN!', 'METRO', 'DASH', 'GO!'];

function makeBuildings() {
  const list = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      list.push({
        side,
        z: i * 8.5 + (side > 0 ? 4 : 0),
        seed: Math.floor(rand(1, 9999)),
        w: rand(120, 190),
        h: rand(210, 470),
        color: BUILDING_COLORS[Math.floor(rand(0, BUILDING_COLORS.length))],
        sign: Math.random() < 0.34 ? NEON[Math.floor(rand(0, NEON.length))] : null,
      });
    }
  }
  return list;
}

export default function RunnerGame({ user, onHome }) {
  const hostRef = useRef(null);
  const canvasRef = useRef(null);
  const apiRef = useRef(null);
  const [phase, setPhase] = useState('menu'); // menu | playing | paused | crashing | over
  const [hud, setHud] = useState(() => ({
    dist: 0,
    coins: 0,
    mult: 1,
    high: Number(localStorage.getItem(HIGH_KEY) || 0),
    newHigh: false,
  }));
  const [muted, setMuted] = useState(() => audio.isMuted());

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    const initialMuted = audio.isMuted();

    const G = {
      phase: 'menu',
      w: 960, h: 540, dpr: 1,
      dist: 0, coins: 0, mult: 1, speed: 0, scroll: 0,
      lane: 0, lanePos: 0, y: 0, vy: 0, slideT: 0, runT: 0,
      entities: [], particles: [], floaters: [],
      buildings: makeBuildings(),
      spawnIn: 30, shake: 0, crashT: 0, time: 0, hudT: 0,
      high: Number(localStorage.getItem(HIGH_KEY) || 0),
      newHigh: false,
    };

    const setPhaseBoth = (p) => { G.phase = p; setPhase(p); };
    const publish = () => setHud({
      dist: Math.floor(G.dist), coins: G.coins, mult: G.mult,
      high: Math.max(G.high, Math.floor(G.dist)), newHigh: G.newHigh,
    });

    // ---- projection: world z (metres ahead) -> screen -------------------
    const view = () => {
      const { w, h } = G;
      return {
        cx: w / 2,
        horizon: h * (w < h ? 0.34 : 0.38),
        ground: h * 0.9,
        spread: Math.min(w * 0.215, 265), // lane offset at z=0
      };
    };
    const proj = (lane, z) => {
      const v = view();
      const p = 7 / (7 + Math.max(z, -4.5)); // perspective scale, 1 at player
      return { x: v.cx + lane * v.spread * p, y: v.horizon + (v.ground - v.horizon) * p, p, v };
    };

    // ---- game flow -------------------------------------------------------
    const start = () => {
      audio.unlock();
      Object.assign(G, {
        dist: 0, coins: 0, mult: 1, speed: 14, lane: 0, lanePos: 0,
        y: 0, vy: 0, slideT: 0, entities: [], particles: [], floaters: [],
        spawnIn: 34, shake: 0, crashT: 0, newHigh: false,
      });
      setPhaseBoth('playing');
      publish();
    };
    const pause = () => { if (G.phase === 'playing') setPhaseBoth('paused'); };
    const resume = () => { audio.unlock(); if (G.phase === 'paused') setPhaseBoth('playing'); };

    const crash = () => {
      if (G.phase !== 'playing') return;
      setPhaseBoth('crashing');
      G.crashT = 0;
      G.shake = 14;
      audio.playChomp();
      navigator.vibrate?.(220);
      const d = Math.floor(G.dist);
      if (d > G.high) {
        G.high = d;
        G.newHigh = true;
        try { localStorage.setItem(HIGH_KEY, String(d)); } catch { /* private mode */ }
      }
      publish();
    };

    const act = (move) => {
      if (G.phase === 'menu' || G.phase === 'over') {
        if (move === 'up') start();
        return;
      }
      if (G.phase !== 'playing') return;
      if (move === 'left' && G.lane > -1) { G.lane -= 1; audio.playHover(); }
      if (move === 'right' && G.lane < 1) { G.lane += 1; audio.playHover(); }
      if (move === 'up' && G.y === 0) {
        G.vy = 8.6; G.slideT = 0; audio.playHover();
        burst(6, '#ffffff');
      }
      if (move === 'down') {
        G.slideT = 0.65;
        if (G.y > 0) G.vy = Math.min(G.vy, -11); // slam down fast
        audio.playHover();
      }
    };
    apiRef.current = { start, pause, resume, act };

    const burst = (n, color, big = false) => {
      const { x, y } = proj(G.lanePos, 0);
      for (let i = 0; i < n; i++) {
        G.particles.push({
          x: x + rand(-16, 16), y: y - rand(0, 8),
          vx: rand(-60, 60), vy: rand(-90, -10),
          life: rand(0.3, 0.7), t: 0, color, r: big ? rand(3, 6) : rand(2, 4),
        });
      }
    };

    // ---- spawning: never block all 3 lanes --------------------------------
    const spawnRow = () => {
      const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
      const blocked = Math.random() < 0.42 ? 2 : 1;
      let trainLen = 0;
      for (let k = 0; k < blocked; k++) {
        const roll = Math.random();
        const type = roll < 0.34 ? 'train' : roll < 0.67 ? 'barrier' : 'beam';
        const len = type === 'train' ? rand(10, 16) : 0;
        trainLen = Math.max(trainLen, len);
        G.entities.push({ type, lane: lanes[k], z: 88, len, seed: Math.floor(rand(1, 999)) });
        // coin arc over a barrier rewards jumping it
        if (type === 'barrier' && Math.random() < 0.5) {
          for (let c = -2; c <= 2; c++) {
            G.entities.push({ type: 'coin', lane: lanes[k], z: 88 + c * 1.9, h: 1.15 - Math.abs(c) * 0.22, spin: rand(0, 6) });
          }
        }
      }
      // coin line down a free lane
      if (Math.random() < 0.85) {
        const lane = lanes[blocked + Math.floor(rand(0, 3 - blocked))];
        const n = 4 + Math.floor(rand(0, 4));
        for (let c = 0; c < n; c++) {
          G.entities.push({ type: 'coin', lane, z: 86 + c * 2.1, h: 0.55, spin: rand(0, 6) });
        }
      }
      // gap grows with speed so rows stay reactable; clear of any train tail
      G.spawnIn = 15 + G.speed * 0.42 + trainLen + rand(0, 5);
    };

    // ---- update ------------------------------------------------------------
    const step = (dt) => {
      G.time += dt;
      const playing = G.phase === 'playing';
      const crashing = G.phase === 'crashing';
      if (G.phase === 'paused' || G.phase === 'over') return;

      if (playing) {
        G.speed = Math.min(36, 14 + G.dist / 55); // keeps getting faster
        G.mult = Math.min(5, 1 + Math.floor(G.dist / 300) * 0.5);
        G.dist += G.speed * dt;
        G.spawnIn -= G.speed * dt;
        if (G.spawnIn <= 0) spawnRow();
        G.hudT += dt;
        if (G.hudT > 0.1) { G.hudT = 0; publish(); }
      }
      const move = (playing ? G.speed : crashing ? Math.max(0, G.speed * (1 - G.crashT * 2)) : 7) * dt;
      G.scroll += move;
      G.runT += dt * (playing ? G.speed / 9 : 1.1);

      // player physics
      G.lanePos += (G.lane - G.lanePos) * Math.min(1, dt * 11);
      if (G.y > 0 || G.vy > 0) {
        G.vy -= 24 * dt;
        G.y = Math.max(0, G.y + G.vy * dt);
        if (G.y === 0) { G.vy = 0; if (playing) burst(5, '#cfd8ff'); }
      }
      G.slideT = Math.max(0, G.slideT - dt);
      G.shake *= Math.exp(-6 * dt);

      for (const b of G.buildings) {
        b.z -= move;
        if (b.z < -12) { b.z += 102; b.seed = Math.floor(rand(1, 9999)); }
      }

      if (crashing) {
        G.crashT += dt;
        if (G.crashT > 0.75) {
          setPhaseBoth('over');
          if (G.newHigh) audio.playWin();
          publish();
        }
      }

      // entities + collision
      for (const e of G.entities) {
        e.z -= move;
        if (e.type === 'coin') e.spin += dt * 6;
        if (!playing || e.gone) continue;
        const sameLane = Math.abs(G.lanePos - e.lane) < 0.48;
        if (!sameLane) continue;
        if (e.type === 'coin') {
          if (Math.abs(e.z) < 1.05 && Math.abs(G.y + 0.55 - e.h) < 0.85) {
            e.gone = true;
            G.coins += 1;
            audio.playClick();
            const s = proj(e.lane, 0);
            G.floaters.push({ x: s.x, y: s.y - 90, t: 0, text: '+1 coin' });
            burst(7, '#ffd43b');
            publish();
          }
        } else if (e.type === 'train') {
          if (e.z < 0.7 && e.z + e.len > -0.4) crash();
        } else if (Math.abs(e.z) < 0.75) {
          if (e.type === 'barrier' && G.y < 0.62) crash();      // jump it
          if (e.type === 'beam' && G.slideT <= 0 && G.y < 0.2) crash(); // slide under
          if (e.type === 'beam' && G.y >= 0.2) crash();          // jumping into it
        }
      }
      G.entities = G.entities.filter((e) => !e.gone && e.z + (e.len || 0) > -7);

      for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; }
      G.particles = G.particles.filter((p) => p.t < p.life);
      for (const f of G.floaters) { f.t += dt; f.y -= 46 * dt; }
      G.floaters = G.floaters.filter((f) => f.t < 0.85);

      // running dust
      if ((playing || G.phase === 'menu') && G.y === 0 && Math.random() < 0.5) {
        const s = proj(G.lanePos, 0);
        G.particles.push({
          x: s.x + rand(-12, 12), y: s.y - 2, vx: rand(-14, 14), vy: rand(-34, -8),
          life: rand(0.3, 0.6), t: 0, color: 'rgba(220,215,255,0.55)', r: rand(2.5, 5),
        });
      }
    };

    // ---- drawing -------------------------------------------------------------
    const rr = (x, y, w, h, r) => {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    };

    const drawSky = (v) => {
      const { w, h } = G;
      const sky = ctx.createLinearGradient(0, 0, 0, v.horizon * 1.25);
      sky.addColorStop(0, '#241b4d');
      sky.addColorStop(0.45, '#6d2b6e');
      sky.addColorStop(0.78, '#e85d75');
      sky.addColorStop(1, '#ffb35c');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, v.horizon + 2);

      // stars fading near the top
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 70; i++) {
        const sx = hash(i * 3 + 1) * w;
        const sy = hash(i * 7 + 2) * v.horizon * 0.55;
        ctx.globalAlpha = 0.25 + hash(i) * 0.6;
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;

      // sun glow on the horizon, end of the tracks
      const sun = ctx.createRadialGradient(v.cx, v.horizon, 4, v.cx, v.horizon, Math.min(w, h) * 0.42);
      sun.addColorStop(0, 'rgba(255,236,170,0.95)');
      sun.addColorStop(0.18, 'rgba(255,183,92,0.75)');
      sun.addColorStop(1, 'rgba(255,140,90,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, v.horizon + 2);
      ctx.fillStyle = '#ffe9b0';
      ctx.beginPath();
      ctx.arc(v.cx, v.horizon, Math.min(w, h) * 0.045, 0, Math.PI * 2);
      ctx.fill();

      // drifting clouds
      ctx.fillStyle = 'rgba(255,190,190,0.28)';
      for (let i = 0; i < 6; i++) {
        const cxp = ((hash(i * 11) * (w + 320) + G.time * (6 + i * 2)) % (w + 320)) - 160;
        const cyp = v.horizon * (0.16 + hash(i * 5) * 0.4);
        const s = 26 + hash(i * 9) * 46;
        ctx.beginPath();
        ctx.ellipse(cxp, cyp, s * 1.7, s * 0.42, 0, 0, Math.PI * 2);
        ctx.ellipse(cxp + s * 0.7, cyp - s * 0.22, s, s * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // far skyline silhouette
      ctx.fillStyle = '#3a2560';
      const base = v.horizon + 2;
      for (let x = -10, i = 0; x < w + 10; i++) {
        const bw = 34 + hash(i * 13) * 58;
        const bh = v.horizon * (0.24 + hash(i * 17) * 0.5);
        if (Math.abs(x + bw / 2 - v.cx) > v.spread * 0.55) ctx.fillRect(x, base - bh, bw, bh);
        ctx.fillStyle = 'rgba(255,214,140,0.85)';
        for (let wy = 0; wy < 5; wy++) {
          for (let wx = 0; wx < 3; wx++) {
            if (hash(i * 31 + wy * 7 + wx) > 0.55) {
              ctx.fillRect(x + 6 + wx * (bw / 3.4), base - bh + 8 + wy * (bh / 6), 3.5, 5);
            }
          }
        }
        ctx.fillStyle = '#3a2560';
        x += bw + 4;
      }
    };

    const drawGround = (v) => {
      const { w, h } = G;
      const gnd = ctx.createLinearGradient(0, v.horizon, 0, h);
      gnd.addColorStop(0, '#5b4a68');
      gnd.addColorStop(0.35, '#453a56');
      gnd.addColorStop(1, '#2b2438');
      ctx.fillStyle = gnd;
      ctx.fillRect(0, v.horizon, w, h - v.horizon);

      const halfAt = (z) => (v.spread * 1.62 + 34) * (7 / (7 + Math.max(z, -4.5)));
      // sidewalks
      ctx.fillStyle = '#6f6480';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(v.cx + side * halfAt(90), v.horizon);
        ctx.lineTo(v.cx + side * (halfAt(90) + 26 * 0.08), v.horizon);
        ctx.lineTo(v.cx + side * (halfAt(-4.5) + w * 0.16), h);
        ctx.lineTo(v.cx + side * halfAt(-4.5), h);
        ctx.closePath();
        ctx.fill();
      }
      // track bed
      const bed = ctx.createLinearGradient(0, v.horizon, 0, h);
      bed.addColorStop(0, '#4a3b4a');
      bed.addColorStop(1, '#332a33');
      ctx.fillStyle = bed;
      ctx.beginPath();
      ctx.moveTo(v.cx - halfAt(90), v.horizon);
      ctx.lineTo(v.cx + halfAt(90), v.horizon);
      ctx.lineTo(v.cx + halfAt(-4.5), h);
      ctx.lineTo(v.cx - halfAt(-4.5), h);
      ctx.closePath();
      ctx.fill();

      // sleepers rushing toward camera
      const spacing = 2.3;
      const off = G.scroll % spacing;
      for (let z = -off; z < 92; z += spacing) {
        const s = proj(0, z);
        const half = halfAt(z);
        ctx.fillStyle = z % (spacing * 2) < spacing ? '#6b4a2f' : '#5d3f28';
        ctx.fillRect(v.cx - half, s.y, half * 2, Math.max(1, 9 * s.p));
      }
      // rails: a shining pair per lane
      for (const lane of [-1, 0, 1]) {
        for (const offRail of [-0.34, 0.34]) {
          const top = proj(lane + offRail, 92);
          const bot = proj(lane + offRail, -4.5);
          ctx.strokeStyle = '#c8d2e8';
          ctx.lineWidth = Math.max(1, v.spread * 0.028);
          ctx.beginPath();
          ctx.moveTo(top.x, top.y);
          ctx.lineTo(bot.x, bot.y);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(255,190,120,0.5)';
          ctx.lineWidth = Math.max(1, v.spread * 0.012);
          ctx.beginPath();
          ctx.moveTo(top.x, top.y);
          ctx.lineTo(bot.x, bot.y);
          ctx.stroke();
        }
      }
    };

    const drawBuilding = (b) => {
      const s = proj(0, b.z);
      if (s.p < 0.055) return;
      const bw = b.w * s.p;
      const bh = b.h * s.p;
      const edge = s.v.cx + b.side * (s.v.spread * 1.78 * s.p + 16 * s.p);
      const x = b.side < 0 ? edge - bw : edge;
      if (x + bw < -40 || x > G.w + 40) return;
      const y = s.y - bh;
      // side face (darker) for a chunky 3D feel
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.fillRect(b.side < 0 ? x + bw : x - bw * 0.16, y + bh * 0.03, bw * 0.16, bh * 0.97);
      ctx.fillStyle = b.color;
      ctx.fillRect(x, y, bw, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; // sunset wash
      ctx.fillRect(x, y, bw, bh * 0.24);
      ctx.fillStyle = 'rgba(20,16,40,0.85)'; // roof
      ctx.fillRect(x - bw * 0.03, y - 7 * s.p, bw * 1.06, 8 * s.p);
      // AC box + antenna on some roofs
      if (hash(b.seed) > 0.4) {
        ctx.fillStyle = '#9aa3b5';
        ctx.fillRect(x + bw * 0.18, y - 22 * s.p, bw * 0.3, 15 * s.p);
      }
      if (hash(b.seed + 4) > 0.62) {
        ctx.strokeStyle = '#2b2440';
        ctx.lineWidth = Math.max(1, 2.4 * s.p);
        ctx.beginPath();
        ctx.moveTo(x + bw * 0.75, y);
        ctx.lineTo(x + bw * 0.75, y - 52 * s.p);
        ctx.stroke();
        ctx.fillStyle = Math.sin(G.time * 4 + b.seed) > 0 ? '#ff4d6d' : '#7a2438';
        ctx.beginPath();
        ctx.arc(x + bw * 0.75, y - 54 * s.p, Math.max(1.6, 4 * s.p), 0, Math.PI * 2);
        ctx.fill();
      }
      // lit windows
      const cols = Math.max(2, Math.floor(bw / (30 * s.p)));
      const rows = Math.max(3, Math.floor(bh / (42 * s.p)));
      const ww = bw / (cols + 0.6);
      const wh = bh / (rows + 0.8);
      for (let rI = 0; rI < rows; rI++) {
        for (let cI = 0; cI < cols; cI++) {
          const lit = hash(b.seed + rI * 17 + cI * 7) > 0.42;
          ctx.fillStyle = lit ? '#ffe3a1' : 'rgba(24,20,48,0.75)';
          ctx.fillRect(x + ww * (cI + 0.42), y + wh * (rI + 0.55), ww * 0.58, wh * 0.55);
        }
      }
      // neon sign facing the tracks
      if (b.sign && s.p > 0.16) {
        const sx = b.side < 0 ? x + bw - 4 : x + 4;
        ctx.save();
        ctx.translate(sx, y + bh * 0.3);
        ctx.rotate(b.side < 0 ? Math.PI / 2 : -Math.PI / 2);
        ctx.font = `900 ${Math.max(11, 30 * s.p)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.shadowColor = '#ff4dd8';
        ctx.shadowBlur = 14 * s.p;
        ctx.fillStyle = '#ffd7f4';
        ctx.fillText(b.sign, 0, 0);
        ctx.restore();
      }
    };

    const drawCoin = (e) => {
      const s = proj(e.lane, e.z);
      if (s.p < 0.05) return;
      const r = Math.max(2, 21 * s.p);
      const cy = s.y - e.h * 95 * s.p;
      const squash = Math.abs(Math.cos(e.spin)) * 0.85 + 0.15;
      ctx.save();
      ctx.translate(s.x, cy);
      ctx.scale(squash, 1);
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
      grad.addColorStop(0, '#fff3b0');
      grad.addColorStop(0.6, '#ffd43b');
      grad.addColorStop(1, '#f08c00');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#e67700';
      ctx.lineWidth = Math.max(1, r * 0.12);
      ctx.stroke();
      ctx.fillStyle = '#e67700';
      // 5-point star drawn as a path (no glyph/emoji in canvas)
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const ang = -Math.PI / 2 + (k * Math.PI) / 5;
        const rad = k % 2 === 0 ? r * 0.62 : r * 0.27;
        const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawObstacle = (e) => {
      const s = proj(e.lane, e.z);
      if (s.p < 0.045) return;
      const u = s.v.spread * s.p; // one lane unit on screen
      if (e.type === 'barrier') {
        const bw = u * 0.92;
        const bh = 62 * s.p;
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y + 3, bw * 0.55, 7 * s.p, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const leg of [-0.38, 0.38]) {
          ctx.fillStyle = '#495057';
          ctx.fillRect(s.x + leg * bw - 3 * s.p, s.y - bh, 6 * s.p, bh);
        }
        rr(s.x - bw / 2, s.y - bh, bw, bh * 0.62, 6 * s.p);
        ctx.fillStyle = '#f8f9fa';
        ctx.fill();
        ctx.save();
        rr(s.x - bw / 2, s.y - bh, bw, bh * 0.62, 6 * s.p);
        ctx.clip();
        ctx.fillStyle = '#e63946';
        for (let i = -1; i < 6; i++) {
          ctx.beginPath();
          const sx = s.x - bw / 2 + i * bw * 0.24;
          ctx.moveTo(sx, s.y - bh * 0.38);
          ctx.lineTo(sx + bw * 0.13, s.y - bh);
          ctx.lineTo(sx + bw * 0.25, s.y - bh);
          ctx.lineTo(sx + bw * 0.12, s.y - bh * 0.38);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.arc(s.x, s.y - bh - 6 * s.p, Math.max(1.5, 5 * s.p), 0, Math.PI * 2);
        ctx.fill();
      }
      if (e.type === 'beam') {
        const bw = u * 1.0;
        const top = s.y - 148 * s.p;
        const barH = 52 * s.p;
        for (const leg of [-0.52, 0.52]) {
          ctx.fillStyle = '#5c6773';
          ctx.fillRect(s.x + leg * bw - 4 * s.p, top, 8 * s.p, s.y - top);
        }
        rr(s.x - bw / 2, top, bw, barH, 7 * s.p);
        ctx.fillStyle = '#1d3557';
        ctx.fill();
        ctx.strokeStyle = '#35d6ff';
        ctx.lineWidth = Math.max(1, 3 * s.p);
        ctx.stroke();
        ctx.fillStyle = '#a5f3fc';
        ctx.font = `900 ${Math.max(8, 30 * s.p)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SLIDE', s.x, top + barH / 2);
      }
      if (e.type === 'train') {
        const back = proj(e.lane, e.z + e.len);
        const bw = u * 0.98;
        const bh = 205 * s.p;
        const x = s.x - bw / 2;
        const y = s.y - bh;
        // body stretching away down the track
        ctx.fillStyle = '#b23a1d';
        ctx.beginPath();
        ctx.moveTo(x, y + bh * 0.06);
        ctx.lineTo(back.x - bw * back.p / s.p / 2, back.y - 205 * back.p);
        ctx.lineTo(back.x + bw * back.p / s.p / 2, back.y - 205 * back.p);
        ctx.lineTo(x + bw, y + bh * 0.06);
        ctx.lineTo(x + bw, s.y);
        ctx.lineTo(back.x + bw * back.p / s.p / 2, back.y);
        ctx.lineTo(back.x - bw * back.p / s.p / 2, back.y);
        ctx.lineTo(x, s.y);
        ctx.closePath();
        ctx.fill();
        // front face
        const grad = ctx.createLinearGradient(x, y, x, s.y);
        grad.addColorStop(0, '#ff7b3f');
        grad.addColorStop(0.55, '#e8590c');
        grad.addColorStop(1, '#c2410c');
        rr(x, y, bw, bh, 14 * s.p);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.fillStyle = '#343a40';
        rr(x + bw * 0.06, y + bh * 0.03, bw * 0.88, bh * 0.1, 8 * s.p);
        ctx.fill();
        // windshield
        const win = ctx.createLinearGradient(x, y, x + bw, y + bh * 0.45);
        win.addColorStop(0, '#d8f4ff');
        win.addColorStop(1, '#5b8db8');
        rr(x + bw * 0.1, y + bh * 0.17, bw * 0.8, bh * 0.3, 10 * s.p);
        ctx.fillStyle = win;
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.moveTo(x + bw * 0.18, y + bh * 0.47);
        ctx.lineTo(x + bw * 0.45, y + bh * 0.17);
        ctx.lineTo(x + bw * 0.62, y + bh * 0.17);
        ctx.lineTo(x + bw * 0.35, y + bh * 0.47);
        ctx.closePath();
        ctx.fill();
        // stripe + grille + headlights
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(x, y + bh * 0.56, bw, bh * 0.07);
        ctx.fillStyle = '#495057';
        rr(x + bw * 0.3, y + bh * 0.72, bw * 0.4, bh * 0.16, 6 * s.p);
        ctx.fill();
        for (const side of [0.16, 0.84]) {
          const hx = x + bw * side;
          const hy = y + bh * 0.8;
          const glow = ctx.createRadialGradient(hx, hy, 1, hx, hy, 34 * s.p);
          glow.addColorStop(0, 'rgba(255,240,180,0.9)');
          glow.addColorStop(1, 'rgba(255,200,90,0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(hx, hy, 34 * s.p, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff8d6';
          ctx.beginPath();
          ctx.arc(hx, hy, Math.max(1.5, 9 * s.p), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = `900 ${Math.max(7, 22 * s.p)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('GAMEZ EXPRESS', s.x, y + bh * 0.53);
      }
    };

    const drawRunner = () => {
      const s = proj(G.lanePos, 0);
      const size = clamp(Math.min(G.h * 0.21, G.w * 0.3), 74, 178);
      const jumpPx = G.y * size * 0.62;
      const sliding = G.slideT > 0 && G.y === 0;
      const lean = clamp((G.lane - G.lanePos) * 0.55, -0.4, 0.4);
      const crashed = G.phase === 'crashing' || G.phase === 'over';

      // shadow (shrinks as you jump)
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 4, size * 0.34 * (1 - G.y * 0.22), size * 0.075, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(s.x, s.y - jumpPx);
      ctx.rotate(crashed ? -1.25 : lean + (sliding ? -0.5 : 0));
      if (sliding) ctx.scale(1.12, 0.62);
      const u = size / 100; // character unit
      const run = Math.sin(G.runT * 7);
      const air = G.y > 0;

      const limb = (x, y, len, ang, wdt, color) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.fillStyle = color;
        rr(-wdt / 2, 0, wdt, len, wdt / 2);
        ctx.fill();
        ctx.restore();
        return { x: x + Math.sin(ang) * len, y: y + Math.cos(ang) * len };
      };

      // legs (jeans) + shoes
      const legSwing = air ? 0.55 : run * 0.85;
      for (const side of [-1, 1]) {
        const foot = limb(side * 11 * u, -42 * u, 40 * u, side * legSwing * (air ? 1 : 1) * (side > 0 ? 1 : -1) * -1, 15 * u, '#27407a');
        ctx.fillStyle = '#f8f9fa';
        rr(foot.x - 9 * u, foot.y - 7 * u, 20 * u, 10 * u, 4 * u);
        ctx.fill();
        ctx.fillStyle = '#e63946';
        ctx.fillRect(foot.x - 9 * u, foot.y + 1 * u, 20 * u, 3.4 * u);
      }
      // arms (hoodie sleeves) swinging opposite the legs
      for (const side of [-1, 1]) {
        const hand = limb(side * 24 * u, -78 * u, 34 * u, (air ? side * 0.9 : -side * run * 0.8), 13 * u, '#d62839');
        ctx.fillStyle = '#f2b183';
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, 7 * u, 0, Math.PI * 2);
        ctx.fill();
      }
      // hoodie body
      const bodyGrad = ctx.createLinearGradient(0, -92 * u, 0, -38 * u);
      bodyGrad.addColorStop(0, '#ef3340');
      bodyGrad.addColorStop(1, '#c81e2b');
      rr(-26 * u, -92 * u, 52 * u, 56 * u, 16 * u);
      ctx.fillStyle = bodyGrad;
      ctx.fill();
      ctx.fillStyle = '#a41320'; // hood lump behind neck
      ctx.beginPath();
      ctx.ellipse(0, -90 * u, 17 * u, 10 * u, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = `900 ${17 * u}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('G', 0, -58 * u);
      // head + backwards red cap
      ctx.fillStyle = '#f2b183';
      ctx.beginPath();
      ctx.arc(0, -106 * u, 19 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5b3a29'; // hair at the back
      ctx.beginPath();
      ctx.arc(0, -100 * u, 17 * u, 0.25, Math.PI - 0.25);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.beginPath();
      ctx.arc(0, -110 * u, 20 * u, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      rr(-20 * u, -114 * u, 40 * u, 7 * u, 3.5 * u); // cap band
      ctx.fill();
      rr(-34 * u, -112 * u, 17 * u, 6 * u, 3 * u); // brim pointing back
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, -128 * u, 4.5 * u, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const draw = () => {
      const v = view();
      ctx.save();
      if (G.shake > 0.2) ctx.translate(rand(-G.shake, G.shake), rand(-G.shake, G.shake));
      drawSky(v);
      drawGround(v);
      // far-to-near so nearer things overlap correctly
      const sorted = [...G.buildings].sort((a, b) => b.z - a.z);
      for (const b of sorted) drawBuilding(b);
      const ents = [...G.entities].sort((a, b) => (b.z + (b.len || 0)) - (a.z + (a.len || 0)));
      for (const e of ents) {
        if (e.type === 'coin') drawCoin(e);
        else drawObstacle(e);
      }
      drawRunner();
      for (const p of G.particles) {
        ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.font = '900 19px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const f of G.floaters) {
        ctx.globalAlpha = clamp(1 - f.t / 0.85, 0, 1);
        ctx.fillStyle = '#ffd43b';
        ctx.strokeStyle = 'rgba(60,30,0,0.8)';
        ctx.lineWidth = 3;
        ctx.strokeText(f.text, f.x, f.y);
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      // speed lines when really flying
      if (G.phase === 'playing' && G.speed > 27) {
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i++) {
          const lx = hash(i * 23 + Math.floor(G.time * 9)) * G.w;
          const ly = hash(i * 29 + Math.floor(G.time * 9)) * G.h;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx, ly + 46);
          ctx.stroke();
        }
      }
    };

    // ---- main loop -------------------------------------------------------------
    let raf = 0;
    let last = performance.now();
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const resize = () => {
      const host = hostRef.current;
      const w = host?.clientWidth || innerWidth;
      const h = host?.clientHeight || innerHeight;
      G.dpr = Math.min(devicePixelRatio || 1, 1.75);
      G.w = w;
      G.h = h;
      canvas.width = Math.round(w * G.dpr);
      canvas.height = Math.round(h * G.dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
    };
    const obs = new ResizeObserver(resize);
    if (hostRef.current) obs.observe(hostRef.current);
    resize();

    // ---- input -------------------------------------------------------------------
    const KEYS = {
      a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
      w: 'up', arrowup: 'up', ' ': 'up', s: 'down', arrowdown: 'down',
    };
    const onKey = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'p' || k === 'escape') {
        if (G.phase === 'playing') pause();
        else if (G.phase === 'paused') resume();
        return;
      }
      const move = KEYS[k];
      if (!move) return;
      e.preventDefault();
      if (!e.repeat) act(move);
    };
    addEventListener('keydown', onKey);

    let touch = null;
    const onDown = (e) => {
      if (e.target.closest('button')) return;
      touch = { x: e.clientX, y: e.clientY, id: e.pointerId, done: false };
    };
    const onMove = (e) => {
      if (!touch || touch.id !== e.pointerId || touch.done) return;
      const dx = e.clientX - touch.x;
      const dy = e.clientY - touch.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
      touch.done = true;
      act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    };
    const onUp = (e) => {
      if (!touch || touch.id !== e.pointerId) return;
      const wasSwipe = touch.done;
      touch = null;
      if (wasSwipe || G.phase !== 'playing') return;
      // tap: left/right side changes lane, middle jumps
      const rel = e.clientX / Math.max(1, innerWidth);
      act(rel < 0.38 ? 'left' : rel > 0.62 ? 'right' : 'up');
    };
    const el = hostRef.current;
    el?.addEventListener('pointerdown', onDown);
    el?.addEventListener('pointermove', onMove);
    el?.addEventListener('pointerup', onUp);
    el?.addEventListener('pointercancel', onUp);

    const onVis = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      cancelAnimationFrame(raf);
      obs.disconnect();
      removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      el?.removeEventListener('pointerdown', onDown);
      el?.removeEventListener('pointermove', onMove);
      el?.removeEventListener('pointerup', onUp);
      el?.removeEventListener('pointercancel', onUp);
      audio.setMuted(initialMuted);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMute = (e) => {
    e.currentTarget.blur();
    const next = !muted;
    setMuted(next);
    audio.unlock();
    audio.setMuted(next);
  };
  const press = (fn) => (e) => { e.currentTarget.blur(); fn(); };
  const score = Math.floor(hud.dist * hud.mult) + hud.coins * 25;
  const speedLabel = hud.dist < 400 ? 'NORMAL' : hud.dist < 1100 ? 'FAST' : hud.dist < 2200 ? 'VERY FAST' : 'TURBO';

  return (
    <div className="runner-app" ref={hostRef}>
      <canvas ref={canvasRef} className="runner-canvas" />

      <div className="runner-hud">
        <div className="runner-left">
          <button type="button" aria-label="Home" onClick={press(() => onHome?.())}><Home size={19} /></button>
          {(phase === 'playing' || phase === 'paused') && (
            <button
              type="button"
              aria-label={phase === 'paused' ? 'Resume' : 'Pause'}
              onClick={press(() => (phase === 'paused' ? apiRef.current?.resume() : apiRef.current?.pause()))}
            >
              {phase === 'paused' ? <Play size={19} fill="currentColor" /> : <Pause size={19} fill="currentColor" />}
            </button>
          )}
          <button type="button" aria-label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute}>
            {muted ? <VolumeX size={19} /> : <Volume2 size={19} />}
          </button>
        </div>

        <div className="runner-dist">
          <strong>{hud.dist.toLocaleString()} m</strong>
          <span>x{hud.mult.toFixed(1)} MULTIPLIER</span>
        </div>

        <div className="runner-right">
          <div className="runner-coins"><Coins size={18} /> {hud.coins}</div>
          <div className="runner-high">HIGH SCORE<strong>{hud.high.toLocaleString()} m</strong></div>
        </div>
      </div>

      <div className="runner-meta">
        {user?.displayName && <span><Footprints size={15} /> {user.displayName}</span>}
        <span>CONTROLS: WASD / ARROWS · SWIPE</span>
        <span>SPEED: {speedLabel}{speedLabel === 'TURBO' && <> <Flame size={14} /></>}</span>
      </div>

      {phase === 'playing' && (
        <div className="runner-touch" aria-hidden="true">
          <button type="button" onPointerDown={(e) => { e.preventDefault(); apiRef.current?.act('left'); }}><ChevronLeft size={30} /></button>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); apiRef.current?.act('up'); }}><ChevronUp size={30} /></button>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); apiRef.current?.act('down'); }}><ChevronDown size={30} /></button>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); apiRef.current?.act('right'); }}><ChevronRight size={30} /></button>
        </div>
      )}

      {phase === 'menu' && (
        <div className="runner-panel">
          <h2><TrainFront size={28} /> Metro Dash</h2>
          <p>Dodge the trains, jump barriers, slide under signs and grab every coin!</p>
          {hud.high > 0 && <p className="runner-best"><Trophy size={17} /> Best: {hud.high.toLocaleString()} m</p>}
          <button type="button" className="runner-go" onClick={press(() => apiRef.current?.start())}><Play size={19} fill="currentColor" /> RUN!</button>
          <small><Keyboard size={15} /> WASD / Arrow keys &nbsp;·&nbsp; <Smartphone size={15} /> Swipe or tap sides &nbsp;·&nbsp; <ChevronUp size={15} /> jump &nbsp;<ChevronDown size={15} /> slide</small>
        </div>
      )}

      {phase === 'paused' && (
        <div className="runner-panel">
          <h2><Pause size={24} fill="currentColor" /> Paused</h2>
          <p>{hud.dist.toLocaleString()} m · <Coins size={16} /> {hud.coins}</p>
          <button type="button" className="runner-go" onClick={press(() => apiRef.current?.resume())}><Play size={17} fill="currentColor" /> Resume</button>
          <button type="button" onClick={press(() => apiRef.current?.start())}><RotateCw size={16} /> Restart</button>
          <button type="button" onClick={press(() => onHome?.())}><Home size={16} /> Home</button>
        </div>
      )}

      {phase === 'over' && (
        <div className="runner-panel">
          <h2>Crash!</h2>
          {hud.newHigh && <p className="runner-best"><PartyPopper size={17} /> NEW HIGH SCORE!</p>}
          <div className="runner-stats">
            <span>Distance<strong>{hud.dist.toLocaleString()} m</strong></span>
            <span>Coins<strong><Coins size={16} /> {hud.coins}</strong></span>
            <span>Score<strong>{score.toLocaleString()}</strong></span>
            <span>Best<strong>{hud.high.toLocaleString()} m</strong></span>
          </div>
          <button type="button" className="runner-go" onClick={press(() => apiRef.current?.start())}><RotateCw size={16} /> Run Again</button>
          <button type="button" onClick={press(() => onHome?.())}><Home size={16} /> Home</button>
        </div>
      )}
    </div>
  );
}
