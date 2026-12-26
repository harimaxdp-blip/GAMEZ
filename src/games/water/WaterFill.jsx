import React, { useEffect, useRef, useState } from 'react';
import { audio } from '../../shared/audio.js';
import { Droplet, Droplets, GlassWater, Target, Star, Bot, Users, EyeOff, Volume2, VolumeX, ArrowLeft, Repeat, Trophy, Skull, Handshake, Check } from 'lucide-react';
import './WaterFill.css';
// Instant tap: act on pointerdown; trailing click (detail>0) ignored,
// keyboard click (detail===0) still works. No double-fire.
const pd = (fn) => (e) => { if (e.type === 'click' && e.detail !== 0) return; fn(e); };
const Stars = ({ n, total = 3 }) => <>{Array.from({ length: total }, (_, i) => <Star key={i} size={16} fill={i < n ? 'currentColor' : 'none'} style={{ verticalAlign: '-2px' }} />)}</>;

// WATER FILL ARENA — hold to pour, release closest to the brim (98–99.9%
// target zone) without overflowing at 100%. First to 3 rounds, best of 5.
// Flow speeds SLOW/MED/FAST; flow accelerates the longer you hold.
// Modes: vs Bot (pours beside you, sometimes overflows) or 2P same device
// (P1 hold SPACE/A + left button, P2 hold L + right button).

const ROUND_SECONDS = 15;
const TARGET = 3;
const RATES = [4.5, 10, 19]; // % per second: slow / med / fast
const FLOW_NAMES = ['SLOW', 'MED', 'FAST'];

function sfx(name) {
  try {
    audio.unlock?.();
    (audio[name] || audio.uiClick || audio.playClick)?.call(audio);
  } catch { /* audio is best-effort */ }
}

export default function WaterFill({ user, onHome }) {
  const myName = (user?.name || 'YOU').toString().slice(0, 14).toUpperCase();
  const [mode, setMode] = useState('bot');
  const [phase, setPhase] = useState('menu'); // menu | play | reveal | over
  const [round, setRound] = useState(1);
  const [roundKey, setRoundKey] = useState(0);
  const [score, setScore] = useState([0, 0]);
  const [levels, setLevels] = useState([66, 66]);
  const [holding, setHolding] = useState([false, false]);
  const [locked, setLocked] = useState([false, false]);
  const [overflow, setOverflow] = useState([false, false]);
  const [flow, setFlow] = useState([1, 1]);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [roundWinner, setRoundWinner] = useState(null); // 0 draw | 1 | 2
  const [muted, setMuted] = useState(() => { try { return !!audio.isMuted?.(); } catch { return false; } });

  const levelsRef = useRef([66, 66]);
  const holdingRef = useRef([false, false]);
  const lockedRef = useRef([false, false]);
  const overflowRef = useRef([false, false]);
  const flowRef = useRef([1, 1]);
  const holdSinceRef = useRef([0, 0]);
  const botStopRef = useRef(97);
  const startAtRef = useRef(0);
  const endedRef = useRef(false);
  const dangerWarnedRef = useRef([false, false]);
  const timers = useRef([]);
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); return t; };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const oppName = mode === 'bot' ? 'KAIZEN_BOT' : 'PLAYER 2';
  const p1Name = mode === 'bot' ? myName : 'PLAYER 1';

  function setHold(player, on) {
    if (on && (phase !== 'play' || lockedRef.current[player])) return;
    if (holdingRef.current[player] === on) return;
    holdingRef.current = holdingRef.current.map((v, i) => (i === player ? on : v));
    if (on) { holdSinceRef.current[player] = performance.now(); sfx('playHover'); }
    setHolding([...holdingRef.current]);
  }

  function lockPlayer(player, overflowed) {
    if (lockedRef.current[player]) return;
    lockedRef.current = lockedRef.current.map((v, i) => v || i === player);
    overflowRef.current = overflowRef.current.map((v, i) => v || (i === player && overflowed));
    holdingRef.current = holdingRef.current.map((v, i) => (i === player ? false : v));
    setLocked([...lockedRef.current]);
    setOverflow([...overflowRef.current]);
    setHolding([...holdingRef.current]);
    if (overflowed) sfx('playChomp'); else sfx('playClick');
    if (lockedRef.current[0] && lockedRef.current[1]) later(endRound, 650);
  }

  function endRound() {
    if (endedRef.current) return;
    endedRef.current = true;
    const [a, b] = levelsRef.current;
    const [oa, ob] = overflowRef.current;
    let winner = 0;
    if (oa && !ob) winner = 2;
    else if (ob && !oa) winner = 1;
    else if (!oa && !ob && Math.abs(a - b) > 0.05) winner = a > b ? 1 : 2;
    setRoundWinner(winner);
    setPhase('reveal');
    const nextScore = winner
      ? score.map((v, i) => v + (i === winner - 1 ? 1 : 0))
      : score;
    if (winner) setScore(nextScore);
    sfx(winner === 1 ? 'playWin' : winner === 2 ? 'playEliminated' : 'playClick');
    later(() => {
      if (nextScore[0] >= TARGET || nextScore[1] >= TARGET || round >= 5) {
        setPhase('over'); sfx('playWin');
      } else startRound(round + 1);
    }, 3200);
  }

  function startRound(r) {
    timers.current.forEach(clearTimeout); timers.current = [];
    const start = 60 + Math.random() * 13; // same start level for both = fair
    levelsRef.current = [start, start];
    holdingRef.current = [false, false];
    lockedRef.current = [false, false];
    overflowRef.current = [false, false];
    dangerWarnedRef.current = [false, false];
    endedRef.current = false;
    // Bot plan: usually stops in the low-to-high 90s, ~1 in 8 rounds overflows.
    botStopRef.current = Math.random() < 0.12
      ? 100.4
      : 92 + Math.pow(Math.random(), 0.6) * 7.6 + (Math.random() * 1.1 - 0.35);
    startAtRef.current = performance.now();
    setRound(r); setRoundKey((n) => n + 1);
    setLevels([start, start]); setHolding([false, false]);
    setLocked([false, false]); setOverflow([false, false]);
    setRoundWinner(null); setTimeLeft(ROUND_SECONDS);
    setPhase('play');
  }

  function startMatch(m) {
    setMode(m); setScore([0, 0]); sfx('playClick');
    startRound(1);
  }

  // Pour loop: smooth rAF fill, hold acceleration, bot pouring, round clock.
  useEffect(() => {
    if (phase !== 'play') return undefined;
    let raf; let last = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const elapsed = (now - startAtRef.current) / 1000;
      setTimeLeft(Math.max(0, ROUND_SECONDS - elapsed));

      // Bot pours in bursts as it nears its planned stop point.
      if (mode === 'bot' && !lockedRef.current[1]) {
        const lvl = levelsRef.current[1];
        const near = botStopRef.current - lvl < 9;
        const burstOn = Math.floor(now / 380) % 2 === 0;
        const wantHold = lvl < botStopRef.current && (!near || burstOn);
        if (wantHold !== holdingRef.current[1]) {
          holdingRef.current = [holdingRef.current[0], wantHold];
          if (wantHold) holdSinceRef.current[1] = now;
          setHolding([...holdingRef.current]);
        }
        if (lvl >= botStopRef.current && botStopRef.current <= 100) lockPlayer(1, false);
      }

      let changed = false;
      const next = [...levelsRef.current];
      for (let p = 0; p < 2; p += 1) {
        if (!holdingRef.current[p] || lockedRef.current[p]) continue;
        const heldFor = (now - holdSinceRef.current[p]) / 1000;
        const accel = 1 + Math.min(0.9, heldFor * 0.4); // flow speeds up while held
        next[p] += RATES[flowRef.current[p]] * accel * dt;
        changed = true;
        if (next[p] >= 96 && !dangerWarnedRef.current[p]) {
          dangerWarnedRef.current[p] = true;
          if (p === 0) sfx('playSuspense');
        }
        if (next[p] >= 100) {
          next[p] = 100;
          levelsRef.current = next;
          lockPlayer(p, true);
        }
      }
      if (changed) { levelsRef.current = next; setLevels([...next]); }

      if (elapsed >= ROUND_SECONDS) {
        if (!lockedRef.current[0]) lockPlayer(0, false);
        if (!lockedRef.current[1]) lockPlayer(1, false);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, roundKey, mode]);

  // Keyboard: SPACE/A = P1 hold, L = P2 hold (2P). Esc = home.
  const holdRef = useRef(setHold);
  holdRef.current = setHold;
  useEffect(() => {
    const down = (e) => {
      const k = e.key.toLowerCase();
      if (k === 'escape') { onHome?.(); return; }
      if (e.repeat) return;
      if (k === ' ' || k === 'a') { e.preventDefault(); holdRef.current(0, true); }
      if (k === 'l') holdRef.current(1, true);
    };
    const up = (e) => {
      const k = e.key.toLowerCase();
      if (k === ' ' || k === 'a') holdRef.current(0, false);
      if (k === 'l') holdRef.current(1, false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [onHome]);

  const toggleMute = () => {
    const next = !muted; setMuted(next);
    try { audio.setMuted?.(next); } catch { /* ignore */ }
    if (!next) sfx('playClick');
  };

  const chooseFlow = (player, f) => {
    flowRef.current = flowRef.current.map((v, i) => (i === player ? f : v));
    setFlow([...flowRef.current]);
    sfx('playHover');
  };

  const banner = phase === 'reveal'
    ? roundWinner === 0 ? 'TOO CLOSE — DRAW ROUND'
      : `${roundWinner === 1 ? p1Name : oppName} FILLS BEST!`
    : overflow[0] ? 'YOU OVERFLOWED!'
      : levels[0] >= 98 && !locked[0] ? 'TARGET ZONE — RELEASE!'
        : levels[0] >= 95 && !locked[0] ? 'CAREFUL — CLOSE TO RIM!'
          : 'FILL CLOSEST TO BRIM — DON’T OVERFLOW!';

  const bottle = (player) => {
    const lvl = levels[player];
    const danger = lvl >= 95 && !locked[player];
    const inTarget = lvl >= 98 && lvl < 100;
    return (
      <div className="water-side">
        <div className={`water-jug ${player === 0 ? 'water-jug-blue' : 'water-jug-red'} ${holding[player] ? 'water-jug-pouring' : ''}`} aria-hidden="true">
          <span className="water-jug-body" />
        </div>
        <div className={`water-stream ${holding[player] ? 'water-stream-on' : ''}`} aria-hidden="true" />
        <div className={`water-bottle ${danger ? 'water-bottle-danger' : ''} ${inTarget ? 'water-bottle-target' : ''} ${overflow[player] ? 'water-bottle-overflow' : ''}`}>
          <div className="water-neck" />
          <div className="water-targetband" aria-hidden="true" />
          <div className={`water-fill ${player === 0 ? 'water-fill-blue' : 'water-fill-red'}`} style={{ height: `${lvl}%` }}>
            <span className="water-wave" />
            {holding[player] && <><span className="water-bubble b1" /><span className="water-bubble b2" /><span className="water-bubble b3" /></>}
          </div>
          <div className="water-ticks" aria-hidden="true">
            <span style={{ bottom: '96%' }}>500ml</span><span style={{ bottom: '76%' }}>400ml</span>
            <span style={{ bottom: '46%' }}>300ml</span><span style={{ bottom: '16%' }}>100ml</span>
          </div>
          {overflow[player] && <div className="water-splash"><Droplets size={34} /><Droplets size={34} /></div>}
        </div>
        <div className={`water-pct ${player === 0 ? 'water-pct-blue' : 'water-pct-red'} ${inTarget ? 'water-pct-target' : ''}`}>
          {lvl.toFixed(1)}%
        </div>
        <div className="water-ml">{Math.round(lvl * 5)}ml / 500ml{overflow[player] ? ' · OVERFLOW!' : locked[player] ? ' · LOCKED' : holding[player] ? ' · POURING…' : ''}</div>
      </div>
    );
  };

  const controls = (player) => (
    <div className="water-controls">
      <div className="water-flow" role="group" aria-label="Flow rate">
        {FLOW_NAMES.map((name, f) => (
          <button key={name} type="button" disabled={phase !== 'play' || locked[player]}
            className={`water-flowbtn ${flow[player] === f ? 'water-flowbtn-on' : ''}`}
            onPointerDown={pd(() => chooseFlow(player, f))} onClick={pd(() => chooseFlow(player, f))}>{name}</button>
        ))}
      </div>
      <button type="button"
        className={`water-holdbtn ${player === 0 ? 'water-holdbtn-blue' : 'water-holdbtn-red'} ${holding[player] ? 'water-holdbtn-down' : ''}`}
        disabled={phase !== 'play' || locked[player]}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); setHold(player, true); }}
        onPointerUp={() => setHold(player, false)}
        onPointerCancel={() => setHold(player, false)}
        onContextMenu={(e) => e.preventDefault()}>
        <Droplet size={19} fill="currentColor" /> HOLD TO POUR
      </button>
      <button type="button" className="water-donebtn" disabled={phase !== 'play' || locked[player]}
        onPointerDown={pd(() => lockPlayer(player, false))} onClick={pd(() => lockPlayer(player, false))}><Check size={17} /> DONE — LOCK IN</button>
      <div className="water-keys">{player === 0 ? 'hold SPACE / A' : 'hold L'}</div>
    </div>
  );

  const finalWinner = score[0] === score[1] ? 0 : score[0] > score[1] ? 1 : 2;

  return (
    <div className="water-root">
      <div className="water-bg" aria-hidden="true" />
      <header className="water-top">
        <button type="button" className="water-iconbtn" onClick={() => { sfx('playClick'); onHome?.(); }} aria-label="Back to home"><ArrowLeft size={20} /></button>
        <div className="water-title"><Droplet size={24} fill="currentColor" /> WATER FILL ARENA</div>
        <button type="button" className="water-iconbtn" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
      </header>

      <div className="water-banner">{banner}</div>

      <section className="water-hud">
        <div className="water-panel water-panel-blue">
          <span className="water-avatar"><Star size={38} fill="currentColor" /></span>
          <div><div className="water-pname">{p1Name}</div>
            <div className="water-stars"><Stars n={score[0]} total={TARGET} /> <span>{score[0]}</span></div></div>
        </div>
        <div className="water-center-hud">
          <div className="water-round">ROUND {round} / 5 · FIRST TO {TARGET}</div>
          <div className={`water-clock ${timeLeft <= 3 && phase === 'play' ? 'water-clock-danger' : ''}`}>
            0:{String(Math.ceil(timeLeft)).padStart(2, '0')}
          </div>
          <div className="water-targetlabel"><Target size={15} /> TARGET 98-99.9% · OVERFLOW AT 100%</div>
        </div>
        <div className="water-panel water-panel-red">
          <div><div className="water-pname">{oppName}</div>
            <div className="water-stars"><Stars n={score[1]} total={TARGET} /> <span>{score[1]}</span></div></div>
          <span className="water-avatar">{mode === 'bot' ? <Bot size={40} /> : <EyeOff size={40} />}</span>
        </div>
      </section>

      <section className="water-arena">
        <div className="water-col">{bottle(0)}{controls(0)}</div>
        <div className="water-vs">VS</div>
        <div className="water-col">
          {bottle(1)}
          {mode === '2p' ? controls(1) : (
            <div className="water-controls">
              <div className="water-botstatus">{locked[1] ? (overflow[1] ? <><Bot size={17} /> BOT OVERFLOWED!</> : <><Bot size={17} /> BOT LOCKED IN</>) : holding[1] ? <><Bot size={17} /> POURING…</> : <><Bot size={17} /> AIMING…</>}</div>
            </div>
          )}
        </div>
      </section>

      {phase === 'menu' && (
        <div className="water-overlay"><div className="water-modal">
          <div className="water-modal-emoji"><Droplet size={50} fill="currentColor" /> <GlassWater size={50} /></div>
          <h3>WATER FILL ARENA</h3>
          <p><b>Hold</b> to pour, <b>release</b> closest to the brim. Target zone <b>98–99.9%</b> —
            hit <b>100%</b> and you overflow and lose the round! Flow speeds up the longer you hold.
            Tap DONE when you&rsquo;re happy. First to {TARGET} rounds wins.</p>
          <button type="button" className="water-bigbtn water-bigbtn-blue" onClick={() => startMatch('bot')}><Bot size={20} /> VS BOT</button>
          <button type="button" className="water-bigbtn water-bigbtn-red" onClick={() => startMatch('2p')}><Users size={20} /> 2 PLAYERS · SAME DEVICE</button>
          <button type="button" className="water-ghostbtn" onClick={() => onHome?.()}><ArrowLeft size={16} /> Home</button>
        </div></div>
      )}

      {phase === 'over' && (
        <div className="water-overlay"><div className="water-modal">
          <div className="water-modal-emoji">{finalWinner === 0 ? <Handshake size={54} /> : finalWinner === 1 ? <Trophy size={54} /> : <Skull size={54} />}</div>
          <h3>{finalWinner === 0 ? "IT'S A DRAW!" : `${finalWinner === 1 ? p1Name : oppName} WINS ${Math.max(...score)}–${Math.min(...score)}!`}</h3>
          <p>{mode === 'bot' ? (finalWinner === 1 ? 'Steady hands, champion!' : 'So close to the brim… run it back?') : 'GG! Rematch?'}</p>
          <button type="button" className="water-bigbtn water-bigbtn-blue" onClick={() => startMatch(mode)}><Repeat size={20} /> REMATCH</button>
          <button type="button" className="water-bigbtn water-bigbtn-red" onClick={() => startMatch(mode === 'bot' ? '2p' : 'bot')}>
            {mode === 'bot' ? <><Users size={20} /> 2 PLAYERS</> : <><Bot size={20} /> VS BOT</>}
          </button>
          <button type="button" className="water-ghostbtn" onClick={() => onHome?.()}><ArrowLeft size={16} /> Home</button>
        </div></div>
      )}
    </div>
  );
}
