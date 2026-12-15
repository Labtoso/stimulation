import { bus } from '../core/bus.js';
import { tr } from '../core/i18n.js';
import { panicSilence } from '../audio/engine.js';
import { stopShake } from '../fx/shake.js';
import { closeAll } from '../core/wm.js';
import { unlock } from '../core/game.js';
import { setBgBoost } from './background.js';
import { launch } from '../core/apps.js';

// Emergency exit. Reachable via the red button, holding Esc or Space,
// shaking the phone, or triple-tapping the top bar. Stops everything instantly.

let lastPanic = 0;

export function panic(reason = 'button') {
  const now = performance.now();
  if (now - lastPanic < 600) return;
  lastPanic = now;
  bus.emit('panic', reason);
  panicSilence();
  stopShake();
  setBgBoost(0);
  const desk = document.getElementById('desktop');
  desk.classList.remove('is-overloaded');
  desk.style.removeProperty('--ovl-filter');
  desk.style.transform = '';
  document.body.classList.remove('is-meltdown');
  closeAll({ force: true, silent: true, filter: (w) => w.appId === 'overload' || w.el.classList.contains('is-spam') });
  document.querySelectorAll('.ovl-layer, .fake-error, .fake-cursor, .bsod').forEach((el) => el.remove());
  unlock('panic');

  const calm = document.createElement('div');
  calm.className = 'calm-screen';
  calm.setAttribute('role', 'dialog');
  calm.setAttribute('aria-label', tr('Ruhemodus', 'Calm mode'));
  calm.innerHTML = `<div><h2>${tr('Alles ruhig.', 'All calm.')}</h2><p>${tr('Effekte aus, Ton runter. Atmen. Ein. Aus.', 'Effects off, sound down. Breathe. In. Out.')}</p><p style="margin-top:22px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn" data-k="back">${tr('Zurück zum Desktop', 'Back to desktop')}</button><button class="btn primary" data-k="zen">${tr('Zum Zen-Teich', 'To the Zen Pond')}</button></p></div>`;
  document.body.appendChild(calm);
  calm.addEventListener('click', (e) => {
    const k = e.target.closest('button')?.dataset.k;
    if (!k) return;
    calm.remove();
    if (k === 'zen') launch('zen');
  });
  setTimeout(() => calm.querySelector('.btn.primary')?.focus(), 30);
}

export function initPanic() {
  document.getElementById('panic').addEventListener('click', () => panic('button'));

  // Hold Esc (0.6 s) or Space (1 s).
  const holds = {};
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.key === 'Escape' || e.key === ' ') {
      const ms = e.key === 'Escape' ? 600 : 1000;
      document.getElementById('panic').classList.add('is-holding');
      holds[e.key] = setTimeout(() => panic('key'), ms);
    }
  });
  addEventListener('keyup', (e) => {
    clearTimeout(holds[e.key]);
    document.getElementById('panic').classList.remove('is-holding');
  });

  // Triple tap on the top bar.
  let taps = [];
  document.getElementById('topbar').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    const t = performance.now();
    taps = taps.filter((x) => t - x < 600);
    taps.push(t);
    if (taps.length >= 3) { taps = []; panic('triple'); }
  });

  // Shake the phone.
  let shakes = [];
  addEventListener('devicemotion', (e) => {
    const a = e.accelerationIncludingGravity || e.acceleration;
    if (!a) return;
    const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0);
    if (m > 32) {
      const t = performance.now();
      shakes = shakes.filter((x) => t - x < 900);
      shakes.push(t);
      if (shakes.length >= 3) { shakes = []; panic('shake'); }
    }
  });
}
