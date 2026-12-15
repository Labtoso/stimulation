import { tr } from '../core/i18n.js';
import { makeCanvas } from '../core/apps.js';
import { sfx } from '../audio/sfx.js';
import { burst, floatText } from '../fx/particles.js';
import { haptic } from '../fx/juice.js';
import { addXP, stat, unlock } from '../core/game.js';

// Cut the soap yourself. Drag the knife down through the bar, the end piece
// falls off and breaks into cubes along the scored lines. Thin slices crunch best.

const SOAPS = [
  ['#f7b2c4', '#f9d0db', '#f39bb2'], ['#b5e4ca', '#d7f2e3', '#8fd3ae'], ['#f8d49a', '#fbe6c3', '#f2bf6c'],
  ['#bfc8ff', '#dde2ff', '#9eabff'], ['#d7ff3a', '#ecffa6', '#bde60e'], ['#ffb38f', '#ffd6c2', '#ff9466'], ['#e7c8ff', '#f3e3ff', '#cfa0ff'],
];
const rr = (a, b) => a + Math.random() * (b - a);

export default {
  size: [620, 520],
  minW: 300,
  minH: 360,
  mount(ctx) {
    const v = makeCanvas(ctx);
    const hud = document.createElement('div');
    hud.className = 'sp-hud';
    hud.innerHTML = `<span>${tr('Scheiben', 'Slices')} <b data-k="n">0</b></span><button class="btn" data-k="new">${tr('Neue Seife', 'New soap')}</button>`;
    ctx.el.appendChild(hud);
    const $ = (k) => hud.querySelector(`[data-k="${k}"]`);

    let soap, cubes = [], dust = [], cut = null, slices = 0, knife = { x: 0, y: 0, show: false };
    const geo = () => {
      const h = Math.min(v.h * 0.42, 220), top = v.h * 0.5 - h * 0.55;
      return { top, h, floor: v.h - 24 };
    };
    function newSoap() {
      const pal = SOAPS[(Math.random() * SOAPS.length) | 0];
      soap = { x0: v.w * 0.12, x1: v.w * 0.82, pal, rows: 3 + ((Math.random() * 3) | 0), swirl: Math.random() * 10, specks: Array.from({ length: 40 }, () => [Math.random(), Math.random(), rr(0.6, 1.6)]) };
      cubes = [];
      sfx.whoosh(true, 0.1);
    }
    $('new').addEventListener('click', () => { newSoap(); sfx.click(); });

    v.canvas.addEventListener('pointerdown', (e) => {
      const p = v.toLocal(e);
      const g = geo();
      if (p.x > soap.x0 + 6 && p.x < soap.x1 - 4 && p.y < g.top + g.h * 0.5) {
        cut = { x: p.x, depth: 0, lastY: p.y, lastT: performance.now() };
        v.canvas.setPointerCapture(e.pointerId);
      }
      knife = { x: p.x, y: p.y, show: true };
    });
    v.canvas.addEventListener('pointermove', (e) => {
      const p = v.toLocal(e);
      knife.x = cut ? cut.x : p.x; knife.y = p.y; knife.show = true;
      if (!cut) return;
      const g = geo();
      const d = Math.max(0, Math.min(1, (p.y - g.top) / g.h));
      if (d > cut.depth) {
        const now = performance.now();
        const speed = Math.min(1, (d - cut.depth) * 1000 / Math.max(8, now - cut.lastT) / 6);
        cut.lastT = now;
        cut.depth = d;
        sfx.crunch(0.3 + speed * 0.7, (cut.x / v.w - 0.5) * 0.8);
        if (Math.random() < 0.5) dust.push({ x: cut.x + rr(-3, 3), y: g.top + d * g.h, vx: rr(-60, 60), vy: rr(-80, -10), life: 0.6, c: soap.pal[(Math.random() * 3) | 0] });
        if (Math.random() < 0.3) haptic('tap');
        if (d >= 0.99) finishCut();
      }
    });
    const up = () => { cut = null; };
    v.canvas.addEventListener('pointerup', up);
    v.canvas.addEventListener('pointercancel', up);
    v.canvas.addEventListener('pointerleave', () => { knife.show = false; });

    function finishCut() {
      const g = geo();
      const x = cut.x, w = soap.x1 - x;
      cut = null;
      soap.x1 = x;
      slices++;
      $('n').textContent = slices;
      stat('soap_slices');
      // break the slice into cubes along the scored rows
      const ch = g.h / soap.rows;
      for (let i = 0; i < soap.rows; i++) {
        cubes.push({ x: x + w / 2, y: g.top + ch * (i + 0.5), w, h: ch, vx: rr(30, 110) + i * 8, vy: rr(-60, 10), r: 0, vr: rr(-2, 3), c: soap.pal[i % 2], landed: false });
      }
      const r = v.canvas.getBoundingClientRect();
      const thin = w < v.w * 0.06;
      sfx.thud(0.18);
      haptic('pop');
      burst(r.left + x, r.top + g.top + g.h / 2, { count: 10, speed: 140, life: 0.5, size: 2.5, colors: soap.pal });
      if (thin) { floatText(r.left + x, r.top + g.top - 10, tr('Hauchdünn', 'Paper thin'), soap.pal[2]); addXP(3, null, true); sfx.combo(slices % 12); }
      if (slices % 20 === 0) addXP(15, { x: r.left + x, y: r.top + g.top });
      if (slices >= 100) unlock('soap_100');
      if (soap.x1 - soap.x0 < v.w * 0.05) setTimeout(newSoap, 600);
    }

    ctx.loop((dt) => {
      if (!v.w) return;
      if (!soap) newSoap();
      const c = v.ctx, g = geo();
      // table
      c.fillStyle = '#e9e1d4'; c.fillRect(0, 0, v.w, v.h);
      c.fillStyle = '#d8cfc0'; c.fillRect(0, g.floor, v.w, v.h - g.floor);
      // cubes
      for (const q of cubes) {
        if (!q.landed) {
          q.vy += 1100 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.r += q.vr * dt;
          if (q.y + q.h / 2 > g.floor) {
            q.y = g.floor - q.h / 2;
            if (q.vy > 160) { sfx.clack(Math.min(0.7, q.vy / 900), rr(-4, 4)); }
            q.vy *= -0.25; q.vx *= 0.55; q.vr *= 0.4;
            if (Math.abs(q.vy) < 30) { q.landed = true; q.r = Math.round(q.r / (Math.PI / 2)) * (Math.PI / 2); }
          }
        }
        c.save(); c.translate(q.x, q.y); c.rotate(q.r);
        c.fillStyle = q.c; c.fillRect(-q.w / 2, -q.h / 2, q.w, q.h);
        c.fillStyle = 'rgba(255,255,255,.25)'; c.fillRect(-q.w / 2, -q.h / 2, q.w, 3);
        c.restore();
      }
      if (cubes.length > 90) cubes.splice(0, cubes.length - 90);
      // soap bar
      const w = soap.x1 - soap.x0;
      if (w > 0) {
        const ch = g.h / soap.rows;
        for (let i = 0; i < soap.rows; i++) { c.fillStyle = soap.pal[i % 2]; c.fillRect(soap.x0, g.top + ch * i, w, ch); }
        c.fillStyle = 'rgba(255,255,255,.35)';
        for (const [sx, sy, sz] of soap.specks) { const px = soap.x0 + sx * (v.w * 0.7); if (px < soap.x1) c.fillRect(px, g.top + sy * g.h, sz, sz); }
        c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = 1;
        for (let i = 1; i < soap.rows; i++) { c.beginPath(); c.moveTo(soap.x0, g.top + ch * i); c.lineTo(soap.x1, g.top + ch * i); c.stroke(); }
        c.fillStyle = 'rgba(0,0,0,.1)'; c.fillRect(soap.x0, g.top + g.h, w, 6);
        c.fillStyle = soap.pal[2]; c.fillRect(soap.x1 - 3, g.top, 3, g.h);
      }
      // cut groove
      if (cut) { c.fillStyle = 'rgba(0,0,0,.22)'; c.fillRect(cut.x - 1, g.top, 2, cut.depth * g.h); }
      // dust
      for (const d of dust) { d.vy += 500 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; c.globalAlpha = Math.max(0, d.life / 0.6); c.fillStyle = d.c; c.fillRect(d.x, d.y, 2.5, 2.5); }
      c.globalAlpha = 1;
      dust = dust.filter((d) => d.life > 0);
      // knife
      if (knife.show) {
        const ky = cut ? g.top + cut.depth * g.h : knife.y;
        c.fillStyle = '#c9ced6'; c.fillRect(knife.x - 2, ky - 150, 4, 150);
        c.fillStyle = '#5a5047'; c.fillRect(knife.x - 6, ky - 210, 12, 60);
      }
      if (!slices) {
        c.fillStyle = 'rgba(19,17,14,.55)'; c.font = '600 14px "JB Mono", monospace'; c.textAlign = 'center';
        c.fillText(tr('Oben an der Seife ansetzen und nach unten ziehen', 'Start at the top of the soap and drag down'), v.w / 2, g.top - 24);
      }
    });
  },
};
