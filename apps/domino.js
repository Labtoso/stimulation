import { makeCanvas } from '../core/apps.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic, juice } from '../fx/juice.js';
import { addXP, stat, unlock, submitScore } from '../core/game.js';

// Top-down dominoes. Drag to lay a line, tap the first stone (or "Schubsen") to
// start the chain. The camera follows the falling front in slow motion.

const SPACING = 16;

export default {
  size: [760, 480],
  mount(ctx) {
    const v = makeCanvas(ctx);
    const ui = document.createElement('div');
    ui.className = 'app-toolbar';
    ui.innerHTML = `<span class="chip-stat">${tr('Steine', 'Stones')} <b data-k="n">0</b></span><span class="chip-stat">${tr('Gefallen', 'Fallen')} <b data-k="f">0</b></span><span class="spacer"></span>
      <button class="btn sm" data-k="slow" aria-pressed="true">${tr('Zeitlupe', 'Slow-mo')}</button>
      <button class="btn sm" data-k="spiral">${tr('Spirale', 'Spiral')}</button>
      <button class="btn sm" data-k="undo">${tr('Zurück', 'Undo')}</button>
      <button class="btn sm" data-k="clear">${tr('Leeren', 'Clear')}</button>
      <button class="btn sm primary" data-k="push">${tr('Schubsen', 'Push')}</button>`;
    ctx.el.appendChild(ui);
    const $ = (k) => ui.querySelector(`[data-k="${k}"]`);
    const msg = document.createElement('div');
    msg.className = 'center-msg';
    msg.innerHTML = `<div><h3>${tr('Zieh eine Linie', 'Drag a line')}</h3><p>${tr('Dann den ersten Stein antippen.', 'Then tap the first stone.')}</p></div>`;
    ctx.el.appendChild(msg);

    let stones = [];
    let strokes = [];
    let drawing = null;
    let running = false, fallen = 0, slow = true;
    const cam = { x: 0, y: 0, z: 1, tx: 0, ty: 0, tz: 1 };
    let hue = 0;

    const add = (x, y, dir) => {
      stones.push({ x, y, dir, a: 0, va: 0, falling: false, done: false, hue: (hue += 7) % 360, idx: stones.length });
    };
    const updateCount = () => { $('n').textContent = stones.length; msg.style.display = stones.length ? 'none' : ''; };

    const world = (e) => {
      const p = v.toLocal(e);
      return { x: (p.x - v.w / 2) / cam.z + cam.x, y: (p.y - v.h / 2) / cam.z + cam.y };
    };

    v.canvas.addEventListener('pointerdown', (e) => {
      v.canvas.setPointerCapture(e.pointerId);
      const p = world(e);
      const first = stones.find((s) => !s.falling && Math.hypot(s.x - p.x, s.y - p.y) < 14);
      if (first && !running) { startChain(first); return; }
      if (running) return;
      drawing = { last: p, count: 0, start: stones.length };
    });
    v.canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const p = world(e);
      const dx = p.x - drawing.last.x, dy = p.y - drawing.last.y;
      const d = Math.hypot(dx, dy);
      if (d >= SPACING) {
        const dir = Math.atan2(dy, dx);
        const steps = Math.floor(d / SPACING);
        for (let i = 1; i <= steps; i++) {
          add(drawing.last.x + Math.cos(dir) * SPACING * i, drawing.last.y + Math.sin(dir) * SPACING * i, dir);
          sfx.clack(0.35, (stones.length % 12) - 6);
        }
        drawing.last = { x: drawing.last.x + Math.cos(dir) * SPACING * steps, y: drawing.last.y + Math.sin(dir) * SPACING * steps };
        updateCount();
      }
    });
    const endDraw = () => {
      if (drawing && stones.length > drawing.start) strokes.push(drawing.start);
      drawing = null;
    };
    v.canvas.addEventListener('pointerup', endDraw);
    v.canvas.addEventListener('pointercancel', endDraw);

    function startChain(s) {
      running = true;
      fallen = 0;
      s.falling = true;
      s.va = 2.5;
      sfx.whoosh(true, 0.1);
    }

    $('push').addEventListener('click', () => { const s = stones.find((x) => !x.falling); if (s && !running) startChain(s); });
    $('slow').addEventListener('click', () => { slow = !slow; $('slow').setAttribute('aria-pressed', String(slow)); sfx.toggle(slow); });
    $('clear').addEventListener('click', () => { stones = []; strokes = []; running = false; cam.tx = cam.ty = 0; cam.tz = 1; updateCount(); sfx.whoosh(false); });
    $('undo').addEventListener('click', () => { if (running) return; const st = strokes.pop(); if (st !== undefined) { stones.length = st; updateCount(); sfx.whoosh(false, 0.08); } });
    $('spiral').addEventListener('click', () => {
      if (running) return;
      stones = []; strokes = [0];
      let a = 0, r = 30;
      let last = null;
      while (r < Math.min(v.w, v.h) * 0.62) {
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (!last || Math.hypot(x - last.x, y - last.y) >= SPACING) {
          const dir = last ? Math.atan2(y - last.y, x - last.x) : a + Math.PI / 2;
          add(x, y, dir);
          last = { x, y };
        }
        a += 0.05; r += 0.55;
      }
      stones.reverse();
      stones.forEach((s, i) => { s.dir += Math.PI; s.idx = i; });
      updateCount();
      sfx.glitter(8);
    });

    ctx.loop((dtReal) => {
      const ts = running && slow ? 0.38 : 1;
      const dt = dtReal * ts;
      let front = null;
      let active = 0;
      for (let i = 0; i < stones.length; i++) {
        const s = stones[i];
        if (!s.falling || s.done) continue;
        active++;
        s.va += 9 * Math.sin(Math.max(0.05, s.a)) * dt * 6;
        s.a += s.va * dt;
        if (!front || s.idx > front.idx) front = s;
        const next = stones[i + 1];
        if (next && !next.falling && s.a > 0.85) {
          const d = Math.hypot(next.x - s.x, next.y - s.y);
          if (d < SPACING * 2.2) {
            next.falling = true; next.va = Math.max(1.6, s.va * 0.55);
            sfx.clack(0.6, Math.min(24, (fallen % 24)) - 6);
            if (fallen % 8 === 0) haptic('tap');
          } else if (!s.gapReported) {
            s.gapReported = true;
          }
        }
        if (s.a >= Math.PI / 2 - 0.05) {
          s.a = Math.PI / 2; s.done = true; fallen++;
          $('f').textContent = fallen;
          stat('domino_fall');
          const r = v.canvas.getBoundingClientRect();
          const sx = r.left + (s.x - cam.x) * cam.z + v.w / 2, sy = r.top + (s.y - cam.y) * cam.z + v.h / 2;
          if (fallen % 4 === 0) burst(sx, sy, { count: 4, speed: 90, life: 0.35, size: 2, gravity: 0 });
        }
      }
      if (running && active === 0) {
        running = false;
        const r = v.canvas.getBoundingClientRect();
        if (fallen >= 100) unlock('domino_100');
        if (fallen > 5) {
          sfx.levelUp();
          shake(0.2);
          addXP(Math.min(120, fallen / 2), { x: r.left + v.w / 2, y: r.top + v.h / 2 });
          submitScore('domino', fallen);
        }
        cam.tx = 0; cam.ty = 0; cam.tz = 1;
        setTimeout(() => { if (!running) stones.forEach((s) => { s.a = 0; s.va = 0; s.falling = false; s.done = false; s.gapReported = false; }); }, 2200);
      }
      if (running && front) { cam.tx = front.x; cam.ty = front.y; cam.tz = slow ? 1.9 : 1.3; }
      const k = 1 - Math.exp(-dtReal * 3);
      cam.x += (cam.tx - cam.x) * k; cam.y += (cam.ty - cam.y) * k; cam.z += (cam.tz - cam.z) * k;
      draw();
    });

    function draw() {
      const c = v.ctx;
      const cs = getComputedStyle(document.body);
      c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      c.fillStyle = cs.getPropertyValue('--bg-2').trim();
      c.fillRect(0, 0, v.w, v.h);
      c.save();
      c.translate(v.w / 2, v.h / 2);
      c.scale(cam.z, cam.z);
      c.translate(-cam.x, -cam.y);
      // floor dots
      c.fillStyle = cs.getPropertyValue('--line').trim();
      const step = 40;
      const x0 = Math.floor((cam.x - v.w / cam.z) / step) * step, y0 = Math.floor((cam.y - v.h / cam.z) / step) * step;
      for (let x = x0; x < cam.x + v.w / cam.z; x += step) for (let y = y0; y < cam.y + v.h / cam.z; y += step) c.fillRect(x, y, 2, 2);
      const j = Math.min(1.4, juice());
      for (const s of stones) {
        const fall = Math.sin(s.a);
        const H = 26, W = 12, T = 4;
        const len = T + (H - T) * fall;
        c.save();
        c.translate(s.x, s.y);
        c.rotate(s.dir);
        // shadow
        c.fillStyle = 'rgba(0,0,0,.35)';
        c.fillRect(-T / 2 + 2, -W / 2 + 2, len, W);
        const light = 45 + fall * 18;
        c.fillStyle = `hsl(${(s.hue * 0.15 + 70) % 360} ${running ? 85 : 70}% ${light}%)`;
        c.fillRect(-T / 2, -W / 2, len, W);
        c.fillStyle = 'rgba(19,17,14,.75)';
        if (fall > 0.6) { c.beginPath(); c.arc(-T / 2 + len * 0.3, 0, 1.6, 0, 6.3); c.arc(-T / 2 + len * 0.7, 0, 1.6, 0, 6.3); c.fill(); c.fillRect(-T / 2 + len / 2 - 0.5, -W / 2 + 1, 1, W - 2); }
        if (s.falling && !s.done && j > 0.5) {
          c.strokeStyle = cs.getPropertyValue('--accent').trim();
          c.globalAlpha = 0.5;
          c.strokeRect(-T / 2 - 2, -W / 2 - 2, len + 4, W + 4);
          c.globalAlpha = 1;
        }
        c.restore();
      }
      if (!running && stones.length) {
        const f = stones.find((s) => !s.falling);
        if (f) {
          c.strokeStyle = cs.getPropertyValue('--accent-2').trim();
          c.lineWidth = 2;
          c.beginPath(); c.arc(f.x, f.y, 14 + Math.sin(performance.now() / 200) * 2, 0, 6.3); c.stroke();
        }
      }
      c.restore();
    }
  },
};
