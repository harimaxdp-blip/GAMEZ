import { useEffect, useRef, useState } from 'react';

export default function Dino() {
  const [n, setN] = useState(2), [run, setRun] = useState(0), [result, setResult] = useState('');
  const canvas = useRef(null);
  useEffect(() => {
    const c = canvas.current, g = c.getContext('2d');
    c.width = 600; c.height = 200 * n;
    const P = Array.from({ length: n }, () => ({ y: 0, v: 0, duck: 0, dead: !run, score: 0 }));
    const obs = []; let dist = 0, gap = 300, last = performance.now(), raf;
    const jump = (i) => { const p = P[i]; if (p && !p.dead && p.y === 0) p.v = 620; };
    const duck = (i) => { if (P[i]) { P[i].duck = 0.6; P[i].v = -600; } };
    const who = (e) => (n === 2 && e.clientY > c.getBoundingClientRect().top + c.clientHeight / 2 ? 1 : 0);
    let startY = null;
    const down = (e) => { startY = e.clientY; jump(who(e)); };
    const move = (e) => { if (startY !== null && e.clientY - startY > 30) { duck(who(e)); startY = null; } };
    const key = (e) => {
      const one = n === 1;
      if (['w', 'W'].includes(e.key)) jump(0);
      if (['s', 'S'].includes(e.key)) duck(0);
      if (['ArrowUp', ' '].includes(e.key)) { e.preventDefault(); jump(one ? 0 : 1); }
      if (e.key === 'ArrowDown') { e.preventDefault(); duck(one ? 0 : 1); }
    };
    c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); addEventListener('keydown', key);
    const loop = (now) => {
      const dt = Math.min(0.04, (now - last) / 1000); last = now;
      const alive = P.some((p) => !p.dead), speed = Math.min(650, 300 + dist / 40);
      if (alive) {
        dist += speed * dt; gap -= speed * dt;
        if (gap < 0) { obs.push({ x: 620, bird: dist > 2500 && Math.random() < 0.3, h: 30 + Math.random() * 22 }); gap = 260 + Math.random() * 260; }
        obs.forEach((o) => { o.x -= speed * dt; });
        while (obs[0]?.x < -50) obs.shift();
      }
      const night = Math.floor(dist / 7000) % 2;
      g.fillStyle = night ? '#111' : '#f7f7f7'; g.fillRect(0, 0, 600, c.height);
      const ink = night ? '#eee' : '#535353';
      P.forEach((p, i) => {
        const base = 200 * i + 170;
        const low = p.duck > 0 && p.y === 0, h = low ? 24 : 44;
        if (!p.dead) {
          p.v -= 1900 * dt; p.y = Math.max(0, p.y + p.v * dt); if (!p.y) p.v = 0; p.duck -= dt; p.score = Math.floor(dist / 10);
          for (const o of obs) {
            const bottom = o.bird ? 30 : 0, top = o.bird ? 52 : o.h;
            if (o.x < 82 && o.x + 18 > 50 && p.y < top && p.y + h > bottom) p.dead = true;
          }
          if (P.every((q) => q.dead)) setResult(n === 2 ? (P[0].score === P[1].score ? 'Draw!' : `Player ${P[0].score > P[1].score ? 1 : 2} wins!`) : `Score ${P[0].score}`);
        }
        const y = base - p.y, leg = !p.dead && !p.y && Math.floor(now / 100) % 2;
        g.fillStyle = ink;
        g.fillRect(0, base, 600, 2);
        g.fillRect(50, y - h + 8, low ? 40 : 24, h - 18);
        g.fillRect(low ? 82 : 62, y - h, 24, 18);
        g.fillRect(40, y - h + 14, 12, 8);
        g.fillRect(54, y - 12, 6, leg ? 6 : 12); g.fillRect(66, y - 12, 6, leg ? 12 : 6);
        g.fillStyle = night ? '#111' : '#f7f7f7'; g.fillRect((low ? 82 : 62) + 14, y - h + 4, 4, 4);
        g.fillStyle = ink;
        obs.forEach((o) => {
          if (o.bird) { g.fillRect(o.x, base - 46, 34, 10); g.fillRect(o.x + 12, base - (Math.floor(now / 150) % 2 ? 62 : 40), 10, 18); }
          else { g.fillRect(o.x + 5, base - o.h, 8, o.h); g.fillRect(o.x - 3, base - o.h + 10, 8, 14); g.fillRect(o.x + 13, base - o.h + 6, 8, 14); }
        });
        g.font = 'bold 18px monospace';
        g.fillText(`P${i + 1}  ${String(p.score).padStart(5, '0')}${p.dead && run ? '  GAME OVER' : ''}`, 380, base - 140);
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); removeEventListener('keydown', key); };
  }, [n, run]);
  const start = (k) => { setN(k); setResult(''); setRun((r) => r + 1); document.activeElement.blur(); };
  return (
    <div style={{ width: '100%', height: '100%', minHeight: 'min(78dvh, 640px)', margin: 0, display: 'flex', flexDirection: 'column', gap: 8, userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}>
      <div><button type="button" onPointerDown={(e) => { e.preventDefault(); start(1); }}>1 player</button> <button type="button" onPointerDown={(e) => { e.preventDefault(); start(2); }}>2 players</button></div>
      <b>{result}</b>
      <canvas ref={canvas} className="dino" style={{ width: '100%', flex: 1, minHeight: 0, touchAction: 'none', userSelect: 'none', WebkitUserDrag: 'none' }} />
      <small>Tap = jump, swipe down = duck. P1: W/S, P2: arrows.</small>
    </div>
  );
}
