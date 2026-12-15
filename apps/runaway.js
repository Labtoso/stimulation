import { tr, rand } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst, confetti } from '../fx/particles.js';
import { unlock } from '../core/game.js';
import { isMobile, closeWindow } from '../core/wm.js';

// A window that runs away from the cursor. Catch its close button to win.

const TAUNTS = [['Zu langsam!', 'Too slow!'], ['Fast!', 'Almost!'], ['Nö.', 'Nope.'], ['Hihi.', 'Hehe.'], ['Versuch es weiter.', 'Keep trying.'], ['Ich bin frei!', 'I am free!']];

export default {
  size: [300, 190],
  resizable: false,
  mount(ctx) {
    const w = ctx.win;
    ctx.el.innerHTML = `<div class="runaway"><b>${tr('Fang mich.', 'Catch me.')}</b><span data-k="t">${tr('Klick auf mein X.', 'Click my X.')}</span></div>`;
    const t = ctx.el.querySelector('[data-k="t"]');
    let escapes = 0;
    let vx = 0, vy = 0;
    const tired = () => Math.max(0.15, 1 - escapes / 60);
    const flee = (px, py) => {
      const r = w.el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = cx - px, dy = cy - py;
      const d = Math.hypot(dx, dy) || 1;
      const reach = Math.max(r.width, r.height) * 0.75 + 40;
      if (d < reach) {
        const push = (reach - d) * 0.9 * tired();
        vx += (dx / d) * push; vy += (dy / d) * push;
        if (Math.random() < 0.06) { escapes++; t.textContent = tr(...rand(TAUNTS)); sfx.blip(12 + (escapes % 12), 0.04, 'ui'); }
      }
    };
    ctx.listen(window, 'pointermove', (e) => { if (!isMobile()) flee(e.clientX, e.clientY); });
    ctx.listen(window, 'pointerdown', (e) => {
      if (isMobile() && !w.el.contains(e.target)) { escapes++; t.textContent = tr(...rand(TAUNTS)); }
    });
    ctx.loop((dt) => {
      if (isMobile()) return;
      vx *= Math.exp(-6 * dt); vy *= Math.exp(-6 * dt);
      w.x += vx * dt * 8; w.y += vy * dt * 8;
      const maxX = innerWidth - w.w, maxY = innerHeight - w.h - 70;
      if (w.x < 0) { w.x = 0; vx = Math.abs(vx); } if (w.x > maxX) { w.x = maxX; vx = -Math.abs(vx); }
      if (w.y < 44) { w.y = 44; vy = Math.abs(vy); } if (w.y > maxY) { w.y = maxY; vy = -Math.abs(vy); }
      w.el.style.setProperty('--x', `${w.x}px`);
      w.el.style.setProperty('--y', `${w.y}px`);
      w.el.style.setProperty('--tilt', `${Math.max(-8, Math.min(8, vx * 0.05))}deg`);
    });
    // on phones it cheats differently: the X button hops around inside the window
    const x = w.el.querySelector('[data-act="close"]');
    const caught = (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (isMobile() && Math.random() < 0.7 - escapes * 0.03) {
        escapes++;
        x.style.transform = `translate(${-Math.random() * 160}px, ${Math.random() * 100}px)`;
        t.textContent = tr(...rand(TAUNTS));
        sfx.blip(10, 0.05, 'ui');
        return;
      }
      const r = w.el.getBoundingClientRect();
      confetti(r.left + r.width / 2, r.top + r.height / 2, 140);
      burst(r.left + r.width / 2, r.top, { count: 40, speed: 500, shape: 'mix' });
      sfx.fanfare();
      unlock('runaway');
      closeWindow(w, { force: true });
    };
    x.addEventListener('click', caught, true);
  },
};
