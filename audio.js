let ctx = null, out = null, noise = null, muted = false;
export function start() {
  if (ctx) return;
  ctx = new AudioContext();
  out = ctx.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const air = ctx.createBufferSource(); air.buffer = noise; air.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 130;
  const ag = ctx.createGain(); ag.gain.value = 0.22; air.connect(lp).connect(ag).connect(out); air.start();
  for (const [f, v] of [[55, 0.035], [55.4, 0.03], [110, 0.008], [41, 0.03]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; g.gain.value = v; o.connect(g).connect(out); o.start();
  }
}
export const isMuted = () => muted;
export function toggle() { muted = !muted; if (out) out.gain.value = muted ? 0 : 0.8; return muted; }
function hit(freq, q, vol, len, type = 'bandpass', at = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + len);
}
function tone(freq, to, vol, len, at = 0, type = 'sine') {
  if (!ctx) return;
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len);
}
export const sfx = {
  dice: (i) => { hit(1500 + Math.random() * 700, 3, 0.7 - i * 0.18, 0.05); tone(210, 90, 0.25 - i * 0.06, 0.06); },
  place: () => { hit(500, 1.2, 0.8, 0.09); tone(120, 55, 0.5, 0.13); },
  slam: () => { hit(900, 0.7, 1.1, 0.06); hit(210, 0.8, 1.4, 0.16, 'lowpass'); tone(105, 42, 0.8, 0.2); },
  card: () => hit(3200, 0.8, 0.16, 0.08),
  click: () => hit(1900, 4, 0.2, 0.03),
  no: () => { tone(150, 110, 0.2, 0.12); },
  bang: () => { for (const [i, a] of [0, 0.28, 0.5].entries()) { hit(170, 0.8, 1.6 - i * 0.3, 0.32, 'lowpass', a); tone(75, 34, 0.8, 0.35, a); } hit(700, 9, 0.5, 0.5, 'bandpass', 0.02); tone(58, 44, 0.25, 1.6, 0.6, 'sawtooth'); },
  end: () => { tone(92, 40, 0.6, 2.4); hit(120, 0.7, 1.2, 1.4, 'lowpass'); },
};
