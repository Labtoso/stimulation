import { tr } from '../core/i18n.js';
import { unlockAudio } from '../audio/engine.js';
import { sfx } from '../audio/sfx.js';

const BIOS_DE = [
  'STIMULATION BIOS v4.20 (c) Labtoso',
  'CPU: 1x Gehirn, leicht gebraucht ............ <ok>OK</ok>',
  'RAM: 16 GB, davon 15,8 GB Ohrwürmer ........ <ok>OK</ok>',
  'Aufmerksamkeitsspanne: 8 Sekunden ........... <warn>KNAPP</warn>',
  'Suche Spaß-Laufwerke ...',
  '  /dev/bubblewrap0 ........................... <ok>gefunden</ok>',
  '  /dev/fallsand ............................... <ok>gefunden</ok>',
  '  /dev/roter_knopf ............................ <warn>bitte nicht drücken</warn>',
  'Lade Kernel: stim-6.9-juicy ................. <ok>OK</ok>',
  'Kalibriere Konfetti-Kanone .................. <ok>OK</ok>',
  'Prüfe Lautstärke-Limiter .................... <ok>scharf</ok>',
  'Starte Maskottchen ........................... <warn>leider</warn>',
];
const BIOS_EN = [
  'STIMULATION BIOS v4.20 (c) Labtoso',
  'CPU: 1x brain, lightly used ................. <ok>OK</ok>',
  'RAM: 16 GB, 15.8 GB of it earworms .......... <ok>OK</ok>',
  'Attention span: 8 seconds ................... <warn>TIGHT</warn>',
  'Scanning fun drives ...',
  '  /dev/bubblewrap0 ........................... <ok>found</ok>',
  '  /dev/fallingsand ........................... <ok>found</ok>',
  '  /dev/red_button ............................ <warn>please do not press</warn>',
  'Loading kernel: stim-6.9-juicy .............. <ok>OK</ok>',
  'Calibrating confetti cannon ................. <ok>OK</ok>',
  'Checking volume limiter ..................... <ok>armed</ok>',
  'Starting mascot .............................. <warn>sadly</warn>',
];

// The progress bar lies on purpose.
const STEPS_DE = [
  [8, 'Lade Dopamin ...'], [23, 'Lade Dopamin ...'], [41, 'Poliere Pixel ...'], [64, 'Wärme Blasen vor ...'],
  [87, 'Fast ...'], [99, 'Lade Dopamin ... 99%'], [99, '99% ...'], [99, 'Immer noch 99% ...'], [99, 'Ehrlich, 99%'],
  [100, 'Okay, jetzt wirklich.'],
];
const STEPS_EN = [
  [8, 'Loading dopamine ...'], [23, 'Loading dopamine ...'], [41, 'Polishing pixels ...'], [64, 'Preheating bubbles ...'],
  [87, 'Almost ...'], [99, 'Loading dopamine ... 99%'], [99, '99% ...'], [99, 'Still 99% ...'], [99, 'Honestly, 99%'],
  [100, 'Okay, for real now.'],
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/&lt;ok&gt;(.*?)&lt;\/ok&gt;/g, '<span class="ok">$1</span>')
  .replace(/&lt;warn&gt;(.*?)&lt;\/warn&gt;/g, '<span class="warn">$1</span>');

export function runBoot({ quick = false } = {}) {
  return new Promise((resolve) => {
    const root = document.getElementById('boot');
    const text = root.querySelector('.boot-text');
    const label = root.querySelector('.boot-label');
    const bar = root.querySelector('.boot-bar i');
    const hint = root.querySelector('.boot-hint');
    const bios = tr(BIOS_DE.join('\n'), BIOS_EN.join('\n')).split('\n');
    const stepList = tr(STEPS_DE, STEPS_EN);
    hint.textContent = tr('Tippen oder Taste drücken zum Überspringen', 'Tap or press any key to skip');
    let done = false;
    let skipped = false;
    const timers = [];

    const finish = () => {
      if (done) return;
      done = true;
      timers.forEach(clearTimeout);
      unlockAudio();
      sfx.boot();
      root.classList.add('is-out');
      removeEventListener('pointerdown', onSkip, true);
      removeEventListener('keydown', onSkip, true);
      setTimeout(() => { root.hidden = true; }, 520);
      resolve({ skipped });
    };

    // Audio can only start on a user gesture, so the very first tap both skips
    // and fires the boot sound. Links in the legal footer keep working.
    const onSkip = (e) => {
      if (e.target.closest?.('a')) return;
      skipped = label.dataset.final !== '1';
      finish();
    };
    addEventListener('pointerdown', onSkip, true);
    addEventListener('keydown', onSkip, true);

    if (quick) { timers.push(setTimeout(() => { label.textContent = tr('Tippen zum Starten', 'Tap to start'); bar.style.width = '100%'; label.dataset.final = '1'; }, 50)); return; }

    let t = 0;
    bios.forEach((line) => {
      t += 90 + Math.random() * 140;
      timers.push(setTimeout(() => { text.innerHTML += esc(line) + '\n'; }, t));
    });
    t += 200;
    stepList.forEach(([pct, msg], i) => {
      t += i >= 5 ? 650 : 260 + Math.random() * 200;
      timers.push(setTimeout(() => {
        bar.style.width = pct + '%';
        label.textContent = msg;
        if (pct === 100) {
          label.dataset.final = '1';
          hint.textContent = tr('Tippen, um Dopamin freizuschalten', 'Tap to unlock dopamine');
        }
      }, t));
    });
  });
}
