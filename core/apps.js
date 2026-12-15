import { openWindow, findByApp, restoreWindow, isMobile } from './wm.js';
import { bus } from './bus.js';
import { tr, pick } from './i18n.js';
import { state } from './store.js';
import { stat, owns, unlock } from './game.js';
import { sfx } from '../audio/sfx.js';

// group: soft | system | overload | secret
export const registry = [
  { id: 'poplab', group: 'soft', icon: 'pop', title: { de: 'Pop Lab', en: 'Pop Lab' }, size: [560, 500], load: () => import('../apps/poplab.js') },
  { id: 'domino', group: 'soft', icon: 'domino', title: { de: 'Domino Dreams', en: 'Domino Dreams' }, size: [760, 460], load: () => import('../apps/domino.js') },
  { id: 'sandbox', group: 'soft', icon: 'sand', title: { de: 'Sandkasten', en: 'Sandbox' }, size: [640, 500], load: () => import('../apps/sandbox.js') },
  { id: 'glowdraw', group: 'soft', icon: 'draw', title: { de: 'Glow Draw', en: 'Glow Draw' }, size: [640, 540], load: () => import('../apps/glowdraw.js') },
  { id: 'rhythm', group: 'soft', icon: 'rhythm', title: { de: 'Rhythm Tap', en: 'Rhythm Tap' }, size: [480, 600], load: () => import('../apps/rhythm.js') },
  { id: 'slicer', group: 'soft', icon: 'slicer', title: { de: 'Slicer', en: 'Slicer' }, size: [640, 520], load: () => import('../apps/slicer.js') },
  { id: 'fidget', group: 'soft', icon: 'fidget', title: { de: 'Fidget Box', en: 'Fidget Box' }, size: [620, 520], load: () => import('../apps/fidget.js') },
  { id: 'synth', group: 'soft', icon: 'synth', title: { de: 'Synth-Pad', en: 'Synth Pad' }, size: [720, 500], load: () => import('../apps/synth.js') },
  { id: 'zen', group: 'soft', icon: 'zen', title: { de: 'Zen-Teich', en: 'Zen Pond' }, size: [640, 480], load: () => import('../apps/zen.js') },
  { id: 'videostim', group: 'soft', icon: 'video', title: { de: 'Video Stimulation', en: 'Video Stimulation' }, size: [440, 700], load: () => import('../apps/videostim.js') },
  { id: 'whack', group: 'soft', icon: 'hammer', title: { de: 'Hau drauf', en: 'Squash it' }, size: [520, 620], load: () => import('../apps/whack.js') },
  { id: 'chain', group: 'soft', icon: 'chain', title: { de: 'Kettenreaktion', en: 'Chain reaction' }, size: [620, 560], load: () => import('../apps/chain.js') },
  { id: 'soap', group: 'soft', icon: 'soap', title: { de: 'Seifen-Schnitzer', en: 'Soap carver' }, size: [620, 520], load: () => import('../apps/soap.js') },
  { id: 'lootbox', group: 'soft', icon: 'chest', title: { de: 'Kick-Kiste', en: 'Kick chest' }, size: [460, 640], load: () => import('../apps/lootbox.js'), single: true },
  { id: 'fabrik', group: 'soft', icon: 'brain', title: { de: 'Dopamin-Fabrik', en: 'Dopamine factory' }, size: [500, 660], load: () => import('../apps/fabrik.js'), single: true },
  { id: 'overload', group: 'overload', icon: 'overload', title: { de: 'OVERLOAD', en: 'OVERLOAD' }, size: [720, 560], load: () => import('../apps/overload.js'), single: true },
  { id: 'achievements', group: 'system', icon: 'trophy', title: { de: 'Trophäen & Quests', en: 'Trophies & quests' }, size: [560, 560], load: () => import('../apps/achievements.js'), single: true },
  { id: 'shop', group: 'system', icon: 'shop', title: { de: 'Kick-Shop', en: 'Kick Shop' }, size: [560, 560], load: () => import('../apps/shop.js'), single: true },
  { id: 'settings', group: 'system', icon: 'settings', title: { de: 'Einstellungen', en: 'Settings' }, size: [520, 600], load: () => import('../apps/settings.js'), single: true },
  { id: 'taskmgr', group: 'system', icon: 'taskmgr', title: { de: 'Task-Manager', en: 'Task Manager' }, size: [480, 460], load: () => import('../apps/taskmgr.js'), single: true },
  { id: 'calc', group: 'system', icon: 'calc', title: { de: 'Rechner (kaputt)', en: 'Calculator (broken)' }, size: [300, 440], load: () => import('../apps/calc.js') },
  { id: 'trash', group: 'system', icon: 'trash', title: { de: 'Papierkorb', en: 'Trash' }, size: [440, 380], load: () => import('../apps/trash.js'), single: true },
  { id: 'readme', group: 'system', icon: 'note', title: { de: 'Liesmich.txt', en: 'Readme.txt' }, size: [480, 480], load: () => import('../apps/readme.js'), single: true },
  { id: 'runaway', group: 'secret', icon: 'runaway', title: { de: 'Der Flüchtling', en: 'The Runaway' }, size: [300, 200], load: () => import('../apps/runaway.js'), single: true, locked: () => !owns('app:runaway') && !state.secrets.found.includes('konami') },
];

export const getApp = (id) => registry.find((a) => a.id === id);
export const appTitle = (a) => pick(a.title);

export async function launch(id, opts = {}) {
  const app = getApp(id);
  if (!app) return null;
  if (app.locked?.()) {
    sfx.denied();
    bus.emit('toast', { kind: 'info', title: tr('Gesperrt', 'Locked'), text: tr('Gibt es im Shop. Oder du kennst einen Code.', 'Available in the shop. Or you know a code.'), icon: 'lock' });
    return null;
  }
  if (app.single || isMobile()) {
    const existing = findByApp(id);
    if (existing) { restoreWindow(existing); return existing; }
  }
  bus.emit('app:launching', app);
  let mod;
  try {
    mod = await app.load();
  } catch (err) {
    console.error(err);
    sfx.error();
    bus.emit('toast', { kind: 'info', title: tr('Absturz', 'Crash'), text: tr('Die App wollte nicht. Versuch es nochmal.', 'The app refused. Try again.'), icon: 'close' });
    return null;
  }
  const def = mod.default;
  const [w, h] = def.size || app.size;
  const win = openWindow({
    appId: id,
    title: app.title,
    iconName: app.icon,
    width: w,
    height: h,
    minW: def.minW,
    minH: def.minH,
    className: `app-${id} ${def.className || ''}`,
    noClose: def.noClose,
    resizable: def.resizable !== false,
    ...opts.window,
  });
  const ctx = makeContext(win, app);
  try {
    await def.mount(ctx, opts);
  } catch (err) {
    console.error(err);
  }
  stat('apps_opened');
  markOpened(id);
  bus.emit('app:open', { app, win });
  return win;
}

function markOpened(id) {
  const key = 'opened_' + id;
  if (!state.game.stats[key]) stat(key);
  const soft = registry.filter((a) => a.group === 'soft');
  if (soft.every((a) => state.game.stats['opened_' + a.id])) unlock('all_soft');
}

// Context handed to every app: animation frames that pause while hidden,
// resize notifications and automatic cleanup when the window closes.
function makeContext(win, app) {
  const loops = new Set();
  let rafId = 0;
  let last = 0;
  const frame = (t) => {
    rafId = 0;
    if (!loops.size) return;
    const dt = Math.min(0.05, (t - (last || t)) / 1000);
    last = t;
    if (!win.minimized && document.visibilityState === 'visible') {
      for (const fn of loops) fn(dt, t);
    }
    rafId = requestAnimationFrame(frame);
  };
  const ctx = {
    win,
    app,
    el: win.body,
    loop(fn) {
      loops.add(fn);
      if (!rafId) { last = 0; rafId = requestAnimationFrame(frame); }
      return () => loops.delete(fn);
    },
    onResize(fn) {
      const ro = new ResizeObserver(() => fn(win.body.clientWidth, win.body.clientHeight));
      ro.observe(win.body);
      win.cleanups.push(() => ro.disconnect());
    },
    onClose(fn) { win.cleanups.push(fn); },
    on(type, fn) { const off = bus.on(type, fn); win.cleanups.push(off); return off; },
    listen(target, type, fn, opts) { target.addEventListener(type, fn, opts); win.cleanups.push(() => target.removeEventListener(type, fn, opts)); },
  };
  win.cleanups.push(() => { loops.clear(); if (rafId) cancelAnimationFrame(rafId); });
  return ctx;
}

// A crisp canvas that tracks the window body size and device pixel ratio.
export function makeCanvas(ctx, { scale = 1, alpha = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'app-canvas';
  ctx.el.appendChild(canvas);
  const c2d = canvas.getContext('2d', { alpha });
  const view = { canvas, ctx: c2d, w: 0, h: 0, dpr: 1 };
  const fit = () => {
    const r = canvas.getBoundingClientRect();
    view.dpr = Math.min(2, window.devicePixelRatio || 1) * scale;
    view.w = Math.max(1, r.width);
    view.h = Math.max(1, r.height);
    canvas.width = Math.round(view.w * view.dpr);
    canvas.height = Math.round(view.h * view.dpr);
    c2d.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    view.onfit?.(view.w, view.h);
  };
  ctx.onResize(fit);
  requestAnimationFrame(fit);
  view.fit = fit;
  view.toLocal = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  return view;
}
