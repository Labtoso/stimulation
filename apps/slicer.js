import { makeCanvas } from '../core/apps.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst, floatText } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic, juice } from '../fx/juice.js';
import { addXP, stat, unlock, submitScore } from '../core/game.js';

// Things fly up, you swipe through them, they split cleanly along the swipe line.
// Each cut drops time into slow motion for a moment.

const KINDS = [
  { n: 'hex', sides: 6, c: '#d7ff3a', inner: '#f4ffc2' },
  { n: 'melon', sides: 18, c: '#4fb34a', inner: '#ff5d73' },
  { n: 'cube', sides: 4, c: '#ff5a1f', inner: '#ffd2bf' },
  { n: 'gem', sides: 5, c: '#7fd6ff', inner: '#e6f7ff' },
  { n: 'disc', sides: 24, c: '#f1eadb', inner: '#ffffff' },
];

function polygon(sides, r) {
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const rr = r * (sides > 12 ? 1 : 0.95 + Math.random() * 0.1);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  return pts;
}

// Split a convex polygon by the line p + t*d (local coordinates).
function split(pts, px, py, dx, dy) {
  const side = (x, y) => (x - px) * dy - (y - py) * dx;
  const a = [], b = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    const sp = side(p[0], p[1]), sq = side(q[0], q[1]);
    if (sp >= 0) a.push(p); else b.push(p);
    if ((sp >= 0) !== (sq >= 0)) {
      const t = sp / (sp - sq);
      const ip = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
      a.push(ip); b.push(ip);
    }
  }
  return a.length > 2 && b.length > 2 ? [a, b] : null;
}

export default {
  size: [660, 540],
  mount(ctx) {
    const v = makeCanvas(ctx);
    const ui = document.createElement('div');
    ui.className = 'app-toolbar';
    ui.innerHTML = `<span class="chip-stat">${tr('Schnitte', 'Cuts')} <b data-k="cuts">0</b></span><span class="chip-stat">Combo <b data-k="combo">0</b></span><span class="spacer"></span><button class="btn sm" data-k="zen" aria-pressed="true">${tr('Entspannt', 'Relaxed')}</button>`;
    ctx.el.appendChild(ui);
    const $ = (k) => ui.querySelector(`[data-k="${k}"]`);

    const objs = [];
    const trail = [];
    let slow = 0, spawnT = 0.5, cuts = 0, combo = 0, lastCut = 0, relaxed = true;
    $('zen').addEventListener('click', () => { relaxed = !relaxed; $('zen').setAttribute('aria-pressed', String(relaxed)); $('zen').textContent = relaxed ? tr('Entspannt', 'Relaxed') : tr('Hektisch', 'Hectic'); sfx.toggle(!relaxed); });

    function spawn() {
      const k = KINDS[(Math.random() * KINDS.length) | 0];
      const r = 26 + Math.random() * 18;
      objs.push({
        x: v.w * (0.2 + Math.random() * 0.6), y: v.h + r,
        vx: (Math.random() - 0.5) * 160, vy: -(v.h * 1.25 + Math.random() * v.h * 0.35),
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 4,
        pts: polygon(k.sides, r), k, piece: false, life: 9,
      });
      sfx.whoosh(true, 0.05);
    }

    let swipe = null;
    v.canvas.addEventListener('pointerdown', (e) => { v.canvas.setPointerCapture(e.pointerId); swipe = v.toLocal(e); trail.length = 0; });
    v.canvas.addEventListener('pointermove', (e) => {
      if (!swipe) return;
      const p = v.toLocal(e);
      trail.push({ x: p.x, y: p.y, life: 0.25 });
      if (trail.length > 24) trail.shift();
      const dx = p.x - swipe.x, dy = p.y - swipe.y;
      if (Math.hypot(dx, dy) < 4) return;
      for (const o of [...objs]) {
        if (o.piece || o.cutCooldown > 0) continue;
        // segment-circle test against bounding radius, then do a real split
        const R = Math.max(...o.pts.map((q) => Math.hypot(q[0], q[1])));
        const t = Math.max(0, Math.min(1, ((o.x - swipe.x) * dx + (o.y - swipe.y) * dy) / (dx * dx + dy * dy)));
        const cx = swipe.x + dx * t, cy = swipe.y + dy * t;
        if (Math.hypot(cx - o.x, cy - o.y) > R) continue;
        const cos = Math.cos(-o.rot), sin = Math.sin(-o.rot);
        const lx = (cx - o.x) * cos - (cy - o.y) * sin, ly = (cx - o.x) * sin + (cy - o.y) * cos;
        const ldx = dx * cos - dy * sin, ldy = dx * sin + dy * cos;
        const parts = split(o.pts, lx, ly, ldx, ldy);
        if (!parts) continue;
        cut(o, parts, dx, dy);
      }
      swipe = p;
    });
    const end = () => { swipe = null; };
    v.canvas.addEventListener('pointerup', end);
    v.canvas.addEventListener('pointercancel', end);

    function cut(o, parts, dx, dy) {
      objs.splice(objs.indexOf(o), 1);
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len;
      parts.forEach((pts, i) => {
        const s = i ? 1 : -1;
        const cxp = pts.reduce((a, q) => a + q[0], 0) / pts.length, cyp = pts.reduce((a, q) => a + q[1], 0) / pts.length;
        const cos = Math.cos(o.rot), sin = Math.sin(o.rot);
        objs.push({
          x: o.x + (cxp * cos - cyp * sin), y: o.y + (cxp * sin + cyp * cos),
          vx: o.vx + nx * 140 * s, vy: o.vy * 0.3 + ny * 140 * s - 60,
          rot: o.rot, vr: o.vr + s * 3,
          pts: pts.map((q) => [q[0] - cxp, q[1] - cyp]), k: o.k, piece: true, life: 3, cutCooldown: 0.2,
        });
      });
      const now = performance.now();
      combo = now - lastCut < 700 ? combo + 1 : 1;
      lastCut = now;
      cuts++;
      $('cuts').textContent = cuts; $('combo').textContent = combo;
      slow = 0.35;
      const r = v.canvas.getBoundingClientRect();
      sfx.slice(Math.min(12, combo * 2));
      haptic('pop');
      burst(r.left + o.x, r.top + o.y, { count: 22, speed: 360, angle: Math.atan2(ny, nx), spread: Math.PI * 2, shape: 'shard', life: 0.7, size: 5, colors: [o.k.c, o.k.inner] });
      burst(r.left + o.x, r.top + o.y, { count: 10, speed: 520, angle: Math.atan2(dy, dx), spread: 0.35, shape: 'line', life: 0.35, size: 2, colors: ['#ffffff'] });
      if (combo >= 3) { floatText(r.left + o.x, r.top + o.y - 30, `${combo}x`); shake(0.08 * combo); sfx.combo(combo); }
      const n = stat('slice');
      if (n >= 50) unlock('slice_50');
      if (cuts % 10 === 0) addXP(10, { x: r.left + o.x, y: r.top + o.y });
    }
    ctx.onClose(() => submitScore('slicer', cuts));

    ctx.loop((dtReal) => {
      slow = Math.max(0, slow - dtReal);
      const ts = slow > 0 ? 0.25 + (1 - slow / 0.35) * 0.3 : 1;
      const dt = dtReal * ts * (relaxed ? 0.8 : 1.15);
      spawnT -= dt;
      if (spawnT <= 0) { spawn(); if (!relaxed && Math.random() < 0.4) spawn(); spawnT = relaxed ? 1.1 + Math.random() * 0.8 : 0.5 + Math.random() * 0.4; }
      const g = v.h * 1.05;
      for (let i = objs.length - 1; i >= 0; i--) {
        const o = objs[i];
        o.vy += g * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.rot += o.vr * dt;
        o.life -= dt; if (o.cutCooldown) o.cutCooldown -= dt;
        if (o.y > v.h + 120 || o.life <= 0) objs.splice(i, 1);
      }
      const c = v.ctx;
      const cs = getComputedStyle(document.body);
      c.fillStyle = cs.getPropertyValue('--bg-2').trim();
      c.fillRect(0, 0, v.w, v.h);
      if (slow > 0) {
        c.fillStyle = `rgba(215,255,58,${(slow / 0.35) * 0.05 * Math.min(1, juice())})`;
        c.fillRect(0, 0, v.w, v.h);
      }
      for (const o of objs) {
        c.save();
        c.translate(o.x, o.y);
        c.rotate(o.rot);
        c.beginPath();
        o.pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
        c.closePath();
        c.fillStyle = o.piece ? o.k.inner : o.k.c;
        c.fill();
        c.lineWidth = o.piece ? 4 : 3;
        c.strokeStyle = o.k.c;
        c.stroke();
        if (!o.piece) {
          c.fillStyle = 'rgba(255,255,255,.35)';
          c.beginPath(); c.ellipse(-8, -10, 8, 4, -0.6, 0, 6.3); c.fill();
        }
        c.restore();
      }
      for (let i = trail.length - 1; i >= 0; i--) { trail[i].life -= dtReal; if (trail[i].life <= 0) trail.splice(i, 1); }
      if (trail.length > 1) {
        c.lineCap = 'round';
        for (let i = 1; i < trail.length; i++) {
          c.strokeStyle = '#ffffff';
          c.globalAlpha = trail[i].life * 3;
          c.lineWidth = 1 + i * 0.35;
          c.beginPath(); c.moveTo(trail[i - 1].x, trail[i - 1].y); c.lineTo(trail[i].x, trail[i].y); c.stroke();
        }
        c.globalAlpha = 1;
      }
    });
  },
};
