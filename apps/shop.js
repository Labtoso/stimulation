import { state, setSetting } from '../core/store.js';
import { tr, pick } from '../core/i18n.js';
import { shopItems, buy, owns } from '../core/game.js';
import { icon } from '../assets/icons.js';
import { sfx } from '../audio/sfx.js';
import { burst, confetti } from '../fx/particles.js';
import { haptic } from '../fx/juice.js';

const KIND_ICON = { theme: 'theme', fx: 'eye', cursor: 'cursor', sound: 'vol', app: 'apps' };
const SWATCH = { 'theme:terminal': ['#050805', '#6dff5c'], 'theme:paper': ['#1d1b18', '#f2d16b'], 'theme:contrast': ['#000', '#ffee00'], 'theme:signal': ['#13110e', '#ff6a1f'] };

export default {
  size: [560, 580],
  mount(ctx) {
    const render = () => {
      ctx.el.innerHTML = `<div class="pad shop">
        <div class="shop-head"><h3>Kick-Shop</h3><span class="chip-stat">${icon('coin')}<b>${state.game.kicks}</b> Kicks</span></div>
        <p class="hint">${tr('Kicks gibt es für Achievements, Quests, Level-ups und goldene Blasen. Keine echten Euro, versprochen.', 'Kicks come from achievements, quests, level-ups and golden bubbles. No real money, promise.')}</p>
        <ul class="shop-list">${shopItems.map((it) => {
          const has = owns(it.id);
          const sw = SWATCH[it.id];
          return `<li class="${has ? 'has' : ''}"><span class="s-ico" ${sw ? `style="background:${sw[0]};color:${sw[1]}"` : ''}>${icon(KIND_ICON[it.kind] || 'star')}</span><b>${pick(it.name)}</b>
            <button class="btn sm ${has ? '' : 'primary'}" data-id="${it.id}">${has ? (it.kind === 'app' ? tr('Gehört dir', 'Owned') : tr('Benutzen', 'Use')) : it.price === 0 ? tr('Gratis', 'Free') : `${it.price} K`}</button></li>`;
        }).join('')}</ul></div>`;
    };
    render();
    ctx.el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-id]');
      if (!b) return;
      const item = shopItems.find((i) => i.id === b.dataset.id);
      const [kind, val] = item.id.split(':');
      const r = b.getBoundingClientRect();
      if (owns(item.id)) {
        if (kind === 'theme') setSetting('theme', val);
        if (kind === 'cursor') setSetting('cursor', val);
        if (kind === 'sound') setSetting('clickPack', val);
        if (kind === 'fx') setSetting('crt', !state.settings.crt);
        sfx.toggle(true);
        burst(r.left + r.width / 2, r.top + r.height / 2, { count: 10, speed: 160, life: 0.4 });
        return;
      }
      const res = buy(item);
      if (res === 'poor') {
        b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 260 });
        b.textContent = tr('Zu arm', 'Too poor');
        haptic('error');
        setTimeout(render, 900);
        return;
      }
      confetti(r.left + r.width / 2, r.top, 60);
      haptic('combo');
      if (kind === 'theme') setSetting('theme', val);
      if (kind === 'cursor') setSetting('cursor', val);
      if (kind === 'sound') setSetting('clickPack', val);
      if (kind === 'fx') setSetting('crt', true);
      render();
    });
    ctx.on('kicks', render);
  },
};
