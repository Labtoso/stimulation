import { juice, quality, reducedMotion } from '../fx/juice.js';
import { state } from '../core/store.js';
import { bus } from '../core/bus.js';
import { allWindows, isMobile } from '../core/wm.js';

// Living desktop: slow drifting outlines that shy away from the pointer and
// lean with the phone when gyro is enabled. Tapping empty desktop sends a ripple.

let canvas, ctx, w, h, dpr;
const shapes = [];
const ripples = [];
const pointer = { x: -999, y: -999, active: false };
const tilt = { x: 0, y: 0 };
let colors = { a: '#d7ff3a', b: '#ff5a1f', line: '#3b342a', bg: '#13110e' };
export let bgBoost = 0;
export function setBgBoost(v) { bgBoost = v; }

function readColors() {
  const cs = getComputedStyle(document.body);
  colors = {
    a: cs.getPropertyValue('--accent').trim(),
    b: cs.getPropertyValue('--accent-2').trim(),
    line: cs.getPropertyValue('--line-2').trim(),
    bg: cs.getPropertyValue('--bg').trim(),
  };
}

function makeShapes() {
  shapes.length = 0;
  const n = Math.round(Math.min(60, (w * h) / 26000));
  for (let i = 0; i < n; i++) {
    shapes.push({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 8, vy: (Math.random() - 0.5) * 8,
      r: 6 + Math.random() * 26,
      rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3,
      kind: (Math.random() * 4) | 0,
      tone: Math.random() < 0.12 ? 'a' : Math.random() < 0.08 ? 'b' : 'line',
      ox: 0, oy: 0, ovx: 0, ovy: 0,
    });
  }
}

export function initBackground(el) {
  canvas = el;
  ctx = canvas.getContext('2d');
  const resize = () => {
    dpr = 1;
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    makeShapes();
  };
  resize();
  readColors();
  addEventListener('resize', resize);
  bus.on('theme', () => setTimeout(readColors, 30));

  addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; pointer.active = true; }, { passive: true });
  addEventListener('pointerleave', () => { pointer.active = false; });
  canvas.parentElement.addEventListener('pointerdown', (e) => {
    if (e.target === canvas || e.target.classList.contains('desk-icons') || e.target.classList.contains('windows')) ripple(e.clientX, e.clientY);
  });
  addEventListener('deviceorientation', (e) => {
    if (!state.settings.gyro) return;
    tilt.x = Math.max(-1, Math.min(1, (e.gamma || 0) / 35));
    tilt.y = Math.max(-1, Math.min(1, ((e.beta || 0) - 40) / 35));
  });
  requestAnimationFrame(loop);
}

export function ripple(x, y, strength = 1) {
  ripples.push({ x, y, r: 0, life: 1, s: strength });
  for (const s of shapes) {
    const dx = s.x + s.ox - x, dy = s.y + s.oy - y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < 260) {
      const f = (1 - d / 260) * 420 * strength * juice();
      s.ovx += (dx / d) * f; s.ovy += (dy / d) * f;
      s.vr += (Math.random() - 0.5) * 2 * strength;
    }
  }
  bus.emit('bg:ripple', { x, y });
}

function drawShape(s) {
  const r = s.r;
  ctx.beginPath();
  switch (s.kind) {
    case 0: ctx.arc(0, 0, r, 0, 6.283); break;
    case 1: ctx.rect(-r, -r, r * 2, r * 2); break;
    case 2: ctx.moveTo(0, -r); ctx.lineTo(r * 0.87, r * 0.5); ctx.lineTo(-r * 0.87, r * 0.5); ctx.closePath(); break;
    default: ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r);
  }
  ctx.stroke();
}

let last = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  // Skip drawing while the wallpaper is fully covered (fullscreen app, maximized window).
  const covered = allWindows().some((w) => !w.minimized && (w.maximized || isMobile()));
  if (document.visibilityState === 'visible' && !covered) {
    const j = reducedMotion.matches ? 0.15 : Math.max(0.1, juice());
    const speed = (1 + bgBoost * 6) * j;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, w, h);

    // faint grid
    ctx.strokeStyle = colors.line;
    ctx.globalAlpha = 0.18;
    ctx.lineWidth = 1;
    const g = 48;
    const gx = (tilt.x * 20) % g, gy = (tilt.y * 20) % g;
    ctx.beginPath();
    for (let x = gx; x < w; x += g) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
    for (let y = gy; y < h; y += g) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    ctx.globalAlpha = 1;

    const lim = quality.level < 0.6 ? Math.ceil(shapes.length * quality.level) : shapes.length;
    for (let i = 0; i < lim; i++) {
      const s = shapes[i];
      s.x += (s.vx + tilt.x * 40) * dt * speed;
      s.y += (s.vy + tilt.y * 40) * dt * speed;
      s.rot += s.vr * dt * speed;
      s.vr *= 0.995;
      if (pointer.active) {
        const dx = s.x + s.ox - pointer.x, dy = s.y + s.oy - pointer.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 140 * 140) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d / 140) * 900 * j;
          s.ovx += (dx / d) * f * dt; s.ovy += (dy / d) * f * dt;
        }
      }
      s.ovx += -s.ox * 6 * dt; s.ovy += -s.oy * 6 * dt;
      s.ovx *= Math.exp(-3 * dt); s.ovy *= Math.exp(-3 * dt);
      s.ox += s.ovx * dt; s.oy += s.ovy * dt;
      if (s.x < -40) s.x = w + 40; if (s.x > w + 40) s.x = -40;
      if (s.y < -40) s.y = h + 40; if (s.y > h + 40) s.y = -40;
      ctx.save();
      ctx.translate(s.x + s.ox, s.y + s.oy);
      ctx.rotate(s.rot);
      ctx.strokeStyle = colors[s.tone];
      ctx.globalAlpha = s.tone === 'line' ? 0.55 : 0.5 + bgBoost * 0.4;
      ctx.lineWidth = 1.6;
      drawShape(s);
      ctx.restore();
    }
    ctx.globalAlpha = 1;

    for (let i = ripples.length - 1; i >= 0; i--) {
      const r = ripples[i];
      r.r += 520 * dt; r.life -= dt * 1.4;
      if (r.life <= 0) { ripples.splice(i, 1); continue; }
      ctx.strokeStyle = colors.a;
      ctx.globalAlpha = r.life * 0.5;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 6.283); ctx.stroke();
      ctx.globalAlpha = r.life * 0.25;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r * 0.6, 0, 6.283); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  requestAnimationFrame(loop);
}
