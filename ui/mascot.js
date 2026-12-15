import { bus } from '../core/bus.js';
import { state } from '../core/store.js';
import { tr, rand } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { unlock, stat } from '../core/game.js';
import { Spring, juice, reducedMotion } from '../fx/juice.js';
import { allWindows, isMobile } from '../core/wm.js';
import { burst } from '../fx/particles.js';

// Zappel: a jittery one-eyed blob with an antenna. Comments on everything,
// exaggerates, gets bored, and loses it completely in Overload.

const root = () => document.getElementById('mascot');
let svg, body, pupil, lid, mouth, antenna, bubbleEl;
let mood = 'idle';
let lastAction = performance.now();
let idleStage = 0;
let lastSpeak = 0;
let hysteria = 0;
const bounce = new Spring(0, 320, 9);
const lean = new Spring(0, 120, 10);
const look = { x: 0, y: 0 };

const SAY = {
  hello: [
    ['Na endlich. Ich hab hier drei Stunden im Dunkeln gesessen.', 'Finally. I sat here in the dark for three hours.'],
    ['Hi! Ich bin Zappel. Ich kommentiere ab jetzt alles, was du tust.', 'Hi! I am Zappel. From now on I comment on everything you do.'],
    ['Willkommen zurück. Dein Dopaminspiegel sieht furchtbar aus.', 'Welcome back. Your dopamine levels look terrible.'],
  ],
  open: {
    poplab: [['Blasen! Das Einzige, was hier noch dümmer ist als ich.', 'Bubbles! The only thing here dumber than me.']],
    domino: [['Stell sie schön auf. Ich schubs sie dann um. Spaß.', 'Line them up nicely. I will knock them over. Kidding.']],
    sandbox: [['Sand. Überall Sand. Ich hasse Sand. Nein, ich liebe Sand.', 'Sand. Sand everywhere. I hate sand. No, I love sand.']],
    glowdraw: [['Mal was Schönes. Oder wieder ein Strichmännchen, wie alle.', 'Draw something beautiful. Or another stick figure, like everyone.']],
    rhythm: [['Zeig mal, ob du Takt hast. Ich wette nein.', 'Show me if you have rhythm. I bet you do not.']],
    slicer: [['Schneiden in Zeitlupe. Wie Kochvideos, nur ohne Essen.', 'Slow-motion slicing. Like cooking videos, minus the food.']],
    fidget: [['Die Box für Leute, die nicht stillsitzen können. Also uns.', 'The box for people who can not sit still. So, us.']],
    synth: [['Mach einen Hit. Ich will 50 Prozent.', 'Make a hit. I want fifty percent.']],
    zen: [['Pssst. Hier wird nicht geschrien. Ich versuch es.', 'Shhh. No screaming here. I will try.']],
    overload: [['OH NEIN. OH JA. OH NEIN.', 'OH NO. OH YES. OH NO.'], ['Ich hab meine Mama angerufen. Sie sagt, du sollst das nicht.', 'I called my mom. She says you should not.']],
    calc: [['Der Rechner ist kaputt. Wie ich, aber mit Zahlen.', 'The calculator is broken. Like me, but with numbers.']],
    trash: [['Vorsicht, der beißt.', 'Careful, it bites.']],
    taskmgr: [['Guck mal, deine Dopamin-Auslastung. Peinlich.', 'Look at your dopamine usage. Embarrassing.']],
    settings: [['Juice auf 11. Mach es. Mach es. Mach es.', 'Juice to 11. Do it. Do it. Do it.']],
    shop: [['Geld ausgeben macht glücklich. Sagt der Shop.', 'Spending money makes you happy. Says the shop.']],
  },
  close: [['Tschüss, Fenster. Du warst okay.', 'Bye, window. You were okay.'], ['Zerplatzt. Wie meine Träume.', 'Shattered. Like my dreams.'], ['Und weg damit.', 'And gone.']],
  combo: [['COMBO! Deine Finger brennen!', 'COMBO! Your fingers are on fire!'], ['Weiter! Nicht aufhören! Ich bin so stolz!', 'Keep going! Do not stop! I am so proud!'], ['Was bist du, eine Nähmaschine?', 'What are you, a sewing machine?']],
  levelup: [['LEVEL UP! Ich heul gleich.', 'LEVEL UP! I am going to cry.'], ['Ein Level höher. Dein Leben bleibt gleich, aber hey.', 'One level up. Your life stays the same, but hey.']],
  ach: [['Ein Pokal! Stell ihn dir ins Regal. Ach, du hast kein digitales Regal.', 'A trophy! Put it on your shelf. Oh, you have no digital shelf.'], ['Freigeschaltet! Ich hab zugeguckt!', 'Unlocked! I was watching!']],
  idle1: [['Hallo? Bist du eingeschlafen?', 'Hello? Did you fall asleep?'], ['Ich mach mal so lange nichts. Wie du.', 'I will just do nothing then. Like you.']],
  idle2: [['Du starrst seit einer Minute auf den Bildschirm. Ich starr zurück.', 'You have been staring at the screen for a minute. I am staring back.'], ['Klick doch mal was. Irgendwas. Bitte.', 'Click something. Anything. Please.']],
  idle3: [['Okay, ich hab mich dran gewöhnt. Wir sind jetzt Möbel.', 'Okay, I got used to it. We are furniture now.'], ['Du bist der langweiligste Mensch, den ich je geliebt hab.', 'You are the most boring person I have ever loved.']],
  poke: [['Au.', 'Ow.'], ['Hör auf.', 'Stop it.'], ['Noch einmal und ich zieh aus.', 'One more time and I am moving out.'], ['Das kitzelt! Nein, das tut weh.', 'That tickles! No, it hurts.'], ['Ich ruf die Polizei. Die Pixelpolizei.', 'I am calling the police. The pixel police.']],
  refuse: [['Das Fenster will nicht. Respektier seine Grenzen.', 'The window does not want to. Respect its boundaries.']],
  panic: [['Okay. Okay. Alles gut. Ich atme auch.', 'Okay. Okay. All good. I am breathing too.'], ['Puh. Danke. Ich hatte schon Pixel in den Augen.', 'Phew. Thanks. I had pixels in my eye.']],
  overload: [['AAAAAAAAH!', 'AAAAAAAAH!'], ['MEHR! NEIN! MEHR!', 'MORE! NO! MORE!'], ['ICH SEHE TÖNE!', 'I CAN SEE SOUNDS!'], ['MEIN AUGE! MEIN EINZIGES AUGE!', 'MY EYE! MY ONLY EYE!'], ['DAS IST DAS BESTE UND SCHLIMMSTE GLEICHZEITIG!', 'THIS IS THE BEST AND WORST AT THE SAME TIME!']],
  meltdown: [['ICH SCHMELZE! SAG MEINER FAMILIE, DASS ICH SIE LIEBE!', 'I AM MELTING! TELL MY FAMILY I LOVE THEM!']],
  reboot: [['Ich lebe! Was war das? Nochmal!', 'I am alive! What was that? Again!']],
  tip: [
    ['Tipp: Fenster kann man werfen. Schnell ziehen, loslassen. Wusch.', 'Tip: you can throw windows. Drag fast, let go. Whoosh.'],
    ['Tipp: Esc lange halten stoppt alles. Für Notfälle und Feiglinge.', 'Tip: holding Esc stops everything. For emergencies and cowards.'],
    ['Tipp: Die Uhr kann mehr als Uhrzeit. Klick mal drauf.', 'Tip: the clock does more than time. Click it.'],
    ['Tipp: Im Shop gibt es Themes. Und Cursor. Und meine Würde, aber die ist ausverkauft.', 'Tip: the shop has themes. And cursors. And my dignity, but that is sold out.'],
    ['Tipp: Jeden Tag gibt es neue Quests. Steht in Trophäen und Quests.', 'Tip: there are new quests every day. Check Trophies and quests.'],
    ['Tipp: Oben links ist mal was Altes versteckt. Hoch, hoch, runter, runter ...', 'Tip: something old is hidden somewhere. Up, up, down, down ...'],
  ],
};

function line(list) { const [de, en] = rand(list); return tr(de, en); }

function build() {
  const r = root();
  r.innerHTML = `
  <svg viewBox="-50 -70 100 120" role="img" aria-label="${tr('Zappel, das Maskottchen', 'Zappel, the mascot')}">
    <g class="m-all">
      <g class="m-ant">
        <path d="M0 -36 C 4 -48, -6 -52, 2 -62" fill="none" stroke="var(--text)" stroke-width="3" stroke-linecap="round"/>
        <circle cx="2" cy="-63" r="5.5" fill="var(--accent-2)"/>
      </g>
      <g class="m-legs" stroke="var(--text)" stroke-width="4" stroke-linecap="round">
        <path d="M-13 30 L-16 44 L-10 44"/><path d="M13 30 L16 44 L10 44"/>
      </g>
      <path class="m-body" d="M-32 6 C -34 -26, -16 -40, 0 -40 C 18 -40, 34 -26, 32 4 C 31 26, 18 34, 0 34 C -18 34, -31 26, -32 6 Z" fill="var(--accent)" stroke="var(--bg)" stroke-width="2.5"/>
      <ellipse cx="-20" cy="10" rx="6" ry="3.5" fill="var(--accent-2)" opacity=".65"/>
      <ellipse cx="20" cy="10" rx="6" ry="3.5" fill="var(--accent-2)" opacity=".65"/>
      <g class="m-eye">
        <circle cx="0" cy="-10" r="15" fill="#fbf6ea" stroke="var(--bg)" stroke-width="2.5"/>
        <circle class="m-pupil" cx="0" cy="-10" r="6.5" fill="#13110e"/>
        <circle class="m-glint" cx="3" cy="-14" r="2" fill="#fff"/>
        <path class="m-lid" d="M-16 -10 A16 16 0 0 1 16 -10 Z" fill="var(--accent)" stroke="var(--bg)" stroke-width="2.5" transform="scale(1 0)"/>
      </g>
      <path class="m-mouth" d="M-8 15 Q 0 21 8 15" fill="none" stroke="#13110e" stroke-width="3" stroke-linecap="round"/>
    </g>
  </svg>`;
  svg = r.querySelector('svg');
  body = r.querySelector('.m-all');
  pupil = r.querySelector('.m-pupil');
  lid = r.querySelector('.m-lid');
  mouth = r.querySelector('.m-mouth');
  antenna = r.querySelector('.m-ant');
  svg.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const n = stat('mascot_pokes');
    if (n >= 20) unlock('mascot_poke');
    bounce.v -= 18;
    sfx.pop(n % 12);
    burst(e.clientX, e.clientY, { count: 8, speed: 180, life: 0.4 });
    setMood('shock', 700);
    say(line(SAY.poke), 2200, true);
  });
}

const MOUTHS = {
  idle: 'M-8 15 Q 0 21 8 15',
  happy: 'M-11 13 Q 0 27 11 13',
  shock: 'M-5 16 Q 0 9 5 16 Q 0 24 -5 16',
  hyster: 'M-13 11 Q 0 32 13 11 Z',
  sleepy: 'M-6 17 L 6 17',
  smug: 'M-8 17 Q 2 19 9 12',
};
let moodTimer = 0;
function setMood(m, ms = 0) {
  mood = m;
  mouth.setAttribute('d', MOUTHS[m] || MOUTHS.idle);
  mouth.setAttribute('fill', m === 'hyster' ? '#13110e' : 'none');
  clearTimeout(moodTimer);
  if (ms) moodTimer = setTimeout(() => setMood(hysteria > 0.3 ? 'hyster' : 'idle'), ms);
}

export function say(text, ms = 3200, force = false) {
  if (!state.settings.mascot) return;
  const now = performance.now();
  if (!force && now - lastSpeak < 2500) return;
  lastSpeak = now;
  bubbleEl?.remove();
  bubbleEl = document.createElement('div');
  bubbleEl.className = 'bubble';
  bubbleEl.setAttribute('role', 'status');
  bubbleEl.textContent = text;
  root().appendChild(bubbleEl);
  const el = bubbleEl;
  el.addEventListener('click', () => { el.classList.add('is-out'); setTimeout(() => el.remove(), 200); });
  setTimeout(() => { el.classList.add('is-out'); setTimeout(() => el.remove(), 200); }, ms);
  bounce.v -= 6;
  if (state.settings.mascotVoice !== false) chirp(text.length);
}

function chirp(len) {
  const n = Math.min(5, 2 + (len / 25) | 0);
  for (let i = 0; i < n; i++) setTimeout(() => sfx.blip(7 + Math.random() * 10, 0.035, 'ui'), i * 55);
}

export function setHysteria(v) {
  hysteria = v;
  if (v > 0.3 && mood !== 'hyster') setMood('hyster');
  if (v <= 0.3 && mood === 'hyster') setMood('idle');
}

function onAction() {
  lastAction = performance.now();
  if (idleStage > 0) {
    idleStage = 0;
    setMood('shock', 600);
  }
}

let blinkT = 2;
let last = 0;
function loop(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  if (!svg || document.visibilityState !== 'visible' || !state.settings.mascot) { requestAnimationFrame(loop); return; }
  const j = reducedMotion.matches ? 0.2 : Math.min(1.4, juice());
  bounce.step(dt);
  lean.step(dt);
  const jit = hysteria * 6 * j;
  const breathe = Math.sin(t / 600) * 1.5 * j;
  const sq = Math.max(-0.25, Math.min(0.25, bounce.x * 0.012));
  const hx = jit ? (Math.random() - 0.5) * jit : 0;
  const hy = jit ? (Math.random() - 0.5) * jit : 0;
  body.setAttribute('transform', `translate(${hx.toFixed(2)} ${(bounce.x + breathe + hy).toFixed(2)}) rotate(${(lean.x + (hysteria ? Math.sin(t / 40) * 8 * hysteria : 0)).toFixed(2)}) scale(${(1 - sq).toFixed(3)} ${(1 + sq).toFixed(3)})`);
  antenna.setAttribute('transform', `rotate(${(Math.sin(t / 300) * 6 + lean.v * 0.4 + (hysteria ? Math.sin(t / 30) * 25 : 0)).toFixed(2)} 0 -36)`);
  if (hysteria > 0.5 && Math.random() < 0.08 * hysteria) bounce.v -= 14 * hysteria;

  // eye follows the pointer
  const r = svg.getBoundingClientRect();
  const ex = r.left + r.width / 2, ey = r.top + r.height * 0.42;
  const dx = look.x - ex, dy = look.y - ey;
  const d = Math.hypot(dx, dy) || 1;
  const m = Math.min(6, d / 30);
  const px = hysteria > 0.6 ? Math.sin(t / 50) * 6 : (dx / d) * m;
  const py = hysteria > 0.6 ? Math.cos(t / 37) * 6 : (dy / d) * m - 10;
  pupil.setAttribute('cx', px.toFixed(2));
  pupil.setAttribute('cy', (py + (hysteria > 0.6 ? -10 : 0)).toFixed(2));
  pupil.setAttribute('r', mood === 'shock' || hysteria > 0.5 ? '3.8' : '6.5');

  // blinking, sleepy lid
  blinkT -= dt;
  let lidY = 0;
  if (blinkT < 0.12 && blinkT > 0) lidY = 1;
  if (blinkT <= 0) blinkT = 2 + Math.random() * 4;
  if (mood === 'sleepy') lidY = Math.max(lidY, 0.75);
  if (mood === 'smug') lidY = Math.max(lidY, 0.45);
  lid.setAttribute('transform', `translate(0 -10) scale(1 ${lidY}) translate(0 10)`);

  // idle escalation
  const idle = (performance.now() - lastAction) / 1000;
  if (idle > 30 && idleStage === 0) { idleStage = 1; say(line(SAY.idle1)); setMood('sleepy'); }
  else if (idle > 75 && idleStage === 1) { idleStage = 2; say(line(SAY.idle2)); }
  else if (idle > 140 && idleStage === 2) { idleStage = 3; say(line(SAY.idle3)); }
  if (idle > 180 && idleStage === 3) { idleStage = 4; unlock('idle'); setMood('smug'); }
  requestAnimationFrame(loop);
}

export function initMascot() {
  build();
  root().classList.toggle('is-hidden', !state.settings.mascot);
  addEventListener('pointermove', (e) => { look.x = e.clientX; look.y = e.clientY; onAction(); }, { passive: true });
  addEventListener('pointerdown', onAction, { passive: true });
  addEventListener('keydown', onAction);

  bus.on('settings', ({ key, value }) => { if (key === 'mascot') root().classList.toggle('is-hidden', !value); });
  // On phones apps are fullscreen, so Zappel ducks down and only peeks out.
  const tuck = () => root().classList.toggle('is-tucked', isMobile() && allWindows().some((w) => !w.minimized));
  for (const ev of ['window:open', 'window:close', 'window:minimize', 'window:restore']) bus.on(ev, () => setTimeout(tuck, 50));
  addEventListener('resize', tuck);
  bus.on('app:open', ({ app }) => {
    const list = SAY.open[app.id];
    lean.v += 30;
    if (list && Math.random() < 0.75) { say(line(list)); setMood('happy', 1500); }
  });
  bus.on('window:close', () => { if (Math.random() < 0.25) say(line(SAY.close)); bounce.v -= 8; });
  bus.on('combo', (n) => { if (n >= 20 || Math.random() < 0.4) { say(line(SAY.combo), 2000, n >= 30); setMood('happy', 1200); bounce.v -= 15; } });
  bus.on('levelup', () => { say(line(SAY.levelup), 3200, true); setMood('happy', 2500); bounce.v -= 25; });
  bus.on('achievement', () => { setTimeout(() => { say(line(SAY.ach), 2800, true); setMood('happy', 2000); }, 900); });
  bus.on('window:refuse', () => say(line(SAY.refuse), 2600, true));
  bus.on('panic', () => { setHysteria(0); setTimeout(() => { say(line(SAY.panic), 3200, true); setMood('idle'); }, 500); });
  bus.on('overload:shout', () => { say(line(SAY.overload), 1400, true); bounce.v -= 20; });
  bus.on('overload:meltdown', () => say(line(SAY.meltdown), 2600, true));
  bus.on('overload:reboot', () => { setTimeout(() => { say(line(SAY.reboot), 3200, true); setMood('happy', 2000); }, 400); });

  setTimeout(() => say(line(SAY.hello), 4200, true), 1200);
  setInterval(() => { if (performance.now() - lastAction < 20000 && Math.random() < 0.5) say(line(SAY.tip), 5200); }, 75000);
  requestAnimationFrame(loop);
}

export function mascotFirstVisit() {
  setTimeout(() => say(tr('Erstes Mal hier? Klick irgendwas. Alles knallt. Der rote Knopf knallt am meisten.', 'First time? Click anything. Everything pops. The red button pops the most.'), 6000, true), 6000);
}

