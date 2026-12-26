let ctx;
export let muted = false;
export const setMuted = (m) => { muted = m; };
export const unlock = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); };
function tone(from, to, dur, type = 'sine', vol = 0.2, delay = 0) {
  if (muted || !ctx) return;
  const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
}
function noise(dur, vol) {
  if (muted || !ctx) return;
  const b = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate), d = b.getChannelData(0);
  d.forEach((_, i) => { d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; });
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = b; g.gain.value = vol; s.connect(g).connect(ctx.destination); s.start();
}
export const pop = () => tone(650, 180, 0.12);
export const swoosh = () => tone(200, 900, 0.3, 'triangle', 0.15);
export const chomp = () => { noise(0.35, 0.9); tone(220, 35, 0.6, 'sawtooth', 0.55); tone(90, 30, 0.7, 'square', 0.35); };
export const fanfare = () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.6, 'triangle', 0.2, 0.7 + i * 0.14));
