import { juice, quality } from './juice.js';

// One fullscreen canvas above everything, pointer-events: none.
// Particles are pooled; nothing is allocated while the burst is running.

const MAX = 1400;
const pool = [];
for (let i = 0; i < MAX; i++) pool.push({ alive: false });
let canvas, ctx, w = 0, h = 0, dpr = 1;
let running = false;
let palette = ['#d7ff3a', '#ff5a1f', '#f3ecdc'];

export function setPalette(p) { palette = p; }
export function getPalette() { return palette; }

export function initParticles(el) {
  canvas = el;
  ctx = canvas.getContext('2d');
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);
}

function spawn() {
  for (let i = 0; i < MAX; i++) if (!pool[i].alive) return pool[i];
  return null;
}

const rnd = (a, b) => a + Math.random() * (b - a);

export function burst(x, y, opts = {}) {
  const j = juice();
  if (j <= 0) return;
  const {
    count = 18, speed = 260, spread = Math.PI * 2, angle = 0, life = 0.7,
    size = 4, gravity = 600, colors = palette, shape = 'dot', drag = 1.8, spin = 8,
  } = opts;
  const n = Math.round(count * Math.min(j, 1.6) * quality.level);
  for (let i = 0; i < n; i++) {
    const p = spawn();
    if (!p) break;
    const a = angle + (Math.random() - 0.5) * spread;
    const s = speed * rnd(0.35, 1) * (0.6 + 0.4 * j);
    p.alive = true;
    p.x = x; p.y = y;
    p.vx = Math.cos(a) * s; p.vy = Math.sin(a) * s;
    p.life = p.max = life * rnd(0.6, 1.2);
    p.size = size * rnd(0.6, 1.4);
    p.g = gravity; p.drag = drag;
    p.color = colors[(Math.random() * colors.length) | 0];
    p.shape = shape === 'mix' ? ['dot', 'rect', 'tri', 'ring'][(Math.random() * 4) | 0] : shape;
    p.rot = Math.random() * 6.28; p.vr = rnd(-spin, spin);
    p.text = opts.text;
  }
  if (!running) { running = true; requestAnimationFrame(loop); }
}

export function confetti(x = innerWidth / 2, y = innerHeight / 2, count = 80) {
  burst(x, y, { count, speed: 700, life: 1.8, size: 7, gravity: 900, shape: 'rect', drag: 1.2, spin: 14, angle: -Math.PI / 2, spread: Math.PI * 1.2 });
}

export function sparks(x, y, color) {
  burst(x, y, { count: 14, speed: 420, life: 0.45, size: 2.5, gravity: 200, shape: 'line', colors: color ? [color] : palette, drag: 3 });
}

export function floatText(x, y, text, color = palette[0]) {
  const p = spawn();
  if (!p) return;
  Object.assign(p, { alive: true, x, y, vx: rnd(-20, 20), vy: -120, life: 1, max: 1, size: 16, g: 0, drag: 1.2, color, shape: 'text', text, rot: 0, vr: 0 });
  if (!running) { running = true; requestAnimationFrame(loop); }
}

export function shatterRect(r, colors) {
  const j = juice();
  const step = Math.max(26, 44 / Math.max(0.5, j * quality.level));
  for (let x = r.left; x < r.right; x += step) {
    for (let y = r.top; y < r.bottom; y += step) {
      const p = spawn();
      if (!p) return;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const a = Math.atan2(y - cy, x - cx);
      const s = rnd(120, 520) * (0.5 + j * 0.5);
      Object.assign(p, {
        alive: true, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 150,
        life: rnd(0.5, 1), max: 1, size: step * rnd(0.5, 0.9), g: 1100, drag: 0.8,
        color: (colors || palette)[(Math.random() * (colors || palette).length) | 0],
        shape: 'shard', rot: Math.random() * 6, vr: rnd(-10, 10),
      });
    }
  }
  if (!running) { running = true; requestAnimationFrame(loop); }
}

let lastT = 0;
function loop(t) {
  const dt = Math.min(0.033, (t - (lastT || t)) / 1000);
  lastT = t;
  ctx.clearRect(0, 0, w, h);
  let alive = 0;
  for (let i = 0; i < MAX; i++) {
    const p = pool[i];
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0 || p.y > h + 60) { p.alive = false; continue; }
    alive++;
    const k = Math.exp(-p.drag * dt);
    p.vx *= k; p.vy = p.vy * k + p.g * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.vr * dt;
    const a = Math.min(1, p.life / p.max * 1.6);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    ctx.strokeStyle = p.color;
    switch (p.shape) {
      case 'rect':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * (0.4 + Math.abs(Math.sin(p.rot * 2))));
        ctx.restore(); break;
      case 'shard':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.moveTo(-p.size / 2, -p.size / 3); ctx.lineTo(p.size / 2, -p.size / 2); ctx.lineTo(p.size / 6, p.size / 2); ctx.closePath(); ctx.fill();
        ctx.restore(); break;
      case 'tri':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(p.size, p.size); ctx.lineTo(-p.size, p.size); ctx.closePath(); ctx.fill();
        ctx.restore(); break;
      case 'ring':
        ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (2 - a), 0, 6.283); ctx.stroke(); break;
      case 'line':
        ctx.lineWidth = p.size * 0.7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke(); break;
      case 'text':
        ctx.font = `600 ${p.size}px "JB Mono", ui-monospace, monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y); break;
      case 'glyph':
        ctx.font = `${p.size * 4}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(p.text, p.x, p.y); break;
      default:
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, 6.283); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (alive > 0) requestAnimationFrame(loop);
  else { running = false; lastT = 0; ctx.clearRect(0, 0, w, h); }
}

export function particleCount() {
  let n = 0;
  for (let i = 0; i < MAX; i++) if (pool[i].alive) n++;
  return n;
}
