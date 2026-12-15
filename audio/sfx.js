import { getCtx, getBus, noise, audioReady } from './engine.js';
import { state } from '../core/store.js';

// Every sound in the OS is built here from oscillators, filtered noise and envelopes.
// No sample files. Pitch helpers take semitone offsets so combos can climb musically.

const st = (n) => Math.pow(2, n / 12);
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
export const penta = (i) => PENTA[Math.max(0, i) % PENTA.length] + 12 * Math.floor(Math.max(0, i) / PENTA.length);

let lastHover = 0;
let voices = 0;
const MAX_VOICES = 48;

function env(g, t, a, peak, d, sustain = 0, r = 0.05) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
  if (sustain > 0) {
    g.gain.exponentialRampToValueAtTime(Math.max(peak * sustain, 0.0002), t + a + d);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d + r);
  } else {
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }
}

function track(node, dur) {
  voices++;
  setTimeout(() => { voices--; }, dur * 1000 + 60);
  node.stop?.(getCtx().currentTime + dur + 0.02);
}

function can() { return audioReady() && voices < MAX_VOICES; }
const ok = (...v) => v.every(Number.isFinite);

export function tone({ freq = 440, type = 'sine', a = 0.004, d = 0.15, vol = 0.3, bus = 'sfx', when = 0, slide = 0, detune = 0, sustain = 0, r = 0.05, filter = 0, q = 1, pan = 0 }) {
  if (!can() || !ok(freq, when, vol)) return;
  const ctx = getCtx();
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + a + d);
  o.detune.value = detune;
  let node = o;
  if (filter) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filter;
    f.Q.value = q;
    node.connect(f);
    node = f;
  }
  node.connect(g);
  let out = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p);
    out = p;
  }
  out.connect(getBus(bus));
  env(g, t, a, vol, d, sustain, r);
  o.start(t);
  track(o, when + a + d + r + 0.05);
}

export function hiss({ a = 0.002, d = 0.1, vol = 0.2, bus = 'sfx', when = 0, type = 'bandpass', freq = 2000, q = 1, sweep = 0, rate = 1, pan = 0 }) {
  if (!can() || !ok(freq, when, vol)) return;
  const ctx = getCtx();
  const t = ctx.currentTime + when;
  const s = ctx.createBufferSource();
  s.buffer = noise();
  s.playbackRate.value = rate;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(Math.max(40, freq * sweep), t + a + d);
  f.Q.value = q;
  const g = ctx.createGain();
  s.connect(f).connect(g);
  let out = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p);
    out = p;
  }
  out.connect(getBus(bus));
  env(g, t, a, vol, d);
  s.start(t, Math.random() * 1.5);
  track(s, when + a + d + 0.05);
}

const clickPacks = {
  default: (v) => { tone({ freq: 1800, type: 'square', d: 0.018, vol: 0.06 * v, bus: 'ui', filter: 4000 }); hiss({ d: 0.02, vol: 0.05 * v, freq: 5000, q: 2, bus: 'ui' }); },
  wood: (v) => { tone({ freq: 620, type: 'triangle', d: 0.05, vol: 0.18 * v, bus: 'ui', slide: 0.7 }); hiss({ d: 0.015, vol: 0.06 * v, freq: 1500, q: 4, bus: 'ui' }); },
  crystal: (v) => { tone({ freq: 2637, d: 0.25, vol: 0.06 * v, bus: 'ui' }); tone({ freq: 3951, d: 0.18, vol: 0.03 * v, bus: 'ui', when: 0.01 }); },
  typewriter: (v) => { hiss({ d: 0.03, vol: 0.18 * v, freq: 3200, q: 6, bus: 'ui' }); tone({ freq: 160, type: 'square', d: 0.02, vol: 0.05 * v, bus: 'ui', filter: 900 }); },
};

export const sfx = {
  click(v = 1) {
    const pack = state.game.owned.includes('sound:' + state.settings.clickPack) ? state.settings.clickPack : 'default';
    (clickPacks[pack] || clickPacks.default)(v);
  },
  hover() {
    const now = performance.now();
    if (now - lastHover < 45) return;
    lastHover = now;
    tone({ freq: 2400 + Math.random() * 300, d: 0.02, vol: 0.018, bus: 'ui' });
  },
  pop(combo = 0, pan = 0) {
    const f = 330 * st(penta(combo));
    tone({ freq: f * 1.6, slide: 0.45, d: 0.07, vol: 0.28, type: 'sine', pan });
    hiss({ d: 0.03, vol: 0.12, freq: 2600, q: 1.2, pan });
    if (combo > 8) tone({ freq: f * 2, d: 0.12, vol: 0.05, type: 'triangle', when: 0.03, pan });
  },
  bigPop(combo = 0) {
    const f = 110 * st(penta(combo));
    tone({ freq: f * 2, slide: 0.25, d: 0.3, vol: 0.35 });
    hiss({ d: 0.25, vol: 0.18, freq: 900, sweep: 0.3, q: 0.7 });
    tone({ freq: f * 4, d: 0.4, vol: 0.06, type: 'triangle', when: 0.02 });
  },
  whoosh(up = true, vol = 0.14) {
    hiss({ a: 0.06, d: 0.22, vol, freq: up ? 400 : 3000, sweep: up ? 6 : 0.15, q: 1.5 });
  },
  open() {
    tone({ freq: 392, d: 0.08, vol: 0.12, type: 'triangle', slide: 1.5 });
    tone({ freq: 784, d: 0.12, vol: 0.06, when: 0.05 });
    hiss({ a: 0.03, d: 0.12, vol: 0.06, freq: 900, sweep: 4, q: 2 });
  },
  close() {
    for (let i = 0; i < 4; i++) tone({ freq: 1200 + Math.random() * 1600, d: 0.04, vol: 0.05, when: i * 0.025 });
    hiss({ d: 0.12, vol: 0.12, freq: 3000, sweep: 0.4, q: 0.8 });
  },
  minimize() {
    hiss({ a: 0.02, d: 0.25, vol: 0.12, freq: 2500, sweep: 0.12, q: 3 });
    tone({ freq: 700, slide: 0.3, d: 0.22, vol: 0.08, type: 'triangle' });
  },
  thud(vol = 0.3) {
    tone({ freq: 90, slide: 0.5, d: 0.16, vol });
    hiss({ d: 0.05, vol: vol * 0.4, freq: 400, q: 1 });
  },
  gear(v = 1) {
    hiss({ d: 0.012, vol: 0.14 * v, freq: 4200 + Math.random() * 800, q: 8, bus: 'ui' });
    tone({ freq: 240, type: 'square', d: 0.01, vol: 0.03 * v, filter: 1200, bus: 'ui' });
  },
  knack(v = 1) {
    hiss({ d: 0.008, vol: 0.3 * v, freq: 2800, q: 3, bus: 'ui' });
    tone({ freq: 1100, type: 'square', d: 0.006, vol: 0.05 * v, bus: 'ui' });
    hiss({ d: 0.03, vol: 0.06 * v, freq: 800, q: 2, bus: 'ui', when: 0.008 });
  },
  toggle(on) {
    tone({ freq: on ? 880 : 520, d: 0.05, vol: 0.12, type: 'triangle', slide: on ? 1.3 : 0.8, bus: 'ui' });
    hiss({ d: 0.01, vol: 0.12, freq: 3500, q: 4, bus: 'ui' });
  },
  glitter(n = 6) {
    for (let i = 0; i < n; i++) tone({ freq: 2000 + Math.random() * 3000, d: 0.12, vol: 0.035, when: i * 0.035, pan: Math.random() * 2 - 1 });
  },
  coin() {
    tone({ freq: 988, d: 0.07, vol: 0.12, type: 'square', filter: 5000 });
    tone({ freq: 1319, d: 0.25, vol: 0.12, type: 'square', filter: 5000, when: 0.07 });
  },
  bass(freq = 55, vol = 0.45) {
    tone({ freq: freq * 2, slide: 0.5, d: 0.5, vol, filter: 600 });
    tone({ freq, d: 0.6, vol: vol * 0.6, type: 'triangle' });
  },
  drop() {
    tone({ freq: 120, slide: 0.25, a: 0.01, d: 1.2, vol: 0.6 });
    tone({ freq: 60, d: 1.4, vol: 0.5, type: 'triangle' });
    hiss({ a: 0.01, d: 0.8, vol: 0.2, freq: 300, sweep: 0.3, q: 0.7 });
  },
  riser(dur = 2, bus = 'sfx') {
    hiss({ a: dur * 0.95, d: 0.05, vol: 0.18, freq: 300, sweep: 20, q: 3, bus });
    tone({ freq: 200, slide: 8, a: dur * 0.95, d: 0.05, vol: 0.06, type: 'sawtooth', filter: 3000, bus });
  },
  ratchet(n = 10, bus = 'sfx') {
    for (let i = 0; i < n; i++) hiss({ d: 0.01, vol: 0.12, freq: 3000 + i * 180, q: 10, when: i * 0.03, bus });
  },
  water() {
    const f = 500 + Math.random() * 700;
    tone({ freq: f, slide: 2.4, d: 0.09, vol: 0.12, a: 0.003 });
    tone({ freq: f * 1.5, slide: 1.8, d: 0.06, vol: 0.04, when: 0.02 });
  },
  slice(pitch = 0) {
    hiss({ a: 0.005, d: 0.16, vol: 0.2, freq: 5000 * st(pitch), sweep: 0.3, q: 3, type: 'highpass' });
    tone({ freq: 1600 * st(pitch), slide: 0.6, d: 0.12, vol: 0.05, type: 'sawtooth', filter: 6000 });
  },
  shatter() {
    for (let i = 0; i < 8; i++) tone({ freq: 2500 + Math.random() * 4000, d: 0.05 + Math.random() * 0.1, vol: 0.04, when: Math.random() * 0.12, pan: Math.random() * 2 - 1 });
    hiss({ d: 0.3, vol: 0.12, freq: 6000, q: 0.5, type: 'highpass' });
  },
  clack(v = 1, pitch = 0) {
    tone({ freq: 900 * st(pitch), type: 'triangle', d: 0.04, vol: 0.18 * v, slide: 0.6 });
    hiss({ d: 0.015, vol: 0.1 * v, freq: 2000 * st(pitch), q: 5 });
  },
  error() {
    tone({ freq: 220, type: 'square', d: 0.18, vol: 0.1, filter: 1600 });
    tone({ freq: 165, type: 'square', d: 0.28, vol: 0.1, filter: 1600, when: 0.16 });
  },
  boot() {
    const notes = [0, 7, 12, 16, 19];
    notes.forEach((n, i) => tone({ freq: 196 * st(n), type: 'triangle', a: 0.02, d: 0.9, vol: 0.13, when: i * 0.07, sustain: 0.4, r: 0.6 }));
    tone({ freq: 49, d: 1.2, vol: 0.4, type: 'sine', a: 0.01 });
    hiss({ a: 0.4, d: 0.6, vol: 0.06, freq: 600, sweep: 6, q: 1 });
  },
  levelUp() {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => tone({ freq: 523 * st(n), type: 'square', d: 0.12, vol: 0.07, when: i * 0.06, filter: 4000 }));
    tone({ freq: 523 * st(24), d: 0.6, vol: 0.08, type: 'triangle', when: 0.45, sustain: 0.5, r: 0.4 });
  },
  fanfare() {
    const seq = [[0, 0.1], [0, 0.1], [0, 0.1], [5, 0.35], [9, 0.18], [12, 0.6]];
    let t = 0;
    seq.forEach(([n, d]) => {
      tone({ freq: 392 * st(n), type: 'sawtooth', d, vol: 0.06, when: t, filter: 2500 });
      tone({ freq: 392 * st(n + 7), type: 'triangle', d, vol: 0.04, when: t });
      t += d * 0.9;
    });
  },
  combo(n) {
    tone({ freq: 440 * st(penta(n)), type: 'square', d: 0.06, vol: 0.05, filter: 3500 });
  },
  denied() {
    tone({ freq: 140, type: 'sawtooth', d: 0.12, vol: 0.08, filter: 800 });
    tone({ freq: 132, type: 'sawtooth', d: 0.16, vol: 0.08, filter: 800, when: 0.1 });
  },
  blip(n = 0, vol = 0.1, bus = 'sfx') {
    tone({ freq: 440 * st(n), type: 'square', d: 0.05, vol, filter: 3000, bus });
  },
};

export { st };
