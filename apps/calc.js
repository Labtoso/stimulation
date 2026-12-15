import { tr, rand } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst } from '../fx/particles.js';
import { unlock } from '../core/game.js';
import { shake } from '../fx/shake.js';

// A calculator that is confidently wrong. Sometimes right, which is worse.

const EXCUSES = [
  ['Ungefähr.', 'Roughly.'], ['Plus minus Mittwoch.', 'Give or take Wednesday.'], ['Vertrau mir.', 'Trust me.'],
  ['Hab gerundet. Kreativ.', 'I rounded. Creatively.'], ['Mathe ist eine Meinung.', 'Math is an opinion.'], ['Stimmt fast.', 'Almost right.'],
  ['Laut meinem Horoskop.', 'According to my horoscope.'], ['Frag nicht.', 'Do not ask.'],
];

function wrong(expr) {
  let real;
  try {
    if (!/^[\d+\-*/.() ]+$/.test(expr)) throw new Error('nope');
    real = Function(`"use strict";return (${expr})`)();
  } catch { return { val: tr('Fehler: Zu viel Mathe', 'Error: too much math'), note: '' }; }
  if (!Number.isFinite(real)) return { val: '🍩', note: tr('Durch null teilen gibt Donut.', 'Dividing by zero gives donut.') };
  if (/^\s*1\s*\+\s*1\s*$/.test(expr)) return { val: '11', note: tr('Klassiker.', 'Classic.') };
  if (/^\s*2\s*\+\s*2\s*$/.test(expr)) return { val: '5', note: tr('Für sehr große Werte von 2.', 'For very large values of 2.') };
  const r = Math.random();
  let v;
  if (r < 0.15) v = real;
  else if (r < 0.35) v = real + (Math.random() < 0.5 ? 1 : -1);
  else if (r < 0.5) v = Number(String(Math.round(real)).split('').reverse().join('')) || 0;
  else if (r < 0.65) v = real * 10;
  else if (r < 0.8) v = 42;
  else v = Math.round(real * Math.PI * 100) / 100;
  return { val: String(Math.round(v * 1000) / 1000), note: tr(...rand(EXCUSES)) };
}

export default {
  size: [300, 460],
  minW: 260,
  minH: 380,
  mount(ctx) {
    const keys = ['C', '(', ')', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', '0', '.', '⌫', '='];
    ctx.el.innerHTML = `<div class="calc"><div class="c-disp"><small data-k="expr"></small><b data-k="out">0</b><em data-k="note"></em></div><div class="c-keys">${keys.map((k) => `<button class="c-key ${k === '=' ? 'eq' : /[\d.]/.test(k) ? '' : 'op'}" data-key="${k}">${k}</button>`).join('')}</div></div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    let expr = '';
    const press = (k, el) => {
      sfx.click(0.8);
      if (k === 'C') expr = '';
      else if (k === '⌫') expr = expr.slice(0, -1);
      else if (k === '=') {
        const res = wrong(expr || '0');
        $('expr').textContent = `${expr} =`;
        $('out').textContent = res.val;
        $('note').textContent = res.note;
        expr = '';
        unlock('calc');
        sfx.coin();
        shake(0.1);
        if (el) { const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top, { count: 12, speed: 200, shape: 'mix' }); }
        return;
      } else expr += k;
      $('out').textContent = expr || '0';
      $('note').textContent = '';
    };
    ctx.el.querySelector('.c-keys').addEventListener('click', (e) => { const b = e.target.closest('[data-key]'); if (b) press(b.dataset.key, b); });
    ctx.win.el.addEventListener('keydown', (e) => {
      const map = { Enter: '=', Backspace: '⌫', Escape: 'C' };
      const k = map[e.key] || e.key;
      if (keys.includes(k)) { e.preventDefault(); press(k, ctx.el.querySelector(`[data-key="${CSS.escape(k)}"]`)); }
    });
  },
};
