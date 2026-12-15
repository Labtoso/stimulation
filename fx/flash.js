import { state } from '../core/store.js';

// Photosensitivity guard (WCAG 2.3.1, "three flashes or below threshold").
// Every effect that brightens or darkens a large part of the screen has to ask
// here first. At most one large flash per 400 ms, i.e. never more than 2.5 per
// second. With "strobe-free" on (default) large flashes are not allowed at all:
// callers get a small, low-contrast fallback instead.

const MIN_GAP = 400;
let lastLarge = -1e9;
const log = [];

export function requestFlash(areaFraction = 1) {
  const now = performance.now();
  const large = areaFraction > 0.1;
  if (!large) return { ok: true, alpha: 1 };
  if (state.settings.strobeFree) return { ok: false, alpha: 0.05 };
  if (now - lastLarge < MIN_GAP) return { ok: false, alpha: 0 };
  lastLarge = now;
  log.push(now);
  while (log.length && now - log[0] > 1000) log.shift();
  return { ok: true, alpha: 0.55 };
}

export function flashesLastSecond() {
  const now = performance.now();
  while (log.length && now - log[0] > 1000) log.shift();
  return log.length;
}

// Limits how fast a full-screen background may change its lightness.
// Returns a lightness that moves at most `maxPerSec` percentage points per second.
export function smoothLightness(current, target, dt, maxPerSec = 12) {
  const step = maxPerSec * dt;
  if (Math.abs(target - current) <= step) return target;
  return current + Math.sign(target - current) * step;
}
