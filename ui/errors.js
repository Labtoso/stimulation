import { tr, rand } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst } from '../fx/particles.js';
import { requestFlash } from '../fx/flash.js';
import { haptic } from '../fx/juice.js';

// Fake system errors for the Overload gag. Win98-ish dialogs with their own
// jokes, a "blue" screen in a random (darkish) colour, and multiplying cursors.

const MSGS = [
  ['Dopamin.exe reagiert nicht.', 'Dopamine.exe is not responding.'],
  ['Fehler 0x420: Zu viel Spaß.', 'Error 0x420: Too much fun.'],
  ['Ihr Gehirn hat eine illegale Operation durchgeführt und wird beendet.', 'Your brain performed an illegal operation and will be shut down.'],
  ['Nicht genügend Aufmerksamkeit. Schließen Sie andere Gedanken und versuchen Sie es erneut.', 'Not enough attention. Close other thoughts and try again.'],
  ['Die Datei "Ruhe.dll" wurde nicht gefunden.', 'The file "calm.dll" could not be found.'],
  ['Achtung: Konfetti-Puffer übergelaufen.', 'Warning: confetti buffer overflow.'],
  ['Möchten Sie wirklich noch mehr? (Ja/Ja)', 'Do you really want more? (Yes/Yes)'],
  ['Zappel.sys hat zu laut geschrien.', 'Zappel.sys screamed too loud.'],
  ['Das Programm "Konzentration" wurde unerwartet beendet.', 'The program "Focus" quit unexpectedly.'],
  ['Allgemeine Schutzverletzung im Modul SPASS.VXD.', 'General protection fault in module FUN.VXD.'],
];
const BUTTONS = [['OK', 'OK'], ['Na gut', 'Fine'], ['Ignorieren', 'Ignore'], ['Mehr!', 'More!'], ['Abbrechen', 'Cancel'], ['Hä?', 'Huh?']];

export function fakeError(root, { x, y } = {}) {
  const el = document.createElement('div');
  el.className = 'fake-error';
  el.setAttribute('role', 'alertdialog');
  const [de, en] = rand(MSGS);
  el.innerHTML = `<div class="fe-bar"><span>${tr('Systemfehler', 'System error')}</span><button aria-label="x">×</button></div><div class="fe-body"><div class="fe-ico">!</div><p></p></div><div class="fe-btns"><button>${tr(...rand(BUTTONS))}</button><button>${tr(...rand(BUTTONS))}</button></div>`;
  el.querySelector('p').textContent = tr(de, en);
  el.style.left = `${x ?? Math.random() * (innerWidth - 300)}px`;
  el.style.top = `${y ?? 50 + Math.random() * (innerHeight - 220)}px`;
  el.style.setProperty('--r', `${(Math.random() - 0.5) * 6}deg`);
  root.appendChild(el);
  sfx.error();
  haptic('error');
  const close = () => {
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, { count: 14, speed: 260, shape: 'rect', life: 0.6 });
    sfx.pop(Math.random() * 12 | 0);
    el.remove();
  };
  el.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    if (b.textContent === tr('Mehr!', 'More!')) { for (let i = 0; i < 3; i++) fakeError(root); }
    close();
  }));
  setTimeout(() => el.isConnected && close(), 9000);
  return el;
}

const BSOD_COLORS = ['#1f2f8a', '#6a1f6e', '#14523a', '#7a2a12', '#26303a'];
export function fakeBsod(root, onDone) {
  // a full screen colour change counts as a flash: ask the guard, otherwise skip
  const f = requestFlash(1);
  if (!f.ok && f.alpha < 0.05) { onDone?.(); return null; }
  const el = document.createElement('div');
  el.className = 'bsod';
  el.style.background = rand(BSOD_COLORS);
  if (!f.ok) el.style.opacity = '0.35';
  el.innerHTML = `<div><h2>:(</h2><p>${tr('Dein Gehirn ist auf ein Problem gestoßen und muss neu gestartet werden. Wir sammeln nur ein paar Fehlerinfos und Konfetti.', 'Your brain ran into a problem and needs to restart. We are just collecting some error info and confetti.')}</p><p class="bsod-pct">0% ${tr('abgeschlossen', 'complete')}</p><p class="bsod-small">STOP: 0x000000FUN (DOPAMINE_OVERFLOW)</p></div>`;
  root.appendChild(el);
  sfx.error();
  let p = 0;
  const pct = el.querySelector('.bsod-pct');
  const iv = setInterval(() => {
    p = Math.min(100, p + 7 + Math.random() * 20);
    pct.textContent = `${Math.floor(p)}% ${tr('abgeschlossen', 'complete')}`;
    if (p >= 100) { clearInterval(iv); setTimeout(() => { el.remove(); onDone?.(); }, 450); }
  }, 260);
  el.addEventListener('click', () => { clearInterval(iv); el.remove(); onDone?.(); });
  return el;
}
