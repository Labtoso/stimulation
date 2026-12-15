import { tr } from '../core/i18n.js';
import { state, save } from '../core/store.js';
import { sfx } from '../audio/sfx.js';
import { burst, confetti } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic } from '../fx/juice.js';
import { addKicks, addXP, spendKicks, stat, unlock, shopItems, owns } from '../core/game.js';
import { icon } from '../assets/icons.js';

// Chests for Kicks plus one free wheel spin a day. Play money only: Kicks cannot
// be bought and nothing leaves this browser. Every chest pays back more than it costs.

const PRICE = 25;
const RARITY = [
  { id: 0, de: 'Gewöhnlich', en: 'Common', color: '#a39a88', p: 0.58, kicks: [26, 40], xp: 8 },
  { id: 1, de: 'Selten', en: 'Rare', color: '#3fb6ff', p: 0.27, kicks: [50, 90], xp: 20 },
  { id: 2, de: 'Episch', en: 'Epic', color: '#b25cff', p: 0.11, kicks: [120, 170], xp: 45 },
  { id: 3, de: 'Legendär', en: 'Legendary', color: '#ffb81f', p: 0.04, kicks: [300, 420], xp: 120 },
];
const WHEEL = [
  { de: '20 Kicks', en: '20 Kicks', k: 20, c: '#2b261f' }, { de: '50 Kicks', en: '50 Kicks', k: 50, c: '#ff5a1f' },
  { de: 'Kiste', en: 'Chest', chest: 1, c: '#3fb6ff' }, { de: '15 Kicks', en: '15 Kicks', k: 15, c: '#2b261f' },
  { de: '100 Kicks', en: '100 Kicks', k: 100, c: '#b25cff' }, { de: '30 Kicks', en: '30 Kicks', k: 30, c: '#2b261f' },
  { de: '2 Kisten', en: '2 chests', chest: 2, c: '#d7ff3a' }, { de: '250!', en: '250!', k: 250, c: '#ffb81f' },
];
const today = () => new Date().toISOString().slice(0, 10);
const rnd = (a, b) => Math.round(a + Math.random() * (b - a));

function roll() {
  let r = Math.random();
  for (const x of RARITY) { if ((r -= x.p) <= 0) return x; }
  return RARITY[0];
}

export default {
  size: [460, 640],
  minW: 300,
  minH: 480,
  mount(ctx) {
    ctx.el.innerHTML = `<div class="lb">
      <div class="lb-top"><span class="lb-free" data-k="free"></span><button class="btn" data-k="wheelbtn">${tr('Glücksrad', 'Lucky wheel')}</button></div>
      <div class="lb-stage" data-k="stage">
        <div class="lb-rays" aria-hidden="true"></div>
        <button class="lb-chest" data-k="chest" aria-label="${tr('Kiste öffnen', 'Open chest')}"><span class="lb-lid"></span><span class="lb-body"><i></i></span></button>
        <div class="lb-card" data-k="card" hidden></div>
      </div>
      <p class="lb-hint" data-k="hint"></p>
      <div class="lb-actions"><button class="btn primary lb-buy" data-k="buy">${icon('chest')}<span></span></button></div>
      <p class="lb-odds">${RARITY.map((r) => `<span style="--rc:${r.color}">${tr(r.de, r.en)} ${Math.round(r.p * 100)}%</span>`).join('')}</p>
      <p class="lb-note">${tr('Nur Spielgeld. Kicks kann man nicht kaufen.', 'Play money only. Kicks cannot be bought.')}</p>
      <div class="lb-wheel" data-k="wheel" hidden><canvas data-k="wcv" width="560" height="560"></canvas><i class="lb-pointer"></i><div class="lb-wbtns"><button class="btn" data-k="wclose">${tr('Zurück', 'Back')}</button><button class="btn primary" data-k="spin">${tr('Drehen', 'Spin')}</button></div></div>
    </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const chest = $('chest'), card = $('card'), stage = $('stage');
    let hits = 0, busy = false;

    function paint() {
      const free = state.v3.chests || 0;
      $('free').textContent = free ? tr(`${free} Gratis-Kiste${free > 1 ? 'n' : ''}`, `${free} free chest${free > 1 ? 's' : ''}`) : '';
      $('buy').querySelector('span').textContent = free ? tr('Gratis öffnen', 'Open for free') : tr(`Kiste für ${PRICE} Kicks`, `Chest for ${PRICE} Kicks`);
      $('buy').disabled = busy;
      $('wheelbtn').classList.toggle('is-ready', state.v3.wheelDay !== today());
      if (!busy) $('hint').textContent = tr('Kiste holen, dann dreimal draufhauen.', 'Get a chest, then hit it three times.');
    }

    function arm() {
      if (busy) return;
      if (state.v3.chests > 0) { state.v3.chests--; save(); }
      else if (!spendKicks(PRICE)) { sfx.denied(); haptic('error'); $('hint').textContent = tr('Zu wenig Kicks. Spiel was anderes und komm wieder.', 'Not enough Kicks. Play something else and come back.'); return; }
      busy = true; hits = 0;
      card.hidden = true;
      chest.hidden = false;
      chest.className = 'lb-chest is-armed';
      chest.style.setProperty('--glow', '0');
      stage.dataset.r = '';
      sfx.whoosh(true, 0.1);
      $('hint').textContent = tr('Drauf!', 'Hit it!');
      paint();
    }

    chest.addEventListener('click', () => {
      if (!busy) { arm(); return; }
      if (hits >= 3) return;
      hits++;
      sfx.slam(hits);
      haptic(hits >= 3 ? 'heavy' : 'tap');
      shake(0.1 + hits * 0.08);
      const r = chest.getBoundingClientRect();
      burst(r.left + r.width / 2, r.top + r.height * 0.4, { count: 6 + hits * 6, speed: 160 + hits * 60, life: 0.4, size: 3 });
      chest.classList.remove('hit'); void chest.offsetWidth; chest.classList.add('hit');
      chest.style.setProperty('--glow', String(hits / 3));
      if (hits >= 3) open(r);
    });

    function open(r) {
      const rar = roll();
      const kicks = rnd(...rar.kicks);
      stat('chests');
      if (rar.id === 3) unlock('legendary');
      chest.classList.add('is-open');
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      setTimeout(() => {
        stage.dataset.r = String(rar.id);
        sfx.reveal(rar.id);
        haptic(rar.id >= 2 ? 'levelup' : 'pop');
        shake(0.2 + rar.id * 0.15);
        burst(cx, cy, { count: 30 + rar.id * 30, speed: 300 + rar.id * 120, life: 0.9, shape: 'mix', colors: [rar.color, '#f1eadb', '#ff5a1f'] });
        if (rar.id >= 2) confetti(cx, cy, 60 + rar.id * 40);
        let item = null;
        if (rar.id >= 2 && Math.random() < 0.5) {
          const left = shopItems.filter((x) => !owns(x.id) && x.price > 0 && x.kind !== 'app');
          if (left.length) { item = left[(Math.random() * left.length) | 0]; state.game.owned.push(item.id); save(); }
        }
        card.hidden = false;
        card.style.setProperty('--rc', rar.color);
        card.innerHTML = `<small>${tr(rar.de, rar.en)}</small><b data-k="num">0</b><span>Kicks</span>${item ? `<em>+ ${tr(item.name.de, item.name.en)}</em>` : ''}`;
        chest.hidden = true;
        countUp(card.querySelector('[data-k="num"]'), kicks, () => {
          addKicks(kicks, { x: cx, y: cy - 40 });
          addXP(rar.xp, { x: cx, y: cy - 10 }, true);
          busy = false;
          chest.hidden = false;
          chest.className = 'lb-chest';
          paint();
        });
      }, 280);
    }

    let countTimer = 0;
    function countUp(el, to, done) {
      const steps = Math.min(28, to);
      let i = 0;
      clearInterval(countTimer);
      countTimer = setInterval(() => {
        i++;
        el.textContent = String(Math.round((to * i) / steps));
        sfx.countTick(i);
        if (i >= steps) { clearInterval(countTimer); el.classList.add('is-done'); setTimeout(done, 500); }
      }, Math.max(28, 900 / steps));
    }
    ctx.onClose(() => clearInterval(countTimer));
    $('buy').addEventListener('click', arm);

    // ---------- wheel ----------
    const wheel = $('wheel'), wcv = $('wcv'), wc = wcv.getContext('2d');
    let ang = 0, vel = 0, spinning = false, lastSeg = -1;
    function drawWheel() {
      const R = 270, n = WHEEL.length;
      wc.clearRect(0, 0, 560, 560);
      wc.save(); wc.translate(280, 280); wc.rotate(ang);
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
        wc.beginPath(); wc.moveTo(0, 0); wc.arc(0, 0, R, a0, a1); wc.closePath();
        wc.fillStyle = WHEEL[i].c; wc.fill();
        wc.strokeStyle = '#13110e'; wc.lineWidth = 6; wc.stroke();
        wc.save(); wc.rotate((a0 + a1) / 2);
        wc.fillStyle = WHEEL[i].c === '#2b261f' ? '#f1eadb' : '#13110e';
        wc.font = '800 34px Bricolage, sans-serif'; wc.textAlign = 'right'; wc.textBaseline = 'middle';
        wc.fillText(tr(WHEEL[i].de, WHEEL[i].en), R - 24, 0);
        wc.restore();
      }
      wc.beginPath(); wc.arc(0, 0, 46, 0, Math.PI * 2); wc.fillStyle = '#13110e'; wc.fill();
      wc.restore();
    }
    const segAt = () => { const n = WHEEL.length; const a = ((-Math.PI / 2 - ang) % (Math.PI * 2) + Math.PI * 4) % (Math.PI * 2); return Math.floor((a / (Math.PI * 2)) * n) % n; };
    $('wheelbtn').addEventListener('click', () => {
      sfx.click(); wheel.hidden = false; drawWheel();
      const done = state.v3.wheelDay === today();
      $('spin').disabled = done;
      $('spin').textContent = done ? tr('Morgen wieder', 'Back tomorrow') : tr('Drehen', 'Spin');
    });
    $('wclose').addEventListener('click', () => { if (!spinning) { wheel.hidden = true; sfx.whoosh(false, 0.08); paint(); } });
    $('spin').addEventListener('click', () => {
      if (spinning || state.v3.wheelDay === today()) return;
      state.v3.wheelDay = today(); save();
      spinning = true; vel = 18 + Math.random() * 8;
      $('spin').disabled = true;
      sfx.whoosh(true, 0.14); haptic('combo');
    });
    ctx.loop((dt) => {
      if (!spinning) return;
      ang += vel * dt;
      vel *= Math.pow(0.42, dt);
      if (vel < 3) vel -= dt * 1.2;
      const s = segAt();
      if (s !== lastSeg) { lastSeg = s; sfx.wheelTick(s); haptic('tap'); }
      drawWheel();
      if (vel <= 0.05) {
        spinning = false;
        const prize = WHEEL[segAt()];
        const r = wcv.getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        if (prize.k) { sfx.reveal(prize.k >= 100 ? 2 : 1); addKicks(prize.k, { x: cx, y: cy }); }
        if (prize.chest) { state.v3.chests = (state.v3.chests || 0) + prize.chest; save(); sfx.reveal(2); }
        if (prize.k >= 250) { confetti(cx, cy, 160); unlock('legendary'); }
        burst(cx, cy, { count: 40, speed: 380, shape: 'mix' });
        $('spin').textContent = tr('Morgen wieder', 'Back tomorrow');
        paint();
      }
    });

    if (state.v3.wheelDay !== today()) setTimeout(() => $('wheelbtn').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 500, iterations: 2 }), 600);
    paint();
  },
};
