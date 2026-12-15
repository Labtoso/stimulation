import { bus } from '../core/bus.js';
import { state, setSetting, save } from '../core/store.js';
import { tr } from '../core/i18n.js';
import { registry, launch, appTitle, getApp } from '../core/apps.js';
import { allWindows, restoreWindow, minimizeWindow, isMobile, focusedWindow, closeWindow, cycleFocus } from '../core/wm.js';
import { xpForLevel, bumpCombo, unlock, stat } from '../core/game.js';
import { icon } from '../assets/icons.js';
import { sfx } from '../audio/sfx.js';
import { haptic, juice } from '../fx/juice.js';
import { burst } from '../fx/particles.js';
import { ripple } from './background.js';

const $ = (s, r = document) => r.querySelector(s);

// ---------- generic modal ----------
export function modal({ title, body, actions = [], warn = false, onClose }) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${warn ? 'warn' : ''}" role="alertdialog" aria-modal="true" aria-labelledby="m-title"><h2 id="m-title"></h2><div class="m-body"></div><div class="actions"></div></div>`;
  back.querySelector('h2').textContent = title;
  const b = back.querySelector('.m-body');
  if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
  const close = (val) => { back.remove(); onClose?.(val); };
  for (const a of actions) {
    const btn = document.createElement('button');
    btn.className = `btn ${a.kind || ''}`;
    btn.textContent = a.label;
    btn.addEventListener('click', () => { sfx.click(); close(a.value); a.onClick?.(); });
    back.querySelector('.actions').appendChild(btn);
  }
  $('#overlay-root').appendChild(back);
  setTimeout(() => back.querySelector('.actions .btn:last-child')?.focus(), 30);
  sfx.open();
  return { close, el: back };
}

// ---------- toasts & notification center ----------
const history = [];
let unread = 0;
function toast({ kind = 'info', title = '', text = '', sub = '', icon: ic = 'bell', duration = 3800 }) {
  history.unshift({ title, text, sub, t: new Date() });
  if (history.length > 40) history.pop();
  unread++;
  updateBell();
  if (kind !== 'ach' && kind !== 'level') sfx.glitter(3);
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.innerHTML = `<div class="t-ico">${icon(ic)}</div><div><b></b><strong></strong>${sub ? '<small></small>' : ''}</div>`;
  el.querySelector('b').textContent = title;
  el.querySelector('strong').textContent = text;
  if (sub) el.querySelector('small').textContent = sub;
  el.addEventListener('click', () => dismiss());
  const host = $('#toasts');
  host.prepend(el);
  while (host.children.length > (isMobile() ? 1 : 4)) host.lastChild.remove();
  $('#sr-live').textContent = `${title}: ${text}`;
  let gone = false;
  const dismiss = () => { if (gone) return; gone = true; el.classList.add('is-out'); setTimeout(() => el.remove(), 260); };
  setTimeout(dismiss, isMobile() ? Math.min(duration, 2600) : duration);
}
bus.on('toast', toast);

function updateBell() {
  const b = $('#tb-bell');
  b.innerHTML = icon('bell') + (unread ? '<span class="badge"></span>' : '');
  b.setAttribute('aria-label', tr(`Benachrichtigungen, ${unread} neu`, `Notifications, ${unread} new`));
}

function toggleNotif(force) {
  const n = $('#notif');
  const open = force ?? n.hidden;
  if (!open) { n.hidden = true; return; }
  closeStart();
  unread = 0;
  updateBell();
  const fmt = (d) => d.toLocaleTimeString(state.settings.lang, { hour: '2-digit', minute: '2-digit' });
  n.innerHTML = `<div class="row"><h3>${tr('Benachrichtigungen', 'Notifications')}</h3><button class="btn" data-clear>${tr('Leeren', 'Clear')}</button></div>` +
    (history.length ? history.map((h) => `<div class="notif-item"><time>${fmt(h.t)}</time><div><strong></strong></div><div class="muted"></div></div>`).join('') : `<p class="notif-empty">${tr('Nichts los. Verdächtig ruhig hier.', 'Nothing here. Suspiciously quiet.')}</p>`);
  n.querySelectorAll('.notif-item').forEach((el, i) => {
    el.querySelector('strong').textContent = `${history[i].title}: ${history[i].text}`;
    el.querySelector('.muted').textContent = history[i].sub || '';
  });
  n.querySelector('[data-clear]').addEventListener('click', () => { history.length = 0; sfx.whoosh(false); toggleNotif(true); });
  n.hidden = false;
  sfx.whoosh(true, 0.08);
}

// ---------- top bar ----------
const clockModes = ['time', 'pop', 'hex', 'dopamine', 'beats'];
let clockMode = 0;
let nextPop = 0;

function renderClock() {
  const c = $('#tb-clock');
  const d = new Date();
  const mode = clockModes[clockMode];
  let s;
  if (mode === 'time') s = d.toLocaleTimeString(state.settings.lang, { hour: '2-digit', minute: '2-digit' });
  else if (mode === 'pop') {
    if (!nextPop || Date.now() > nextPop) nextPop = Date.now() + (7 + Math.random() * 40) * 1000;
    s = tr(`Pop in ${Math.ceil((nextPop - Date.now()) / 1000)}s`, `Pop in ${Math.ceil((nextPop - Date.now()) / 1000)}s`);
  } else if (mode === 'hex') s = '0x' + (d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()).toString(16).toUpperCase();
  else if (mode === 'dopamine') s = tr(`${(d.getSeconds() * 1.7 % 100).toFixed(0)}% Dopa`, `${(d.getSeconds() * 1.7 % 100).toFixed(0)}% dopa`);
  else {
    const beats = (((d.getUTCHours() + 1) * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds()) / 86.4) % 1000;
    s = '@' + beats.toFixed(1);
  }
  c.textContent = s;
  c.setAttribute('aria-label', tr('Uhr, klicken für Quatsch-Modus', 'Clock, click for silly mode'));
}

function popTick() {
  if (clockModes[clockMode] === 'pop' && nextPop && Date.now() > nextPop) {
    const r = $('#tb-clock').getBoundingClientRect();
    burst(r.left + r.width / 2, r.bottom, { count: 24, speed: 300, shape: 'mix', life: 0.8 });
    sfx.pop(Math.random() * 10 | 0);
    nextPop = 0;
  }
}

function renderStats() {
  const g = state.game;
  const k = $('#tb-kicks');
  k.innerHTML = `${icon('coin')}<span>${g.kicks.toLocaleString(state.settings.lang)}</span>`;
  k.setAttribute('aria-label', tr(`${g.kicks} Kicks, Shop öffnen`, `${g.kicks} Kicks, open shop`));
  const lv = $('#tb-level');
  lv.querySelector('.lvl').textContent = `LV ${g.level}`;
  lv.querySelector('.xpbar i').style.width = `${Math.min(100, (g.xp / xpForLevel(g.level)) * 100)}%`;
  lv.setAttribute('aria-label', tr(`Level ${g.level}, ${g.xp} von ${xpForLevel(g.level)} XP`, `Level ${g.level}, ${g.xp} of ${xpForLevel(g.level)} XP`));
}

function bumpEl(el) { el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump'); }

function renderVol() {
  const v = $('#tb-vol');
  v.innerHTML = icon(state.settings.muted ? 'mute' : 'vol');
  v.setAttribute('aria-label', state.settings.muted ? tr('Ton an', 'Unmute') : tr('Stumm', 'Mute'));
  v.setAttribute('aria-pressed', String(state.settings.muted));
}

// ---------- desktop icons ----------
function renderDesktop() {
  const ul = $('#desk-icons');
  const order = ['poplab', 'domino', 'sandbox', 'glowdraw', 'rhythm', 'slicer', 'fidget', 'synth', 'zen', 'videostim', 'fabrik', 'lootbox', 'whack', 'chain', 'soap', 'overload', 'achievements', 'shop', 'taskmgr', 'calc', 'trash', 'readme', 'settings', 'runaway'];
  ul.innerHTML = '';
  for (const id of order) {
    const a = getApp(id);
    if (!a) continue;
    if (id === 'runaway' && a.locked?.()) continue;
    const li = document.createElement('li');
    li.innerHTML = `<button class="desk-icon ${id === 'overload' ? 'is-danger' : ''}" data-app="${id}"><span class="ico-wrap">${icon(a.icon)}</span><span></span></button>`;
    li.querySelector('span:last-child').textContent = appTitle(a);
    ul.appendChild(li);
  }
}

// ---------- dock ----------
const dockPinned = ['poplab', 'sandbox', 'glowdraw', 'fabrik', 'whack', 'chain', 'videostim', 'overload', 'settings'];
function renderDock() {
  $('#dock-start').innerHTML = icon('logo');
  $('#dock-start').setAttribute('aria-label', tr('Startmenü', 'Start menu'));
  const host = $('#dock-apps');
  const running = new Set(allWindows().map((w) => w.appId));
  const ids = [...new Set([...dockPinned, ...running])];
  host.innerHTML = '';
  for (const id of ids) {
    const a = getApp(id);
    if (!a) continue;
    const b = document.createElement('button');
    b.className = `dock-item ${running.has(id) ? 'is-running' : ''} ${id === 'overload' ? 'is-overload' : ''}`;
    b.dataset.app = id;
    b.innerHTML = icon(a.icon);
    b.setAttribute('aria-label', appTitle(a));
    host.appendChild(b);
  }
}

let tip = null;
function bindDockMagnet() {
  const dock = $('#dock');
  dock.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const items = dock.querySelectorAll('.dock-item, .dock-start');
    const j = Math.min(1.3, juice());
    items.forEach((it) => {
      const r = it.getBoundingClientRect();
      const d = Math.abs(e.clientX - (r.left + r.width / 2));
      const m = 1 + Math.max(0, 1 - d / 120) * 0.42 * j;
      it.style.setProperty('--mag', m.toFixed(3));
    });
    const hit = e.target.closest('.dock-item');
    if (hit) {
      if (!tip) { tip = document.createElement('div'); tip.className = 'dock-tip'; document.body.appendChild(tip); }
      const r = hit.getBoundingClientRect();
      tip.textContent = hit.getAttribute('aria-label');
      tip.style.left = `${r.left + r.width / 2}px`;
      tip.style.top = `${r.top - 24}px`;
      if (hit !== dock._lastHover) { sfx.hover(); dock._lastHover = hit; }
    } else if (tip) { tip.remove(); tip = null; dock._lastHover = null; }
  });
  dock.addEventListener('pointerleave', () => {
    dock.querySelectorAll('.dock-item, .dock-start').forEach((it) => it.style.setProperty('--mag', '1'));
    tip?.remove(); tip = null; dock._lastHover = null;
  });
  dock.addEventListener('click', (e) => {
    const it = e.target.closest('.dock-item');
    if (!it) return;
    const id = it.dataset.app;
    sfx.click();
    haptic('click');
    const wins = allWindows().filter((w) => w.appId === id);
    if (wins.length) {
      const w = wins[wins.length - 1];
      if (!w.minimized && focusedWindow() === w) minimizeWindow(w); else restoreWindow(w);
    } else {
      it.classList.remove('is-bounce'); void it.offsetWidth; it.classList.add('is-bounce');
      launch(id);
    }
  });
}

// ---------- start menu ----------
function renderStart() {
  const m = $('#startmenu');
  const groups = [
    ['soft', tr('Sanft und befriedigend', 'Soft and satisfying')],
    ['system', tr('System und Kram', 'System and stuff')],
    ['secret', tr('Geheim', 'Secret')],
  ];
  let html = `<div class="sm-head"><div><h2>${tr('Hallo, Mensch.', 'Hello, human.')}</h2><p>${tr(`Level ${state.game.level} · ${state.game.kicks} Kicks · ${state.game.streakDays} Tage Serie`, `Level ${state.game.level} · ${state.game.kicks} Kicks · ${state.game.streakDays} day streak`)}</p></div></div>`;
  for (const [g, label] of groups) {
    const apps = registry.filter((a) => a.group === g);
    if (!apps.length) continue;
    if (g === 'secret' && apps.every((a) => a.locked?.())) continue;
    html += `<div class="sm-group">${label}</div><div class="sm-grid">`;
    for (const a of apps) html += `<button class="sm-app ${a.locked?.() ? 'is-locked' : ''}" data-app="${a.id}">${icon(a.locked?.() ? 'lock' : a.icon)}<span>${appTitle(a)}</span></button>`;
    html += '</div>';
  }
  html += `<button class="big-red" data-app="overload">${icon('bolt')}<span>OVERLOAD<small>${tr('Nicht drücken. Okay, doch.', 'Do not press. Okay, fine.')}</small></span></button>`;
  html += `<div class="sm-foot"><span>${tr('Notausgang: Panik-Knopf oder Esc lange halten', 'Emergency exit: panic button or hold Esc')}</span><nav class="legal-links"><a href="https://labtoso.de/impressum/" target="_blank" rel="noopener">${tr('Impressum', 'Imprint')}</a><a href="https://labtoso.de/datenschutz/" target="_blank" rel="noopener">${tr('Datenschutz', 'Privacy')}</a></nav></div>`;
  m.innerHTML = html;
}

function openStart() {
  const m = $('#startmenu');
  toggleNotif(false);
  renderStart();
  m.hidden = false;
  m.classList.remove('is-out');
  m.classList.add('is-in');
  $('#dock-start').setAttribute('aria-expanded', 'true');
  sfx.whoosh(true, 0.1);
  haptic('tap');
  setTimeout(() => m.querySelector('.sm-app')?.focus({ preventScroll: true }), 40);
}
export function closeStart() {
  const m = $('#startmenu');
  if (m.hidden) return;
  m.classList.remove('is-in');
  m.classList.add('is-out');
  $('#dock-start').setAttribute('aria-expanded', 'false');
  setTimeout(() => { m.hidden = true; m.classList.remove('is-out'); }, 160);
}
export function toggleStart() { if ($('#startmenu').hidden) openStart(); else { closeStart(); sfx.whoosh(false, 0.08); } }

// ---------- mobile: home gesture & switcher ----------
function bindMobile() {
  const bar = $('#home-bar');
  let start = null;
  bar.addEventListener('pointerdown', (e) => { start = { y: e.clientY, t: performance.now() }; bar.setPointerCapture(e.pointerId); });
  bar.addEventListener('pointerup', (e) => {
    if (!start) return;
    const dy = start.y - e.clientY;
    const dt = performance.now() - start.t;
    start = null;
    if (dy > 60 && dt > 380) openSwitcher();
    else if (dy > 25) goHome();
    else if (Math.abs(dy) < 10) {
      // a tap on the bar: double tap opens the switcher
      const now = performance.now();
      if (now - (bar._lastTap || 0) < 320) openSwitcher(); else goHome();
      bar._lastTap = now;
    }
  });
}

function goHome() {
  const w = focusedWindow();
  if (w && !w.minimized) minimizeWindow(w);
  closeStart();
  $('#switcher').hidden = true;
  haptic('tap');
}

function openSwitcher() {
  const s = $('#switcher');
  const wins = allWindows();
  s.innerHTML = wins.length ? '' : `<p class="sw-empty">${tr('Keine Apps offen. Herrlich leer.', 'No apps open. Gloriously empty.')}</p>`;
  for (const w of wins) {
    const a = getApp(w.appId);
    const card = document.createElement('div');
    card.className = 'sw-card';
    card.innerHTML = `<header>${icon(a?.icon || 'app')}<span></span></header><div class="sw-prev">${icon(a?.icon || 'app')}</div>`;
    card.querySelector('span').textContent = a ? appTitle(a) : '';
    let sy = null;
    card.addEventListener('pointerdown', (e) => { sy = e.clientY; });
    card.addEventListener('pointerup', (e) => {
      if (sy !== null && sy - e.clientY > 80) {
        card.style.transition = 'transform .25s, opacity .25s';
        card.style.transform = 'translateY(-120%)'; card.style.opacity = '0';
        setTimeout(() => { closeWindow(w, { force: true }); card.remove(); if (!s.querySelector('.sw-card')) s.hidden = true; }, 240);
      } else if (sy !== null && Math.abs(sy - e.clientY) < 10) {
        s.hidden = true; restoreWindow(w);
      }
      sy = null;
    });
    s.appendChild(card);
  }
  s.hidden = false;
  sfx.whoosh(true, 0.1);
  haptic('combo');
  s.onclick = (e) => { if (e.target === s) s.hidden = true; };
}

// ---------- konami ----------
const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
let kIdx = 0;
function konamiKey(key) {
  kIdx = key === KONAMI[kIdx] || key.toLowerCase() === KONAMI[kIdx] ? kIdx + 1 : (key === KONAMI[0] ? 1 : 0);
  if (kIdx === KONAMI.length) {
    kIdx = 0;
    if (!state.secrets.found.includes('konami')) { state.secrets.found.push('konami'); save(); }
    unlock('konami');
    bus.emit('toast', { kind: 'ach', title: tr('Geheim', 'Secret'), text: tr('Der Flüchtling ist frei.', 'The Runaway is loose.'), icon: 'runaway' });
    renderDesktop();
    launch('runaway');
  }
}

// ---------- wiring ----------
export function initShell() {
  renderDesktop();
  renderDock();
  renderStats();
  renderVol();
  updateBell();
  renderClock();
  $('#panic').innerHTML = `${icon('panic')}<span>${tr('Panik', 'Panic')}</span>`;
  $('#panic').setAttribute('aria-label', tr('Panik-Knopf: stoppt sofort alle Effekte und Sounds', 'Panic button: stops all effects and sounds immediately'));
  setInterval(() => { renderClock(); popTick(); }, 1000);

  bindDockMagnet();
  bindMobile();

  $('#dock-start').addEventListener('click', () => { sfx.click(); toggleStart(); });
  $('#tb-bell').addEventListener('click', () => { sfx.click(); toggleNotif(); });
  $('#tb-vol').addEventListener('click', () => { setSetting('muted', !state.settings.muted); renderVol(); sfx.toggle(!state.settings.muted); });
  $('#tb-clock').addEventListener('click', (e) => {
    clockMode = (clockMode + 1) % clockModes.length;
    sfx.gear();
    renderClock();
    burst(e.clientX, e.clientY, { count: 8, speed: 160, life: 0.4, size: 2 });
  });
  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => { sfx.click(); launch(b.dataset.open); }));

  // Anything with data-app launches that app (desktop icons, start menu).
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-app]');
    if (!b || b.classList.contains('dock-item')) return;
    if (b.closest('#startmenu')) closeStart();
    sfx.click();
    haptic('click');
    const r = b.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, { count: 10, speed: 200, life: 0.45, size: 3 });
    launch(b.dataset.app);
  });
  // Close menus when clicking elsewhere.
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('#startmenu, #dock-start')) closeStart();
    if (!e.target.closest('#notif, #tb-bell')) toggleNotif(false);
  });

  // Hover sounds and magnet effect on regular buttons.
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const b = e.target.closest('.btn, .sm-app, .desk-icon, .tb-chip, .win-btn, .tb-icon');
    if (b && b !== document._hoverEl) { document._hoverEl = b; sfx.hover(); }
  });
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const b = e.target.closest('.btn.primary, .big-red, .btn.danger');
    if (!b) return;
    const r = b.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
    const dy = (e.clientY - (r.top + r.height / 2)) / r.height;
    const j = Math.min(1.2, juice());
    b.style.translate = `${(dx * 8 * j).toFixed(1)}px ${(dy * 6 * j).toFixed(1)}px`;
  });
  document.addEventListener('pointerout', (e) => {
    const b = e.target.closest?.('.btn.primary, .big-red, .btn.danger');
    if (b && !b.contains(e.relatedTarget)) b.style.translate = '';
  });

  // Every tap anywhere counts towards the global combo and the first-click badge.
  document.addEventListener('pointerdown', (e) => {
    unlock('first_click');
    if (e.target.closest('button, canvas')) bumpCombo({ x: e.clientX, y: e.clientY });
  });

  addEventListener('keydown', (e) => {
    konamiKey(e.key);
    if (e.key === 'Escape') { closeStart(); toggleNotif(false); $('#switcher').hidden = true; }
    if (e.key === 'Meta' || (e.ctrlKey && e.key === ' ')) { e.preventDefault(); toggleStart(); }
    if (e.altKey && (e.key === '`' || e.key === 'Tab' || e.key === '^')) { e.preventDefault(); cycleFocus(); }
  });

  bus.on('xp', () => { renderStats(); bumpEl($('#tb-level')); });
  bus.on('kicks', () => { renderStats(); bumpEl($('#tb-kicks')); });
  bus.on('levelup', renderStats);
  bus.on('window:open', renderDock);
  bus.on('window:close', () => { renderDock(); stat('windows_closed'); });
  bus.on('shop:buy', () => { renderDesktop(); });
  bus.on('settings', ({ key }) => { if (key === 'muted') renderVol(); });
  bus.on('bg:ripple', () => {});
  bus.on('combo:tick', (n) => { if (n > 0 && n % 25 === 0) ripple(innerWidth / 2, innerHeight / 2, 1.4); });
}

export { toast, openSwitcher, goHome, renderDesktop };
