import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../../shared/audio.js';
import { Ban, RefreshCw, Sparkles, Crown, Star, Megaphone, Trophy, Siren, TriangleAlert, Volume2, VolumeX, RotateCw, Play, Smile, Squirrel, Rabbit, Cat, Diamond } from 'lucide-react';
import './UnoGame.css';
// Instant tap: act on pointerdown; trailing click (detail>0) ignored,
// keyboard click (detail===0) still works. No double-fire.
const pd = (fn) => (e) => { if (e.type === 'click' && e.detail !== 0) return; fn(e); };

/* UNO Arena — original CSS cards (no Mattel art/logo). You + 3 bots, full 108-card deck. */
const COLORS = ['red', 'yellow', 'green', 'blue'];
const BOTS = [
  { name: 'Yuki', Icon: Squirrel, tag: 'Left' },
  { name: 'Alex', Icon: Rabbit, tag: 'Top' },
  { name: 'Bruno', Icon: Cat, tag: 'Right' },
];
let uid = 0;
function buildDeck() {
  const deck = [];
  for (const color of COLORS) {
    deck.push({ id: uid++, color, value: '0', kind: 'number' });
    for (let n = 1; n <= 9; n++) for (let k = 0; k < 2; k++) deck.push({ id: uid++, color, value: String(n), kind: 'number' });
    for (const v of ['skip', 'reverse', 'draw2']) for (let k = 0; k < 2; k++) deck.push({ id: uid++, color, value: v, kind: 'action' });
  }
  for (let k = 0; k < 4; k++) deck.push({ id: uid++, color: 'wild', value: 'wild', kind: 'wild' });
  for (let k = 0; k < 4; k++) deck.push({ id: uid++, color: 'wild', value: 'wild4', kind: 'wild' });
  return shuffle(deck);
}
function shuffle(a) { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }
const label = (c) => c.value === 'skip' ? 'Skip' : c.value === 'reverse' ? 'Reverse' : c.value === 'draw2' ? '+2' : c.value === 'wild' ? 'Wild' : c.value === 'wild4' ? '+4' : c.value;
// Card face glyph: lucide icon for action/wild cards, text otherwise.
const faceGlyph = (c, size) => c.value === 'skip' ? <Ban size={size} /> : c.value === 'reverse' ? <RefreshCw size={size} /> : c.value === 'wild' ? <Sparkles size={size} /> : label(c);
const cardName = (c) => `${c.color === 'wild' ? '' : c.color[0].toUpperCase() + c.color.slice(1) + ' '}${{ skip: 'Skip', reverse: 'Reverse', draw2: 'Draw 2', wild: 'Wild', wild4: 'Wild +4' }[c.value] || c.value}`;
const points = (c) => c.kind === 'wild' ? 50 : c.kind === 'action' ? 20 : Number(c.value);
const playable = (c, top, color) => c.color === 'wild' || c.color === color || c.value === top.value;
const sortHand = (h) => [...h].sort((a, b) => (COLORS.indexOf(a.color) - COLORS.indexOf(b.color)) || String(a.value).localeCompare(String(b.value)));

function newRound(scores) {
  let deck = buildDeck();
  const hands = [[], [], [], []];
  for (let r = 0; r < 7; r++) for (let p = 0; p < 4; p++) hands[p].push(deck.pop());
  hands[0] = sortHand(hands[0]);
  let starter = deck.pop();
  while (starter.kind !== 'number') { deck.unshift(starter); starter = deck.pop(); }
  return {
    hands, drawPile: deck, discard: [starter], color: starter.color, turn: 0, dir: 1,
    winner: null, scores, message: 'Your turn — match colour, number or symbol!',
    log: [`${cardName(starter)} flipped to start`], pendingWild: null, drawnId: null,
    unoCalled: [false, false, false, false], catchable: null, catchUntil: 0, riskUntil: 0,
    lastPlayedId: starter.id, round: (scores._round || 0) + 1,
  };
}
function drawCards(s, player, n) {
  let pile = [...s.drawPile]; let discard = [...s.discard]; const got = [];
  for (let i = 0; i < n; i++) {
    if (!pile.length) { if (discard.length <= 1) break; pile = shuffle(discard.slice(0, -1)); discard = discard.slice(-1); }
    got.push(pile.pop());
  }
  const hands = s.hands.map((h, i) => i === player ? (player === 0 ? sortHand([...h, ...got]) : [...h, ...got]) : h);
  const unoCalled = [...s.unoCalled]; if (hands[player].length > 1) unoCalled[player] = false;
  return { ...s, hands, drawPile: pile, discard, unoCalled, drawnCards: got };
}
const nextIdx = (s, from, steps = 1) => ((from + s.dir * steps) % 4 + 4) % 4;
const pname = (i, you) => i === 0 ? you : BOTS[i - 1].name;

function applyPlay(s, player, card, chosenColor, you) {
  const hands = s.hands.map((h, i) => i === player ? h.filter((c) => c.id !== card.id) : h);
  let ns = { ...s, hands, discard: [...s.discard, card], color: card.color === 'wild' ? chosenColor : card.color, pendingWild: null, drawnId: null, lastPlayedId: card.id, catchable: s.catchable === player ? null : s.catchable };
  const log = [`${player === 0 ? 'You' : BOTS[player - 1].name} played ${cardName(card)}${card.color === 'wild' ? ' → ' + chosenColor : ''}`, ...s.log].slice(0, 5);
  ns.log = log;
  // UNO call handling
  const unoCalled = [...s.unoCalled];
  if (hands[player].length === 1) {
    if (player !== 0 && !unoCalled[player]) {
      if (Math.random() < 0.75) { unoCalled[player] = true; ns.log = [`${BOTS[player - 1].name} called UNO!`, ...log].slice(0, 5); }
      else { ns.catchable = player; ns.catchUntil = Date.now() + 3500; }
    }
    if (player === 0 && !unoCalled[0]) ns.riskUntil = Date.now() + 3000;
    if (player === 0 && unoCalled[0]) ns.log = ['You called UNO!', ...log].slice(0, 5);
  } else if (hands[player].length > 1) unoCalled[player] = false;
  ns.unoCalled = unoCalled;
  // Win
  if (hands[player].length === 0) {
    const gained = hands.reduce((sum, h, i) => i === player ? sum : sum + h.reduce((a, c) => a + points(c), 0), 0);
    const scores = { ...s.scores }; scores[player] = (scores[player] || 0) + gained; scores._round = s.round;
    return { ...ns, winner: player, scores, gained, message: player === 0 ? `You win the round! +${gained} pts` : `${pname(player, you)} wins the round (+${gained} pts)` };
  }
  // Effects
  let steps = 1; let msg = '';
  if (card.value === 'reverse') { ns.dir = -s.dir; msg = 'Direction reversed!'; }
  if (card.value === 'skip') { steps = 2; msg = `${pname(nextIdx(s, player), you)} is skipped!`; }
  if (card.value === 'draw2' || card.value === 'wild4') {
    const victim = nextIdx(s, player); const n = card.value === 'draw2' ? 2 : 4;
    ns = drawCards(ns, victim, n); steps = 2;
    msg = `${pname(victim, you)} draws ${n} and loses the turn!`;
  }
  ns.turn = nextIdx(ns, player, steps);
  ns.message = msg || (ns.turn === 0 ? 'Your turn!' : `${pname(ns.turn, you)} is thinking…`);
  return ns;
}

export default function UnoGame({ user, onHome }) {
  const you = (user?.displayName || user?.name || user?.email?.split('@')[0] || 'YOU').slice(0, 12);
  const [s, setS] = useState(() => newRound({ 0: 0, 1: 0, 2: 0, 3: 0, _round: 0 }));
  const [muted, setMuted] = useState(false);
  const [shake, setShake] = useState(0);
  const sRef = useRef(s); sRef.current = s;
  const snd = (fn) => { try { audio.unlock?.(); if (!muted) audio[fn]?.(); } catch { /* noop */ } };
  const top = s.discard[s.discard.length - 1];
  const myTurn = s.turn === 0 && !s.winner && !s.pendingWild;
  const myPlayable = useMemo(() => new Set(s.hands[0].filter((c) => playable(c, top, s.color) && (s.drawnId == null || c.id === s.drawnId)).map((c) => c.id)), [s, top]);

  useEffect(() => { if (s.winner != null) snd(s.winner === 0 ? 'playWin' : 'playEliminated'); }, [s.winner]); // eslint-disable-line

  /* Bot turns */
  useEffect(() => {
    if (s.winner != null || s.turn === 0 || s.pendingWild) return;
    const t = setTimeout(() => {
      const cur = sRef.current; if (cur.winner != null || cur.turn === 0) return;
      const p = cur.turn; const hand = cur.hands[p]; const cTop = cur.discard[cur.discard.length - 1];
      let options = hand.filter((c) => playable(c, cTop, cur.color));
      if (!options.length) {
        let ns = drawCards(cur, p, 1); const drawn = ns.drawnCards?.[0];
        if (drawn && playable(drawn, cTop, cur.color)) { snd('playHover'); setS(applyPlay(ns, p, drawn, bestColor(ns.hands[p]), you)); }
        else { snd('playHover'); setS({ ...ns, turn: nextIdx(ns, p), message: `${BOTS[p - 1].name} drew a card`, log: [`${BOTS[p - 1].name} drew a card`, ...cur.log].slice(0, 5) }); }
        return;
      }
      const nextHand = cur.hands[nextIdx(cur, p)].length;
      options.sort((a, b) => botScore(b, nextHand) - botScore(a, nextHand));
      const card = options[0];
      snd(card.kind === 'wild' || card.value === 'draw2' ? 'playChomp' : 'playClick');
      setS(applyPlay(cur, p, card, bestColor(hand), you));
    }, 650 + Math.random() * 450);
    return () => clearTimeout(t);
  }, [s]); // eslint-disable-line

  /* Bot catches you if you forgot UNO */
  useEffect(() => {
    if (!s.riskUntil || s.hands[0].length !== 1 || s.unoCalled[0] || s.winner != null) return;
    const t = setTimeout(() => {
      const cur = sRef.current;
      if (cur.hands[0].length === 1 && !cur.unoCalled[0] && cur.winner == null && Math.random() < 0.75) {
        snd('playChomp');
        setS({ ...drawCards(cur, 0, 2), riskUntil: 0, message: 'Caught! You forgot UNO — draw 2!', log: ['Bots caught you — no UNO call! +2 cards', ...cur.log].slice(0, 5) });
      } else setS((c) => ({ ...c, riskUntil: 0 }));
    }, Math.max(0, s.riskUntil - Date.now()));
    return () => clearTimeout(t);
  }, [s.riskUntil, s.hands, s.unoCalled, s.winner]); // eslint-disable-line

  /* Catch window expiry */
  useEffect(() => {
    if (s.catchable == null) return;
    const t = setTimeout(() => setS((c) => c.catchable != null && Date.now() >= c.catchUntil ? { ...c, catchable: null, log: [`${BOTS[c.catchable - 1].name} got away with 1 card!`, ...c.log].slice(0, 5) } : c), Math.max(0, s.catchUntil - Date.now()));
    return () => clearTimeout(t);
  }, [s.catchable, s.catchUntil]);

  function playCard(card) {
    if (!myTurn) return;
    if (!myPlayable.has(card.id)) { setShake(card.id); snd('playHover'); setTimeout(() => setShake(0), 350); setS((c) => ({ ...c, message: `That doesn't match ${s.color} / ${label(top)} — draw or pick a glowing card` })); return; }
    if (card.color === 'wild') { snd('playClick'); setS((c) => ({ ...c, pendingWild: card })); return; }
    snd(card.value === 'draw2' ? 'playChomp' : 'playClick');
    setS((c) => applyPlay(c, 0, card, null, you));
  }
  function pickColor(color) { snd('playClick'); setS((c) => c.pendingWild ? applyPlay(c, 0, c.pendingWild, color, you) : c); }
  function draw() {
    if (!myTurn || s.drawnId != null) return;
    snd('playHover');
    setS((c) => {
      const ns = drawCards(c, 0, 1); const drawn = ns.drawnCards?.[0];
      if (drawn && playable(drawn, c.discard[c.discard.length - 1], c.color))
        return { ...ns, drawnId: drawn.id, message: `You drew ${cardName(drawn)} — play it or Pass` };
      return { ...ns, turn: nextIdx(ns, 0), message: `You drew ${drawn ? cardName(drawn) : 'nothing'} — no match, turn passes`, log: ['You drew a card', ...c.log].slice(0, 5) };
    });
  }
  function pass() { snd('playHover'); setS((c) => ({ ...c, drawnId: null, turn: nextIdx(c, 0), message: 'You passed', log: ['You passed', ...c.log].slice(0, 5) })); }
  function pressUno() {
    if (s.hands[0].length <= 2 && !s.winner) {
      snd('playWin');
      setS((c) => ({ ...c, unoCalled: c.unoCalled.map((v, i) => i === 0 ? true : v), riskUntil: 0, message: 'UNO! Nice call!', log: ['You called UNO!', ...c.log].slice(0, 5) }));
    } else { snd('playHover'); setS((c) => ({ ...c, message: 'Press UNO when you have 2 cards (before playing to 1)!' })); }
  }
  function catchBot() {
    if (s.catchable == null) return;
    const p = s.catchable; snd('playChomp');
    setS((c) => ({ ...drawCards(c, p, 2), catchable: null, message: `Caught ${BOTS[p - 1].name}! They draw 2!`, log: [`You caught ${BOTS[p - 1].name} — +2 cards!`, ...c.log].slice(0, 5) }));
  }
  const confetti = useMemo(() => Array.from({ length: 60 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.8, hue: [0, 45, 120, 210][i % 4], rot: Math.random() * 360 })), [s.winner]); // eslint-disable-line

  const opponent = (i, pos) => (
    <div className={`uno-opp uno-opp-${pos} ${s.turn === i && !s.winner ? 'active' : ''}`}>
      <div className="uno-avatar">{(() => { const BotIcon = BOTS[i - 1].Icon; return <BotIcon size={34} />; })()}<span className="uno-count">{s.hands[i].length}</span></div>
      <div className="uno-opp-name">{BOTS[i - 1].name}</div>
      <div className={`uno-opp-tag ${s.hands[i].length === 1 ? 'danger' : ''}`}>
        {s.hands[i].length === 1 ? (s.unoCalled[i] ? <><Megaphone size={13} /> UNO!</> : <><TriangleAlert size={13} /> 1 CARD!</>) : s.turn === i && !s.winner ? 'THINKING…' : `${s.scores[i] || 0} pts`}
      </div>
      <div className="uno-backs">{s.hands[i].slice(0, 7).map((c, k) => <span key={c.id} className="uno-back" style={{ '--k': k, '--n': Math.min(7, s.hands[i].length) }}><Diamond size={11} fill="currentColor" /></span>)}</div>
    </div>
  );

  return (
    <div className="uno-root" onPointerDown={() => { try { audio.unlock?.(); } catch { /* noop */ } }}>
      <header className="uno-top">
        <button className="uno-home" onClick={onHome}><RotateCw size={15} style={{ transform: 'scaleX(-1)' }} /> Home</button>
        <div className="uno-title"><Crown size={22} /> UNO <span>ARENA</span></div>
        <div className="uno-top-right">
          <span className="uno-pill">Round {s.round}</span>
          <span className="uno-pill gold"><Star size={14} fill="currentColor" /> {you}: {s.scores[0] || 0}</span>
          <button className="uno-icon" onClick={(e) => { e.stopPropagation(); setMuted(!muted); try { audio.setMuted?.(!muted); } catch { /* noop */ } }}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
          <button className="uno-icon" title="New round" aria-label="New round" onClick={() => setS(newRound({ ...s.scores, _round: s.round }))}><RotateCw size={18} /></button>
        </div>
      </header>

      <div className="uno-log">{s.log.map((l, i) => <div key={i} style={{ opacity: 1 - i * 0.18 }}>{l}</div>)}</div>

      <main className="uno-table">
        <div className="uno-oval" />
        {opponent(2, 'top')}{opponent(1, 'left')}{opponent(3, 'right')}
        <div className="uno-center">
          <div className={`uno-dir ${s.dir === 1 ? 'cw' : 'ccw'}`}>{s.dir === 1 ? <><RotateCw size={14} /> CLOCKWISE</> : <><RotateCw size={14} style={{ transform: 'scaleX(-1)' }} /> ANTI-CLOCKWISE</>}</div>
          <div className="uno-piles">
            <div className={`uno-color-orb c-${s.color}`}>{s.color.toUpperCase()}</div>
            <div className="uno-discard">
              {s.discard.slice(-3, -1).map((c, i) => <CardFace key={c.id} card={c} className={`under u${i}`} />)}
              <CardFace key={top.id} card={top} className="top-card uno-pop-in" />
            </div>
            <button className={`uno-drawpile ${myTurn && s.drawnId == null && myPlayable.size === 0 ? 'pulse' : ''}`} onPointerDown={pd(draw)} onClick={pd(draw)} disabled={!myTurn || s.drawnId != null} aria-label="Draw a card">
              <span className="uno-draw-face"><Diamond size={26} fill="currentColor" /><small>ARENA</small></span>
              <span className="uno-draw-label">DRAW · {s.drawPile.length}</span>
            </button>
          </div>
          <div className={`uno-message ${myTurn ? 'mine' : ''}`}>{s.winner != null ? s.message : myTurn ? `YOUR TURN — ${s.message}` : s.message}</div>
          {s.drawnId != null && myTurn && <button className="uno-pass" onPointerDown={pd(pass)} onClick={pd(pass)}>Pass turn</button>}
        </div>
        <button className={`uno-btn ${s.hands[0].length <= 2 && !s.unoCalled[0] && !s.winner ? 'pulse' : ''} ${s.unoCalled[0] ? 'called' : ''}`} onPointerDown={pd(pressUno)} onClick={pd(pressUno)}><Megaphone size={18} /> UNO!</button>
        {s.catchable != null && <button className="uno-catch" onPointerDown={pd(catchBot)} onClick={pd(catchBot)}><Siren size={17} /> CATCH {BOTS[s.catchable - 1].name}! (+2)</button>}
      </main>

      <footer className="uno-hand-wrap">
        <div className={`uno-you ${myTurn ? 'active' : ''}`}><Smile size={16} /> {you} · {s.hands[0].length} cards {s.hands[0].length === 1 && (s.unoCalled[0] ? <>· <Megaphone size={13} /> UNO!</> : <>· <TriangleAlert size={13} /> press UNO!</>)}</div>
        <div className="uno-hand" style={{ '--n': s.hands[0].length }}>
          {s.hands[0].map((c, i) => {
            const mid = (s.hands[0].length - 1) / 2;
            return (
              <button key={c.id} type="button" onPointerDown={pd(() => playCard(c))} onClick={pd(() => playCard(c))} aria-label={cardName(c)}
                className={`uno-card-btn ${myTurn && myPlayable.has(c.id) ? 'playable' : ''} ${shake === c.id ? 'shake' : ''} ${s.drawnId === c.id ? 'drawn' : ''}`}
                style={{ '--rot': `${(i - mid) * Math.min(4, 26 / Math.max(1, s.hands[0].length))}deg`, '--lift': `${Math.abs(i - mid) * 2}px`, zIndex: i }}>
                <CardFace card={c} />
                {myTurn && myPlayable.has(c.id) && <span className="uno-playable-tag">PLAY</span>}
              </button>
            );
          })}
        </div>
      </footer>

      {s.pendingWild && (
        <div className="uno-modal"><div className="uno-picker">
          <h3><Sparkles size={22} /> Pick a colour</h3>
          <div className="uno-picker-grid">{COLORS.map((c) => <button key={c} className={`pick c-${c}`} onPointerDown={pd(() => pickColor(c))} onClick={pd(() => pickColor(c))}>{c.toUpperCase()}</button>)}</div>
        </div></div>
      )}
      {s.winner != null && (
        <div className="uno-modal">
          {s.winner === 0 && <div className="uno-confetti">{confetti.map((c, i) => <i key={i} style={{ left: c.left + '%', animationDelay: c.delay + 's', background: `hsl(${c.hue} 90% 55%)`, transform: `rotate(${c.rot}deg)` }} />)}</div>}
          <div className="uno-picker win">
            <div className="uno-trophy">{s.winner === 0 ? <Trophy size={62} /> : (() => { const WinIcon = BOTS[s.winner - 1].Icon; return <WinIcon size={62} />; })()}</div>
            <h3>{s.winner === 0 ? 'You win!' : `${BOTS[s.winner - 1].name} wins`}</h3>
            <p>+{s.gained} pts this round</p>
            <div className="uno-scores">{[you, ...BOTS.map((b) => b.name)].map((n, i) => <div key={n} className={i === s.winner ? 'lead' : ''}><span>{i === 0 ? <Star size={15} fill="currentColor" /> : (() => { const ScoreIcon = BOTS[i - 1].Icon; return <ScoreIcon size={15} />; })()} {n}</span><b>{s.scores[i] || 0}</b></div>)}</div>
            <div className="uno-win-btns">
              <button className="uno-again" onClick={() => setS(newRound({ ...s.scores, _round: s.round }))}><Play size={16} fill="currentColor" /> Next round</button>
              <button className="uno-again ghost" onClick={onHome}>Home</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
function bestColor(hand) { const counts = {}; hand.forEach((c) => { if (c.color !== 'wild') counts[c.color] = (counts[c.color] || 0) + 1; }); return [...COLORS].sort((a, b) => (counts[b] || 0) - (counts[a] || 0))[0]; }
function botScore(c, nextHand) {
  if (c.value === 'wild4') return nextHand <= 2 ? 90 : 10;
  if (c.value === 'draw2') return nextHand <= 2 ? 85 : 55;
  if (c.value === 'skip' || c.value === 'reverse') return 50;
  if (c.value === 'wild') return 5;
  return 30 + Number(c.value);
}
function CardFace({ card, className = '' }) {
  return (
    <span className={`uno-card c-${card.color} ${className}`}>
      <span className="uno-corner tl">{faceGlyph(card, 15)}</span>
      <span className="uno-oval-face"><span className="uno-big">{faceGlyph(card, 40)}</span></span>
      <span className="uno-corner br">{faceGlyph(card, 15)}</span>
    </span>
  );
}
