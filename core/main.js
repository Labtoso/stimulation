import { state, save } from './store.js';
import { bus } from './bus.js';
import { tr } from './i18n.js';
import { initWM, isMobile } from './wm.js';
import { launch } from './apps.js';
import { ensureQuests, updateStreak, unlock } from './game.js';
import { initParticles, setPalette } from '../fx/particles.js';
import { initShake } from '../fx/shake.js';
import { initBackground } from '../ui/background.js';
import { initShell } from '../ui/shell.js';
import { initPanic } from '../ui/panic.js';
import { initCursor } from '../ui/cursor.js';
import { initMascot, mascotFirstVisit } from '../ui/mascot.js';
import { runBoot } from '../ui/boot.js';
import { initPhone } from '../ui/phone.js';

export function applyTheme() {
  const t = state.settings.theme;
  const ok = t === 'default' || state.game.owned.includes('theme:' + t);
  document.body.dataset.theme = ok ? t : 'default';
  document.body.classList.toggle('crt-on', state.settings.crt && state.game.owned.includes('fx:crt'));
  const cs = getComputedStyle(document.body);
  setPalette([cs.getPropertyValue('--accent').trim(), cs.getPropertyValue('--accent-2').trim(), cs.getPropertyValue('--text').trim()]);
  document.querySelector('meta[name="theme-color"]').content = cs.getPropertyValue('--bg').trim();
  bus.emit('theme', document.body.dataset.theme);
}

function blockZoomAndRefresh() {
  // iOS ignores user-scalable=no; stop pinch and double-tap zoom manually.
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouch < 300 && !e.target.closest('input, textarea')) e.preventDefault();
    lastTouch = now;
  }, { passive: false });
  document.addEventListener('contextmenu', (e) => { if (e.target.closest('canvas, .win-bar, .dock, .desk-icon')) e.preventDefault(); });
}

async function start() {
  document.documentElement.lang = state.settings.lang;
  applyTheme();
  initParticles(document.getElementById('fx'));
  initShake(document.getElementById('desktop'));
  initBackground(document.getElementById('bg'));
  initWM(document.getElementById('windows'));
  initShell();
  if (isMobile()) initPhone();
  initPanic();
  initCursor(document.getElementById('cursor-fx'));
  blockZoomAndRefresh();

  const params = new URLSearchParams(location.search);
  const { skipped } = await runBoot({ quick: params.has('quick') || !state.firstRun && params.has('fast') });

  initMascot();
  updateStreak();
  ensureQuests();
  if (skipped) unlock('boot_skip');
  if (state.firstRun) {
    state.firstRun = false;
    save();
    mascotFirstVisit();
    if (!params.get('app')) setTimeout(() => launch('readme'), 700);
  }
  const app = params.get('app');
  if (app) launch(app);

  bus.on('settings', ({ key }) => {
    if (key === 'theme' || key === 'crt') applyTheme();
    if (key === 'lang') location.reload();
  });
  bus.on('shop:buy', applyTheme);

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__installPrompt = e;
    bus.emit('toast', { kind: 'info', title: tr('Installierbar', 'Installable'), text: tr('Stimulation OS kann aufs Handy. Einstellungen, ganz unten.', 'Stimulation OS can live on your phone. Settings, at the bottom.'), icon: 'apps' });
  });
}

start();
