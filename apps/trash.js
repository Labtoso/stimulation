import { tr, rand } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst, confetti } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic } from '../fx/juice.js';
import { unlock, addKicks } from '../core/game.js';

// A trash bin with opinions. Feed it files, it chews, burps, sometimes spits
// one back. Emptying it is a whole thing.

const FILES = [
  'Steuererklärung_final_FINAL2.pdf', 'Neujahrsvorsätze_2019.txt', 'Hausaufgaben_echt_jetzt.doc', 'IMG_4382_peinlich.jpg', 'Passwort_NICHT_ÖFFNEN.txt',
  'Brokkoli.txt', 'Lebenslauf_v38.docx', 'Mixtape_2007.mp3', 'Diät_Plan.xls', 'Gute_Ideen.txt (leer)', 'Montag.exe', 'Ex.jpg', 'Wichtig_wirklich.zip',
];
const FILES_EN = [
  'TaxReturn_final_FINAL2.pdf', 'NewYearResolutions_2019.txt', 'Homework_for_real.doc', 'IMG_4382_embarrassing.jpg', 'Password_DO_NOT_OPEN.txt',
  'Broccoli.txt', 'Resume_v38.docx', 'Mixtape_2007.mp3', 'Diet_plan.xls', 'Good_ideas.txt (empty)', 'Monday.exe', 'Ex.jpg', 'Important_really.zip',
];
const SAYS = {
  yum: [['Mmmh. Papier.', 'Mmmh. Paper.'], ['Lecker, Bürokratie.', 'Delicious, bureaucracy.'], ['Mehr!', 'More!'], ['*kau kau*', '*chomp chomp*'], ['Knusprig.', 'Crunchy.']],
  spit: [['Bäh. Den will ich nicht.', 'Yuck. Not this one.'], ['Zurück an den Absender.', 'Return to sender.'], ['Zu schwer verdaulich.', 'Too hard to digest.']],
  empty: [['BUUUUUUUURP.', 'BUUUUUUUURP.'], ['Ich fühl mich so leer.', 'I feel so empty.'], ['Danke, Doktor.', 'Thank you, doctor.']],
  idle: [['Ich hab Hunger.', 'I am hungry.'], ['Gib mir was. Irgendwas.', 'Feed me. Anything.'], ['Ich seh dich.', 'I see you.']],
};

export default {
  size: [460, 400],
  mount(ctx) {
    ctx.el.innerHTML = `<div class="trash">
      <div class="t-bin"><svg viewBox="0 0 120 140" aria-hidden="true">
        <g class="t-lid"><rect x="12" y="20" width="96" height="12" rx="5" fill="var(--text)"/><rect x="48" y="12" width="24" height="10" rx="4" fill="var(--text)"/></g>
        <path d="M20 36 h80 l-8 96 h-64 z" fill="var(--surface-2)" stroke="var(--text)" stroke-width="4" stroke-linejoin="round"/>
        <circle class="t-eye" cx="45" cy="70" r="9" fill="#fbf6ea"/><circle class="t-eye" cx="75" cy="70" r="9" fill="#fbf6ea"/>
        <circle class="t-pupil" cx="45" cy="70" r="4" fill="#13110e"/><circle class="t-pupil" cx="75" cy="70" r="4" fill="#13110e"/>
        <path class="t-mouth" d="M44 100 q16 10 32 0" fill="none" stroke="var(--text)" stroke-width="4" stroke-linecap="round"/>
      </svg><div class="t-say" role="status"></div><small class="t-count"></small></div>
      <ul class="t-files"></ul>
      <div class="t-foot"><button class="btn danger sm" data-k="empty">${tr('Papierkorb leeren', 'Empty trash')}</button></div>
    </div>`;
    const bin = ctx.el.querySelector('.t-bin');
    const say = ctx.el.querySelector('.t-say');
    const list = ctx.el.querySelector('.t-files');
    const count = ctx.el.querySelector('.t-count');
    const svg = bin.querySelector('svg');
    let eaten = 0;
    const speak = (k) => { say.textContent = tr(...rand(SAYS[k])); say.classList.remove('pop'); void say.offsetWidth; say.classList.add('pop'); };
    const names = tr(FILES, FILES_EN);
    const refill = () => {
      list.innerHTML = '';
      [...names].sort(() => Math.random() - 0.5).slice(0, 6).forEach((n) => {
        const li = document.createElement('li');
        li.innerHTML = '<button class="t-file"></button>';
        li.firstChild.textContent = n;
        list.appendChild(li);
      });
    };
    refill();
    speak('idle');
    const updateCount = () => { count.textContent = tr(`${eaten} Dateien im Bauch`, `${eaten} files in belly`); };
    updateCount();

    const feed = (btn) => {
      const name = btn.textContent;
      const r = btn.getBoundingClientRect(), b = svg.getBoundingClientRect();
      const ghost = btn.cloneNode(true);
      ghost.className = 't-file t-fly';
      Object.assign(ghost.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px` });
      ghost.style.setProperty('--dx', `${b.left + b.width / 2 - r.left - r.width / 2}px`);
      ghost.style.setProperty('--dy', `${b.top + 30 - r.top}px`);
      document.body.appendChild(ghost);
      btn.parentElement.remove();
      svg.classList.add('open');
      sfx.whoosh(false, 0.1);
      setTimeout(() => {
        ghost.remove();
        svg.classList.remove('open');
        if (/Brokkoli|Broccoli|Montag|Monday/.test(name) && Math.random() < 0.8) {
          speak('spit');
          sfx.denied();
          shake(0.2);
          const li = document.createElement('li');
          li.innerHTML = '<button class="t-file"></button>';
          li.firstChild.textContent = name;
          list.prepend(li);
          return;
        }
        eaten++;
        updateCount();
        speak('yum');
        svg.classList.add('chew');
        for (let i = 0; i < 4; i++) setTimeout(() => sfx.knack(0.6), i * 110);
        setTimeout(() => svg.classList.remove('chew'), 520);
        haptic('pop');
        unlock('trash');
        if (!list.children.length) refill();
      }, 420);
    };
    list.addEventListener('click', (e) => { const b = e.target.closest('.t-file'); if (b) feed(b); });

    ctx.el.querySelector('[data-k="empty"]').addEventListener('click', () => {
      if (!eaten) { speak('idle'); sfx.denied(); return; }
      const b = svg.getBoundingClientRect();
      speak('empty');
      sfx.bass(45, 0.4);
      setTimeout(() => sfx.bigPop(0), 150);
      shake(0.6);
      haptic('heavy');
      confetti(b.left + b.width / 2, b.top + 20, 40 + eaten * 8);
      burst(b.left + b.width / 2, b.top + 20, { count: 20, speed: 400, shape: 'rect', life: 1 });
      addKicks(Math.min(20, eaten));
      eaten = 0;
      updateCount();
    });

    // eyes follow the pointer, random idle comments
    const pupils = [...svg.querySelectorAll('.t-pupil')];
    ctx.listen(window, 'pointermove', (e) => {
      const r = svg.getBoundingClientRect();
      pupils.forEach((p, i) => {
        const cx = r.left + (i ? 75 : 45) / 120 * r.width, cy = r.top + 70 / 140 * r.height;
        const a = Math.atan2(e.clientY - cy, e.clientX - cx);
        p.setAttribute('cx', String((i ? 75 : 45) + Math.cos(a) * 4));
        p.setAttribute('cy', String(70 + Math.sin(a) * 4));
      });
    });
    const iv = setInterval(() => { if (Math.random() < 0.4) { speak('idle'); svg.classList.add('hop'); setTimeout(() => svg.classList.remove('hop'), 500); sfx.blip(5, 0.03, 'ui'); } }, 9000);
    ctx.onClose(() => clearInterval(iv));
  },
};
