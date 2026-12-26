import { useEffect, useState } from 'react';
import { Mountain, FileText, Scissors, Dog, Cat, Squirrel, Rabbit, Bird, Fish, Turtle, Bug, Rat, Circle, PartyPopper, ChevronLeft, ChevronUp, ChevronDown, ChevronRight } from 'lucide-react';
// Instant tap: act on pointerdown; trailing click (detail>0) ignored,
// keyboard click (detail===0) still works. No double-fire.
const pd = (fn) => (e) => { if (e.type === 'click' && e.detail !== 0) return; fn(e); };
const disc = (bg) => <span style={{ display: 'inline-block', width: '72%', aspectRatio: '1', borderRadius: '50%', background: bg, boxShadow: 'inset 0 -3px 6px rgba(0,0,0,.35)' }} />;
const R = (n) => Math.floor(Math.random() * n);
const shuffle = (a) => [...a].sort(() => Math.random() - 0.5);
const Grid = ({ cols, cells, on }) => <div className="grid" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, width: '100%', margin: 0, userSelect: 'none', WebkitUserSelect: 'none', touchAction: 'manipulation' }}>{cells.map((c, i) => <button key={i} type="button" style={{ ...(c.bg ? { background: c.bg } : null), display: 'grid', placeItems: 'center', touchAction: 'manipulation', userSelect: 'none', WebkitUserDrag: 'none' }} onPointerDown={pd(() => on(i))} onClick={pd(() => on(i))}>{c.t}</button>)}</div>;
const Split = ({ top, bottom }) => <div className="split"><div className="flip">{top}</div><div>{bottom}</div></div>;

function Tug() {
  const [x, set] = useState(0);
  const side = (d, c) => <button style={{ background: c }} disabled={Math.abs(x) >= 10} onPointerDown={() => set((v) => v + d)}>{x * d >= 10 ? 'WIN!' : 'TAP!'}</button>;
  return <><Split top={side(-1, '#1c7ed6')} bottom={side(1, '#e03131')} /><input type="range" min="-10" max="10" value={x} readOnly aria-label="Rope" /><button onClick={() => set(0)}>Again</button></>;
}
function Reaction() {
  const [s, set] = useState({ go: false, msg: 'Wait for green', round: 0 });
  useEffect(() => { const t = setTimeout(() => set((v) => ({ ...v, go: true })), 1500 + R(3000)); return () => clearTimeout(t); }, [s.round]);
  const tap = (p) => !s.done && set({ ...s, done: true, msg: `Player ${s.go ? p : 3 - p} wins!` });
  const side = (p) => <button style={{ background: s.go ? '#2f9e44' : '#c92a2a' }} onPointerDown={() => tap(p)}>{s.done ? s.msg : s.go ? 'NOW!' : 'Wait'}</button>;
  return <><Split top={side(1)} bottom={side(2)} /><button onClick={() => set({ go: false, round: s.round + 1 })}>Again</button></>;
}
const sum = () => { const a = 2 + R(11), b = 2 + R(11); return { q: `${a} × ${b}`, a: a * b, opts: shuffle([a * b, a * b + a, a * b - b]) }; };
function MathDuel() {
  const [q, setQ] = useState(sum), [sc, setSc] = useState([0, 0]);
  const side = (p) => <><h3>{q.q} = ? ({sc[p]})</h3><div>{q.opts.map((o) => <button key={o} type="button" style={{ touchAction: 'manipulation' }} onPointerDown={pd(() => { setSc(sc.map((v, i) => (i === p ? v + (o === q.a ? 1 : -1) : v))); if (o === q.a) setQ(sum()); })} onClick={pd(() => { setSc(sc.map((v, i) => (i === p ? v + (o === q.a ? 1 : -1) : v))); if (o === q.a) setQ(sum()); })}>{o}</button>)}</div></>;
  return <Split top={side(0)} bottom={side(1)} />;
}
function RPS() {
  const [r, set] = useState('Pick one');
  const H = [<Mountain size={34} />, <FileText size={34} />, <Scissors size={34} />];
  const N = ['Stone', 'Paper', 'Scissors'];
  return <><h2>{r}</h2><Grid cols={3} cells={H.map((t) => ({ t }))} on={(i) => { const c = R(3); set(`${N[i]} vs ${N[c]}: ${['Draw', 'You win!', 'Computer wins'][(i - c + 3) % 3]}`); }} /></>;
}
function Memory() {
  const ICONS = [Dog, Cat, Squirrel, Rabbit, Bird, Fish, Turtle, Bug];
  const make = () => ({ c: shuffle([...ICONS.keys(), ...ICONS.keys()]), open: [], done: [], moves: 0 });
  const [s, set] = useState(make);
  useEffect(() => {
    if (s.open.length < 2) return;
    const [a, b] = s.open, t = setTimeout(() => set({ ...s, open: [], done: s.c[a] === s.c[b] ? [...s.done, a, b] : s.done, moves: s.moves + 1 }), 500);
    return () => clearTimeout(t);
  }, [s]);
  return <><h3>Moves {s.moves}{s.done.length === 16 && <> <PartyPopper size={20} style={{ verticalAlign: '-3px' }} /></>}</h3><Grid cols={4} cells={s.c.map((t, i) => { const Icon = ICONS[t]; return { t: s.open.includes(i) || s.done.includes(i) ? <Icon size={30} /> : '?' }; })} on={(i) => s.open.length < 2 && !s.open.includes(i) && !s.done.includes(i) && set({ ...s, open: [...s.open, i] })} /><button onClick={() => set(make())}>New</button></>;
}
function Four() {
  const [b, set] = useState(Array(42).fill(0));
  const turn = (b.filter(Boolean).length % 2) + 1;
  const win = b.findIndex((v, i) => v && [[1, 0], [0, 1], [1, 1], [-1, 1]].some(([dx, dy]) => [1, 2, 3].every((k) => { const x = (i % 7) + dx * k, y = Math.floor(i / 7) + dy * k; return x >= 0 && x < 7 && y < 6 && b[y * 7 + x] === v; })));
  const drop = (i) => { if (win >= 0) return; for (let y = 5; y >= 0; y--) { const k = y * 7 + (i % 7); if (!b[k]) return set(b.map((v, j) => (j === k ? turn : v))); } };
  return <><h3>{win >= 0 ? `${b[win] === 1 ? 'Red' : 'Yellow'} wins!` : `${turn === 1 ? 'Red' : 'Yellow'} turn`}</h3><Grid cols={7} cells={b.map((v) => ({ t: v ? disc(v === 1 ? '#e03131' : '#ffd43b') : '' }))} on={drop} /><button onClick={() => set(Array(42).fill(0))}>New</button></>;
}
function Mole() {
  const [s, set] = useState({ at: -1, score: 0, time: 0 });
  useEffect(() => { if (!s.time) return; const t = setTimeout(() => set((v) => ({ ...v, time: v.time - 1, at: v.time > 1 ? R(9) : -1 })), 750); return () => clearTimeout(t); }, [s.time]);
  return <><h3>Score {s.score} | {s.time}</h3><Grid cols={3} cells={Array.from({ length: 9 }, (_, i) => ({ t: i === s.at ? <Rat size={34} /> : <Circle size={26} color="#868e96" fill="#343a40" /> }))} on={(i) => i === s.at && set({ ...s, score: s.score + 1, at: -1 })} /><button onClick={() => set({ at: R(9), score: 0, time: 30 })}>Start</button></>;
}
function Snake() {
  const start = () => ({ body: [44, 43], dir: 1, food: 48, dead: false });
  const [s, set] = useState(start);
  useEffect(() => {
    if (s.dead) return;
    const t = setTimeout(() => {
      const h = s.body[0], x = (h % 10) + (Math.abs(s.dir) === 1 ? s.dir : 0), y = Math.floor(h / 10) + (Math.abs(s.dir) === 10 ? s.dir / 10 : 0), n = y * 10 + x;
      if (x < 0 || x > 9 || y < 0 || y > 9 || s.body.slice(0, -1).includes(n)) return set({ ...s, dead: true });
      const eat = n === s.food, body = [n, ...(eat ? s.body : s.body.slice(0, -1))];
      let food = s.food; if (eat) do food = R(100); while (body.includes(food) && body.length < 100);
      set({ ...s, body, food });
    }, 260);
    return () => clearTimeout(t);
  }, [s]);
  const turn = (d) => set((v) => (v.body[0] + d === v.body[1] ? v : { ...v, dir: d }));
  useEffect(() => { const k = (e) => { const d = { ArrowUp: -10, ArrowDown: 10, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); turn(d); } }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return <><h3>Score {s.body.length - 2}{s.dead && ' | Game over'}</h3><div className="snake">{Array.from({ length: 100 }, (_, i) => <i key={i} style={{ background: s.body.includes(i) ? '#51cf66' : i === s.food ? '#ff6b6b' : '#0004' }} />)}</div><div>{[[<ChevronLeft size={22} />, -1], [<ChevronUp size={22} />, -10], [<ChevronDown size={22} />, 10], [<ChevronRight size={22} />, 1]].map(([t, d]) => <button key={d} type="button" style={{ touchAction: 'manipulation', display: 'inline-grid', placeItems: 'center' }} onPointerDown={pd(() => turn(d))} onClick={pd(() => turn(d))}>{t}</button>)} <button onClick={() => set(start())}>New</button></div></>;
}
const flip = (b, i) => b.map((v, j) => (Math.abs((i % 5) - (j % 5)) + Math.abs(Math.floor(i / 5) - Math.floor(j / 5)) <= 1 ? !v : v));
const puzzle = () => { let b = Array(25).fill(false); for (let k = 0; k < 8; k++) b = flip(b, R(25)); return b; };
function Lights() {
  const [b, set] = useState(puzzle);
  return <><h3>{b.some(Boolean) ? 'Ella light-um off pannunga' : <>Solved! <PartyPopper size={20} style={{ verticalAlign: '-3px' }} /></>}</h3><Grid cols={5} cells={b.map((v) => ({ bg: v ? '#ffd43b' : '#333' }))} on={(i) => set(flip(b, i))} /><button onClick={() => set(puzzle())}>New</button></>;
}
const near = (i, e) => (Math.abs(i - e) === 1 && Math.floor(i / 3) === Math.floor(e / 3)) || Math.abs(i - e) === 3;
const swap = (b, i) => { const e = b.indexOf(0); if (!near(i, e)) return b; const n = [...b]; [n[i], n[e]] = [n[e], n[i]]; return n; };
const mix = () => { let b = [1, 2, 3, 4, 5, 6, 7, 8, 0]; for (let k = 0; k < 100; k++) b = swap(b, R(9)); return b; };
function Slide() {
  const [b, set] = useState(mix);
  return <><h3>{b.join('') === '123456780' ? <>Solved! <PartyPopper size={20} style={{ verticalAlign: '-3px' }} /></> : '1-8 varisaiya vainga'}</h3><Grid cols={3} cells={b.map((v) => ({ t: v || '' }))} on={(i) => set(swap(b, i))} /><button onClick={() => set(mix())}>New</button></>;
}
// MINIS[i][1] is a lucide-react icon NAME (string), not emoji: the platform
// maps it to the lucide component of the same name and renders <Icon />.
export const MINIS = [
  ['tug', 'Dumbbell', 'Tap War', Tug], ['react', 'Zap', 'Reaction Duel', Reaction], ['math', 'Divide', 'Math Duel', MathDuel], ['rps', 'Scissors', 'Rock Paper Scissors', RPS], ['memory', 'Brain', 'Memory Match', Memory],
  ['four', 'CircleDot', 'Connect Four', Four], ['mole', 'Rat', 'Whack a Mole', Mole], ['snake', 'Worm', 'Snake', Snake], ['lights', 'Lightbulb', 'Lights Out', Lights], ['slide', 'Puzzle', 'Slide Puzzle', Slide],
];
