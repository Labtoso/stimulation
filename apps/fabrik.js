import { tr } from '../core/i18n.js';
import { bus } from '../core/bus.js';
import { state, save } from '../core/store.js';
import { sfx } from '../audio/sfx.js';
import { burst, floatText, confetti } from '../fx/particles.js';
import { haptic, quality } from '../fx/juice.js';
import { shake } from '../fx/shake.js';
import { addKicks, addXP, stat, unlock } from '../core/game.js';
import { icon } from '../assets/icons.js';

// Clicker. Tap the brain, buy things that tap for you, watch numbers grow.
// Producers orbit the brain, power-ups multiply, and past a billion you can wash
// your brain for permanent bonus folds. Every factor of ten pays out real Kicks.
// Keeps running while closed, capped at two hours.

const PROD = [
  { id: 'finger', de: 'Zweiter Finger', en: 'Second finger', dd: '+1 pro Tipp', ed: '+1 per tap', base: 15, tap: 1, c: '#f1eadb' },
  { id: 'coffee', de: 'Kaffee', en: 'Coffee', base: 25, ps: 1, c: '#a8622a' },
  { id: 'cat', de: 'Katzenvideo', en: 'Cat video', base: 140, ps: 6, c: '#ffb38f' },
  { id: 'notif', de: 'Push-Nachricht', en: 'Push notification', base: 900, ps: 30, c: '#ff3b2f' },
  { id: 'glove', de: 'Goldhandschuh', en: 'Golden glove', dd: '+25 pro Tipp', ed: '+25 per tap', base: 2500, tap: 25, c: '#ffb81f' },
  { id: 'algo', de: 'Algorithmus', en: 'Algorithm', base: 7000, ps: 160, c: '#3fb6ff' },
  { id: 'feed', de: 'Endlos-Feed', en: 'Endless feed', base: 52000, ps: 900, c: '#ff2e88' },
  { id: 'influ', de: 'Influencer-Farm', en: 'Influencer farm', base: 400000, ps: 5200, c: '#b25cff' },
  { id: 'ufo', de: 'Dopamin-Satellit', en: 'Dopamine satellite', base: 3.2e6, ps: 31000, c: '#2ec4b6' },
  { id: 'meme', de: 'Meme-Reaktor', en: 'Meme reactor', base: 2.6e7, ps: 190000, c: '#d7ff3a' },
  { id: 'dream', de: 'Traum-Streaming', en: 'Dream streaming', base: 2.2e8, ps: 1.2e6, c: '#9eabff' },
  { id: 'galaxy', de: 'Glückshormon-Galaxie', en: 'Happy hormone galaxy', base: 2e9, ps: 8e6, c: '#ff5a1f' },
];
const POWER = [
  { id: 'caff', de: 'Koffein-Infusion', en: 'Caffeine drip', dd: 'Tipps zählen doppelt', ed: 'Taps count double', cost: 500, need: 200 },
  { id: 'auto1', de: 'Zitterfinger', en: 'Twitchy finger', dd: 'Tippt 3 mal pro Sekunde von selbst', ed: 'Taps 3 times a second by itself', cost: 2000, need: 1000 },
  { id: 'crit', de: 'Glücksfinger', en: 'Lucky finger', dd: '8 % der Tipps sind kritisch (x12)', ed: '8 % of taps are critical (x12)', cost: 8000, need: 4000 },
  { id: 'scroll', de: 'Doomscrolling', en: 'Doomscrolling', dd: 'Alle Produzenten x2', ed: 'All producers x2', cost: 40000, need: 20000 },
  { id: 'memory', de: 'Combo-Gedächtnis', en: 'Combo memory', dd: 'Combos halten länger und gehen bis x3', ed: 'Combos last longer and go up to x3', cost: 1.5e5, need: 8e4 },
  { id: 'gold', de: 'Goldrausch', en: 'Gold rush', dd: 'Goldenes Dopamin öfter, Rausch dauert 20 s', ed: 'Golden dopamine more often, rush lasts 20 s', cost: 6e5, need: 3e5 },
  { id: 'sync', de: 'Synapsen-Sync', en: 'Synapse sync', dd: 'Tipps bringen 3 % der Produktion pro Sekunde', ed: 'Taps add 3 % of per-second output', cost: 3e6, need: 1.5e6 },
  { id: 'auto2', de: 'Roboterhand', en: 'Robot hand', dd: 'Tippt 12 mal pro Sekunde', ed: 'Taps 12 times a second', cost: 2e7, need: 1e7 },
  { id: 'scroll2', de: 'Unendlicher Scroll', en: 'Infinite scroll', dd: 'Alle Produzenten nochmal x3', ed: 'All producers x3 again', cost: 2e8, need: 1e8 },
  { id: 'nova', de: 'Dopamin-Supernova', en: 'Dopamine supernova', dd: 'Alles x5', ed: 'Everything x5', cost: 5e9, need: 2e9 },
];
const cost = (u, n) => Math.round(u.base * Math.pow(1.15, n));
const costN = (u, n, k) => { let s = 0; for (let i = 0; i < k; i++) s += cost(u, n + i); return s; };
const maxAfford = (u, n, bank) => { let k = 0, s = 0; while (k < 500) { const c = cost(u, n + k); if (s + c > bank) break; s += c; k++; } return k; };

function fmt(n) {
  if (n < 1000) return String(Math.floor(n));
  const units = state.settings.lang === 'de' ? ['', 'Tsd', 'Mio', 'Mrd', 'Bio', 'Brd', 'Trio', 'Trd'] : ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx'];
  const e = Math.min(units.length - 1, Math.floor(Math.log10(n) / 3));
  const v = n / Math.pow(1000, e);
  return `${v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)} ${units[e]}`;
}

export default {
  size: [520, 700],
  minW: 300,
  minH: 480,
  mount(ctx) {
    const f = state.v3.fabrik ||= {};
    f.total ??= 0; f.bank ??= 0; f.owned ??= {}; f.taps ??= 0; f.best ??= 0; f.seen ??= Date.now();
    f.power ??= {}; f.folds ??= 0; f.washes ??= 0; f.run ??= f.total;

    const has = (id) => !!f.power[id];
    const foldMult = () => 1 + f.folds * 0.1;
    const prodMult = () => (has('scroll') ? 2 : 1) * (has('scroll2') ? 3 : 1) * (has('nova') ? 5 : 1) * foldMult();
    const perSec = () => PROD.reduce((a, u) => a + (u.ps || 0) * (f.owned[u.id] || 0), 0) * prodMult();
    const perTap = () => (1 + PROD.reduce((a, u) => a + (u.tap || 0) * (f.owned[u.id] || 0), 0)) * (has('caff') ? 2 : 1) * (has('nova') ? 5 : 1) * foldMult() + (has('sync') ? perSec() * 0.03 : 0);
    const autoRate = () => (has('auto1') ? 3 : 0) + (has('auto2') ? 12 : 0);
    const washGain = () => Math.floor(Math.sqrt(f.run / 1e9) * 3);

    ctx.el.innerHTML = `<div class="fb">
      <div class="fb-head"><b data-k="bank">0</b><span>${tr('mg Dopamin', 'mg dopamine')}</span><small data-k="rate"></small></div>
      <div class="fb-stage" data-k="stage">
        <canvas class="fb-orbit" data-k="orbit"></canvas>
        <button class="fb-brain" data-k="brain" aria-label="${tr('Gehirn antippen', 'Tap the brain')}">${icon('brain')}</button>
        <div class="fb-combo" data-k="combo"></div>
        <div class="fb-rush" data-k="rush"></div>
      </div>
      <div class="fb-bar"><i data-k="ms"></i><span data-k="mslabel"></span></div>
      <div class="fb-tabs"><button data-tab="prod" class="is-on">${tr('Produzenten', 'Producers')}</button><button data-tab="power">${tr('Power-Ups', 'Power-ups')}<i data-k="pdot"></i></button><button data-tab="wash">${tr('Hirnwäsche', 'Brainwash')}</button><button class="fb-amt" data-k="amt">x1</button></div>
      <ul class="fb-shop" data-k="shop"></ul>
    </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const brain = $('brain'), stage = $('stage'), orbit = $('orbit'), oc = orbit.getContext('2d');
    let tab = 'prod', amt = 1;

    function gain(n) { f.bank += n; f.total += n; f.run += n; }

    // offline earnings
    const away = Math.min(7200, (Date.now() - (f.seen || Date.now())) / 1000);
    if (away > 30 && perSec() > 0) {
      const got = away * perSec() * 0.5;
      gain(got);
      setTimeout(() => {
        const r = stage.getBoundingClientRect();
        floatText(r.left + r.width / 2, r.top + 30, `+${fmt(got)} ${tr('während du weg warst', 'while you were away')}`, '#d7ff3a');
        sfx.reveal(1);
      }, 500);
    }

    let combo = 0, comboT = 0, rush = 0, golden = null, goldenT = 20 + Math.random() * 25, autoAcc = 0;
    let sig = '';

    // ---------- shop ----------
    function renderShop() {
      const sh = $('shop');
      if (tab === 'prod') {
        sh.innerHTML = PROD.map((u) => {
          const n = f.owned[u.id] || 0;
          const k = amt === 'max' ? Math.max(1, maxAfford(u, n, f.bank)) : amt;
          const c = costN(u, n, k);
          const seen = f.run >= u.base * 0.3 || n > 0;
          const desc = u.tap ? tr(u.dd, u.ed) : tr(`+${fmt(u.ps * prodMult())} pro Sekunde`, `+${fmt(u.ps * prodMult())} per second`);
          return `<li><button class="fb-up ${f.bank >= c ? 'can' : ''} ${seen ? '' : 'is-hidden'}" data-u="${u.id}" style="--uc:${u.c}">
            <span class="fb-up-n">${n}</span><span class="fb-up-t"><b>${seen ? tr(u.de, u.en) : '???'}</b><small>${seen ? desc : tr('Mehr Dopamin nötig', 'Needs more dopamine')}</small></span><span class="fb-up-c">${k > 1 ? `${k}x ` : ''}${fmt(c)}</span></button></li>`;
        }).join('');
      } else if (tab === 'power') {
        const next = POWER.find((p) => !has(p.id) && f.run < p.need);
        sh.innerHTML = POWER.filter((p) => has(p.id) || f.run >= p.need).map((p) => `<li><button class="fb-up fb-pow ${has(p.id) ? 'is-owned' : f.bank >= p.cost ? 'can' : ''}" data-p="${p.id}">
            <span class="fb-up-n">${has(p.id) ? '✓' : '★'}</span><span class="fb-up-t"><b>${tr(p.de, p.en)}</b><small>${tr(p.dd, p.ed)}</small></span><span class="fb-up-c">${has(p.id) ? tr('aktiv', 'active') : fmt(p.cost)}</span></button></li>`).join('')
          + (next ? `<li class="fb-more">${tr('Nächstes Power-Up ab', 'Next power-up from')} ${fmt(next.need)}</li>` : '');
      } else {
        const g = washGain();
        sh.innerHTML = `<li class="fb-wash"><p>${tr('Alles auf null, dafür Hirnwindungen. Jede Windung gibt für immer +10 % auf alles.', 'Back to zero, in exchange for brain folds. Every fold gives +10 % on everything, forever.')}</p>
          <p><b>${f.folds}</b> ${tr('Windungen', 'folds')} · ${f.washes} ${tr('Wäschen', 'washes')}</p>
          <button class="btn ${g > 0 ? 'danger' : ''}" data-k="wash" ${g > 0 ? '' : 'disabled'}>${g > 0 ? tr(`Waschen für +${g} Windungen`, `Wash for +${g} folds`) : tr('Ab 1 Mrd in diesem Durchlauf', 'From 1 B this run')}</button></li>`;
      }
    }

    ctx.el.querySelector('.fb-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      sfx.click();
      if (b.dataset.k === 'amt') { amt = amt === 1 ? 10 : amt === 10 ? 'max' : 1; b.textContent = amt === 'max' ? 'Max' : `x${amt}`; renderShop(); return; }
      tab = b.dataset.tab;
      ctx.el.querySelectorAll('.fb-tabs [data-tab]').forEach((x) => x.classList.toggle('is-on', x === b));
      renderShop();
    });

    function deny(b) { sfx.denied(); b?.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 200 }); }

    $('shop').addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const r = btn.getBoundingClientRect();
      const u = PROD.find((x) => x.id === btn.dataset.u);
      const p = POWER.find((x) => x.id === btn.dataset.p);
      if (u) {
        const n = f.owned[u.id] || 0;
        const k = amt === 'max' ? maxAfford(u, n, f.bank) : amt;
        const c = costN(u, n, k);
        if (!k || f.bank < c) { deny(btn); return; }
        f.bank -= c;
        f.owned[u.id] = n + k;
        sfx.coin(); if (k >= 10) sfx.glitter(6);
        haptic('combo');
        burst(r.left + 30, r.top + r.height / 2, { count: 14 + Math.min(30, k * 2), speed: 220, shape: 'mix', colors: [u.c, '#f1eadb'] });
        stat('fabrik_buys', k);
        if ([10, 25, 50, 100].some((m) => n < m && n + k >= m)) { sfx.reveal(1); floatText(r.left + r.width / 2, r.top, tr(`${n + k} Stück`, `${n + k} owned`), u.c); }
      }
      if (p && !has(p.id)) {
        if (f.bank < p.cost) { deny(btn); return; }
        f.bank -= p.cost;
        f.power[p.id] = true;
        sfx.reveal(2); haptic('levelup'); shake(0.2);
        confetti(r.left + r.width / 2, r.top, 60);
        addXP(15, null, true);
      }
      if (btn.dataset.k === 'wash') wash();
      update(true);
    });

    function wash() {
      const g = washGain();
      if (g <= 0) return;
      f.folds += g; f.washes++;
      f.bank = 0; f.run = 0; f.owned = {}; f.power = {};
      const r = stage.getBoundingClientRect();
      sfx.drop(); setTimeout(() => sfx.reveal(3), 400);
      shake(0.5); haptic('levelup');
      confetti(r.left + r.width / 2, r.top + r.height / 2, 200);
      addKicks(50 * g, { x: r.left + r.width / 2, y: r.top + 40 });
      unlock('fabrik_wash');
      tab = 'prod';
      ctx.el.querySelectorAll('.fb-tabs [data-tab]').forEach((x) => x.classList.toggle('is-on', x.dataset.tab === 'prod'));
    }

    function milestone() {
      const m = Math.floor(Math.log10(Math.max(1, f.total)));
      if (m > f.best) {
        f.best = m;
        if (m >= 2) {
          const k = 10 * m;
          const r = stage.getBoundingClientRect();
          addKicks(k, { x: r.left + r.width / 2, y: r.top + 40 });
          addXP(5 * m, null, true);
          sfx.reveal(Math.min(3, Math.floor(m / 2)));
          confetti(r.left + r.width / 2, r.top + r.height / 2, 40 + m * 10);
          bus.emit('toast', { kind: 'quest', title: tr('Meilenstein', 'Milestone'), text: `${fmt(Math.pow(10, m))} mg`, sub: `+${k} Kicks`, icon: 'brain' });
        }
        if (m >= 6) unlock('fabrik_1m');
      }
      const lo = Math.pow(10, m), hi = lo * 10;
      $('ms').style.width = `${Math.min(100, ((f.total - lo) / (hi - lo)) * 100)}%`;
      $('mslabel').textContent = tr(`Nächster Meilenstein: ${fmt(hi)}`, `Next milestone: ${fmt(hi)}`);
    }

    // ---------- tapping ----------
    function tapBrain(x, y, auto = false) {
      if (!auto) { combo++; comboT = has('memory') ? 2.4 : 1.2; }
      const comboMax = has('memory') ? 2 : 1;
      const crit = has('crit') && Math.random() < 0.08;
      const mult = (rush > 0 ? 7 : 1) * (1 + Math.min(comboMax, combo / 50)) * (crit ? 12 : 1);
      const n = perTap() * mult;
      gain(n);
      if (auto) { if (Math.random() < 0.3) floatText(x + (Math.random() - 0.5) * 80, y + (Math.random() - 0.5) * 40, `+${fmt(n)}`, '#a39a88'); return; }
      f.taps++;
      stat('fabrik_taps');
      sfx.pop(Math.min(30, combo), (x / innerWidth - 0.5) * 0.6);
      haptic(crit ? 'heavy' : 'pop');
      floatText(x + (Math.random() - 0.5) * 30, y - 20, crit ? `${tr('KRITISCH', 'CRIT')} +${fmt(n)}` : `+${fmt(n)}`, crit ? '#ff2e88' : rush > 0 ? '#ffb81f' : '#d7ff3a');
      burst(x, y, { count: crit ? 30 : 4 + Math.min(10, combo / 5), speed: crit ? 360 : 160, life: 0.45, size: 3, shape: crit ? 'mix' : 'dot' });
      if (crit) { sfx.slam(2); shake(0.18); }
      brain.classList.remove('tap'); void brain.offsetWidth; brain.classList.add('tap');
      if (combo % 25 === 0) { sfx.combo(combo / 25); shake(0.12); }
    }
    brain.addEventListener('pointerdown', (e) => { tapBrain(e.clientX, e.clientY); update(); });

    function spawnGolden() {
      const g = document.createElement('button');
      g.className = 'fb-golden';
      g.setAttribute('aria-label', tr('Goldenes Dopamin', 'Golden dopamine'));
      g.style.left = `${8 + Math.random() * 74}%`;
      g.style.top = `${8 + Math.random() * 64}%`;
      stage.appendChild(g);
      golden = { el: g, life: 7 };
      g.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        rush = has('gold') ? 20 : 10;
        stage.classList.add('is-frenzy');
        sfx.jackpot(); haptic('levelup'); shake(0.3);
        confetti(e.clientX, e.clientY, 80);
        floatText(e.clientX, e.clientY - 30, tr(`7x FÜR ${rush} SEKUNDEN`, `7x FOR ${rush} SECONDS`), '#ffb81f');
        stat('fabrik_golden');
        g.remove(); golden = null;
      });
      sfx.glitter(5);
    }

    // ---------- orbiting producers ----------
    let ow = 0, oh = 0, spin = 0;
    const fitOrbit = () => {
      const r = stage.getBoundingClientRect();
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      ow = r.width; oh = r.height;
      orbit.width = Math.round(ow * dpr); orbit.height = Math.round(oh * dpr);
      oc.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const ro = new ResizeObserver(fitOrbit);
    ro.observe(stage);
    ctx.onClose(() => ro.disconnect());
    function drawOrbit(dt) {
      if (!ow) return;
      spin += dt * (rush > 0 ? 2.4 : 1);
      oc.clearRect(0, 0, ow, oh);
      const cx = ow / 2, cy = oh / 2;
      const base = Math.min(ow, oh) * 0.26;
      let ring = 0;
      for (const u of PROD) {
        const n = f.owned[u.id] || 0;
        if (!n) continue;
        const R = base + ring * 11;
        if (R > Math.min(ow, oh) * 0.5) break;
        const dots = Math.min(n, quality.level > 0.6 ? 16 : 8);
        const dir = ring % 2 ? -1 : 1;
        oc.fillStyle = u.c;
        for (let i = 0; i < dots; i++) {
          const a = spin * dir * (0.6 + ring * 0.07) + (i / dots) * Math.PI * 2;
          oc.beginPath(); oc.arc(cx + Math.cos(a) * R, cy + Math.sin(a) * R * 0.92, 2.2 + Math.min(2, n / 40), 0, Math.PI * 2); oc.fill();
        }
        ring++;
      }
    }

    function update(force = false) {
      $('bank').textContent = fmt(f.bank);
      $('rate').textContent = `${fmt(perSec() * (rush > 0 ? 7 : 1))}/s · ${fmt(perTap())} ${tr('pro Tipp', 'per tap')}${f.folds ? ` · ${f.folds} ${tr('Windungen', 'folds')}` : ''}`;
      const s = tab + amt + PROD.map((u) => (f.bank >= cost(u, f.owned[u.id] || 0) ? 1 : 0) + ':' + (f.owned[u.id] || 0) + (f.run >= u.base * 0.3 ? 's' : '')).join() + POWER.map((p) => (has(p.id) ? 2 : f.run >= p.need ? (f.bank >= p.cost ? 1 : 0) : 3)).join() + washGain() + (amt === 'max' ? Math.floor(Math.log2(f.bank + 1)) : '');
      if (force || s !== sig) { sig = s; renderShop(); }
      $('pdot').hidden = !POWER.some((p) => !has(p.id) && f.run >= p.need && f.bank >= p.cost);
      const lvl = Math.min(1, Math.log10(Math.max(1, perSec())) / 9);
      brain.style.setProperty('--lvl', lvl.toFixed(2));
      milestone();
    }

    let acc = 0, saveT = 0;
    ctx.loop((dt) => {
      gain(perSec() * (rush > 0 ? 7 : 1) * dt);
      const ar = autoRate();
      if (ar) {
        autoAcc += ar * dt;
        const r = brain.getBoundingClientRect();
        while (autoAcc >= 1) { autoAcc--; tapBrain(r.left + r.width / 2, r.top + r.height / 2, true); }
      }
      acc += dt; saveT += dt;
      if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
      $('combo').textContent = combo >= 5 ? `${combo}x` : '';
      $('combo').style.setProperty('--s', String(1 + Math.min(1, combo / 60)));
      if (rush > 0) { rush -= dt; $('rush').textContent = `7x · ${Math.ceil(rush)}s`; if (rush <= 0) { stage.classList.remove('is-frenzy'); $('rush').textContent = ''; } }
      goldenT -= dt;
      if (goldenT <= 0 && !golden) { spawnGolden(); goldenT = (has('gold') ? 18 : 35) + Math.random() * 30; }
      if (golden) { golden.life -= dt; if (golden.life <= 0) { golden.el.remove(); golden = null; } }
      drawOrbit(dt);
      if (acc > 0.2) { acc = 0; update(); }
      if (saveT > 3) { saveT = 0; f.seen = Date.now(); save(); }
    });
    ctx.onClose(() => { f.seen = Date.now(); save(); });
    update(true);
  },
};
