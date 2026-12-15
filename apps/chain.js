import { tr } from '../core/i18n.js';
import { makeCanvas } from '../core/apps.js';
import { sfx } from '../audio/sfx.js';
import { burst, confetti, floatText } from '../fx/particles.js';
import { haptic, quality } from '../fx/juice.js';
import { shake } from '../fx/shake.js';
import { addXP, stat, unlock } from '../core/game.js';

// One tap per level. Your tap becomes a ring, every ball that touches a ring
// becomes a ring too. Each pop in the chain is one note higher.

const COLORS = ['#d7ff3a', '#ff5a1f', '#3fb6ff', '#ff2e88', '#b25cff', '#2ec4b6', '#ffb81f'];
const LEVELS = Array.from({ length: 15 }, (_, i) => ({ n: 10 + i * 5, goal: Math.min(10 + i * 5 - 2, 2 + Math.round((10 + i * 5) * (0.2 + i * 0.045))) }));

export default {
  size: [620, 560],
  minW: 300,
  minH: 360,
  mount(ctx) {
    const v = makeCanvas(ctx);
    const hud = document.createElement('div');
    hud.className = 'ch-hud';
    ctx.el.appendChild(hud);
    const msg = document.createElement('div');
    msg.className = 'ch-msg';
    ctx.el.appendChild(msg);

    let lvl = 0, balls = [], rings = [], tapped = false, caught = 0, chain = 0, state = 'ready', wait = 0;

    function setup() {
      const L = LEVELS[lvl];
      balls = Array.from({ length: L.n }, () => {
        const a = Math.random() * Math.PI * 2, s = 40 + Math.random() * 50;
        return { x: 20 + Math.random() * (v.w - 40), y: 20 + Math.random() * (v.h - 40), vx: Math.cos(a) * s, vy: Math.sin(a) * s, c: COLORS[(Math.random() * COLORS.length) | 0], r: 7 };
      });
      rings = []; tapped = false; caught = 0; chain = 0; state = 'play';
      msg.innerHTML = `<b>${tr(`Level ${lvl + 1}`, `Level ${lvl + 1}`)}</b><span>${tr(`Erwische ${L.goal} von ${L.n}`, `Catch ${L.goal} of ${L.n}`)}</span>`;
      msg.classList.remove('show', 'stay'); void msg.offsetWidth; msg.classList.add('show');
      paintHud();
    }
    function paintHud() {
      const L = LEVELS[lvl];
      hud.innerHTML = `<span>${tr('Level', 'Level')} <b>${lvl + 1}</b></span><span class="${caught >= L.goal ? 'ok' : ''}"><b>${caught}</b> / ${L.goal}</span>`;
    }
    const R = () => Math.min(v.w, v.h) * 0.085;

    v.canvas.addEventListener('pointerdown', (e) => {
      if (state === 'ready' || state === 'idle') { setup(); return; }
      if (state !== 'play' || tapped) return;
      tapped = true;
      const p = v.toLocal(e);
      rings.push({ x: p.x, y: p.y, r: 0, t: 0, c: '#f1eadb' });
      sfx.slam(0); haptic('tap');
    });

    function popBall(b, i) {
      balls.splice(i, 1);
      caught++; chain++;
      rings.push({ x: b.x, y: b.y, r: b.r, t: 0, c: b.c });
      const r = v.canvas.getBoundingClientRect();
      const sx = r.left + b.x, sy = r.top + b.y;
      sfx.pop(Math.min(30, chain), (b.x / v.w - 0.5) * 1.2);
      if (chain % 3 === 0) haptic('pop');
      burst(sx, sy, { count: 8, speed: 180, life: 0.45, size: 3, colors: [b.c, '#f1eadb'] });
      if (chain % 10 === 0) { floatText(sx, sy - 20, `${chain}x`, b.c); sfx.combo(chain / 10); shake(0.08); }
      stat('chain_pops');
      paintHud();
    }

    ctx.loop((dt) => {
      const c = v.ctx;
      if (!v.w) return;
      if (state === 'ready' && !balls.length) {
        msg.innerHTML = `<b>${tr('Kettenreaktion', 'Chain reaction')}</b><span>${tr('Ein Tipp pro Level. Tippen zum Starten.', 'One tap per level. Tap to start.')}</span>`;
        msg.classList.add('show', 'stay');
        state = 'idle';
      }
      // move
      for (const b of balls) {
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.x < b.r || b.x > v.w - b.r) { b.vx *= -1; b.x = Math.max(b.r, Math.min(v.w - b.r, b.x)); }
        if (b.y < b.r || b.y > v.h - b.r) { b.vy *= -1; b.y = Math.max(b.r, Math.min(v.h - b.r, b.y)); }
      }
      const RR = R();
      for (const g of rings) {
        g.t += dt;
        g.r = g.t < 0.35 ? RR * (1 - Math.pow(1 - g.t / 0.35, 3)) : g.t < 1.4 ? RR : RR * Math.max(0, 1 - (g.t - 1.4) / 0.3);
      }
      rings = rings.filter((g) => g.t < 1.7);
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        for (const g of rings) {
          if (g.r > 2 && (b.x - g.x) ** 2 + (b.y - g.y) ** 2 < (g.r + b.r) ** 2) { popBall(b, i); break; }
        }
      }
      // level end
      if (state === 'play' && tapped && rings.length === 0) {
        const L = LEVELS[lvl];
        const r = v.canvas.getBoundingClientRect();
        const cx = r.left + v.w / 2, cy = r.top + v.h / 2;
        if (caught >= L.goal) {
          const all = balls.length === 0;
          sfx.reveal(all ? 3 : Math.min(2, 1 + Math.floor(lvl / 5)));
          confetti(cx, cy, all ? 140 : 60);
          addXP(10 + lvl * 4 + (all ? 30 : 0), { x: cx, y: cy });
          msg.innerHTML = `<b>${all ? tr('ALLE!', 'ALL OF THEM!') : tr('Geschafft', 'Done')}</b><span>${caught} / ${L.n}</span>`;
          if (all) unlock('chain_all');
          if (lvl === LEVELS.length - 1) unlock('chain_15');
          lvl = Math.min(LEVELS.length - 1, lvl + 1);
        } else {
          sfx.error();
          msg.innerHTML = `<b>${tr('Knapp daneben', 'So close')}</b><span>${tr(`${caught} von ${L.goal}. Tippen für nochmal.`, `${caught} of ${L.goal}. Tap to retry.`)}</span>`;
        }
        msg.classList.remove('show'); void msg.offsetWidth; msg.classList.add('show');
        state = 'wait'; wait = 1.2;
      }
      if (state === 'wait') { wait -= dt; if (wait <= 0) state = 'ready'; }

      // draw
      c.fillStyle = '#100e0b';
      c.fillRect(0, 0, v.w, v.h);
      for (const g of rings) {
        const a = Math.min(1, g.r / RR);
        c.globalAlpha = 0.28 * a;
        c.fillStyle = g.c;
        c.beginPath(); c.arc(g.x, g.y, g.r, 0, Math.PI * 2); c.fill();
        c.globalAlpha = 0.9 * a;
        c.strokeStyle = g.c; c.lineWidth = 2;
        c.stroke();
      }
      c.globalAlpha = 1;
      const glow = quality.level > 0.7;
      for (const b of balls) {
        if (glow) { c.globalAlpha = 0.25; c.fillStyle = b.c; c.beginPath(); c.arc(b.x, b.y, b.r * 2, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1; }
        c.fillStyle = b.c;
        c.beginPath(); c.arc(b.x, b.y, b.r, 0, Math.PI * 2); c.fill();
      }
    });
  },
};
