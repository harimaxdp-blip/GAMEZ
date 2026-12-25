let ctx, out, muted = false, ambient = [];
function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    // short room echo
    const rev = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * 0.6, ctx.sampleRate), wet = ctx.createGain();
    for (let c = 0; c < 2; c++) ir.getChannelData(c).forEach((_, i, d) => { d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; });
    rev.buffer = ir; wet.gain.value = 0.25; out.connect(rev).connect(wet).connect(ctx.destination);
  }
  ctx.resume();
  return ctx;
}
function env(src, node, vol, delay, dur) {
  const t = ctx.currentTime + delay, g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  node.connect(g).connect(out); src.start(t); src.stop(t + dur);
}
function tone(from, to, dur, vol, delay = 0, type = 'sine') {
  if (muted || !ctx) return;
  const o = ctx.createOscillator(), t = ctx.currentTime + delay;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  env(o, o, vol, delay, dur);
}
function noise(freq, dur, vol, delay = 0, type = 'bandpass') {
  if (muted || !ctx) return;
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
  b.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1; });
  s.buffer = b; f.type = type; f.frequency.value = freq; s.connect(f);
  env(s, f, vol, delay, dur);
}
export const audio = {
  unlock: ac,
  setMuted: (m) => { muted = m; },
  playHover: () => tone(1500, 1200, 0.03, 0.03),
  playClick: () => { noise(2600, 0.05, 0.5); tone(320, 90, 0.12, 0.35, 0.01); },
  playChomp: () => {
    noise(700, 0.12, 0.3, 0, 'lowpass');
    tone(150, 32, 0.45, 0.9, 0.1);
    [0.1, 0.16, 0.23].forEach((d, i) => noise(1800 - i * 450, 0.09, 0.8, d));
    tone(95, 55, 0.8, 0.25, 0.28, 'sawtooth'); noise(240, 0.8, 0.5, 0.28, 'lowpass');
  },
  playEliminated: () => [220, 175, 116].forEach((f, i) => tone(f, f * 0.9, 0.35, 0.2, 0.9 + i * 0.22, 'triangle')),
  playWin: () => [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, f, 0.8, 0.18, i * 0.12, 'triangle'); noise(6000, 0.15, 0.08, i * 0.12, 'highpass'); }),
  setMusic(on) {
    ambient.forEach(clearInterval); ambient = [];
    if (!on) return;
    ac();
    ambient = [
      setInterval(() => [0, 0.07, 0.14].forEach((d) => tone(4200, 4100, 0.04, 0.03, d)), 900),
      setInterval(() => tone(180, 120, 0.18, 0.12, 0, 'triangle'), 3700),
    ];
  },
};
