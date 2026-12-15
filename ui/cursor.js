import { state } from '../core/store.js';
import { bus } from '../core/bus.js';
import { juice, quality } from '../fx/juice.js';

// Cursor trail on its own canvas. Styles: default (thin trail), comet, blob, cross.
let canvas, ctx, w, h, dpr;
const pts = [];
const mouse = { x: -100, y: -100, down: false, seen: false };
let running = false;
let extra = [];
const colors = { accent: '#d7ff3a', accent2: '#ff5a1f' };
function readColors() { const cs = getComputedStyle(document.body); colors.accent = cs.getPropertyValue('--accent').trim(); colors.accent2 = cs.getPropertyValue('--accent-2').trim(); }

export function setExtraCursors(list) { extra = list; kick(); }

function style() {
  const c = state.settings.cursor;
  return state.game.owned.includes('cursor:' + c) ? c : 'default';
}

function applyBodyClass() {
  const s = style();
  const fine = matchMedia('(pointer: fine)').matches;
  document.body.classList.toggle('custom-cursor', fine && (s === 'blob' || s === 'cross'));
}

export function initCursor(el) {
  canvas = el;
  ctx = canvas.getContext('2d');
  const resize = () => {
    dpr = Math.min(1.5, devicePixelRatio || 1);
    w = innerWidth; h = innerHeight;
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.seen = true;
    pts.push({ x: e.clientX, y: e.clientY, life: 1 });
    if (pts.length > 40) pts.shift();
    kick();
  }, { passive: true });
  addEventListener('pointerdown', () => { mouse.down = true; kick(); });
  addEventListener('pointerup', () => { mouse.down = false; });
  bus.on('settings', ({ key }) => { if (key === 'cursor') applyBodyClass(); });
  bus.on('shop:buy', applyBodyClass);
  bus.on('theme', () => setTimeout(readColors, 30));
  readColors();
  applyBodyClass();
}

function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }

let last = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  ctx.clearRect(0, 0, w, h);
  const s = style();
  const j = Math.min(1.5, juice());
  const { accent, accent2 } = colors;
  for (const p of pts) p.life -= dt * (s === 'comet' ? 1.6 : 3.2);
  while (pts.length && pts[0].life <= 0) pts.shift();

  if (j > 0 && quality.level > 0.35 && pts.length > 1) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      ctx.globalAlpha = b.life * 0.6;
      ctx.strokeStyle = s === 'comet' && i % 2 ? accent2 : accent;
      ctx.lineWidth = (s === 'comet' ? 10 : s === 'blob' ? 14 : 3) * b.life * j;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  if (mouse.seen && (s === 'blob' || s === 'cross') && matchMedia('(pointer: fine)').matches) {
    ctx.strokeStyle = accent;
    ctx.fillStyle = accent;
    if (s === 'blob') {
      const r = mouse.down ? 7 : 10;
      ctx.beginPath(); ctx.arc(mouse.x, mouse.y, r, 0, 6.283); ctx.fill();
    } else {
      ctx.lineWidth = 2;
      const r = mouse.down ? 8 : 12;
      ctx.beginPath();
      ctx.moveTo(mouse.x - r, mouse.y); ctx.lineTo(mouse.x - 3, mouse.y);
      ctx.moveTo(mouse.x + 3, mouse.y); ctx.lineTo(mouse.x + r, mouse.y);
      ctx.moveTo(mouse.x, mouse.y - r); ctx.lineTo(mouse.x, mouse.y - 3);
      ctx.moveTo(mouse.x, mouse.y + 3); ctx.lineTo(mouse.x, mouse.y + r);
      ctx.stroke();
    }
  }
  // Fake extra cursors used by the Overload gag.
  for (const c of extra) {
    const x = mouse.x + c.dx, y = mouse.y + c.dy;
    ctx.fillStyle = '#f1eadb'; ctx.strokeStyle = '#13110e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 12, y + 7); ctx.lineTo(x + 6, y + 8); ctx.lineTo(x + 3, y + 14); ctx.closePath();
    ctx.fill(); ctx.stroke();
  }
  const keep = pts.length || extra.length || ((s === 'blob' || s === 'cross') && mouse.seen);
  if (keep) requestAnimationFrame(loop); else { running = false; last = 0; }
}
