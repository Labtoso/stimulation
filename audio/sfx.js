import { getCtx, getBus, getSend, noise, audioReady } from './engine.js';
import { state } from '../core/store.js';

// Every sound in the OS is built here from oscillators, filtered noise and envelopes.
// No samples. A sound is usually a noise tick, a pitched body and a tail into the
// shared reverb. Pitch and level wobble a little so repeats do not wear out.

const st = (n) => Math.pow(2, n / 12);
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36];
export const penta = (i) => PENTA[Math.max(0, i) % PENTA.length] + 12 * Math.floor(Math.max(0, i) / PENTA.length);
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const major = (i) => MAJOR[((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
const rr = (a, b) => a + Math.random() * (b - a);
const jit = (x, amt) => x * (1 + (Math.random() * 2 - 1) * amt);

let lastHover = 0;
let SCALE = 1;
export const voiceCount = () => voices;
let voices = 0;
const MAX_VOICES = 40;

// how much each bus sends to the room, and how much pitch wobble it gets by default
const SEND = { sfx: 0.1, ui: 0.03, music: 0.08, overload: 0.04, ambient: 0.3 };
const HUM = { sfx: 0, ui: 0, music: 0, overload: 0, ambient: 0 };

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

function out(ctx, g, bus, pan, verb) {
  let node = g;
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p);
    node = p;
  }
  node.connect(getBus(bus));
  const amt = verb ?? SEND[bus] ?? 0.1;
  const send = getSend();
  if (amt > 0 && send) {
    const s = ctx.createGain();
    s.gain.value = amt;
    node.connect(s).connect(send);
  }
}

export function tone({ freq = 440, type = 'sine', a = 0.004, d = 0.15, vol = 0.3, bus = 'sfx', when = 0, slide = 0, detune = 0, sustain = 0, r = 0.05, filter = 0, q = 1, pan = 0, verb, hum, fenv = 0 }) {
  if (!can() || !ok(freq, when, vol)) return;
  const ctx = getCtx();
  const t = ctx.currentTime + when;
  vol *= SCALE;
  const h = hum ?? HUM[bus] ?? 0;
  if (h) { freq = jit(freq, h); vol = jit(vol, h * 6); }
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
    f.Q.value = q;
    // fenv: filter starts this many times higher and closes over the note (a "pluck")
    if (fenv) {
      f.frequency.setValueAtTime(Math.min(18000, filter * fenv), t);
      f.frequency.exponentialRampToValueAtTime(filter, t + a + d * 0.6);
    } else f.frequency.value = filter;
    node.connect(f);
    node = f;
  }
  node.connect(g);
  out(ctx, g, bus, pan, verb);
  env(g, t, a, vol, d, sustain, r);
  o.start(t);
  track(o, when + a + d + r + 0.05);
}

export function hiss({ a = 0.002, d = 0.1, vol = 0.2, bus = 'sfx', when = 0, type = 'bandpass', freq = 2000, q = 1, sweep = 0, rate = 1, pan = 0, verb }) {
  if (!can() || !ok(freq, when, vol)) return;
  vol *= SCALE;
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
  out(ctx, g, bus, pan, verb);
  env(g, t, a, vol, d);
  s.start(t, Math.random() * 1.5);
  track(s, when + a + d + 0.05);
}

// Two-operator FM: glassy bells, coins, sparkles.
export function bell({ freq = 880, ratio = 3.5, index = 2, d = 0.6, vol = 0.12, bus = 'sfx', when = 0, pan = 0, verb, a = 0.002 }) {
  if (!can() || !ok(freq, when, vol)) return;
  vol *= SCALE;
  const ctx = getCtx();
  const t = ctx.currentTime + when;
  const car = ctx.createOscillator();
  const mod = ctx.createOscillator();
  const mg = ctx.createGain();
  const g = ctx.createGain();
  car.frequency.value = freq;
  mod.frequency.value = freq * ratio;
  mg.gain.setValueAtTime(freq * index, t);
  mg.gain.exponentialRampToValueAtTime(Math.max(1, freq * index * 0.05), t + d * 0.7);
  mod.connect(mg).connect(car.frequency);
  car.connect(g);
  out(ctx, g, bus, pan, verb);
  env(g, t, a, vol, d);
  car.start(t); mod.start(t);
  mod.stop(t + a + d + 0.05);
  track(car, when + a + d + 0.05);
}

// building blocks
// tick is a band of noise capped below 5.5 kHz: crisp, but no hiss on small speakers
const tick = (vol, freq = 7000, bus = 'sfx', when = 0, pan = 0) => hiss({ d: 0.007, vol: vol * 1.3, freq: Math.min(5500, freq * 0.7), type: 'bandpass', q: 0.6, bus, when, pan, verb: 0 });
const snap = (vol, freq = 3200, q = 1.2, bus = 'sfx', when = 0, pan = 0) => hiss({ d: 0.014, vol, freq, q, bus, when, pan });

const clickPacks = {
  // soft mechanical key: tick, round body, short knock
  default: (v) => {
    tick(0.1 * v, 6500, 'ui');
    tone({ freq: rr(250, 285), slide: 0.55, d: 0.05, vol: 0.34 * v, bus: 'ui' });
    tone({ freq: rr(1500, 1700), type: 'triangle', d: 0.014, vol: 0.05 * v, bus: 'ui', slide: 0.7 });
    snap(0.09 * v, 1900, 3, 'ui');
  },
  wood: (v) => {
    tick(0.05 * v, 5000, 'ui');
    tone({ freq: rr(600, 660), type: 'triangle', d: 0.045, vol: 0.2 * v, bus: 'ui', slide: 0.72 });
    hiss({ d: 0.03, vol: 0.08 * v, freq: 1300, q: 7, bus: 'ui' });
  },
  crystal: (v) => {
    bell({ freq: 2093 * st(Math.floor(rr(0, 3)) * 2), ratio: 2.01, index: 1.2, d: 0.35, vol: 0.06 * v, bus: 'ui', verb: 0.25 });
    tick(0.03 * v, 9000, 'ui');
  },
  typewriter: (v) => {
    hiss({ d: 0.025, vol: 0.2 * v, freq: 3200, q: 5, bus: 'ui' });
    tone({ freq: 150, type: 'square', d: 0.02, vol: 0.05 * v, bus: 'ui', filter: 900 });
    hiss({ d: 0.04, vol: 0.06 * v, freq: 900, q: 2, bus: 'ui', when: 0.018 });
  },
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
    tone({ freq: rr(1900, 2200), type: 'triangle', d: 0.022, vol: 0.2, bus: 'ui', verb: 0, hum: 0.02 });
    tick(0.08, 4000, 'ui');
  },
  // Bubble wrap. Real bubbles go up in pitch as they burst, so the body slides upwards.
  pop(combo = 0, pan = 0) {
    const f = 420 * st(Math.min(30, penta(combo)));
    snap(0.24, rr(2400, 3600), 0.9, 'sfx', 0, pan);
    tick(0.08, 6000, 'sfx', 0, pan);
    tone({ freq: f, slide: rr(1.7, 2.1), a: 0.002, d: 0.06, vol: 0.26, pan, verb: 0.12 });
    tone({ freq: f * 2, type: 'triangle', d: 0.12, vol: 0.035 + Math.min(0.04, combo * 0.003), when: 0.012, pan, hum: 0.002 });
  },
  bigPop(combo = 0) {
    const f = 110 * st(penta(combo));
    tone({ freq: 150, slide: 0.3, a: 0.002, d: 0.28, vol: 0.34 });
    hiss({ d: 0.16, vol: 0.2, freq: 1200, type: 'lowpass', q: 0.8 });
    snap(0.25, 3000, 0.7);
    tone({ freq: 420, type: 'triangle', slide: 0.5, d: 0.07, vol: 0.12 });
    tone({ freq: f * 2, slide: 1.8, d: 0.12, vol: 0.12 });
    bell({ freq: f * 8, ratio: 1.5, index: 1, d: 0.5, vol: 0.04, when: 0.03, verb: 0.4 });
  },
  whoosh(up = true, vol = 0.14) {
    // bandpass noise gets quiet fast at high Q, so the level is boosted here
    const v = vol * 3.8;
    hiss({ a: 0.05, d: 0.2, vol: v, freq: up ? 500 : 2400, sweep: up ? 4 : 0.22, q: 1.2, pan: up ? -0.4 : 0.4, verb: 0.1 });
    hiss({ a: 0.08, d: 0.18, vol: v * 0.6, freq: up ? 900 : 1500, sweep: up ? 3.5 : 0.28, q: 1.6, pan: up ? 0.4 : -0.4, when: 0.02, verb: 0.1 });
    tone({ freq: up ? 260 : 600, slide: up ? 2.2 : 0.4, a: 0.03, d: 0.16, vol: v * 0.22, type: 'triangle', hum: 0 });
  },
  open() {
    tone({ freq: 330, slide: 2, d: 0.09, vol: 0.14, a: 0.003 });
    bell({ freq: 1319, ratio: 2, index: 0.8, d: 0.3, vol: 0.05, when: 0.05, bus: 'ui', verb: 0.3 });
    hiss({ a: 0.03, d: 0.1, vol: 0.1, freq: 900, sweep: 4, q: 1.5 });
    tick(0.05, 5000);
  },
  close() {
    snap(0.2, 2200, 1);
    tone({ freq: 700, slide: 0.4, d: 0.09, vol: 0.16, type: 'triangle' });
    tone({ freq: 180, slide: 0.6, d: 0.07, vol: 0.2 });
    for (let i = 0; i < 3; i++) bell({ freq: rr(2000, 3400), ratio: 2.4, index: 1, d: 0.12, vol: 0.035, when: 0.02 + i * 0.03, pan: rr(-0.6, 0.6) });
  },
  minimize() {
    hiss({ a: 0.01, d: 0.24, vol: 0.2, freq: 2600, sweep: 0.12, q: 2.5 });
    tone({ freq: 800, slide: 0.25, d: 0.22, vol: 0.12, type: 'triangle' });
    tone({ freq: 140, slide: 0.6, d: 0.08, vol: 0.22, when: 0.2 });
  },
  thud(vol = 0.3) {
    tone({ freq: 120, slide: 0.45, d: 0.16, vol: vol * 0.8 });
    tone({ freq: 240, slide: 0.5, d: 0.05, vol: vol * 0.5 });
    tick(vol * 0.3, 4000);
    hiss({ d: 0.06, vol: vol * 0.35, freq: 500, q: 1 });
  },
  gear(v = 1) {
    tick(0.2 * v, 5500, 'ui');
    hiss({ d: 0.02, vol: 1.0 * v, freq: rr(2400, 3000), q: 6, bus: 'ui' });
    tone({ freq: rr(520, 600), type: 'triangle', d: 0.03, vol: 0.3 * v, bus: 'ui', slide: 0.7 });
  },
  // fidget switch: press and release, the release a bit higher and quieter
  knack(v = 1) {
    tick(0.14 * v, 5500, 'ui');
    snap(0.3 * v, 2300, 3, 'ui');
    tone({ freq: rr(330, 380), slide: 0.55, d: 0.04, vol: 0.28 * v, bus: 'ui' });
    tone({ freq: rr(900, 1000), type: 'square', d: 0.006, vol: 0.04 * v, bus: 'ui', filter: 3500 });
    tick(0.07 * v, 5500, 'ui', 0.03);
    snap(0.16 * v, 3000, 4, 'ui', 0.03);
    tone({ freq: rr(430, 480), slide: 0.6, d: 0.03, vol: 0.14 * v, bus: 'ui', when: 0.03 });
  },
  toggle(on) {
    tick(0.06, 7000, 'ui');
    tone({ freq: on ? 520 : 780, d: 0.045, vol: 0.2, type: 'triangle', bus: 'ui' });
    tone({ freq: on ? 780 : 520, d: 0.07, vol: 0.2, type: 'triangle', bus: 'ui', when: 0.05 });
    tone({ freq: 200, slide: 0.6, d: 0.04, vol: 0.14, bus: 'ui' });
  },
  glitter(n = 6) {
    const base = 1175;
    for (let i = 0; i < n; i++) bell({ freq: base * st(penta(Math.floor(rr(0, 10)))), ratio: 3.01, index: 0.9, d: 0.28, vol: 0.055, when: i * 0.035 + rr(0, 0.015), pan: rr(-0.9, 0.9), verb: 0.4 });
  },
  coin() {
    bell({ freq: 988, ratio: 2, index: 1.3, d: 0.12, vol: 0.1 });
    bell({ freq: 1319, ratio: 2, index: 1.3, d: 0.5, vol: 0.11, when: 0.07, verb: 0.35 });
    bell({ freq: 2638, ratio: 1, index: 0.3, d: 0.3, vol: 0.025, when: 0.07, verb: 0.35 });
    tick(0.05, 6000);
  },
  bass(freq = 55, vol = 0.45) {
    tone({ freq: freq * 2, slide: 0.5, d: 0.5, vol, filter: 600 });
    tone({ freq, d: 0.6, vol: vol * 0.6, type: 'triangle' });
  },
  drop() {
    tone({ freq: 120, slide: 0.25, a: 0.01, d: 1.2, vol: 0.25, verb: 0.1 });
    tone({ freq: 60, d: 1.4, vol: 0.2, type: 'triangle', verb: 0 });
    tone({ freq: 240, slide: 0.3, d: 0.4, vol: 0.12, type: 'triangle' });
    hiss({ a: 0.01, d: 0.8, vol: 0.16, freq: 300, sweep: 0.3, q: 0.7 });
  },
  riser(dur = 2, bus = 'sfx') {
    hiss({ a: dur * 0.95, d: 0.05, vol: 0.18, freq: 300, sweep: 20, q: 3, bus });
    tone({ freq: 200, slide: 8, a: dur * 0.95, d: 0.05, vol: 0.06, type: 'sawtooth', filter: 3000, bus });
  },
  ratchet(n = 10, bus = 'sfx') {
    for (let i = 0; i < n; i++) { tick(0.06, 6000, bus, i * 0.03); hiss({ d: 0.014, vol: 0.2, freq: 2200 + i * 140, q: 6, when: i * 0.03, bus }); tone({ freq: 400 + i * 30, type: 'triangle', d: 0.02, vol: 0.08, when: i * 0.03, bus }); }
  },
  // water drop: fast upward blip with a second, smaller one
  water() {
    const f = rr(450, 900);
    tone({ freq: f, slide: 2.6, d: 0.08, vol: 0.2, a: 0.002, verb: 0.35 });
    tone({ freq: f * 1.6, slide: 1.8, d: 0.06, vol: 0.06, when: 0.03, verb: 0.35 });
    tone({ freq: f * 3, slide: 1.4, d: 0.12, vol: 0.02, when: 0.06, verb: 0.5 });
  },
  slice(pitch = 0) {
    // soap-cut feel: swept noise body, a crunchy low band and a short thump, glassy tail on top
    hiss({ a: 0.004, d: 0.14, vol: 0.5, freq: 4200 * st(pitch), sweep: 0.3, q: 1.4 });
    hiss({ a: 0.003, d: 0.09, vol: 0.35, freq: 1500, sweep: 0.6, q: 1 });
    tone({ freq: 300, slide: 0.5, d: 0.07, vol: 0.2 });
    tick(0.1, 6000);
    bell({ freq: 1568 * st(pitch), ratio: 3.53, index: 1.2, d: 0.35, vol: 0.05, when: 0.02, verb: 0.3 });
  },
  shatter() {
    for (let i = 0; i < 9; i++) bell({ freq: rr(1600, 4200), ratio: rr(2.3, 4.1), index: 1.2, d: rr(0.06, 0.2), vol: 0.04, when: rr(0, 0.14), pan: rr(-1, 1) });
    hiss({ d: 0.3, vol: 0.3, freq: 3200, q: 0.5 });
    snap(0.25, 2200, 0.8);
    tone({ freq: 220, slide: 0.5, d: 0.1, vol: 0.2 });
  },
  // Domino stone hitting the next: hard tick, short wooden body, low knock.
  clack(v = 1, pitch = 0, pan = 0) {
    // every stone is a little different: pitch, level and knock all drift
    const f = 760 * st(pitch) * rr(0.97, 1.03);
    v *= rr(0.85, 1.1);
    tick(0.14 * v, 6500, 'sfx', 0, pan);
    tone({ freq: f, type: 'triangle', d: 0.04, vol: 0.34 * v, slide: 0.78, pan });
    tone({ freq: f * 2.4, d: 0.018, vol: 0.05 * v, pan, slide: 0.8, hum: 0 });
    hiss({ d: 0.03, vol: 0.28 * v, freq: Math.min(5000, f * 1.9), q: 7, pan });
    tone({ freq: rr(170, 210), d: 0.04, vol: 0.24 * v, pan, verb: 0.05 });
  },
  // A whole chain: pitch climbs two octaves over the run whatever its length.
  domino(i, total, pan = 0) {
    const prog = total > 1 ? i / (total - 1) : 0;
    const step = Math.round(prog * 14);
    sfx.clack(0.5 + prog * 0.4, major(step) - 5, pan);
    if (i % 8 === 7) tone({ freq: 262 * st(major(step)), type: 'triangle', d: 0.2, vol: 0.06, pan, verb: 0.3, hum: 0 });
  },
  dominoFinale(n = 10) {
    const big = Math.min(1, n / 120);
    tone({ freq: 55, d: 1.1, vol: 0.15 + big * 0.08, verb: 0.1, hum: 0 });
    tone({ freq: 110, slide: 0.6, d: 0.5, vol: 0.15 + big * 0.08, verb: 0.1, hum: 0 });
    sfx.clack(1.2, -4);
    hiss({ a: 0.01, d: 0.5, vol: 0.12, freq: 1200, type: 'lowpass', q: 0.7 });
    [0, 4, 7, 12, 16].forEach((x, k) => bell({ freq: 523 * st(x), ratio: 2, index: 0.9, d: 1.3, vol: 0.09, when: 0.1 + k * 0.07, pan: (k - 2) * 0.3, verb: 0.5 }));
    tone({ freq: 262, type: 'sawtooth', a: 0.05, d: 0.9, vol: 0.05, filter: 1600, sustain: 0.4, r: 0.6, verb: 0.5, hum: 0, when: 0.1 });
    tone({ freq: 330, type: 'sawtooth', a: 0.05, d: 0.9, vol: 0.04, filter: 1600, sustain: 0.4, r: 0.6, verb: 0.5, hum: 0, when: 0.1 });
    sfx.glitter(6 + Math.round(big * 8));
  },
  // pouring sand: a handful of tiny grains
  sand(v = 1) {
    for (let i = 0; i < 5; i++) hiss({ d: 0.01, vol: rr(0.3, 0.6) * v, freq: rr(1800, 4200), q: rr(1.5, 4), when: rr(0, 0.05), pan: rr(-0.5, 0.5), verb: 0.05 });
    tone({ freq: rr(300, 500), d: 0.03, vol: 0.1 * v, hum: 0, verb: 0 });
  },
  // fire and lava: a soft crackle
  sizzle(v = 1) {
    hiss({ a: 0.01, d: 0.1, vol: 0.18 * v, freq: 3000, q: 0.6 });
    for (let i = 0; i < 3; i++) tick(rr(0.06, 0.14) * v, rr(3000, 6000), 'sfx', rr(0, 0.07), rr(-0.4, 0.4));
  },
  // number counting up: short bell ticks that climb
  countTick(i = 0) {
    tick(0.05, 5000);
    tone({ freq: 880 * st(Math.min(24, penta(i % 12))), type: 'square', d: 0.025, vol: 0.05, filter: 3500, fenv: 2, hum: 0, verb: 0.1 });
  },
  // escalating hit, each one higher and heavier
  slam(n = 0) {
    tone({ freq: 140 + n * 30, slide: 0.5, d: 0.12, vol: 0.35 });
    snap(0.2, 1800 + n * 400, 1.5);
    tone({ freq: 440 * st(n * 4), type: 'triangle', d: 0.1, vol: 0.06, hum: 0 });
    hiss({ a: 0.05, d: 0.25, vol: 0.06 + n * 0.03, freq: 600, sweep: 6, q: 2 });
  },
  // reward sting, 0 small .. 3 huge
  reveal(r = 0) {
    tone({ freq: 70, d: 0.5 + r * 0.2, vol: 0.4, verb: 0.1, hum: 0 });
    hiss({ a: 0.005, d: 0.4, vol: 0.2, freq: 3000, sweep: 0.2, q: 0.6 });
    const chord = [[0, 4, 7], [0, 4, 7, 11], [0, 4, 7, 12, 16], [0, 4, 7, 11, 14, 19, 24]][r];
    chord.forEach((x, k) => bell({ freq: 523 * st(x), ratio: 2, index: 1, d: 0.8 + r * 0.3, vol: 0.06, when: 0.04 + k * 0.05, pan: (k / chord.length - 0.5) * 1.2, verb: 0.45 }));
    if (r >= 2) sfx.glitter(6 + r * 4);
    if (r >= 3) setTimeout(() => sfx.fanfare(), 350);
  },
  wheelTick(i = 0) {
    tick(0.08, 5500);
    tone({ freq: 1200 + (i % 2) * 200, type: 'triangle', d: 0.02, vol: 0.07 });
  },
  // knife going through soap: dense, dry crunch grains, louder with speed
  crunch(v = 1, pan = 0) {
    const n = 2 + Math.round(v * 4);
    for (let i = 0; i < n; i++) hiss({ d: rr(0.004, 0.012), vol: rr(0.06, 0.14) * (0.5 + v * 0.6), freq: rr(1500, 4500), q: rr(2, 7), when: rr(0, 0.03), pan, verb: 0.03 });
  },
  // squishing a blob, pitch follows the combo
  splat(combo = 0, pan = 0) {
    tone({ freq: 200 * st(Math.min(24, penta(combo))), slide: 2.2, d: 0.06, vol: 0.28, pan });
    hiss({ d: 0.07, vol: 0.18, freq: 900, sweep: 0.4, q: 1, pan });
    tick(0.08, 4500, 'sfx', 0, pan);
    tone({ freq: 90, d: 0.06, vol: 0.2, pan, verb: 0.05 });
  },
  jackpot() {
    for (let i = 0; i < 12; i++) bell({ freq: 988 * st(penta(i % 8)), ratio: 2, index: 1.2, d: 0.18, vol: 0.06, when: i * 0.05, pan: (i % 2 ? 0.5 : -0.5), verb: 0.3 });
    tone({ freq: 55, d: 1, vol: 0.4, when: 0.6, verb: 0.1, hum: 0 });
    setTimeout(() => sfx.reveal(3), 600);
  },
  // placing a stone while drawing a line
  place(i = 0) {
    tick(0.08, 6000);
    tone({ freq: 520 * st(major(i % 15)), type: 'triangle', d: 0.04, vol: 0.2, slide: 0.8 });
    tone({ freq: 160, d: 0.03, vol: 0.12 });
  },
  error() {
    tone({ freq: 220, type: 'square', d: 0.16, vol: 0.1, filter: 1400 });
    tone({ freq: 165, type: 'square', d: 0.26, vol: 0.1, filter: 1400, when: 0.15 });
  },
  boot() {
    const notes = [0, 7, 12, 16, 19];
    notes.forEach((n, i) => bell({ freq: 392 * st(n), ratio: 2, index: 0.7, d: 1.3, vol: 0.07, when: i * 0.08, verb: 0.5 }));
    notes.forEach((n, i) => tone({ freq: 196 * st(n), type: 'triangle', a: 0.02, d: 0.9, vol: 0.06, when: i * 0.07, sustain: 0.4, r: 0.6, hum: 0 }));
    tone({ freq: 98, d: 1.2, vol: 0.15, type: 'sine', a: 0.01, verb: 0 });
    hiss({ a: 0.4, d: 0.6, vol: 0.06, freq: 600, sweep: 6, q: 1 });
  },
  levelUp() {
    [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => bell({ freq: 523 * st(n), ratio: 2, index: 1, d: 0.5, vol: 0.09, when: i * 0.055, pan: (i - 3) * 0.2, verb: 0.35 }));
    [0, 4, 7].forEach((n) => tone({ freq: 262 * st(n), type: 'sawtooth', a: 0.04, d: 0.6, vol: 0.035, filter: 2000, fenv: 2, sustain: 0.5, r: 0.5, when: 0.38, hum: 0, verb: 0.4 }));
    tone({ freq: 131, d: 0.7, vol: 0.2, when: 0.38, verb: 0 });
  },
  fanfare() {
    const seq = [[0, 0.1], [0, 0.1], [0, 0.1], [5, 0.35], [9, 0.18], [12, 0.6]];
    let t = 0;
    seq.forEach(([n, d]) => {
      tone({ freq: 392 * st(n), type: 'sawtooth', d, vol: 0.12, when: t, filter: 2500, fenv: 2.5, hum: 0 });
      tone({ freq: 392 * st(n + 7), type: 'triangle', d, vol: 0.09, when: t, hum: 0 });
      t += d * 0.9;
    });
  },
  combo(n) {
    bell({ freq: 660 * st(Math.min(36, penta(n))), ratio: 2, index: 0.8, d: 0.2, vol: 0.12, verb: 0.2 });
    tick(0.04, 5000);
  },
  denied() {
    tone({ freq: 150, type: 'sawtooth', d: 0.1, vol: 0.14, filter: 800 });
    tone({ freq: 140, type: 'sawtooth', d: 0.14, vol: 0.14, filter: 800, when: 0.09 });
  },
  blip(n = 0, vol = 0.1, bus = 'sfx') {
    tone({ freq: 440 * st(n), type: 'square', d: 0.05, vol: vol * 1.8, filter: 2800, fenv: 2, bus });
  },
};

// ---------------------------------------------------------------------------
// Arbiter. Many parts of the OS can trigger a sound at nearly the same time
// (hover, click, window open, mascot, app). Every named sound passes through
// here: repeats are throttled, only a few copies may ring at once, small sounds
// give way to big ones, and the busier it gets the quieter new sounds start.
// [min gap ms, max copies ringing, priority 0..3, ring time ms]
const POLICY = {
  hover: [120, 1, 0, 60], sand: [80, 2, 0, 80], sizzle: [100, 2, 0, 120], countTick: [35, 2, 1, 60],
  click: [40, 2, 1, 80], blip: [45, 3, 1, 90], gear: [35, 3, 1, 40], knack: [40, 3, 1, 90], toggle: [70, 2, 1, 120],
  place: [35, 3, 1, 70], crunch: [30, 3, 1, 70], water: [70, 3, 1, 250], whoosh: [160, 2, 1, 250], wheelTick: [40, 2, 1, 60],
  pop: [26, 6, 2, 120], clack: [24, 6, 2, 100], domino: [24, 6, 2, 100], splat: [30, 5, 2, 150], slam: [70, 2, 2, 250],
  open: [150, 1, 2, 400], close: [150, 1, 2, 300], minimize: [150, 1, 2, 300], thud: [60, 2, 2, 200], slice: [45, 3, 2, 300],
  coin: [70, 2, 2, 500], combo: [70, 2, 2, 250], glitter: [150, 1, 2, 500], denied: [150, 1, 2, 250], error: [200, 1, 2, 400],
  bigPop: [100, 2, 3, 500], shatter: [150, 1, 3, 400], levelUp: [400, 1, 3, 1400], fanfare: [600, 1, 3, 1400], reveal: [300, 1, 3, 1600],
  jackpot: [600, 1, 3, 1800], dominoFinale: [600, 1, 3, 1600], boot: [1000, 1, 3, 1600], drop: [600, 1, 3, 1400],
};
const DEF = [30, 3, 2, 250];
const recent = [];   // { name, at, end, pri }
let depth = 0;
let bigUntil = 0;
const debug = typeof location !== 'undefined' && /[?&]sounddebug/.test(location.search);

for (const name of Object.keys(sfx)) {
  const raw = sfx[name];
  const [gap, copies, pri, ring] = POLICY[name] || DEF;
  sfx[name] = (...args) => {
    if (depth > 0) return raw.apply(sfx, args);       // inner calls of a bigger sound
    const now = performance.now();
    while (recent.length && now - recent[0].at > 1500) recent.shift();
    const same = recent.filter((r) => r.name === name);
    if (same.length && now - same[same.length - 1].at < gap) return undefined;
    if (same.filter((r) => r.end > now).length >= copies) return undefined;
    if (pri <= 1 && now < bigUntil) return undefined;            // a big sound is ringing
    // a louder kind of sound in the last 60 ms wins over this one
    if (pri <= 1 && recent.some((r) => r.pri > pri && now - r.at < 60)) return undefined;
    // thin out when it gets busy: every sound in the last 120 ms makes this one quieter
    const busy = recent.filter((r) => now - r.at < 120).length;
    SCALE = 1 / (1 + busy * 0.28);
    if (pri === 3) { bigUntil = now + Math.min(450, ring * 0.35); SCALE = 1; }
    recent.push({ name, at: now, end: now + ring, pri });
    if (debug && (voices > 24 || busy > 5)) console.warn('[sound]', name, 'voices', voices, 'busy', busy);
    depth++;
    try { return raw.apply(sfx, args); } finally { depth--; SCALE = 1; }
  };
}

export { st };
