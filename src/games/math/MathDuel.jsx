import React, { useEffect, useRef, useState } from 'react';
import { audio } from '../../shared/audio.js';
import { Calculator, Zap, Bot, Users, EyeOff, Star, Flame, Lock, Volume2, VolumeX, ArrowLeft, Repeat, Trophy, Skull, Handshake, X } from 'lucide-react';
import './MathDuel.css';
// Instant tap: act on pointerdown; trailing click (detail>0) ignored,
// keyboard click (detail===0) still works. No double-fire.
const pd = (fn) => (e) => { if (e.type === 'click' && e.detail !== 0) return; fn(e); };


// MATH DUEL — fastest correct answer wins the round. 5 rounds, difficulty and
// bot speed rise each round, combo streak multiplies points (up to x2.5).
// Modes: vs Bot (bot answers after a delay, sometimes wrong) or 2P same
// device (P1 keys 1-4 / left pad, P2 keys 7-0 / right pad). Wrong = locked out.

const ROUNDS = 5;
const LIMITS = [15, 14, 12, 11, 10]; // seconds per round
const LETTERS = ['A', 'B', 'C', 'D'];
const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
const shuffle = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);

function makeQuestion(round) {
  let text; let answer;
  if (round === 1) {
    const a = rnd(14, 89); const b = rnd(11, 79);
    if (Math.random() < 0.5) { text = `${a} + ${b} = ?`; answer = a + b; }
    else { const [x, y] = a >= b ? [a, b] : [b, a]; text = `${x} − ${y} = ?`; answer = x - y; }
  } else if (round === 2) {
    if (Math.random() < 0.6) { const a = rnd(6, 19); const b = rnd(3, 9); text = `${a} × ${b} = ?`; answer = a * b; }
    else { const b = rnd(3, 12); const q = rnd(4, 15); text = `${b * q} ÷ ${b} = ?`; answer = q; }
  } else if (round === 3) {
    const a = rnd(9, 19); const b = rnd(3, 9); const d = rnd(2, 9); const q = rnd(3, 12);
    text = `( ${a} × ${b} ) − ( ${d * q} ÷ ${d} ) = ?`; answer = a * b - q;
  } else if (round === 4) {
    if (Math.random() < 0.5) { const a = rnd(6, 16); const b = rnd(7, 49); text = `${a}² + ${b} = ?`; answer = a * a + b; }
    else { const p = [10, 20, 25, 50, 75][rnd(0, 4)]; const n = rnd(2, 18) * 20; text = `${p}% of ${n} = ?`; answer = (p * n) / 100; }
  } else {
    const a = rnd(8, 29); const b = rnd(6, 24); const c = rnd(3, 8); const d = rnd(5, 60);
    text = `( ${a} + ${b} ) × ${c} − ${d} = ?`; answer = (a + b) * c - d;
  }
  const deltas = shuffle([2, 4, 6, 8, 10, 12, 15, 20]);
  const wrongs = [];
  for (const d of deltas) {
    if (wrongs.length >= 3) break;
    const cand = answer + (Math.random() < 0.5 ? -d : d);
    if (cand >= 0 && cand !== answer && !wrongs.includes(cand)) wrongs.push(cand);
  }
  while (wrongs.length < 3) wrongs.push(answer + 30 + wrongs.length * 7);
  return { text, answer, options: shuffle([answer, ...wrongs]) };
}

function sfx(name) {
  try {
    audio.unlock?.();
    (audio[name] || audio.uiClick || audio.playClick)?.call(audio);
  } catch { /* audio is best-effort */ }
}

export default function MathDuel({ user, onHome }) {
  const myName = (user?.name || 'YOU').toString().slice(0, 14).toUpperCase();
  const [mode, setMode] = useState('bot');
  const [phase, setPhase] = useState('menu'); // menu | play | reveal | over
  const [round, setRound] = useState(1);
  const [q, setQ] = useState(() => makeQuestion(1));
  const [qid, setQid] = useState(0);
  const [timeLeft, setTimeLeft] = useState(LIMITS[0]);
  const [roundsWon, setRoundsWon] = useState([0, 0]);
  const [points, setPoints] = useState([0, 0]);
  const [combo, setCombo] = useState([0, 0]);
  const [bestCombo, setBestCombo] = useState(0);
  const [picked, setPicked] = useState([null, null]); // option index each side chose
  const [locked, setLocked] = useState([false, false]);
  const [roundWinner, setRoundWinner] = useState(null); // 0 none | 1 | 2
  const [botDelay, setBotDelay] = useState(4);
  const [stats, setStats] = useState({ tries: 0, correct: 0, timeSum: 0 });
  const [muted, setMuted] = useState(() => { try { return !!audio.isMuted?.(); } catch { return false; } });

  const timers = useRef([]);
  const endedRef = useRef(false);
  const later = (fn, ms) => { const t = setTimeout(fn, ms); timers.current.push(t); return t; };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useEffect(() => clearTimers, []);

  const oppName = mode === 'bot' ? 'KAIZEN_BOT' : 'PLAYER 2';
  const p1Name = mode === 'bot' ? myName : 'PLAYER 1';
  const limit = LIMITS[round - 1];
  const mult = Math.min(2.5, 1 + combo[0] * 0.5);

  function startRound(r) {
    clearTimers();
    endedRef.current = false;
    setRound(r); setQ(makeQuestion(r)); setQid((n) => n + 1);
    setPicked([null, null]); setLocked([false, false]); setRoundWinner(null);
    setTimeLeft(LIMITS[r - 1]); setPhase('play');
  }

  function startMatch(m) {
    setMode(m); setRoundsWon([0, 0]); setPoints([0, 0]); setCombo([0, 0]);
    setBestCombo(0); setStats({ tries: 0, correct: 0, timeSum: 0 });
    sfx('playClick');
    startRound(1);
  }

  function endRound(winner) {
    if (endedRef.current) return;
    endedRef.current = true;
    clearTimers();
    setRoundWinner(winner); setPhase('reveal');
    if (winner) {
      const idx = winner - 1;
      const streak = combo[idx] + 1;
      const gained = Math.round((100 + timeLeft * 10) * Math.min(2.5, 1 + (streak - 1) * 0.5));
      setRoundsWon((s) => s.map((v, i) => v + (i === idx ? 1 : 0)));
      setPoints((s) => s.map((v, i) => v + (i === idx ? gained : 0)));
      setCombo((s) => s.map((v, i) => (i === idx ? streak : 0)));
      if (winner === 1) setBestCombo((b) => Math.max(b, streak));
      sfx(winner === 1 ? 'playWin' : 'playChomp');
    } else {
      setCombo([0, 0]);
      sfx('playEliminated');
    }
    later(() => {
      if (round >= ROUNDS) { setPhase('over'); sfx('playWin'); }
      else startRound(round + 1);
    }, 2800);
  }

  function answer(player, optIdx) {
    if (phase !== 'play' || locked[player] || picked[player] !== null) return;
    const correct = q.options[optIdx] === q.answer;
    setPicked((p) => p.map((v, i) => (i === player ? optIdx : v)));
    if (player === 0) {
      setStats((s) => ({
        tries: s.tries + 1,
        correct: s.correct + (correct ? 1 : 0),
        timeSum: s.timeSum + (limit - timeLeft),
      }));
    }
    if (correct) {
      sfx('playClick');
      endRound(player + 1);
    } else {
      sfx('playChomp');
      const nextLocked = locked.map((v, i) => v || i === player);
      setLocked(nextLocked);
      setCombo((s) => s.map((v, i) => (i === player ? 0 : v)));
      if (nextLocked[0] && nextLocked[1]) later(() => endRound(0), 700);
    }
  }

  // Always call the freshest handlers from timers/keys.
  const handlers = useRef({});
  handlers.current = { answer, endRound, phase, mode };

  // Countdown + timeout.
  useEffect(() => {
    if (phase !== 'play') return undefined;
    const started = Date.now();
    const lim = LIMITS[round - 1];
    const iv = setInterval(() => {
      const left = lim - (Date.now() - started) / 1000;
      setTimeLeft(Math.max(0, left));
      if (left <= 0) { clearInterval(iv); handlers.current.endRound(0); }
    }, 100);
    return () => clearInterval(iv);
  }, [phase, qid, round]);

  // Bot: answers after a delay that shrinks as rounds rise; sometimes wrong.
  useEffect(() => {
    if (phase !== 'play' || mode !== 'bot') return undefined;
    const delay = Math.max(1.6, 4.6 - round * 0.35 + Math.random() * 2.6);
    setBotDelay(delay);
    const willBeCorrect = Math.random() < 0.8 - round * 0.03;
    const t = setTimeout(() => {
      const correctIdx = q.options.indexOf(q.answer);
      const wrongIdxs = q.options.map((_, i) => i).filter((i) => i !== correctIdx);
      handlers.current.answer(1, willBeCorrect ? correctIdx : wrongIdxs[rnd(0, wrongIdxs.length - 1)]);
    }, delay * 1000);
    timers.current.push(t);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qid, mode]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.repeat) return;
      const k = e.key.toLowerCase();
      const { answer: ans, mode: m } = handlers.current;
      if (k === 'escape') { onHome?.(); return; }
      const p1 = { 1: 0, 2: 1, 3: 2, 4: 3, a: 0, b: 1, c: 2, d: 3 }[k];
      if (p1 !== undefined) ans(0, p1);
      else if (m === '2p') {
        const p2 = { 7: 0, 8: 1, 9: 2, 0: 3 }[k];
        if (p2 !== undefined) ans(1, p2);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onHome]);

  const toggleMute = () => {
    const next = !muted; setMuted(next);
    try { audio.setMuted?.(next); } catch { /* ignore */ }
    if (!next) sfx('playClick');
  };

  const tileState = (i) => {
    if (phase === 'reveal') {
      if (q.options[i] === q.answer) return 'math-tile-correct';
      if (picked.includes(i)) return 'math-tile-wrong';
      return 'math-tile-dim';
    }
    if (picked[0] === i) return 'math-tile-wrong'; // only wrong picks stay visible during play
    return '';
  };

  const banner = phase === 'reveal'
    ? roundWinner === 1 ? `${p1Name} SCORES!` : roundWinner === 2 ? `${oppName} SCORES!` : `NO SCORE — ANSWER WAS ${q.answer}`
    : locked[0] && mode === 'bot' ? 'LOCKED OUT — BOT CAN STILL SCORE!'
      : locked[1] && mode === 'bot' ? 'BOT MISSED — YOUR CHANCE!'
        : 'FASTEST CORRECT ANSWER WINS!';

  const finalWinner = roundsWon[0] !== roundsWon[1]
    ? (roundsWon[0] > roundsWon[1] ? 1 : 2)
    : points[0] !== points[1] ? (points[0] > points[1] ? 1 : 2) : 0;
  const accuracy = stats.tries ? Math.round((stats.correct / stats.tries) * 100) : 100;
  const avgTime = stats.tries ? (stats.timeSum / stats.tries).toFixed(1) : '0.0';
  const botProgress = mode === 'bot' && phase === 'play' && !locked[1]
    ? Math.min(100, ((limit - timeLeft) / botDelay) * 100) : locked[1] ? 100 : 0;

  const pad = (player) => (
    <div className={`math-pad ${player === 0 ? 'math-pad-blue' : 'math-pad-red'}`}>
      <div className="math-pad-label">{player === 0 ? p1Name : oppName} {locked[player] ? <Lock size={15} /> : ''}</div>
      <div className="math-pad-btns">
        {q.options.map((opt, i) => (
          <button key={i} type="button" disabled={phase !== 'play' || locked[player] || picked[player] !== null}
            className={`math-padbtn ${picked[player] === i ? (opt === q.answer ? 'math-padbtn-good' : 'math-padbtn-bad') : ''}`}
            onPointerDown={pd(() => answer(player, i))} onClick={pd(() => answer(player, i))}>
            {LETTERS[i]} · {opt}
          </button>
        ))}
      </div>
      <div className="math-pad-keys">{player === 0 ? 'keys 1–4' : 'keys 7 8 9 0'}</div>
    </div>
  );

  return (
    <div className="math-root">
      <div className="math-bg" aria-hidden="true" />
      <header className="math-top">
        <button type="button" className="math-iconbtn" onClick={() => { sfx('playClick'); onHome?.(); }} aria-label="Back to home"><ArrowLeft size={20} /></button>
        <div className="math-title"><Calculator size={24} /> MATH DUEL</div>
        <button type="button" className="math-iconbtn" onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
      </header>

      <section className="math-hud">
        <div className="math-panel math-panel-blue">
          <div className="math-avatar"><Star size={40} fill="currentColor" /></div>
          <div className="math-panel-body">
            <div className="math-pname">{p1Name}</div>
            <div className="math-psub">{points[0]} pts {combo[0] > 1 ? <>· <Flame size={14} /> {combo[0]}x COMBO</> : ''}</div>
            <div className="math-bar"><div className="math-bar-fill math-bar-blue" style={{ width: `${Math.min(100, points[0] / 12)}%` }} /></div>
          </div>
        </div>
        <div className="math-center-hud">
          <div className="math-round">ROUND {round} / {ROUNDS}</div>
          <div className="math-score">{roundsWon[0]} <span>—</span> {roundsWon[1]}</div>
          <div className={`math-clock ${timeLeft <= 3 && phase === 'play' ? 'math-clock-danger' : ''}`}>
            0:{String(Math.ceil(timeLeft)).padStart(2, '0')}
          </div>
        </div>
        <div className="math-panel math-panel-red">
          <div className="math-panel-body math-panel-body-r">
            <div className="math-pname">{oppName}</div>
            <div className="math-psub">{points[1]} pts {mode === 'bot' ? (locked[1] ? <>· <X size={14} /> MISSED</> : phase === 'play' ? '· SOLVING…' : '') : combo[1] > 1 ? <>· <Flame size={14} /> {combo[1]}x COMBO</> : ''}</div>
            <div className="math-bar"><div className="math-bar-fill math-bar-red" style={{ width: `${mode === 'bot' ? botProgress : Math.min(100, points[1] / 12)}%` }} /></div>
          </div>
          <div className="math-avatar">{mode === 'bot' ? <Bot size={42} /> : <EyeOff size={42} />}</div>
        </div>
      </section>

      <div className="math-banner">{banner}</div>

      <section className="math-question" key={qid}>
        <div className="math-qtext">{q.text}</div>
        <div className="math-qsolve">{phase === 'reveal' ? `ANSWER: ${q.answer}` : 'SOLVE QUICKLY!'}</div>
        <div className="math-timebar">
          <div className={`math-timefill ${timeLeft <= 3 ? 'math-timefill-danger' : ''}`}
            style={{ width: `${(timeLeft / limit) * 100}%` }} />
        </div>
      </section>

      {mode === 'bot' ? (
        <section className="math-tiles" aria-label="Answers">
          {q.options.map((opt, i) => (
            <button key={`${qid}-${i}`} type="button"
              className={`math-tile math-tile-${i} ${tileState(i)}`}
              disabled={phase !== 'play' || locked[0] || picked[0] !== null}
              onMouseEnter={() => phase === 'play' && sfx('playHover')}
              onPointerDown={pd(() => answer(0, i))} onClick={pd(() => answer(0, i))}>
              <span className="math-tile-letter">{LETTERS[i]}</span>
              <span className="math-tile-num">{opt}</span>
              <span className="math-tile-key">[{i + 1}]</span>
              {picked[1] === i && <span className="math-tile-bot"><Bot size={24} /></span>}
            </button>
          ))}
        </section>
      ) : (
        <section className="math-pads">{pad(0)}{pad(1)}</section>
      )}

      <div className="math-combo"><Flame size={16} /> COMBO x{mult.toFixed(1)} SCORE BONUS · ACCURACY {accuracy}% · AVG {avgTime}s</div>

      {phase === 'menu' && (
        <div className="math-overlay"><div className="math-modal">
          <div className="math-modal-emoji"><Calculator size={50} /> <Zap size={50} fill="currentColor" /></div>
          <h3>MATH DUEL</h3>
          <p>{ROUNDS} rounds. Fastest correct answer scores — wrong answer locks you out!
            Questions get harder and the clock gets shorter. Streaks build a flame combo bonus.</p>
          <button type="button" className="math-bigbtn math-bigbtn-blue" onClick={() => startMatch('bot')}><Bot size={20} /> VS BOT</button>
          <button type="button" className="math-bigbtn math-bigbtn-red" onClick={() => startMatch('2p')}><Users size={20} /> 2 PLAYERS · SAME DEVICE</button>
          <button type="button" className="math-ghostbtn" onClick={() => onHome?.()}><ArrowLeft size={16} /> Home</button>
        </div></div>
      )}

      {phase === 'over' && (
        <div className="math-overlay"><div className="math-modal">
          <div className="math-modal-emoji">{finalWinner === 0 ? <Handshake size={54} /> : finalWinner === 1 ? <Trophy size={54} /> : <Skull size={54} />}</div>
          <h3>{finalWinner === 0 ? "IT'S A DRAW!" : `${finalWinner === 1 ? p1Name : oppName} WINS!`}</h3>
          <p>Rounds {roundsWon[0]}–{roundsWon[1]} · Points {points[0]}–{points[1]}<br />
            Accuracy {accuracy}% · Avg time {avgTime}s · Best combo <Flame size={15} />{bestCombo}</p>
          <button type="button" className="math-bigbtn math-bigbtn-blue" onClick={() => startMatch(mode)}><Repeat size={20} /> REMATCH</button>
          <button type="button" className="math-bigbtn math-bigbtn-red" onClick={() => startMatch(mode === 'bot' ? '2p' : 'bot')}>
            {mode === 'bot' ? <><Users size={20} /> 2 PLAYERS</> : <><Bot size={20} /> VS BOT</>}
          </button>
          <button type="button" className="math-ghostbtn" onClick={() => onHome?.()}><ArrowLeft size={16} /> Home</button>
        </div></div>
      )}
    </div>
  );
}
