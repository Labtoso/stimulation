import { getCtx, audioReady } from './engine.js';
import { tone, hiss, st } from './sfx.js';

// Tiny drum machine + bass + lead, scheduled ahead on the audio clock.
// Instruments take an absolute AudioContext time.

const rel = (t) => (Number.isFinite(t) ? Math.max(0, t - getCtx().currentTime) : 0);

export const inst = {
  kick(t, bus = 'music', v = 1) {
    tone({ freq: 150, slide: 0.28, a: 0.002, d: 0.32, vol: 0.55 * v, when: rel(t), bus });
    hiss({ d: 0.015, vol: 0.06 * v, freq: 3000, q: 1, when: rel(t), bus });
  },
  snare(t, bus = 'music', v = 1) {
    hiss({ d: 0.16, vol: 0.22 * v, freq: 2200, q: 0.8, when: rel(t), bus });
    tone({ freq: 210, slide: 0.6, d: 0.09, vol: 0.14 * v, type: 'triangle', when: rel(t), bus });
  },
  clap(t, bus = 'music', v = 1) {
    for (let i = 0; i < 3; i++) hiss({ d: 0.03, vol: 0.14 * v, freq: 1500, q: 1.5, when: rel(t) + i * 0.012, bus });
    hiss({ d: 0.14, vol: 0.12 * v, freq: 1400, q: 1, when: rel(t) + 0.036, bus });
  },
  hat(t, bus = 'music', v = 1, open = false) {
    hiss({ d: open ? 0.18 : 0.035, vol: 0.08 * v, freq: 9000, q: 0.7, type: 'highpass', when: rel(t), bus });
  },
  bass(t, f, dur = 0.2, bus = 'music', v = 1) {
    tone({ freq: f, type: 'sawtooth', a: 0.005, d: dur, vol: 0.16 * v, filter: 520, q: 6, when: rel(t), bus, sustain: 0.6, r: 0.04 });
    tone({ freq: f / 2, type: 'sine', a: 0.005, d: dur, vol: 0.18 * v, when: rel(t), bus });
  },
  lead(t, f, dur = 0.15, bus = 'music', v = 1) {
    tone({ freq: f, type: 'square', a: 0.004, d: dur, vol: 0.05 * v, filter: 2800, when: rel(t), bus });
    tone({ freq: f * 2.002, type: 'triangle', a: 0.004, d: dur * 0.8, vol: 0.025 * v, when: rel(t), bus });
  },
  pluck(t, f, bus = 'music', v = 1) {
    tone({ freq: f, type: 'triangle', a: 0.002, d: 0.35, vol: 0.09 * v, when: rel(t), bus });
    tone({ freq: f * 3, type: 'sine', a: 0.002, d: 0.08, vol: 0.03 * v, when: rel(t), bus });
  },
  pad(t, f, dur = 2, bus = 'music', v = 1) {
    for (const d of [-7, 0, 7]) tone({ freq: f, type: 'sawtooth', a: dur * 0.3, d: dur * 0.7, vol: 0.022 * v, detune: d, filter: 900, when: rel(t), bus });
  },
};

// Step sequencer: calls onStep(stepIndex, time) 16 steps per bar.
export function sequencer({ bpm = 112, onStep, swing = 0 }) {
  let next = 0, step = 0, timer = 0, running = false;
  const spb = () => 60 / bpm / 4;
  const tick = () => {
    if (!running || !audioReady()) return;
    const ctx = getCtx();
    while (next < ctx.currentTime + 0.12) {
      const sw = step % 2 ? spb() * swing : 0;
      onStep(step, next + sw);
      next += spb();
      step++;
    }
  };
  return {
    start(at) {
      if (!audioReady()) return false;
      running = true;
      step = 0;
      next = at ?? getCtx().currentTime + 0.1;
      timer = setInterval(tick, 25);
      tick();
      return next;
    },
    stop() { running = false; clearInterval(timer); },
    get bpm() { return bpm; },
    set bpm(v) { bpm = v; },
    get running() { return running; },
    stepDur: spb,
  };
}

export const note = (base, semis) => base * st(semis);
