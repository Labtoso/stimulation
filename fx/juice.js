import { state } from '../core/store.js';

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Juice 0..11 scales every effect. 7 is "normal", 11 is "one louder".
export function juice() {
  const j = state.settings.juice / 7;
  return reducedMotion.matches ? Math.min(j, 0.35) : j;
}

export const quality = { level: 1, fps: 60 };

let frames = 0;
let last = performance.now();
let lowStreak = 0;
let highStreak = 0;

function tick(now) {
  frames++;
  if (now - last >= 1000) {
    quality.fps = Math.round((frames * 1000) / (now - last));
    frames = 0;
    last = now;
    if (document.visibilityState === 'visible') {
      if (quality.fps < 48) { lowStreak++; highStreak = 0; } else if (quality.fps > 57) { highStreak++; lowStreak = 0; }
      if (lowStreak >= 2 && quality.level > 0.3) { quality.level = Math.max(0.3, quality.level - 0.2); lowStreak = 0; }
      if (highStreak >= 4 && quality.level < 1) { quality.level = Math.min(1, quality.level + 0.1); highStreak = 0; }
    }
  }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

const patterns = {
  tap: [8],
  click: [12],
  pop: [18],
  combo: [10, 30, 10],
  heavy: [40],
  levelup: [20, 40, 20, 40, 60],
  meltdown: [80, 60, 120, 60, 200, 80, 300],
  error: [60, 40, 60],
};

export function haptic(kind = 'tap') {
  if (!state.settings.haptics || !navigator.vibrate) return;
  const p = patterns[kind] || patterns.tap;
  try { navigator.vibrate(p.map((v) => Math.round(v * Math.min(1.4, Math.max(0.3, juice()))))); } catch { /* not allowed before gesture */ }
}

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

// Critically-ish damped spring used by windows, buttons and the mascot.
export class Spring {
  constructor(value = 0, k = 260, d = 18) {
    this.x = value; this.v = 0; this.target = value; this.k = k; this.d = d;
  }
  step(dt) {
    const f = -this.k * (this.x - this.target) - this.d * this.v;
    this.v += f * dt;
    this.x += this.v * dt;
    return this.x;
  }
  get settled() { return Math.abs(this.v) < 0.01 && Math.abs(this.x - this.target) < 0.01; }
}
