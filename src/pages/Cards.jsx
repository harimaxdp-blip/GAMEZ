import { useEffect, useState } from 'react';
const HEX = { r: '#e03131', g: '#2f9e44', b: '#1c7ed6', y: '#f59f00', w: '#222' };
const shuffle = (a) => a.sort(() => Math.random() - 0.5);
const deck = () => shuffle([...'rgby'].flatMap((c) => ['0', ...[1, 2, 3, 4, 5, 6, 7, 8, 9, '⊘', '⇄', '+2'].flatMap((v) => [`${v}`, `${v}`])].map((v) => ({ c, v }))).concat([...Array(4)].flatMap(() => [{ c: 'w', v: '★' }, { c: 'w', v: '+4' }])));
const deal = (n, bot) => {
  const d = deck(), hands = Array.from({ length: n }, () => d.splice(0, 7)), i = d.findIndex((x) => x.c !== 'w' && x.v.length === 1 && x.v >= '0' && x.v <= '9');
  const [top] = d.splice(i, 1);
  return { d, hands, top, color: top.c, turn: 0, dir: 1, bot, pick: null, win: null, hide: !bot };
};
export default function Cards() {
  const [s, setS] = useState(null);
  const ok = (c) => c.c === 'w' || c.c === s.color || c.v === s.top.v;
  const after = (i, step) => (((i + step * s.dir) % s.hands.length) + s.hands.length) % s.hands.length;
  const take = (d, k) => { if (d.length < k) d.push(...deck()); return d.splice(0, k); };
  const play = (k, color) => {
    const hands = s.hands.map((h) => [...h]), d = [...s.d], card = hands[s.turn][k];
    if (card.c === 'w' && !color) return setS({ ...s, pick: k });
    hands[s.turn].splice(k, 1);
    let dir = s.dir, step = 1;
    if (card.v === '⇄') { dir = -dir; if (hands.length === 2) step = 2; }
    if (card.v === '⊘') step = 2;
    const n = hands.length, at = (x) => (((s.turn + x * dir) % n) + n) % n;
    if (card.v === '+2' || card.v === '+4') { hands[at(1)].push(...take(d, +card.v[1])); step = 2; }
    setS({ ...s, d, hands, dir, top: card, color: color || card.c, pick: null, turn: at(step), win: hands[s.turn].length ? null : s.turn, hide: !s.bot });
  };
  const draw = () => {
    const d = [...s.d], hands = s.hands.map((h) => [...h]);
    hands[s.turn].push(...take(d, 1));
    setS({ ...s, d, hands, turn: after(s.turn, 1), hide: !s.bot });
  };
  useEffect(() => {
    if (!s?.bot || s.turn === 0 || s.win !== null) return;
    const t = setTimeout(() => {
      const h = s.hands[s.turn], k = h.findIndex(ok);
      if (k < 0) draw(); else play(k, h[k].c === 'w' ? h.find((x) => x.c !== 'w')?.c || 'r' : undefined);
    }, 900);
    return () => clearTimeout(t);
  }, [s]);
  if (!s) return <><p>Players</p><div>{[2, 3, 4].map((n) => <button key={n} onClick={() => setS(deal(n))}>{n}</button>)} <button onClick={() => setS(deal(2, true))}>vs Computer</button></div></>;
  const name = (i) => (s.bot ? ['You', 'Computer'][i] : `Player ${i + 1}`);
  if (s.win !== null) return <><h2>{name(s.win)} wins!</h2><button onClick={() => setS(null)}>Play again</button></>;
  if (s.hide) return <><h2>Phone-a {name(s.turn)} kitta kudunga</h2><button onClick={() => setS({ ...s, hide: false })}>Show my cards</button></>;
  const mine = s.bot ? 0 : s.turn, my = s.turn === mine;
  return (
    <>
      <p>{s.hands.map((h, i) => `${name(i)}: ${h.length}${h.length === 1 ? ' UNO!' : ''}`).join('   ')}</p>
      <div className="uno big" style={{ background: HEX[s.color] }}>{s.top.v}</div>
      <b>{name(s.turn)} turn</b>
      {s.pick !== null ? <div>{[...'rgby'].map((c) => <button key={c} aria-label={c} className="uno" style={{ background: HEX[c] }} onClick={() => play(s.pick, c)} />)}</div> : (
        <div className="hand">{s.hands[mine].map((c, k) => <button key={k} className="uno" style={{ background: HEX[c.c] }} disabled={!my || !ok(c)} onClick={() => play(k)}>{c.v}</button>)}</div>
      )}
      <button disabled={!my} onClick={draw}>Draw card</button>
    </>
  );
}
