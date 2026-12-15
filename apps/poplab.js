import { makeCanvas } from '../core/apps.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst, floatText } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic, juice } from '../fx/juice.js';
import { addXP, addKicks, stat, unlock, submitScore } from '../core/game.js';

// Bubble wrap. Drag across to pop rows, combo raises the pitch along a pentatonic
// scale, orange bubbles are bombs that set off their neighbours one by one.

export default {
  size: [560, 520],
  mount(ctx) {
    const v = makeCanvas(ctx);
    const hud = document.createElement('div');
    hud.className = 'app-toolbar';
    hud.innerHTML = `<span class="chip-stat">${tr('Combo', 'Combo')} <b data-k="combo">0</b></span><span class="chip-stat">${tr('Beste', 'Best')} <b data-k="best">0</b></span><span class="spacer"></span><button class="btn sm" data-k="mode">${tr('Modus: Folie', 'Mode: Wrap')}</button>`;
    ctx.el.appendChild(hud);
    const $ = (k) => hud.querySelector(`[data-k="${k}"]`);

    let bubbles = [];
    let combo = 0, best = 0, lastPop = 0, refilling = 0, mode = 0;
    const R = () => Math.max(16, Math.min(28, Math.min(v.w, v.h) / 16));

    function layout() {
      const r = R();
      const gap = r * 2.25;
      const cols = Math.floor((v.w - 20) / gap);
      const rows = Math.floor((v.h - 70) / (gap * 0.88));
      const ox = (v.w - (cols - 1) * gap) / 2;
      const oy = 60 + ((v.h - 70) - (rows - 1) * gap * 0.88) / 2;
      bubbles = [];
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols - (y % 2 ? 1 : 0); x++) {
          const bx = ox + x * gap + (y % 2 ? gap / 2 : 0);
          const by = oy + y * gap * 0.88;
          bubbles.push({ x: bx, y: by, r, popped: false, bomb: Math.random() < (mode === 1 ? 0.12 : 0.04), golden: Math.random() < 0.015, s: 0, sv: 0, delay: (x + y) * 0.03, wob: Math.random() * 6 });
        }
      }
    }
    v.onfit = layout;

    function pop(b, chain = 0) {
      if (b.popped || b.delay > 0) return;
      b.popped = true;
      b.sv = 0;
      const now = performance.now();
      combo = now - lastPop < 650 ? combo + 1 : 1;
      lastPop = now;
      best = Math.max(best, combo);
      $('combo').textContent = combo;
      $('best').textContent = best;
      const r = v.canvas.getBoundingClientRect();
      const gx = r.left + b.x, gy = r.top + b.y;
      const pan = (b.x / v.w) * 2 - 1;
      sfx.pop(combo, pan * 0.7);
      haptic(combo % 10 === 0 ? 'combo' : 'pop');
      const accent = getComputedStyle(document.body).getPropertyValue('--accent').trim();
      burst(gx, gy, { count: b.golden ? 30 : 9, speed: 180 + combo * 6, life: 0.45, size: 3, colors: b.golden ? ['#ffd34d', '#fff1b8'] : b.bomb ? ['#ff5a1f', '#ffb38f'] : [accent, '#f1eadb'] });
      if (combo > 4 && combo % 5 === 0) floatText(gx, gy - 10, `x${combo}`);
      const n = stat('pop');
      if (n >= 100) unlock('pop_100');
      if (combo >= 25) unlock('pop_combo_25');
      if (b.golden) { addKicks(10, { x: gx, y: gy }); sfx.coin(); }
      if (combo % 10 === 0) addXP(4 + combo / 5, { x: gx, y: gy - 20 });
      if (b.bomb) {
        sfx.bigPop(combo);
        shake(0.25 + Math.min(0.4, chain * 0.04));
        burst(gx, gy, { count: 26, speed: 380, shape: 'ring', life: 0.5, gravity: 0, colors: ['#ff5a1f'] });
        const near = bubbles.filter((o) => !o.popped && Math.hypot(o.x - b.x, o.y - b.y) < b.r * 5.2);
        near.forEach((o, i) => setTimeout(() => pop(o, chain + 1), 40 + i * 35));
      }
      if (bubbles.every((o) => o.popped)) {
        sfx.levelUp();
        addXP(30, { x: r.left + v.w / 2, y: r.top + v.h / 2 });
        submitScore('poplab', best);
        setTimeout(() => { layout(); refilling = 1; sfx.whoosh(true); }, 700);
      }
    }

    const hit = (p) => {
      for (const b of bubbles) if (!b.popped && (p.x - b.x) ** 2 + (p.y - b.y) ** 2 < (b.r * 1.05) ** 2) return b;
      return null;
    };
    let down = false;
    const press = (e) => {
      const b = hit(v.toLocal(e));
      if (b) { b.sv = -9; pop(b); }
    };
    v.canvas.addEventListener('pointerdown', (e) => { down = true; v.canvas.setPointerCapture(e.pointerId); press(e); });
    v.canvas.addEventListener('pointermove', (e) => {
      const p = v.toLocal(e);
      for (const b of bubbles) {
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (!b.popped && d < b.r * 2) b.sv -= (1 - d / (b.r * 2)) * 0.6;
      }
      if (down) press(e);
    });
    v.canvas.addEventListener('pointerup', () => { down = false; });
    v.canvas.addEventListener('pointercancel', () => { down = false; });

    $('mode').addEventListener('click', () => {
      mode = (mode + 1) % 2;
      $('mode').textContent = mode ? tr('Modus: Kettenreaktion', 'Mode: Chain reaction') : tr('Modus: Folie', 'Mode: Wrap');
      sfx.toggle(!!mode);
      layout();
    });

    ctx.loop((dt, t) => {
      const c = v.ctx;
      const cs = getComputedStyle(document.body);
      const accent = cs.getPropertyValue('--accent').trim();
      c.fillStyle = cs.getPropertyValue('--surface').trim();
      c.fillRect(0, 0, v.w, v.h);
      const j = Math.min(1.5, juice());
      for (const b of bubbles) {
        if (b.delay > 0) { b.delay -= dt * (refilling ? 1 : 3); if (b.delay > 0) continue; b.s = -0.6; }
        b.sv += (-b.s * 260 - b.sv * 14) * dt;
        b.s += b.sv * dt;
        const scale = 1 + b.s * 0.18 * j;
        const r = b.r * Math.max(0.2, scale);
        if (b.popped) {
          // flattened plastic remains
          c.strokeStyle = cs.getPropertyValue('--line').trim();
          c.lineWidth = 1.5;
          c.beginPath();
          c.ellipse(b.x, b.y + 2, r * 0.8, r * 0.35, 0, 0, Math.PI * 2);
          c.stroke();
          continue;
        }
        const wob = Math.sin(t / 700 + b.wob) * 0.6 * j;
        c.save();
        c.translate(b.x, b.y + wob);
        const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
        const base = b.golden ? '#ffd34d' : b.bomb ? '#ff5a1f' : accent;
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.25, base);
        g.addColorStop(1, shade(base));
        c.fillStyle = g;
        c.globalAlpha = 0.92;
        c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 0.5;
        c.fillStyle = '#fff';
        c.beginPath(); c.ellipse(-r * 0.35, -r * 0.42, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 1;
        c.restore();
      }
      if (refilling && bubbles.every((b) => b.delay <= 0)) refilling = 0;
    });
    ctx.on('panic', () => { combo = 0; });
  },
};

function shade(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return hex;
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${(r * 0.45) | 0},${(g * 0.45) | 0},${(b * 0.45) | 0})`;
}
