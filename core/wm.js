import { bus } from './bus.js';
import { tr, pick } from './i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst, shatterRect } from '../fx/particles.js';
import { juice, haptic, clamp, reducedMotion } from '../fx/juice.js';
import { shake } from '../fx/shake.js';
import { icon } from '../assets/icons.js';

// Window manager: DOM windows positioned with transforms. Dragging runs through a
// spring so the window lags behind the pointer and tilts with its velocity; releasing
// lets it overshoot and settle. Open pops, minimize gets sucked into the dock,
// close shatters into particles.

const windows = new Map();
let layer = null;
let zTop = 10;
let idSeq = 0;
let focused = null;

export const isMobile = () => matchMedia('(max-width: 720px), (pointer: coarse) and (max-height: 520px)').matches;

export function initWM(el) {
  layer = el;
  addEventListener('resize', () => {
    for (const w of windows.values()) {
      if (isMobile()) continue;
      w.x = clamp(w.x, -w.w + 80, innerWidth - 80);
      w.y = clamp(w.y, 0, innerHeight - 60);
      apply(w);
    }
  });
}

export function allWindows() { return [...windows.values()]; }
export function focusedWindow() { return focused; }

function apply(w) {
  const el = w.el;
  if (w.maximized || isMobile()) {
    el.style.setProperty('--x', '0px');
    el.style.setProperty('--y', '0px');
    el.style.width = '';
    el.style.height = '';
    el.classList.toggle('is-max', true);
  } else {
    el.classList.remove('is-max');
    el.style.setProperty('--x', `${w.x}px`);
    el.style.setProperty('--y', `${w.y}px`);
    el.style.width = `${w.w}px`;
    el.style.height = `${w.h}px`;
  }
  el.style.setProperty('--tilt', `${w.tilt.toFixed(2)}deg`);
  el.style.setProperty('--sx', w.sx.toFixed(3));
  el.style.setProperty('--sy', w.sy.toFixed(3));
}

export function openWindow({ appId, title, iconName, width = 520, height = 400, minW = 260, minH = 180, className = '', x, y, noClose = false, onClose, resizable = true }) {
  const id = `win-${++idSeq}`;
  const el = document.createElement('section');
  el.className = `win ${className}`;
  el.id = id;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-labelledby', `${id}-title`);
  el.tabIndex = -1;
  el.innerHTML = `
    <header class="win-bar">
      <span class="win-icon" aria-hidden="true">${icon(iconName || 'app')}</span>
      <h2 class="win-title" id="${id}-title"></h2>
      <div class="win-ctrls">
        <button class="win-btn" data-act="min" aria-label="${tr('Minimieren', 'Minimize')}">${icon('min')}</button>
        <button class="win-btn" data-act="max" aria-label="${tr('Maximieren', 'Maximize')}">${icon('max')}</button>
        <button class="win-btn win-close" data-act="close" aria-label="${tr('Schließen', 'Close')}">${icon('close')}</button>
      </div>
    </header>
    <div class="win-body"></div>
    ${resizable ? '<div class="win-resize" aria-hidden="true"></div>' : ''}
  `;
  el.querySelector('.win-title').textContent = pick(title);
  const vw = innerWidth, vh = innerHeight;
  const w = Math.min(width, vw - 24);
  const h = Math.min(height, vh - 130);
  const offset = (windows.size % 6) * 28;
  const win = {
    id, appId, el, body: el.querySelector('.win-body'),
    x: x ?? Math.round((vw - w) / 2 + offset - 60),
    y: y ?? Math.round(Math.max(48, (vh - h) / 2 - 40 + offset)),
    w, h, minW, minH,
    tilt: 0, sx: 1, sy: 1,
    minimized: false, maximized: false,
    cleanups: [], noClose, onClose,
    rafs: new Set(),
  };
  win.x = clamp(win.x, 8, Math.max(8, vw - w - 8));
  windows.set(id, win);
  layer.appendChild(el);
  apply(win);
  focus(win);

  // Pop in: scale from small with an overshoot. Done in CSS keyframes so it
  // costs nothing in JS, intensity driven by --pop.
  el.style.setProperty('--pop', String(clamp(juice(), 0, 1.6)));
  el.classList.add('is-opening');
  el.addEventListener('animationend', () => el.classList.remove('is-opening'), { once: true });
  sfx.open();
  haptic('tap');

  bindDrag(win);
  if (resizable) bindResize(win);

  el.querySelector('.win-ctrls').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.stopPropagation();
    const act = b.dataset.act;
    if (act === 'close') closeWindow(win);
    if (act === 'min') minimizeWindow(win);
    if (act === 'max') toggleMax(win);
  });
  el.addEventListener('pointerdown', () => focus(win), true);
  el.addEventListener('keydown', (e) => {
    if (e.altKey && e.key.toLowerCase() === 'w') { e.preventDefault(); closeWindow(win); }
    if (e.altKey && e.key === 'ArrowDown') { e.preventDefault(); minimizeWindow(win); }
    if (e.altKey && e.key === 'ArrowUp') { e.preventDefault(); toggleMax(win); }
  });

  bus.emit('window:open', win);
  return win;
}

export function focus(win) {
  if (!win || focused === win) {
    if (win) win.el.style.zIndex = String(win.el.style.zIndex || ++zTop);
    return;
  }
  focused?.el.classList.remove('is-focused');
  focused = win;
  win.el.style.zIndex = String(++zTop);
  win.el.classList.add('is-focused');
  bus.emit('window:focus', win);
}

function wobble(win, vx, vy) {
  // Squash and stretch plus a little tilt from the drag velocity.
  const j = reducedMotion.matches ? 0 : Math.min(juice(), 1.4);
  win.tilt = clamp(vx * 0.012 * j, -7, 7);
  const sp = Math.min(1, Math.hypot(vx, vy) / 3000) * 0.06 * j;
  win.sx = 1 + sp; win.sy = 1 - sp * 0.7;
}

function bindDrag(win) {
  const bar = win.el.querySelector('.win-bar');
  let drag = null;

  bar.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || e.button > 0 || isMobile()) return;
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    if (win.maximized) {
      const ratio = (e.clientX) / innerWidth;
      win.maximized = false;
      win.x = e.clientX - win.w * ratio;
      win.y = e.clientY - 18;
    }
    drag = { ox: e.clientX - win.x, oy: e.clientY - win.y, tx: win.x, ty: win.y, vx: 0, vy: 0, lx: e.clientX, ly: e.clientY, lt: performance.now() };
    win.el.classList.add('is-dragging');
    sfx.click(0.7);
    let last = performance.now();
    const step = (now) => {
      if (!drag) return;
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      // Follow the pointer through a spring. Lower juice = stiffer follow.
      const k = 700 + (1.6 - Math.min(1.6, juice())) * 900;
      const ax = (drag.tx - win.x) * k - drag.vx * 2 * Math.sqrt(k) * 0.75;
      const ay = (drag.ty - win.y) * k - drag.vy * 2 * Math.sqrt(k) * 0.75;
      drag.vx += ax * dt; drag.vy += ay * dt;
      win.x += drag.vx * dt; win.y += drag.vy * dt;
      wobble(win, drag.vx, drag.vy);
      apply(win);
      drag.raf = requestAnimationFrame(step);
    };
    drag.raf = requestAnimationFrame(step);
  });

  bar.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.tx = clamp(e.clientX - drag.ox, -win.w + 90, innerWidth - 90);
    drag.ty = clamp(e.clientY - drag.oy, 0, innerHeight - 70);
  });

  const end = () => {
    if (!drag) return;
    cancelAnimationFrame(drag.raf);
    const { vx, vy } = drag;
    drag = null;
    win.el.classList.remove('is-dragging');
    settle(win, vx, vy);
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
  bar.addEventListener('dblclick', (e) => { if (!e.target.closest('button')) toggleMax(win); });
}

// After release: the window keeps a bit of momentum, then springs into place.
function settle(win, vx, vy) {
  const j = Math.min(juice(), 1.5);
  let tx = clamp(win.x + vx * 0.06 * j, 0, innerWidth - win.w);
  let ty = clamp(win.y + vy * 0.06 * j, 34, innerHeight - win.h - 80);
  if (win.w > innerWidth) tx = 0;
  if (win.h > innerHeight - 110) ty = 34;
  let px = win.x, py = win.y, pvx = vx * 0.4, pvy = vy * 0.4;
  let tilt = win.tilt, tv = 0, sq = win.sx - 1, sv = -Math.hypot(vx, vy) * 0.0004 * j;
  let last = performance.now();
  if (Math.hypot(vx, vy) > 1800) { sfx.thud(0.15); shake(0.12); }
  const k = 180, d = 14;
  const step = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000); last = now;
    pvx += (-(px - tx) * k - pvx * d) * dt; pvy += (-(py - ty) * k - pvy * d) * dt;
    px += pvx * dt; py += pvy * dt;
    tv += (-tilt * 320 - tv * 12) * dt; tilt += tv * dt;
    sv += (-sq * 420 - sv * 10) * dt; sq += sv * dt;
    win.x = px; win.y = py; win.tilt = tilt; win.sx = 1 + sq; win.sy = 1 - sq * 0.8;
    apply(win);
    const moving = Math.abs(pvx) + Math.abs(pvy) > 2 || Math.abs(px - tx) + Math.abs(py - ty) > 0.5 || Math.abs(tilt) > 0.02 || Math.abs(sq) > 0.001;
    if (moving && windows.has(win.id)) requestAnimationFrame(step);
    else { win.x = tx; win.y = ty; win.tilt = 0; win.sx = win.sy = 1; apply(win); }
  };
  requestAnimationFrame(step);
}

function bindResize(win) {
  const h = win.el.querySelector('.win-resize');
  let start = null;
  h.addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation();
    h.setPointerCapture(e.pointerId);
    start = { x: e.clientX, y: e.clientY, w: win.w, h: win.h, lastTick: 0 };
    win.el.classList.add('is-resizing');
  });
  h.addEventListener('pointermove', (e) => {
    if (!start) return;
    win.w = clamp(start.w + e.clientX - start.x, win.minW, innerWidth - win.x);
    win.h = clamp(start.h + e.clientY - start.y, win.minH, innerHeight - win.y - 60);
    const tickStep = Math.round((win.w + win.h) / 24);
    if (tickStep !== start.lastTick) { start.lastTick = tickStep; sfx.gear(0.5); }
    apply(win);
    bus.emit('window:resize', win);
  });
  const end = () => { if (start) { start = null; win.el.classList.remove('is-resizing'); bus.emit('window:resize', win); } };
  h.addEventListener('pointerup', end);
  h.addEventListener('pointercancel', end);
}

export function toggleMax(win) {
  if (isMobile()) return;
  win.maximized = !win.maximized;
  win.el.classList.add('is-morphing');
  setTimeout(() => win.el.classList.remove('is-morphing'), 380);
  apply(win);
  sfx.whoosh(win.maximized);
  bus.emit('window:resize', win);
}

export function minimizeWindow(win) {
  if (win.minimized) return;
  const target = document.querySelector(`.dock-item[data-app="${win.appId}"]`) || document.querySelector('.dock');
  const r = win.el.getBoundingClientRect();
  const t = target?.getBoundingClientRect() || { left: innerWidth / 2, top: innerHeight, width: 0, height: 0 };
  const dx = t.left + t.width / 2 - (r.left + r.width / 2);
  const dy = t.top + t.height / 2 - (r.top + r.height / 2);
  win.el.style.setProperty('--suck-x', `${dx}px`);
  win.el.style.setProperty('--suck-y', `${dy}px`);
  win.el.classList.add('is-minimizing');
  win.minimized = true;
  sfx.minimize();
  haptic('tap');
  setTimeout(() => {
    win.el.classList.remove('is-minimizing');
    win.el.hidden = true;
    if (focused === win) { focused = null; focusTopmost(); }
    bus.emit('window:minimize', win);
  }, reducedMotion.matches ? 10 : 420);
}

export function restoreWindow(win) {
  if (!win.minimized) { focus(win); win.el.focus({ preventScroll: true }); return; }
  win.minimized = false;
  win.el.hidden = false;
  win.el.classList.add('is-restoring');
  win.el.addEventListener('animationend', () => win.el.classList.remove('is-restoring'), { once: true });
  focus(win);
  sfx.whoosh(true);
  bus.emit('window:restore', win);
}

function focusTopmost() {
  let best = null;
  for (const w of windows.values()) {
    if (w.minimized) continue;
    if (!best || Number(w.el.style.zIndex) > Number(best.el.style.zIndex)) best = w;
  }
  if (best) focus(best);
}

export function closeWindow(win, { silent = false, force = false } = {}) {
  if (!windows.has(win.id)) return;
  if (win.noClose && !force) {
    bus.emit('window:refuse', win);
    win.el.classList.remove('is-refusing');
    void win.el.offsetWidth;
    win.el.classList.add('is-refusing');
    sfx.denied();
    haptic('error');
    return;
  }
  windows.delete(win.id);
  win.cleanups.forEach((fn) => { try { fn(); } catch (err) { console.error(err); } });
  win.rafs.clear();
  try { win.onClose?.(); } catch (err) { console.error(err); }
  const r = win.el.getBoundingClientRect();
  if (!silent) {
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#d7ff3a';
    shatterRect(r, ['#1d1a16', '#2a2620', accent, '#f3ecdc']);
    burst(r.left + r.width / 2, r.top + 18, { count: 12, speed: 300, shape: 'ring', life: 0.5, gravity: 0 });
    sfx.close();
    shake(0.18);
    haptic('pop');
  }
  win.el.classList.add('is-closing');
  setTimeout(() => win.el.remove(), silent ? 0 : 160);
  if (focused === win) { focused = null; focusTopmost(); }
  bus.emit('window:close', win);
}

export function closeAll({ force = true, silent = false, filter } = {}) {
  for (const w of [...windows.values()]) if (!filter || filter(w)) closeWindow(w, { force, silent });
}

export function cycleFocus() {
  const list = [...windows.values()].filter((w) => !w.minimized).sort((a, b) => Number(a.el.style.zIndex) - Number(b.el.style.zIndex));
  if (list.length < 2) return;
  const first = list[0];
  focus(first);
  first.el.focus({ preventScroll: true });
  sfx.click(0.5);
}

export function findByApp(appId) {
  for (const w of windows.values()) if (w.appId === appId) return w;
  return null;
}
