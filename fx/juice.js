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

// Android: navigator.vibrate. Many motors ignore pulses under ~20 ms, so every
// pulse gets a floor. iPhone has no vibrate API; Safari (iOS 17.4+) does give a
// haptic tick when a native <input type="checkbox" switch> is toggled, so we keep
// a hidden one around and click it for each pulse.
const patterns = {
  tap: [22],
  click: [26],
  pop: [32],
  combo: [30, 40, 30],
  heavy: [60],
  levelup: [40, 50, 40, 50, 80],
  meltdown: [90, 60, 140, 60, 220, 80, 320],
  error: [70, 50, 70],
};

let iosSwitch = null;
function iosTick() {
  if (!iosSwitch) {
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    iosSwitch = label;
  }
  iosSwitch.click();
}
const canVibrate = typeof navigator.vibrate === 'function';
let lastHaptic = 0;

export function haptic(kind = 'tap') {
  if (!state.settings.haptics) return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  const now = performance.now();
  if (now - lastHaptic < 35) return;
  lastHaptic = now;
  const p = patterns[kind] || patterns.tap;
  const k = Math.min(1.4, Math.max(0.8, juice()));
  if (canVibrate) {
    try { navigator.vibrate(p.map((v, i) => (i % 2 ? v : Math.max(20, Math.round(v * k))))); } catch { /* blocked before first gesture */ }
    return;
  }
  // iOS fallback: one tick per pulse, spaced like the pattern
  let t = 0;
  p.forEach((v, i) => {
    if (i % 2 === 0) setTimeout(iosTick, t);
    t += v;
  });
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
