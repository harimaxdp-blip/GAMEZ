import React, { useCallback, useEffect, useRef, useState } from 'react';
import { audio } from '../../shared/audio.js';
import { Mountain, FileText, Scissors, Star, Trophy, Skull, Bot, Users, EyeOff, Swords, Zap, Volume2, VolumeX, ArrowLeft, Play, Repeat } from 'lucide-react';
import './RpsArena.css';
// Instant tap: act on pointerdown; trailing click (detail>0) ignored,
// keyboard click (detail===0) still works. No double-fire.
const pd = (fn) => (e) => { if (e.type === 'click' && e.detail !== 0) return; fn(e); };
const Stars = ({ n, total = 3 }) => <>{Array.from({ length: total }, (_, i) => <Star key={i} size={16} fill={i < n ? 'currentColor' : 'none'} style={{ verticalAlign: '-2px' }} />)}</>;

// RPS ARENA — neon VS arena (Stone / Paper / Scissors), first to 3, best of 5.
// Modes: vs Bot (bot counters your most-played weapon) or 2P same device
// (secret picks with a pass-the-device screen). Keys 1/2/3 or R/P/S.

const WEAPONS = [
  { id: 'stone', name: 'STONE', Icon: Mountain, beats: 'scissors', beatsLabel: 'BEATS SCISSORS', cls: 'gold', key: '1' },
  { id: 'paper', name: 'PAPER', Icon: FileText, beats: 'stone', beatsLabel: 'BEATS STONE', cls: 'cyan', key: '2' },
  { id: 'scissors', name: 'SCISSORS', Icon: Scissors, beats: 'paper', beatsLabel: 'BEATS PAPER', cls: 'purple', key: '3' },
];
const byId = (id) => WEAPONS.find((w) => w.id === id);
const counterOf = (id) => WEAPONS.find((w) => w.beats === id).id;
const PICK_SECONDS = 10;
const TARGET = 3;

function sfx(name) {
  try {
    audio.unlock?.();
    (audio[name] || audio.uiClick || audio.playClick)?.call(audio);
  } catch { /* audio is best-effort */ }
}

export default function RpsArena({ user, onHome }) {
  const myName = (user?.name || 'YOU').toString().slice(0, 14).toUpperCase();
  const [mode, setMode] = useState('bot'); // 'bot' | '2p'
  const [phase, setPhase] = useState('menu'); // menu | choose | pass | thinking | reveal | over
  const [picker, setPicker] = useState(1); // 2P: who is picking now
  const [pick1, setPick1] = useState(null);
  const [pick2, setPick2] = useState(null);
  const [score, setScore] = useState([0, 0]);
  const [round, setRound] = useState(1);
  const [result, setResult] = useState(null); // 0 draw | 1 p1 | 2 p2
  const [timeLeft, setTimeLeft] = useState(PICK_SECONDS);
  const [muted, setMuted] = useState(() => { try { return !!audio.isMuted?.(); } catch { return false; } });
  const [history, setHistory] = useState([]); // player's past picks, feeds bot AI
  const timers = useRef([]);
  const stateRef = useRef({});
  stateRef.current = { phase, mode, picker, score, round };

  const later = useCallback((fn, ms) => {
    const t = setTimeout(fn, ms);
    timers.current.push(t);
    return t;
  }, []);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const oppName = mode === 'bot' ? 'KAIZEN_BOT' : 'PLAYER 2';
  const p1Name = mode === 'bot' ? myName : 'PLAYER 1';

  const startMatch = useCallback((m) => {
    timers.current.forEach(clearTimeout); timers.current = [];
    setMode(m); setScore([0, 0]); setRound(1); setHistory([]);
    setPick1(null); setPick2(null); setResult(null); setPicker(1);
    setTimeLeft(PICK_SECONDS); setPhase('choose');
    sfx('playClick');
  }, []);

  const botPick = useCallback((hist) => {
    // Bot AI: often counters your favourite weapon, sometimes plays random.
    if (hist.length >= 2 && Math.random() < 0.55) {
      const counts = {};
      hist.forEach((h) => { counts[h] = (counts[h] || 0) + 1; });
      const favourite = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
      return counterOf(favourite);
    }
    return WEAPONS[Math.floor(Math.random() * 3)].id;
  }, []);

  const doReveal = useCallback((a, b) => {
    const res = a === b ? 0 : byId(a).beats === b ? 1 : 2;
    setPick1(a); setPick2(b); setResult(res); setPhase('reveal');
    sfx('playSuspense');
    later(() => sfx(res === 0 ? 'playClick' : res === 1 ? 'playWin' : 'playChomp'), 420);
    const prev = stateRef.current.score;
    const next = res === 0 ? prev : [prev[0] + (res === 1 ? 1 : 0), prev[1] + (res === 2 ? 1 : 0)];
    setScore(next);
    later(() => {
      if (next[0] >= TARGET || next[1] >= TARGET) {
        setPhase('over');
        sfx(next[0] > next[1] ? 'playWin' : 'playEliminated');
      } else {
        if (res !== 0) setRound((r) => Math.min(5, r + 1)); // draws replay the round
        setPick1(null); setPick2(null); setResult(null); setPicker(1);
        setTimeLeft(PICK_SECONDS); setPhase('choose');
      }
    }, 2600);
  }, [later]);

  const choose = useCallback((id) => {
    const s = stateRef.current;
    if (s.phase !== 'choose') return;
    sfx('playClick');
    if (s.mode === 'bot') {
      setPick1(id); setPhase('thinking');
      setHistory((h) => {
        const nextHist = [...h, id];
        later(() => doReveal(id, botPick(h)), 750);
        return nextHist;
      });
    } else if (s.picker === 1) {
      setPick1(id); setPhase('pass');
    } else {
      doReveal(stateRef.current.pick1 ?? pick1, id);
    }
  }, [botPick, doReveal, later, pick1]);
  stateRef.current.pick1 = pick1;

  // Pick timer (bot mode + 2P picker). Timeout = random weapon, so play never stalls.
  useEffect(() => {
    if (phase !== 'choose') return undefined;
    setTimeLeft(PICK_SECONDS);
    const started = Date.now();
    const iv = setInterval(() => {
      const left = PICK_SECONDS - (Date.now() - started) / 1000;
      setTimeLeft(Math.max(0, left));
      if (left <= 0) {
        clearInterval(iv);
        choose(WEAPONS[Math.floor(Math.random() * 3)].id);
      }
    }, 100);
    return () => clearInterval(iv);
  }, [phase, round, picker, choose]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      const idx = { 1: 0, 2: 1, 3: 2, r: 0, p: 1, s: 2 }[k];
      if (idx !== undefined) choose(WEAPONS[idx].id);
      else if (k === ' ' && stateRef.current.phase === 'pass') { e.preventDefault(); setPicker(2); setPhase('choose'); }
      else if (k === 'escape') onHome?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choose, onHome]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    try { audio.setMuted?.(next); } catch { /* ignore */ }
    if (!next) sfx('playClick');
  };

  const ring = 2 * Math.PI * 34;
  const banner = phase === 'reveal'
    ? result === 0 ? 'DRAW — REPLAY ROUND'
      : result === 1 ? `${p1Name} TAKES THE ROUND!` : `${oppName} TAKES THE ROUND!`
    : phase === 'thinking' ? `${oppName} IS THINKING…`
      : mode === '2p' ? `${picker === 1 ? p1Name : oppName} — CHOOSE YOUR WEAPON!` : 'CHOOSE YOUR WEAPON!';

  const slot = (pick, side) => (
    <div className={`rps-slot rps-slot-${side} ${phase === 'reveal' && pick ? 'rps-slot-in' : ''} ${phase === 'reveal' && result === (side === 'left' ? 1 : 2) ? 'rps-slot-win' : ''}`}>
      {phase === 'reveal' && pick
        ? <><span className="rps-slot-emoji">{(() => { const PickIcon = byId(pick).Icon; return <PickIcon size={84} strokeWidth={1.4} />; })()}</span><span className="rps-slot-name">{byId(pick).name}</span></>
        : <span className="rps-slot-q">?</span>}
    </div>
  );

  return (
    <div className="rps-root">
      <div className="rps-bg" aria-hidden="true" />
      <header className="rps-top">
        <button type="button" className="rps-iconbtn" onClick={() => { sfx('playClick'); onHome?.(); }} aria-label="Back to home"><ArrowLeft size={20} /></button>
        <div className="rps-title"><Swords size={22} /> RPS ARENA</div>
        <button type="button" className="rps-iconbtn" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
      </header>

      <section className="rps-hud">
        <div className="rps-panel rps-panel-blue">
          <div className="rps-avatar"><Star size={40} fill="currentColor" /></div>
          <div>
            <div className="rps-pname">{p1Name}</div>
            <div className="rps-stars" aria-label={`Score ${score[0]}`}><Stars n={score[0]} total={TARGET} /> <span>SCORE: {score[0]}</span></div>
            <div className="rps-turn">{phase === 'choose' && picker === 1 ? 'YOUR TURN' : ' '}</div>
          </div>
        </div>

        <div className="rps-center-hud">
          <div className="rps-ringwrap">
            <svg className="rps-ring" viewBox="0 0 80 80" aria-hidden="true">
              <circle cx="40" cy="40" r="34" className="rps-ring-bg" />
              <circle cx="40" cy="40" r="34" className={`rps-ring-fg ${timeLeft <= 3 && phase === 'choose' ? 'rps-ring-danger' : ''}`}
                strokeDasharray={ring} strokeDashoffset={ring * (1 - timeLeft / PICK_SECONDS)} />
            </svg>
            <div className="rps-ring-num">{phase === 'choose' ? Math.ceil(timeLeft) : <Zap size={26} fill="currentColor" />}</div>
          </div>
          <div className="rps-round">ROUND {round} / 5 · FIRST TO {TARGET}</div>
        </div>

        <div className="rps-panel rps-panel-red">
          <div>
            <div className="rps-pname">{oppName}</div>
            <div className="rps-stars" aria-label={`Score ${score[1]}`}><Stars n={score[1]} total={TARGET} /> <span>SCORE: {score[1]}</span></div>
            <div className="rps-turn">{phase === 'thinking' ? 'THINKING…' : phase === 'choose' && picker === 2 ? 'YOUR TURN' : ' '}</div>
          </div>
          <div className="rps-avatar">{mode === 'bot' ? <Bot size={42} /> : <EyeOff size={42} />}</div>
        </div>
      </section>

      <h2 className={`rps-banner ${phase === 'reveal' ? 'rps-banner-pop' : ''}`}>{banner}</h2>

      <section className="rps-arena">
        <div className="rps-side">{slot(pick1, 'left')}<div className="rps-side-label">{p1Name}&rsquo;S SELECTION</div></div>
        <div className={`rps-vs ${phase === 'reveal' ? 'rps-vs-clash' : ''}`}>VS</div>
        <div className="rps-side">{slot(pick2, 'right')}<div className="rps-side-label">{oppName}&rsquo;S SELECTION</div></div>
      </section>

      <section className="rps-cards" aria-label="Choose your weapon">
        {WEAPONS.map((w) => (
          <button key={w.id} type="button"
            className={`rps-card rps-card-${w.cls} ${(phase === 'thinking' || phase === 'reveal') && pick1 === w.id ? 'rps-card-picked' : ''}`}
            disabled={phase !== 'choose'}
            onMouseEnter={() => phase === 'choose' && sfx('playHover')}
            onPointerDown={pd(() => choose(w.id))} onClick={pd(() => choose(w.id))}>
            <span className="rps-card-art"><w.Icon size={84} strokeWidth={1.4} /></span>
            <span className="rps-card-name">{w.name}</span>
            <span className="rps-card-beats">{w.beatsLabel}</span>
            <span className="rps-card-key">[{w.key}]</span>
          </button>
        ))}
      </section>

      {phase === 'menu' && (
        <div className="rps-overlay">
          <div className="rps-modal">
            <div className="rps-modal-emoji"><Mountain size={46} /> <FileText size={46} /> <Scissors size={46} /></div>
            <h3>RPS ARENA</h3>
            <p>Stone crushes Scissors · Scissors cut Paper · Paper covers Stone.<br />First to {TARGET} round-wins takes the match. Pick before the ring runs out!</p>
            <button type="button" className="rps-bigbtn rps-bigbtn-blue" onClick={() => startMatch('bot')}><Bot size={20} /> VS BOT</button>
            <button type="button" className="rps-bigbtn rps-bigbtn-red" onClick={() => startMatch('2p')}><Users size={20} /> 2 PLAYERS · SAME DEVICE</button>
            <button type="button" className="rps-ghostbtn" onClick={() => onHome?.()}><ArrowLeft size={16} /> Home</button>
          </div>
        </div>
      )}

      {phase === 'pass' && (
        <div className="rps-overlay">
          <div className="rps-modal">
            <div className="rps-modal-emoji"><EyeOff size={52} /></div>
            <h3>PLAYER 1 LOCKED IN!</h3>
            <p>Pass the device to <b>PLAYER 2</b> — no peeking!</p>
            <button type="button" className="rps-bigbtn rps-bigbtn-red"
              onClick={() => { sfx('playClick'); setPicker(2); setPhase('choose'); }}>I&rsquo;M PLAYER 2 — READY <Play size={18} fill="currentColor" /></button>
          </div>
        </div>
      )}

      {phase === 'over' && (
        <div className="rps-overlay">
          <div className="rps-modal">
            <div className="rps-modal-emoji">{score[0] > score[1] ? <Trophy size={54} /> : <Skull size={54} />}</div>
            <h3>{score[0] > score[1] ? p1Name : oppName} WINS {Math.max(...score)}–{Math.min(...score)}!</h3>
            <p>{mode === 'bot' ? (score[0] > score[1] ? 'Arena champion! The bot will study your habits…' : 'The bot read your pattern. Mix it up!') : 'GG! Run it back?'}</p>
            <button type="button" className="rps-bigbtn rps-bigbtn-blue" onClick={() => startMatch(mode)}><Repeat size={20} /> REMATCH</button>
            <button type="button" className="rps-bigbtn rps-bigbtn-red" onClick={() => startMatch(mode === 'bot' ? '2p' : 'bot')}>
              {mode === 'bot' ? <><Users size={20} /> 2 PLAYERS</> : <><Bot size={20} /> VS BOT</>}
            </button>
            <button type="button" className="rps-ghostbtn" onClick={() => onHome?.()}><ArrowLeft size={16} /> Home</button>
          </div>
        </div>
      )}
    </div>
  );
}
