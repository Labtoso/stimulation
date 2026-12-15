import { bus } from '../core/bus.js';
import { tr } from '../core/i18n.js';
import { state, setSetting } from '../core/store.js';
import { registry, getApp, launch } from '../core/apps.js';
import { allWindows, minimizeWindow, focusedWindow } from '../core/wm.js';
import { xpForLevel, questLabel, questProgress } from '../core/game.js';
import { icon } from '../assets/icons.js';
import { sfx } from '../audio/sfx.js';
import { haptic } from '../fx/juice.js';
import { burst } from '../fx/particles.js';

// Phone layout. The desktop keeps its windows and dock; on a phone the same apps
// sit behind a home screen, a tab bar and fullscreen views with a back gesture.

const $ = (s, r = document) => r.querySelector(s);
const TILE = {
  poplab: '#ff5a1f', domino: '#7d6bff', sandbox: '#e8b04a', glowdraw: '#ff2e88', rhythm: '#2ec4b6',
  slicer: '#c6f432', fidget: '#ff8f3a', synth: '#9b5cff', zen: '#3fb6ff', videostim: '#ff3b3b',
  fabrik: '#ffb81f', lootbox: '#b25cff', whack: '#ff2e88', chain: '#2ec4b6', soap: '#f7b2c4',
};
const NEW = ['fabrik', 'lootbox', 'whack', 'chain', 'soap'];
const SOFT = ['poplab', 'sandbox', 'glowdraw', 'slicer', 'rhythm', 'synth', 'fidget', 'domino', 'zen'];
const SYS = ['achievements', 'shop', 'settings', 'taskmgr', 'calc', 'trash', 'readme', 'runaway'];

const title = (a) => tr(a.title.de, a.title.en);
let home, tabs, sheet;

function greeting() {
  const h = new Date().getHours();
  if (h < 5) return tr('Noch wach? Respekt.', 'Still up? Respect.');
  if (h < 11) return tr('Guten Morgen, Reizjunkie.', 'Morning, stimulus junkie.');
  if (h < 17) return tr('Mahlzeit. Hirn an?', 'Afternoon. Brain on?');
  if (h < 22) return tr('Guten Abend. Was knallt heute?', 'Evening. What pops today?');
  return tr('Spät. Genau richtig.', 'Late. Just right.');
}

function tile(id, big = false) {
  const a = getApp(id);
  if (!a) return '';
  const locked = a.locked?.();
  if (id === 'runaway' && locked) return '';
  return `<button class="ph-tile ${big ? 'is-big' : ''}" data-app="${id}" style="--tc:${TILE[id] || 'var(--surface-2)'}"><span class="ph-ico">${icon(locked ? 'lock' : a.icon)}</span><span class="ph-name"></span></button>`;
}

function renderHome() {
  const g = state.game;
  const need = xpForLevel(g.level);
  const pct = Math.min(100, (g.xp / need) * 100);
  const quests = g.quests.list || [];
  const qDone = quests.filter((q) => q.done).length;
  home.innerHTML = `
    <section class="ph-hello">
      <div class="ph-hello-top">
        <div class="ph-ring" style="--p:${pct.toFixed(1)}"><b>${g.level}</b><small>LV</small></div>
        <div class="ph-hello-txt"><h1></h1><p>${tr(`${g.xp} von ${need} XP`, `${g.xp} of ${need} XP`)}</p></div>
      </div>
      <div class="ph-chips">
        <button class="ph-chip" data-app="shop">${icon('coin')}<b>${g.kicks.toLocaleString(state.settings.lang)}</b><small>Kicks</small></button>
        <span class="ph-chip">${icon('flame')}<b>${g.streakDays}</b><small>${tr('Tage', 'days')}</small></span>
        <button class="ph-chip" data-app="achievements">${icon('quest')}<b>${qDone}/${quests.length}</b><small>Quests</small></button>
      </div>
      <ul class="ph-quests">${quests.map((q) => `<li class="${q.done ? 'is-done' : ''}"><span></span><i style="--q:${Math.round((questProgress(q) / q.n) * 100)}%"></i></li>`).join('')}</ul>
    </section>
    <div class="ph-heroes">
      <button class="ph-hero is-feed" data-app="videostim">${icon('video')}<span><b>${tr('Brainrot-Feed', 'Brainrot feed')}</b><small>${tr('Seife, Runner, Plinko. Alles gleichzeitig.', 'Soap, runner, plinko. All at once.')}</small></span></button>
      <button class="ph-hero is-ovl" data-app="overload">${icon('bolt')}<span><b>OVERLOAD</b><small>${tr('Nicht drücken.', 'Do not press.')}</small></span></button>
    </div>
    <h2 class="ph-h">${tr('Neu und laut', 'New and loud')}</h2>
    <div class="ph-grid is-new">${NEW.map((id) => tile(id)).join('')}</div>
    <h2 class="ph-h">${tr('Zum Drücken', 'For pressing')}</h2>
    <div class="ph-grid">${SOFT.map((id) => tile(id)).join('')}</div>
    <h2 class="ph-h">${tr('System und Kram', 'System and stuff')}</h2>
    <div class="ph-grid is-sys">${SYS.map((id) => tile(id)).join('')}</div>
    <footer class="ph-foot">
      <p>${tr('Notausgang: roter Knopf oben rechts, Handy schütteln oder dreimal oben tippen.', 'Emergency exit: red button top right, shake the phone or triple-tap the top.')}</p>
      <nav class="legal-links"><a href="https://labtoso.de/impressum/" target="_blank" rel="noopener">${tr('Impressum', 'Imprint')}</a><a href="https://labtoso.de/datenschutz/" target="_blank" rel="noopener">${tr('Datenschutz', 'Privacy')}</a></nav>
    </footer>`;
  $('.ph-hello h1', home).textContent = greeting();
  home.querySelectorAll('.ph-quests li').forEach((li, i) => { li.querySelector('span').textContent = questLabel(quests[i]); });
  home.querySelectorAll('.ph-tile .ph-name').forEach((s) => { s.textContent = title(getApp(s.parentElement.dataset.app)); });
}

function renderTabs() {
  const t = (id, ic, label, extra = '') => `<button class="ph-tab ${extra}" data-tab="${id}" aria-label="${label}">${icon(ic)}<span>${label}</span></button>`;
  tabs.innerHTML = t('home', 'home', 'Home', 'is-on')
    + t('feed', 'video', 'Feed')
    + `<button class="ph-tab ph-tab-ovl" data-tab="overload" aria-label="OVERLOAD">${icon('bolt')}</button>`
    + t('trophies', 'trophy', tr('Trophäen', 'Trophies'))
    + t('more', 'dots', tr('Mehr', 'More'));
}

function renderSheet() {
  const muted = state.settings.muted;
  sheet.innerHTML = `<div class="ph-sheet-card" role="dialog" aria-label="${tr('Mehr', 'More')}">
    <i class="ph-grab"></i>
    <div class="ph-sheet-grid">
      ${['settings', 'shop', 'taskmgr', 'readme'].map((id) => `<button data-app="${id}">${icon(getApp(id).icon)}<span>${title(getApp(id))}</span></button>`).join('')}
      <button data-k="mute">${icon(muted ? 'mute' : 'vol')}<span>${muted ? tr('Ton an', 'Sound on') : tr('Stumm', 'Mute')}</span></button>
      <button data-k="switch">${icon('apps')}<span>${tr('Offene Apps', 'Open apps')}</span></button>
    </div>
    <nav class="legal-links"><a href="https://labtoso.de/impressum/" target="_blank" rel="noopener">${tr('Impressum', 'Imprint')}</a><a href="https://labtoso.de/datenschutz/" target="_blank" rel="noopener">${tr('Datenschutz', 'Privacy')}</a></nav>
  </div>`;
}

function openSheet(open) {
  if (open) renderSheet();
  sheet.hidden = !open;
  if (open) { sfx.whoosh(true, 0.08); haptic('tap'); }
}

function setTab(id) {
  tabs.querySelectorAll('.ph-tab').forEach((b) => b.classList.toggle('is-on', b.dataset.tab === id));
}

function inApp() {
  const open = allWindows().some((w) => !w.minimized);
  document.body.classList.toggle('ph-in-app', open);
  if (!open) { setTab('home'); renderHome(); }
}

function goHome() {
  for (const w of allWindows()) if (!w.minimized) minimizeWindow(w);
  openSheet(false);
  inApp();
}

// Turns a desktop window into a phone view: back arrow on the left, no drag, no maximise.
function decorate(win) {
  const bar = $('.win-bar', win.el);
  if (!bar || $('.ph-back', bar)) return;
  const b = document.createElement('button');
  b.className = 'ph-back';
  b.setAttribute('aria-label', tr('Zurück', 'Back'));
  b.innerHTML = icon('back');
  b.addEventListener('click', (e) => { e.stopPropagation(); sfx.whoosh(false, 0.08); haptic('tap'); minimizeWindow(win); });
  bar.prepend(b);
}

function bindEdgeSwipe() {
  const edge = document.createElement('div');
  edge.className = 'ph-edge';
  edge.setAttribute('aria-hidden', 'true');
  document.body.appendChild(edge);
  let s = null;
  edge.addEventListener('pointerdown', (e) => { s = { x: e.clientX, y: e.clientY }; edge.setPointerCapture(e.pointerId); });
  edge.addEventListener('pointermove', (e) => {
    if (!s) return;
    const w = focusedWindow();
    if (w && !w.minimized) w.el.style.translate = `${Math.max(0, e.clientX - s.x) * 0.6}px 0`;
  });
  const end = (e) => {
    if (!s) return;
    const dx = e.clientX - s.x, dy = Math.abs(e.clientY - s.y);
    const w = focusedWindow();
    if (w) w.el.style.translate = '';
    if (w && !w.minimized && dx > 70 && dy < 90) { sfx.whoosh(false, 0.08); haptic('tap'); minimizeWindow(w); }
    s = null;
  };
  edge.addEventListener('pointerup', end);
  edge.addEventListener('pointercancel', end);
}

export function initPhone() {
  document.body.classList.add('is-phone');
  home = document.createElement('main');
  home.id = 'ph-home';
  home.className = 'ph-home';
  tabs = document.createElement('nav');
  tabs.id = 'ph-tabs';
  tabs.className = 'ph-tabs';
  tabs.setAttribute('aria-label', tr('Navigation', 'Navigation'));
  sheet = document.createElement('div');
  sheet.className = 'ph-sheet';
  sheet.hidden = true;
  $('#windows').before(home);
  $('#desktop').after(tabs, sheet);
  renderHome();
  renderTabs();
  bindEdgeSwipe();

  tabs.addEventListener('click', (e) => {
    const b = e.target.closest('.ph-tab');
    if (!b) return;
    sfx.click();
    haptic('click');
    const id = b.dataset.tab;
    if (id === 'more') { openSheet(sheet.hidden); return; }
    openSheet(false);
    setTab(id);
    if (id === 'home') { goHome(); home.scrollTo({ top: 0, behavior: 'smooth' }); }
    if (id === 'feed') launch('videostim');
    if (id === 'overload') { const r = b.getBoundingClientRect(); burst(r.left + r.width / 2, r.top, { count: 14, speed: 240, life: 0.5, colors: ['#ff3b3b', '#ff5a1f', '#d7ff3a'] }); launch('overload'); }
    if (id === 'trophies') launch('achievements');
  });
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) { openSheet(false); return; }
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'mute') { setSetting('muted', !state.settings.muted); sfx.toggle(!state.settings.muted); renderSheet(); }
    if (k === 'switch') { openSheet(false); import('./shell.js').then((m) => m.openSwitcher()); }
    if (e.target.closest('[data-app]')) openSheet(false);
  });
  let sy = null;
  sheet.addEventListener('pointerdown', (e) => { sy = e.clientY; });
  sheet.addEventListener('pointerup', (e) => { if (sy !== null && e.clientY - sy > 70) openSheet(false); sy = null; });

  bus.on('window:open', (w) => { decorate(w); inApp(); });
  bus.on('window:restore', inApp);
  bus.on('window:minimize', inApp);
  bus.on('window:close', () => setTimeout(inApp, 0));
  bus.on('app:open', ({ app }) => {
    const map = { videostim: 'feed', overload: 'overload', achievements: 'trophies' };
    setTab(map[app.id] || '');
  });
  let pending = 0;
  const refresh = () => { if (pending) return; pending = setTimeout(() => { pending = 0; if (!document.body.classList.contains('ph-in-app')) renderHome(); }, 250); };
  ['xp', 'kicks', 'levelup', 'shop:buy', 'achievement', 'stat'].forEach((ev) => bus.on(ev, refresh));
  bus.on('panic', () => { openSheet(false); setTimeout(inApp, 50); });
  addEventListener('popstate', () => { if (document.body.classList.contains('ph-in-app')) goHome(); });
  inApp();
  return { goHome };
}
