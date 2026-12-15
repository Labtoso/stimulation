import { state } from '../core/store.js';
import { tr } from '../core/i18n.js';
import { achievements, achName, achDesc, ensureQuests, questLabel, questProgress, xpForLevel } from '../core/game.js';
import { icon } from '../assets/icons.js';
import { sfx } from '../audio/sfx.js';

const GAME_NAMES = {
  poplab: ['Pop Lab: beste Combo', 'Pop Lab: best combo'],
  domino: ['Domino: längste Kette', 'Domino: longest chain'],
  slicer: ['Slicer: Schnitte', 'Slicer: cuts'],
  clickall: ['Klick alles: Treffer', 'Click everything: hits'],
  spampop: ['Spam-Pop: weggeklickt', 'Spam pop: closed'],
  'rhythm-0': ['Rhythm: Knusperkeks', 'Rhythm: Knusperkeks'],
  'rhythm-1': ['Rhythm: Turbo Tante', 'Rhythm: Turbo Tante'],
  'rhythm-2': ['Rhythm: Mitternachtssnack', 'Rhythm: Mitternachtssnack'],
};

export default {
  size: [560, 580],
  mount(ctx) {
    ensureQuests();
    let tab = 'quests';
    const render = () => {
      const g = state.game;
      const got = Object.keys(g.achievements).length;
      const all = Object.keys(achievements).length;
      let body = '';
      if (tab === 'quests') {
        const q = (x) => {
          const p = questProgress(x);
          return `<li class="q ${x.done ? 'done' : ''}"><div><b></b><small>${Math.max(0, p)} / ${x.n}</small></div><span class="qbar"><i style="width:${Math.min(100, (p / x.n) * 100)}%"></i></span></li>`;
        };
        body = `<h4>${tr('Heute', 'Today')}</h4><ul class="qlist" data-l="d">${g.quests.list.map(q).join('')}</ul>
          <h4>${tr('Diese Woche', 'This week')}</h4><ul class="qlist" data-l="w">${g.weekly.list.map(q).join('')}</ul>
          <p class="hint">${tr('Tagesquests: 60 XP und 40 Kicks. Wochenchallenges: 250 XP und 150 Kicks.', 'Daily quests: 60 XP and 40 Kicks. Weekly challenges: 250 XP and 150 Kicks.')}</p>`;
      } else if (tab === 'ach') {
        body = `<ul class="achs">${Object.keys(achievements).map((id) => {
          const has = !!g.achievements[id];
          return `<li class="${has ? 'has' : ''}"><span class="a-ico">${icon(has ? 'trophy' : 'lock')}</span><div><b>${has ? achName(id) : '???'}</b><small>${has ? achDesc(id) : tr('Noch nicht freigeschaltet.', 'Not unlocked yet.')}</small></div></li>`;
        }).join('')}</ul>`;
      } else {
        const rows = Object.entries(g.scores);
        body = rows.length ? rows.map(([k, list]) => `<h4>${tr(...(GAME_NAMES[k] || [k, k]))}</h4><ol class="board">${list.map((e) => `<li><b>${e.s}</b><small>${new Date(e.d).toLocaleDateString(state.settings.lang)}</small></li>`).join('')}</ol>`).join('')
          : `<p class="hint">${tr('Noch keine Punkte. Spiel was. Die Liste ist nur auf diesem Gerät.', 'No scores yet. Play something. The list lives on this device only.')}</p>`;
      }
      ctx.el.innerHTML = `<div class="pad trophies">
        <div class="tr-head"><div><h3>Level ${g.level}</h3><small>${g.xp} / ${xpForLevel(g.level)} XP · ${g.kicks} Kicks · ${tr(`${g.streakDays} Tage Serie`, `${g.streakDays} day streak`)}</small></div><div class="tr-count"><b>${got}</b>/${all}</div></div>
        <div class="seg" role="tablist">
          <button data-t="quests" aria-pressed="${tab === 'quests'}">${tr('Quests', 'Quests')}</button>
          <button data-t="ach" aria-pressed="${tab === 'ach'}">${tr('Achievements', 'Achievements')}</button>
          <button data-t="board" aria-pressed="${tab === 'board'}">${tr('Bestenliste', 'Leaderboard')}</button>
        </div>
        <div class="tr-body">${body}</div></div>`;
      if (tab === 'quests') {
        ctx.el.querySelectorAll('[data-l="d"] b').forEach((b, i) => { b.textContent = questLabel(g.quests.list[i]); });
        ctx.el.querySelectorAll('[data-l="w"] b').forEach((b, i) => { b.textContent = questLabel(g.weekly.list[i]); });
      }
      ctx.el.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.t; sfx.click(); render(); }));
    };
    render();
    ctx.on('achievement', render);
    ctx.on('stat', () => { if (tab === 'quests') render(); });
  },
};
