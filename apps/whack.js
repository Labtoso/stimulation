import { tr } from '../core/i18n.js';
import { state } from '../core/store.js';
import { sfx } from '../audio/sfx.js';
import { burst, floatText, confetti } from '../fx/particles.js';
import { haptic } from '../fx/juice.js';
import { shake } from '../fx/shake.js';
import { addXP, addKicks, stat, unlock, submitScore } from '../core/game.js';
import { isMobile } from '../core/wm.js';

// Blobs pop out of holes, you squash them. Don't squash the grumpy grey ones.
// Gold blobs count triple. 30 seconds, it gets faster, combos multiply.

const ROUND = 30;
const COLORS = ['#d7ff3a', '#ff5a1f', '#3fb6ff', '#ff2e88', '#b25cff', '#2ec4b6'];

export default {
  size: [520, 620],
  minW: 300,
  minH: 440,
  mount(ctx) {
    const cols = isMobile() ? 3 : 4, rows = 4;
    ctx.el.innerHTML = `<div class="wh">
      <div class="wh-hud"><span><small>${tr('Punkte', 'Score')}</small><b data-k="score">0</b></span><span class="wh-combo" data-k="combo"></span><span><small>${tr('Zeit', 'Time')}</small><b data-k="time">${ROUND}</b></span></div>
      <div class="wh-grid" data-k="grid" style="--cols:${cols}"></div>
      <div class="wh-over" data-k="over"><div><h3>${tr('Hau drauf', 'Squash it')}</h3><p>${tr('Bunte Blobs zerquetschen, graue in Ruhe lassen. Gold zählt dreifach.', 'Squash the colourful blobs, leave the grey ones alone. Gold counts triple.')}</p><p class="wh-best" data-k="best"></p><button class="btn primary" data-k="go">${tr('Los', 'Go')}</button></div></div>
    </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const grid = $('grid');
    const holes = [];
    for (let i = 0; i < cols * rows; i++) {
      const h = document.createElement('div');
      h.className = 'wh-hole';
      h.innerHTML = '<button class="wh-blob" tabindex="-1" aria-hidden="true"><i></i><i></i><u></u></button>';
      grid.appendChild(h);
      holes.push({ el: h, blob: h.firstChild, up: false, t: 0, kind: 'ok' });
    }

    let playing = false, time = ROUND, score = 0, combo = 0, best = 0, spawnT = 0, hits = 0;
    const bestScore = () => (state.game.scores.whack?.[0]?.s || 0);
    $('best').textContent = bestScore() ? tr(`Rekord: ${bestScore()}`, `Best: ${bestScore()}`) : '';

    function pop(h) {
      const r = Math.random();
      h.kind = r < 0.12 ? 'bad' : r < 0.2 ? 'gold' : 'ok';
      h.up = true;
      h.t = Math.max(0.55, 1.3 - (ROUND - time) * 0.025) * (h.kind === 'bad' ? 1.3 : 1);
      h.blob.style.setProperty('--c', h.kind === 'bad' ? '#6f6757' : h.kind === 'gold' ? '#ffb81f' : COLORS[(Math.random() * COLORS.length) | 0]);
      h.el.classList.remove('is-hit', 'is-down');
      h.el.classList.add('is-up');
      h.el.dataset.kind = h.kind;
    }
    function down(h, hit = false) {
      h.up = false;
      h.el.classList.remove('is-up');
      h.el.classList.add(hit ? 'is-hit' : 'is-down');
    }

    function paint() {
      $('score').textContent = score;
      $('time').textContent = Math.ceil(time);
      const c = $('combo');
      c.textContent = combo >= 3 ? `${combo}x` : '';
      c.style.setProperty('--s', String(1 + Math.min(1.2, combo / 25)));
      ctx.el.querySelector('.wh').classList.toggle('is-fever', combo >= 15);
    }

    holes.forEach((h) => {
      h.blob.addEventListener('pointerdown', (e) => {
        if (!playing || !h.up) return;
        const x = e.clientX, y = e.clientY;
        if (h.kind === 'bad') {
          combo = 0;
          score = Math.max(0, score - 5);
          sfx.denied(); haptic('error'); shake(0.25);
          floatText(x, y - 20, '-5', '#a39a88');
          down(h, true);
          paint();
          return;
        }
        combo++; hits++;
        best = Math.max(best, combo);
        const mult = 1 + Math.floor(combo / 5);
        const pts = (h.kind === 'gold' ? 3 : 1) * mult;
        score += pts;
        sfx.splat(combo, (x / innerWidth - 0.5) * 0.8);
        if (h.kind === 'gold') sfx.coin();
        haptic(h.kind === 'gold' ? 'heavy' : 'pop');
        const col = getComputedStyle(h.blob).getPropertyValue('--c');
        burst(x, y, { count: 14 + Math.min(20, combo), speed: 260, life: 0.5, shape: 'mix', colors: [col, '#f1eadb'] });
        floatText(x, y - 24, `+${pts}`, h.kind === 'gold' ? '#ffb81f' : '#d7ff3a');
        if (combo % 10 === 0) { sfx.combo(combo / 10); shake(0.15); }
        if (combo === 15) floatText(x, y - 60, tr('FIEBER', 'FEVER'), '#ff2e88');
        down(h, true);
        stat('whack');
        paint();
      });
    });

    function start() {
      playing = true; time = ROUND; score = 0; combo = 0; best = 0; hits = 0; spawnT = 0.3;
      $('over').hidden = true;
      holes.forEach((h) => down(h));
      sfx.slam(1); haptic('tap');
      paint();
    }
    function end() {
      playing = false;
      holes.forEach((h) => { if (h.up) down(h); });
      const rank = submitScore('whack', score);
      const r = grid.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (score > 0) { addXP(Math.min(150, Math.round(score / 2)), { x: cx, y: cy }); addKicks(Math.min(60, Math.round(score / 6)), { x: cx, y: cy + 20 }); }
      if (rank === 1 && score > 0) { sfx.reveal(3); confetti(cx, cy, 140); } else sfx.reveal(1);
      if (score >= 150) unlock('whack_150');
      $('over').hidden = false;
      $('over').querySelector('h3').textContent = tr(`${score} Punkte`, `${score} points`);
      $('over').querySelector('p').textContent = tr(`Beste Combo ${best}, ${hits} Treffer.`, `Best combo ${best}, ${hits} hits.`);
      $('best').textContent = tr(`Rekord: ${bestScore()}`, `Best: ${bestScore()}`);
      $('go').textContent = tr('Nochmal', 'Again');
    }
    $('go').addEventListener('click', start);

    let tickSec = ROUND;
    ctx.loop((dt) => {
      if (!playing) return;
      time -= dt;
      if (Math.ceil(time) !== tickSec) { tickSec = Math.ceil(time); if (tickSec <= 5 && tickSec > 0) sfx.countTick(10 - tickSec); paint(); }
      if (time <= 0) { time = 0; end(); return; }
      spawnT -= dt;
      const pace = Math.max(0.22, 0.75 - (ROUND - time) * 0.017);
      if (spawnT <= 0) {
        spawnT = pace * (0.6 + Math.random() * 0.8);
        const free = holes.filter((h) => !h.up);
        const n = time < 12 && Math.random() < 0.4 ? 2 : 1;
        for (let i = 0; i < n && free.length; i++) pop(free.splice((Math.random() * free.length) | 0, 1)[0]);
      }
      for (const h of holes) {
        if (!h.up) continue;
        h.t -= dt;
        if (h.t <= 0) { down(h); if (h.kind !== 'bad') { combo = 0; paint(); } }
      }
    });
  },
};
