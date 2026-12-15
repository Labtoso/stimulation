import { juice, reducedMotion } from './juice.js';

// Trauma-based camera shake on the desktop layer. Trauma decays, offset = trauma^2.
let el = null;
let trauma = 0;
let running = false;
let seed = Math.random() * 1000;

export function initShake(target) { el = target; }

export function shake(amount = 0.3) {
  if (!el || reducedMotion.matches) return;
  trauma = Math.min(1, trauma + amount * juice() * 0.8);
  if (!running) { running = true; requestAnimationFrame(loop); }
}

function n(t) { return Math.sin(t * 1.7 + seed) * 0.6 + Math.sin(t * 3.1 + seed * 2) * 0.4; }

let last = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  trauma = Math.max(0, trauma - dt * 1.6);
  const s = trauma * trauma;
  const k = t / 28;
  const x = n(k) * 18 * s, y = n(k + 50) * 14 * s, r = n(k + 99) * 1.6 * s;
  el.style.setProperty('--shake', `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${r.toFixed(3)}deg)`);
  if (trauma > 0) requestAnimationFrame(loop);
  else { running = false; last = 0; el.style.setProperty('--shake', 'none'); }
}

export function stopShake() {
  trauma = 0;
  el?.style.setProperty('--shake', 'none');
}
