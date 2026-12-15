import { tr } from '../core/i18n.js';
import { colors } from '../core/colors.js';
import { allWindows, closeWindow } from '../core/wm.js';
import { getApp, appTitle } from '../core/apps.js';
import { quality } from '../fx/juice.js';
import { particleCount } from '../fx/particles.js';
import { getCombo } from '../core/game.js';
import { state } from '../core/store.js';
import { sfx } from '../audio/sfx.js';

// Shows "dopamine usage", which is mostly made up, plus real numbers
// (FPS, particle count, adaptive quality) for the curious.

const FAKE = [
  ['Ablenkung.exe', 'Distraction.exe'], ['Ohrwurm-Dienst', 'Earworm service'], ['Hintergrund-Grübeln', 'Background overthinking'],
  ['Snack-Planer', 'Snack planner'], ['Zappel (Maskottchen)', 'Zappel (mascot)'], ['Aufschiebe-Daemon', 'Procrastination daemon'],
];

export default {
  size: [480, 480],
  mount(ctx) {
    ctx.el.innerHTML = `<div class="pad taskmgr">
      <div class="tm-graph"><canvas></canvas><div class="tm-label"><b data-k="dopa">0%</b><small>${tr('Dopamin-Auslastung', 'Dopamine usage')}</small></div></div>
      <div class="tm-real"><span>FPS <b data-k="fps"></b></span><span>${tr('Partikel', 'Particles')} <b data-k="parts"></b></span><span>${tr('Qualität', 'Quality')} <b data-k="q"></b></span><span>Juice <b>${state.settings.juice}</b></span></div>
      <table class="tm-table"><thead><tr><th>${tr('Prozess', 'Process')}</th><th>${tr('Dopamin', 'Dopamine')}</th><th></th></tr></thead><tbody data-k="rows"></tbody></table>
    </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const cv = ctx.el.querySelector('canvas');
    const g = cv.getContext('2d');
    const hist = [];
    let acc = 0;
    let dopa = 20;
    const fakeVals = FAKE.map(() => Math.random() * 10);

    const renderRows = () => {
      const wins = allWindows();
      const rows = wins.map((w) => ({ name: getApp(w.appId) ? appTitle(getApp(w.appId)) : w.appId, val: (8 + (w.appId === 'overload' ? 60 : 0) + Math.random() * 6).toFixed(1), win: w }));
      FAKE.forEach((f, i) => rows.push({ name: tr(f[0], f[1]), val: fakeVals[i].toFixed(1), fake: true }));
      $('rows').innerHTML = rows.map((r, i) => `<tr><td></td><td>${r.val}%</td><td>${r.fake ? `<button class="btn sm" data-fake="${i}">${tr('Beenden', 'End')}</button>` : `<button class="btn sm" data-i="${i}">${tr('Beenden', 'End')}</button>`}</td></tr>`).join('');
      $('rows').querySelectorAll('td:first-child').forEach((td, i) => { td.textContent = rows[i].name; });
      $('rows').querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { const w = rows[Number(b.dataset.i)].win; if (w !== ctx.win) closeWindow(w, { force: true }); else sfx.denied(); }));
      $('rows').querySelectorAll('[data-fake]').forEach((b) => b.addEventListener('click', () => {
        sfx.denied();
        b.textContent = [tr('Zugriff verweigert', 'Access denied'), tr('Nö', 'Nope'), tr('Läuft weiter', 'Still running')][Math.floor(Math.random() * 3)];
      }));
    };
    renderRows();
    const iv = setInterval(renderRows, 2500);
    ctx.onClose(() => clearInterval(iv));

    ctx.loop((dt) => {
      acc += dt;
      FAKE.forEach((_, i) => { fakeVals[i] = Math.max(0.1, Math.min(40, fakeVals[i] + (Math.random() - 0.5) * 2)); });
      const target = Math.min(100, 12 + allWindows().length * 6 + getCombo() * 2 + (document.body.querySelector('.ovl-layer') ? 55 : 0));
      dopa += (target - dopa) * dt * 2 + (Math.random() - 0.5) * 3;
      dopa = Math.max(0, Math.min(100, dopa));
      if (acc > 0.1) {
        acc = 0;
        hist.push(dopa);
        if (hist.length > 120) hist.shift();
        $('dopa').textContent = `${Math.round(dopa)}%`;
        $('fps').textContent = quality.fps;
        $('parts').textContent = particleCount();
        $('q').textContent = `${Math.round(quality.level * 100)}%`;
      }
      const r = cv.getBoundingClientRect();
      if (cv.width !== Math.round(r.width * 2)) { cv.width = Math.round(r.width * 2); cv.height = Math.round(r.height * 2); }
      const W = cv.width, H = cv.height;
      g.clearRect(0, 0, W, H);
      g.strokeStyle = colors['line'];
      g.lineWidth = 1;
      for (let y = 0; y <= 4; y++) { g.beginPath(); g.moveTo(0, (y / 4) * H); g.lineTo(W, (y / 4) * H); g.stroke(); }
      g.beginPath();
      hist.forEach((v, i) => { const x = (i / 119) * W, y = H - (v / 100) * H; i ? g.lineTo(x, y) : g.moveTo(x, y); });
      g.strokeStyle = colors['accent'];
      g.lineWidth = 3;
      g.stroke();
      g.lineTo(W, H); g.lineTo(0, H); g.closePath();
      g.fillStyle = 'rgba(215,255,58,.08)';
      g.fill();
    });
  },
};
