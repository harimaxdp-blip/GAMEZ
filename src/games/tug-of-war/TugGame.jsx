import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../../shared/audio.js';
import './TugGame.css';

/* Tug of War — tap PULL / SPACE fast, hit the timing sweet-spot, best of 3 rounds. */
const BLUE_TEAM = ['Arjun', 'Meera', 'Kavin', 'Divya'];
const RED_TEAM = ['Kaizen', 'Rogue', 'Vex', 'Nova', 'Titan'];
const FACES = ['😤', '🥵', '😬', '💪', '😠'];
const SKINS = ['#f2c79b', '#c68642', '#8d5524', '#ffdbac', '#a9713f'];
const DIFF = { easy: { label: '🟢 Easy', red: 0.008 }, normal: { label: '🟡 Normal', red: 0.015 }, hard: { label: '🔴 Hard', red: 0.022 } };
const WIN_AT = 88, ROUND_TIME = 45;

const fresh = (over = {}) => ({
  phase: 'menu', pos: 0, vel: 0, round: 1, wins: [0, 0], time: ROUND_TIME, count: 3,
  stamina: 100, combo: 0, taps: 0, tapTimes: [], lastTap: 0, timing: 0.5,
  hit: null, hitKey: 0, roundWinner: null, anchorUntil: 0, rushAt: 0,
  cd: { anchor: 0, boost: 0, rush: 0 }, emote: null, ...over,
});

export default function TugGame({ user, onHome }) {
  const you = (user?.displayName || user?.name || user?.email?.split('@')[0] || 'YOU').slice(0, 12);
  const [difficulty, setDifficulty] = useState('normal');
  const [muted, setMuted] = useState(false);
  const [snap, setSnap] = useState(() => fresh());
  const G = useRef(fresh());
  const diffRef = useRef(difficulty); diffRef.current = difficulty;
  const snd = (fn) => { try { audio.unlock?.(); if (!muted) audio[fn]?.(); } catch { /* noop */ } };
  const push = () => setSnap({ ...G.current, wins: [...G.current.wins], cd: { ...G.current.cd } });

  function startRound(round, wins) {
    G.current = fresh({ phase: 'count', count: 3, round, wins });
    push(); snd('playClick');
  }
  function startMatch() { startRound(1, [0, 0]); }

  function endRound(winner) {
    const g = G.current;
    g.wins[winner] += 1; g.roundWinner = winner;
    g.phase = g.wins[winner] >= 2 ? 'matchEnd' : 'roundEnd';
    snd(winner === 0 ? 'playWin' : 'playEliminated');
    push();
  }

  /* Main loop: physics + bots + timer + timing marker (20 fps) */
  useEffect(() => {
    const id = setInterval(() => {
      const g = G.current; const now = Date.now();
      if (g.phase === 'count' || g.phase === 'play') {
        g.timing = 0.5 + 0.5 * Math.sin(now / (340 - g.round * 25));
      }
      if (g.phase !== 'play') { if (g.phase === 'count') push(); return; }
      g.time = Math.max(0, g.time - 0.05);
      if (now - g.lastTap > 750) g.combo = 0;
      g.stamina = Math.min(100, g.stamina + 0.85);
      const burst = Math.max(0, Math.sin(now / 900)) * 0.012;               // red surges
      const anchored = now < g.anchorUntil;
      const redForce = anchored ? 0 : DIFF[diffRef.current].red + (g.round - 1) * 0.0035 + burst;
      const blueBotForce = 0.0105 + Math.max(0, Math.sin(now / 1100 + 2)) * 0.006; // teammates help
      g.vel = (g.vel + redForce - blueBotForce) * 0.855;
      g.pos = Math.max(-100, Math.min(100, g.pos + g.vel));
      g.tapTimes = g.tapTimes.filter((t) => now - t < 3000);
      if (g.pos <= -WIN_AT) return endRound(0);
      if (g.pos >= WIN_AT) return endRound(1);
      if (g.time <= 0) return endRound(g.pos <= 0 ? 0 : 1);
      push();
    }, 50);
    return () => clearInterval(id);
  }, []); // eslint-disable-line

  /* Countdown 3-2-1-GO */
  useEffect(() => {
    if (snap.phase !== 'count') return;
    const t = setTimeout(() => {
      const g = G.current;
      if (g.count > 1) { g.count -= 1; snd('playHover'); }
      else { g.phase = 'play'; g.lastTap = Date.now(); snd('playChomp'); }
      push();
    }, 720);
    return () => clearTimeout(t);
  }, [snap.phase, snap.count]); // eslint-disable-line

  function pull() {
    const g = G.current; if (g.phase !== 'play') return;
    const now = Date.now();
    const off = Math.abs(g.timing - 0.5);
    const quality = off < 0.07 ? 'PERFECT! ⚡' : off < 0.19 ? 'GOOD!' : 'PULL!';
    const qMult = off < 0.07 ? 2.6 : off < 0.19 ? 1.55 : 1;
    g.combo = now - g.lastTap < 750 ? Math.min(24, g.combo + 1) : 1;
    g.lastTap = now; g.taps += 1; g.tapTimes.push(now);
    const staminaFactor = g.stamina < 18 ? 0.45 : g.stamina < 40 ? 0.75 : 1;
    const mult = 1 + Math.min(4, Math.floor(g.combo / 5)); // x1..x5
    g.vel -= 0.34 * qMult * (0.75 + mult * 0.22) * staminaFactor;
    g.stamina = Math.max(0, Math.min(100, g.stamina - 3.4 + (off < 0.07 ? 9 : 0)));
    g.hit = quality; g.hitKey += 1;
    snd(off < 0.07 ? 'playChomp' : 'playClick');
    push();
  }
  useEffect(() => {
    const onKey = (e) => { if (e.code === 'Space' || e.code === 'ArrowLeft') { e.preventDefault(); if (!e.repeat) pull(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [muted]); // eslint-disable-line

  function skill(name) {
    const g = G.current; const now = Date.now();
    if (g.phase !== 'play' || now < g.cd[name]) return;
    if (name === 'anchor') { g.anchorUntil = now + 2200; g.cd.anchor = now + 9000; g.hit = '⚓ ANCHOR! Red frozen!'; }
    if (name === 'boost') { g.stamina = 100; g.cd.boost = now + 10000; g.hit = '👟 BOOT BOOST! Stamina full!'; }
    if (name === 'rush') { g.vel -= 1.9; g.cd.rush = now + 13000; g.hit = '🏃 TEAM RUSH!!!'; }
    g.hitKey += 1; snd('playChomp'); push();
  }

  const s = snap;
  const mult = 1 + Math.min(4, Math.floor(s.combo / 5));
  const bpm = s.tapTimes.length * 20;
  const bluePower = Math.round(Math.min(100, 26 + s.combo * 3.4 + Math.max(0, -s.vel) * 26 + s.stamina * 0.22));
  const redPower = Math.round(Math.min(100, 42 + (difficulty === 'hard' ? 18 : difficulty === 'normal' ? 9 : 0) + s.round * 5 + Math.max(0, s.vel) * 26));
  const lean = Math.max(-9, Math.min(9, s.vel * 9));
  const shift = `calc(${s.pos * 0.30}vw)`;
  const confetti = useMemo(() => Array.from({ length: 70 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.9, hue: [210, 0, 45, 130][i % 4] })), [s.phase === 'matchEnd' || s.phase === 'roundEnd']); // eslint-disable-line
  const mm = Math.floor(s.time / 60), ss = String(Math.ceil(s.time % 60)).padStart(2, '0');
  const cdLeft = (name) => Math.max(0, Math.ceil((s.cd[name] - Date.now()) / 1000));

  const figure = (side, i, name) => (
    <div key={name} className={`tug-fig ${side}`} style={{ '--d': `${i * 0.13}s`, transform: `rotate(${side === 'blue' ? -11 + lean : 11 + lean}deg) scale(${1.14 - i * 0.055})`, zIndex: 10 - i }}>
      <div className="tug-head" style={{ background: SKINS[i % SKINS.length] }}>{FACES[i % FACES.length]}<i className="tug-band" /></div>
      <div className="tug-body" /><div className="tug-arm" /><div className="tug-legs"><i /><i /></div>
      <span className="tug-fig-name">{name}</span>
    </div>
  );

  return (
    <div className="tug-root">
      <header className="tug-top">
        <button className="tug-home" onClick={onHome}>← Home</button>
        <div className="tug-title">🪽 TUG OF WAR <span>SHOWDOWN</span></div>
        <div className="tug-clock"><b>{mm}:{ss}</b><small>ROUND {s.round} / 3</small></div>
        <div className="tug-score"><span className="b">BLUE {s.wins[0]}</span> – <span className="r">{s.wins[1]} RED</span></div>
        <button className="tug-icon" onClick={() => { setMuted(!muted); try { audio.setMuted?.(!muted); } catch { /* noop */ } }}>{muted ? '🔇' : '🔊'}</button>
      </header>

      <div className="tug-panels">
        <div className="tug-panel blue">
          <b>🔵 BLUE TEAM (YOU)</b>
          <div className="tug-panel-row"><span>⭐ {you} + {BLUE_TEAM.join(', ')}</span><span className="tug-mult">x{mult} COMBO</span></div>
          <div className="tug-bar"><i style={{ width: bluePower + '%' }} /></div>
          <small>{bluePower}% power · {s.phase === 'play' ? 'TAP FAST!' : 'ready'}</small>
        </div>
        <div className="tug-rope-meter">
          <div className="tug-meter-label">◀◀◀ 🚩 {(s.pos / 50).toFixed(1)}m ▶▶▶</div>
          <div className="tug-meter"><span className="tug-meter-flag" style={{ left: `${50 + s.pos * 0.48}%` }}>🚩</span><i className="tug-meter-mid" /></div>
          <div className={`tug-favor ${s.pos < -4 ? 'blue' : s.pos > 4 ? 'red' : ''}`}>
            {s.phase === 'play' ? (s.pos < -4 ? "💙 PULLING IN BLUE'S FAVOR!" : s.pos > 4 ? "❤️ RED IS WINNING THE PULL!" : '⚖️ DEAD EVEN — PULL!') : '🏟️ Best of 3 rounds — first to drag the flag home wins!'}
          </div>
        </div>
        <div className="tug-panel red">
          <b>🔴 RED TEAM</b>
          <div className="tug-panel-row"><span>{RED_TEAM.join(', ')}</span><span>{difficulty.toUpperCase()}</span></div>
          <div className="tug-bar red"><i style={{ width: redPower + '%' }} /></div>
          <small>{redPower}% power · {s.phase === 'play' ? 'STRAINING…' : 'ready'}</small>
        </div>
      </div>

      <main className="tug-stage" onPointerDown={(e) => { if (e.target === e.currentTarget) pull(); }}>
        <div className="tug-stands"><span className="tug-light l" /><span className="tug-light r" /><div className="tug-banner">🏆 GAMEZ ARENA 🏆</div></div>
        <div className="tug-field">
          <div className="tug-mud" />
          <div className="tug-line mid" /><span className="tug-mark" style={{ left: '31%' }}>-2m</span>
          <span className="tug-mark" style={{ left: '49%' }}>0m</span><span className="tug-mark" style={{ left: '67%' }}>+2m</span>
          <div className="tug-line win-b" /><div className="tug-line win-r" />
          <div className="tug-rope" style={{ transform: `translateX(${shift})` }}>
            <span className="tug-flag">🚩</span>
          </div>
          <div className="tug-team blue" style={{ transform: `translateX(${shift})` }}>
            {[you, ...BLUE_TEAM].map((n, i) => figure('blue', i, i === 0 ? '⭐' + n : n)).reverse()}
          </div>
          <div className="tug-team red" style={{ transform: `translateX(${shift})` }}>
            {RED_TEAM.map((n, i) => figure('red', i, n))}
          </div>
          {s.emote && <div className="tug-emote" key={s.emote.k}>{s.emote.e}</div>}
          {s.hit && s.phase === 'play' && <div className={`tug-hit ${s.hit.includes('PERFECT') ? 'perfect' : ''}`} key={s.hitKey}>{s.hit}</div>}
          {s.phase === 'count' && <div className="tug-count" key={s.count}>{s.count}</div>}
        </div>
      </main>

      <footer className="tug-bottom">
        <div className="tug-skills">
          <button disabled={s.phase !== 'play' || cdLeft('anchor') > 0} onClick={() => skill('anchor')}>⚓<b>ANCHOR</b><small>{cdLeft('anchor') ? cdLeft('anchor') + 's' : 'Freeze red'}</small></button>
          <button disabled={s.phase !== 'play' || cdLeft('boost') > 0} onClick={() => skill('boost')}>👟<b>BOOST</b><small>{cdLeft('boost') ? cdLeft('boost') + 's' : 'Full stamina'}</small></button>
          <button disabled={s.phase !== 'play' || cdLeft('rush') > 0} onClick={() => skill('rush')}>🏃<b>RUSH</b><small>{cdLeft('rush') ? cdLeft('rush') + 's' : 'Team surge'}</small></button>
          <div className="tug-emotes">{['😂', '🔥', '💪'].map((e) => <button key={e} onClick={() => { G.current.emote = { e, k: Date.now() }; snd('playHover'); push(); }}>{e}</button>)}</div>
        </div>

        <div className="tug-pull-wrap">
          <div className="tug-timing" title="Tap when the marker is in the green zone!">
            <span className="tug-sweet" /><span className="tug-good" />
            <i className="tug-marker" style={{ left: `${s.timing * 100}%` }} />
          </div>
          <div className="tug-tap-label">{s.phase === 'play' ? 'TAP TAP TAP! 🎯 green = PERFECT' : 'Get ready…'}</div>
          <button className="tug-pull" disabled={s.phase !== 'play'} onPointerDown={(e) => { e.preventDefault(); pull(); }}>
            PULL!<small>[SPACEBAR / TAP]</small>
          </button>
          <div className="tug-stamina"><span>⚡ Stamina</span><div className="tug-bar stamina"><i style={{ width: s.stamina + '%', background: s.stamina < 20 ? '#ef4444' : undefined }} /></div><b>{Math.round(s.stamina)}%</b></div>
        </div>

        <div className="tug-stats">
          <div>🚀 Tap speed <b>{bpm} BPM</b></div>
          <div>🔥 Pull power <b>{Math.round(620 + s.combo * 38 + s.stamina * 2.2)} kg</b></div>
          <div>👆 Total taps <b>{s.taps}</b></div>
          <div>🏆 Rounds <b>{s.wins[0]} – {s.wins[1]}</b></div>
        </div>
      </footer>

      {(s.phase === 'menu' || s.phase === 'roundEnd' || s.phase === 'matchEnd') && (
        <div className="tug-modal">
          {(s.roundWinner === 0 && s.phase !== 'menu') && <div className="tug-confetti">{confetti.map((c, i) => <i key={i} style={{ left: c.left + '%', animationDelay: c.delay + 's', background: `hsl(${c.hue} 90% 55%)` }} />)}</div>}
          <div className="tug-card">
            {s.phase === 'menu' && <>
              <div className="tug-big">🪢</div><h3>Tug of War</h3>
              <p>🔵 You + 4 teammates vs 🔴 5 red bots.<br />Tap <b>PULL</b> / mash <b>SPACE</b> — hit the 🎯 green zone for <b>PERFECT ⚡</b> pulls. Drag the flag 🚩 to your line. Best of 3!</p>
              <div className="tug-diff">{Object.entries(DIFF).map(([k, v]) => <button key={k} className={difficulty === k ? 'sel' : ''} onClick={() => setDifficulty(k)}>{v.label}</button>)}</div>
              <button className="tug-start" onClick={startMatch}>▶ START MATCH</button>
            </>}
            {s.phase === 'roundEnd' && <>
              <div className="tug-big">{s.roundWinner === 0 ? '🎉' : '😖'}</div>
              <h3>{s.roundWinner === 0 ? 'Blue wins the round!' : 'Red wins the round'}</h3>
              <p>Score 🔵 {s.wins[0]} – {s.wins[1]} 🔴 · {s.taps} taps</p>
              <button className="tug-start" onClick={() => startRound(s.round + 1, [...s.wins])}>▶ Round {s.round + 1}</button>
            </>}
            {s.phase === 'matchEnd' && <>
              <div className="tug-big">{s.roundWinner === 0 ? '🏆' : '💔'}</div>
              <h3>{s.roundWinner === 0 ? 'CHAMPIONS! Blue wins!' : 'Red takes the match'}</h3>
              <p>Final 🔵 {s.wins[0]} – {s.wins[1]} 🔴 · {s.taps} taps · {bpm} BPM peak pace</p>
              <div className="tug-diff">
                <button className="sel" onClick={startMatch}>↻ Play again</button>
                <button onClick={onHome}>← Home</button>
              </div>
            </>}
          </div>
        </div>
      )}
    </div>
  );
}
