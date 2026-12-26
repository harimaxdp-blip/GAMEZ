// Scary synth sound engine — 100% WebAudio, NO mp3 files needed.
// (The old version loaded /sounds/*.mp3 which don't exist in the project,
//  so every sound silently fell back or double-played. This one always works.)
//
// API used by Match.jsx / CrocGame.jsx:
//   audio.unlock()        call on first tap/click (browser autoplay rule)
//   audio.setMuted(bool)
//   audio.playHover()     tiny tick
//   audio.playSuspense()  horror riser on EVERY tooth press, instant
//   audio.playClick()     safe tooth: suspense resolves into a soft click
//   audio.playChomp()     fault tooth: jaw slam + crunch + sub thump
//   audio.playEliminated() dark sting when a player is out
//   audio.playWin()       winner fanfare
//   audio.setMusic(bool)  swamp night ambience (crickets + low drone)
//   audio.isMuted() / toggleMuted()   mute persists in localStorage
// UI/platform: uiHover uiClick uiBack uiSelect pop coin countdown(step)
//   tick turn join leave success error win2 lose draw

let ctx = null;
let master = null;
// Mute is persisted so the player's choice survives reloads.
const MUTE_KEY = 'gamez-muted';
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } })();
let ambientTimers = [];

function ac() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    ctx = new Ctx();
    // Compressor keeps the chomp loud without clipping phone speakers.
    master = ctx.createDynamicsCompressor();
    master.threshold.value = -18;
    master.ratio.value = 8;
    master.connect(ctx.destination);
    // Short dark echo for the swamp feel.
    const rev = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 0.7);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
    }
    rev.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    master.connect(rev);
    rev.connect(wet);
    wet.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

function env(node, vol, delay, dur, attack = 0.008) {
  const t = ctx.currentTime + delay;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  node.connect(g);
  g.connect(master);
  return g;
}

function tone(from, to, dur, vol, delay = 0, type = 'sine', attack) {
  if (muted || !ctx) return;
  const o = ctx.createOscillator();
  const t = ctx.currentTime + delay;
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, from), t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  env(o, vol, delay, dur, attack);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(freq, dur, vol, delay = 0, type = 'bandpass', q = 1) {
  if (muted || !ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  src.connect(f);
  env(f, vol, delay, dur);
  src.start(ctx.currentTime + delay);
  src.stop(ctx.currentTime + delay + dur + 0.05);
}

export const audio = {
  unlock: ac,
  setMuted(m) {
    muted = !!m;
    try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* private mode */ }
    if (muted) audio.setMusic(false);
  },
  toggleMuted() { audio.setMuted(!muted); return muted; },
  isMuted: () => muted,

  playHover() {
    tone(1500, 1150, 0.035, 0.025);
  },

  // Instant horror riser the moment a tooth is touched: low string-like
  // swell + breath noise + heartbeat thump. Safe or fault, every press
  // feels dangerous; the result sound lands right after.
  playSuspense() {
    if (!ac()) return;
    tone(98, 147, 0.34, 0.16, 0, 'sawtooth', 0.12); // rising dread
    tone(104, 156, 0.34, 0.1, 0, 'sawtooth', 0.12); // detuned twin = unease
    noise(900, 0.3, 0.05, 0, 'bandpass', 2); // breath
    tone(58, 40, 0.16, 0.5, 0.02); // heartbeat 1
    tone(52, 36, 0.14, 0.35, 0.2); // heartbeat 2
  },

  // Safe tooth: mechanical click + relieved exhale.
  playClick() {
    if (!ac()) return;
    noise(2600, 0.05, 0.4);
    tone(320, 90, 0.12, 0.3, 0.01);
    noise(600, 0.25, 0.06, 0.05, 'lowpass'); // phew…
  },

  // Fault tooth: jaw slam, teeth crunch, sub-bass thump, growl.
  playChomp() {
    if (!ac()) return;
    noise(500, 0.14, 0.7, 0, 'lowpass'); // jaw whoosh-slam
    tone(160, 30, 0.5, 0.95, 0.02); // sub thump
    [0.03, 0.1, 0.17].forEach((d, i) => noise(2000 - i * 500, 0.09, 0.75, d, 'bandpass', 3)); // crunch
    tone(82, 49, 0.9, 0.3, 0.15, 'sawtooth', 0.05); // growl
    noise(220, 0.9, 0.3, 0.15, 'lowpass');
    tone(1244, 622, 0.5, 0.06, 0.05, 'triangle'); // horror sting overtone
  },

  playEliminated() {
    if (!ac()) return;
    [220, 175, 131, 98].forEach((f, i) => tone(f, f * 0.94, 0.45, 0.22, i * 0.24, 'triangle', 0.02));
    tone(49, 33, 1.4, 0.4, 0.7); // deep final thump
  },

  // "dun dun dun" drum hits, then a rising finish.
  winDrums() {
    if (!ac()) return;
    [0, 0.22, 0.44, 0.66, 0.88, 1.1].forEach((d, i) => {
      tone(150 + i * 12, 50, 0.2, 0.35, d, 'sine');
      tone(262 + i * 40, 262 + i * 40, 0.18, 0.14, d, 'sawtooth');
    });
    [523, 659, 784, 1047].forEach((f) => tone(f, f, 1.1, 0.12, 1.36, 'triangle'));
  },

  playWin() {
    if (!ac()) return;
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      tone(f, f, 0.8, 0.18, i * 0.12, 'triangle');
      noise(6000, 0.15, 0.06, i * 0.12, 'highpass');
    });
  },

  // ---- UI / platform sounds (synth, no files) ----
  // All respect mute; all unlock the context on the user gesture that
  // triggered them, so callers never need a separate unlock() first.
  uiHover() { if (!ac()) return; tone(1320, 1180, 0.04, 0.03); },
  uiClick() {
    if (!ac()) return;
    noise(3200, 0.03, 0.16);
    tone(720, 520, 0.07, 0.12, 0, 'triangle');
  },
  uiBack() {
    if (!ac()) return;
    tone(560, 340, 0.13, 0.13, 0, 'triangle');
    noise(1800, 0.04, 0.08, 0.01);
  },
  uiSelect() { // game-card / big choice pick: bright two-note confirm
    if (!ac()) return;
    tone(659, 659, 0.1, 0.14, 0, 'triangle');
    tone(988, 988, 0.18, 0.16, 0.07, 'triangle');
    noise(5200, 0.08, 0.05, 0.07, 'highpass');
  },
  pop() { if (!ac()) return; tone(620, 170, 0.11, 0.22); noise(900, 0.05, 0.1, 0, 'lowpass'); },
  coin() {
    if (!ac()) return;
    tone(988, 988, 0.08, 0.14, 0, 'square');
    tone(1319, 1319, 0.28, 0.14, 0.07, 'square');
  },
  // countdown(step): 3/2/1 = short beep (rising), 0 = long GO tone.
  countdown(step = 3) {
    if (!ac()) return;
    if (step <= 0) { tone(1047, 1047, 0.45, 0.22, 0, 'triangle'); noise(6000, 0.2, 0.05, 0, 'highpass'); }
    else tone(440 + (3 - Math.min(step, 3)) * 110, 440 + (3 - Math.min(step, 3)) * 110, 0.16, 0.18, 0, 'triangle');
  },
  tick() { if (!ac()) return; tone(1568, 1568, 0.05, 0.09, 0, 'square'); },
  turn() { if (!ac()) return; tone(784, 1047, 0.16, 0.15, 0, 'triangle'); },
  join() { if (!ac()) return; [523, 784].forEach((f, i) => tone(f, f, 0.16, 0.13, i * 0.08, 'triangle')); },
  leave() { if (!ac()) return; [784, 523].forEach((f, i) => tone(f, f, 0.16, 0.11, i * 0.08, 'triangle')); },
  success() { if (!ac()) return; [659, 880, 1175].forEach((f, i) => tone(f, f, 0.22, 0.14, i * 0.09, 'triangle')); },
  error() {
    if (!ac()) return;
    tone(196, 185, 0.18, 0.16, 0, 'square');
    tone(185, 174, 0.24, 0.16, 0.14, 'square');
  },
  // Bigger arena win (playWin stays for the croc fanfare).
  win2() {
    if (!ac()) return;
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => {
      tone(f, f, 0.5, 0.17, i * 0.13, 'triangle');
      tone(f / 2, f / 2, 0.5, 0.08, i * 0.13, 'sine');
    });
    [0, 0.26, 0.52, 0.78].forEach((d) => noise(6500, 0.18, 0.05, d, 'highpass'));
  },
  lose() {
    if (!ac()) return;
    [392, 370, 349, 311].forEach((f, i) => tone(f, f * 0.97, 0.42, 0.16, i * 0.22, 'triangle', 0.02));
    tone(98, 65, 0.9, 0.2, 0.85);
  },
  draw() { if (!ac()) return; [440, 440].forEach((f, i) => tone(f, f, 0.3, 0.14, i * 0.24, 'triangle')); },

  // Swamp night: crickets + distant frog + very low drone.
  setMusic(on) {
    ambientTimers.forEach(clearInterval);
    ambientTimers = [];
    if (!on || muted || !ac()) return;
    ambientTimers = [
      setInterval(() => [0, 0.07, 0.14].forEach((d) => tone(4300, 4150, 0.04, 0.022, d)), 1100),
      setInterval(() => tone(140, 90, 0.22, 0.1, 0, 'triangle'), 4200),
      setInterval(() => tone(55, 55, 2.4, 0.045, 0, 'sine', 0.8), 2600),
    ];
  },
};
