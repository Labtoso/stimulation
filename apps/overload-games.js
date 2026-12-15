import { tr, rand } from '../core/i18n.js';
import { sfx, tone } from '../audio/sfx.js';
import { burst, floatText, confetti } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic, quality } from '../fx/juice.js';
import { addXP, addKicks, unlock, submitScore, stat } from '../core/game.js';
import { EFFECTS } from '../fx/overload-fx.js';

// Overload minigames. Each runs in a fullscreen layer under the top bar, so the
// panic button always stays reachable. They report clicks back to raise the meter.

function layer(title, onExit) {
  const el = document.createElement('div');
  el.className = 'ovl-game';
  el.innerHTML = `<div class="og-hud"><strong></strong><span class="og-info"></span><button class="btn sm" data-x>${tr('Beenden', 'Quit')}</button></div>`;
  el.querySelector('strong').textContent = title;
  document.body.appendChild(el);
  el.querySelector('[data-x]').addEventListener('click', () => onExit());
  return el;
}

const PAL = ['#d7ff3a', '#ff5a1f', '#ff2e88', '#5ad1ff', '#f1eadb', '#8a5cff'];

// 1. Click everything: hundreds of targets, 30 seconds.
export function clickAll({ onHit, onEnd }) {
  let alive = true;
  let hits = 0, combo = 0, last = 0, timeLeft = 30;
  const el = layer(tr('Klick alles', 'Click everything'), () => end());
  const info = el.querySelector('.og-info');
  const c = document.createElement('canvas');
  c.className = 'og-canvas';
  el.appendChild(c);
  const g = c.getContext('2d');
  const fit = () => { c.width = innerWidth * Math.min(1.5, devicePixelRatio); c.height = innerHeight * Math.min(1.5, devicePixelRatio); g.setTransform(c.width / innerWidth, 0, 0, c.height / innerHeight, 0, 0); };
  fit();
  const targets = [];
  const spawn = () => targets.push({ x: 30 + Math.random() * (innerWidth - 60), y: 80 + Math.random() * (innerHeight - 140), r: 10 + Math.random() * 18, t: 0, life: 2 + Math.random() * 2.5, c: rand(PAL), shape: (Math.random() * 3) | 0, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60 });
  for (let i = 0; i < 60; i++) spawn();
  c.addEventListener('pointerdown', (e) => {
    let hit = false;
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      if ((e.clientX - t.x) ** 2 + (e.clientY - t.y) ** 2 < (t.r + 8) ** 2) {
        targets.splice(i, 1);
        hit = true;
        const now = performance.now();
        combo = now - last < 500 ? combo + 1 : 1;
        last = now;
        hits++;
        sfx.pop(combo + t.shape * 3, (t.x / innerWidth) * 2 - 1);
        burst(t.x, t.y, { count: 10, speed: 260, life: 0.4, colors: [t.c, '#fff'], shape: ['dot', 'rect', 'tri'][t.shape] });
        if (combo % 10 === 0) { floatText(t.x, t.y - 20, `${combo}x`); shake(0.15); haptic('combo'); }
        onHit?.(2);
        if (hits >= 200) unlock('clickall_200');
        break;
      }
    }
    if (!hit) { combo = 0; sfx.blip(-10, 0.03, 'overload'); }
  });
  let lastT = performance.now();
  const loop = (now) => {
    if (!alive) return;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    timeLeft -= dt;
    info.textContent = `${hits} · ${Math.ceil(timeLeft)}s · ${combo}x`;
    const want = Math.min(400, 60 + (30 - timeLeft) * 12) * quality.level;
    while (targets.length < want) spawn();
    g.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      t.t += dt; t.x += t.vx * dt; t.y += t.vy * dt;
      if (t.t > t.life) { targets.splice(i, 1); continue; }
      const k = Math.min(1, t.t * 6) * (t.t > t.life - 0.3 ? (t.life - t.t) / 0.3 : 1);
      g.fillStyle = t.c;
      g.strokeStyle = '#13110e';
      g.lineWidth = 2;
      g.beginPath();
      const r = t.r * k;
      if (t.shape === 0) g.arc(t.x, t.y, r, 0, 6.3);
      else if (t.shape === 1) g.rect(t.x - r, t.y - r, r * 2, r * 2);
      else { g.moveTo(t.x, t.y - r); g.lineTo(t.x + r, t.y + r); g.lineTo(t.x - r, t.y + r); g.closePath(); }
      g.fill(); g.stroke();
    }
    if (timeLeft <= 0) { end(); return; }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  function end() {
    if (!alive) return;
    alive = false;
    el.remove();
    submitScore('clickall', hits);
    addXP(hits / 3);
    addKicks(Math.round(hits / 10));
    stat('overload_clicks', hits);
    onEnd?.(hits);
  }
  return { end };
}

// 2. Stimulus roulette: spins random effect combos into the overload engine.
export function roulette({ fx, onEnd }) {
  let alive = true;
  const el = layer(tr('Reiz-Roulette', 'Stimulus roulette'), () => end());
  el.classList.add('og-pass');
  const box = document.createElement('div');
  box.className = 'og-slots';
  box.innerHTML = '<div class="og-slot"></div><div class="og-slot"></div><div class="og-slot"></div>';
  el.appendChild(box);
  const slots = [...box.children];
  const names = (e) => tr(e.de, e.en);
  let round = 0;
  const pool = EFFECTS.filter((e) => e.id !== 'flash');
  function spin() {
    if (!alive) return;
    round++;
    let n = 0;
    const final = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);
    const iv = setInterval(() => {
      slots.forEach((s) => { s.textContent = names(rand(pool)); });
      sfx.blip(n % 12, 0.05, 'overload');
      n++;
      if (n > 14) {
        clearInterval(iv);
        slots.forEach((s, i) => { s.textContent = names(final[i]); s.classList.remove('lock'); void s.offsetWidth; s.classList.add('lock'); });
        sfx.coin();
        fx.force(new Set(['storm', ...final.map((e) => e.id)]));
        fx.setLevel(10);
        confetti(innerWidth / 2, innerHeight / 2, 50);
        addKicks(5);
        el.querySelector('.og-info').textContent = tr(`Runde ${round}`, `Round ${round}`);
        setTimeout(spin, 7000);
      }
    }, 70);
  }
  spin();
  function end() {
    if (!alive) return;
    alive = false;
    fx.force(null);
    el.remove();
    addXP(round * 8);
    onEnd?.();
  }
  return { end };
}

// 3. Endless zoom: Mandelbrot dive at low resolution, palette cycles slowly.
export function endlessZoom({ onEnd }) {
  let alive = true;
  const el = layer(tr('Endlos-Zoom', 'Endless zoom'), () => end());
  const c = document.createElement('canvas');
  c.className = 'og-canvas og-pixel';
  el.appendChild(c);
  const g = c.getContext('2d');
  const targetsZ = [[-0.743643887037151, 0.13182590420533], [-0.10109636384562, 0.95628651080914], [0.001643721971153, -0.822467633298876], [-1.25066, 0.02012]];
  let ti = 0;
  let [cx, cy] = targetsZ[0];
  let scale = 3;
  let hueOff = 0;
  let W = 0, H = 0, img;
  const fit = () => {
    const res = quality.level < 0.6 ? 110 : 160;
    W = res; H = Math.round(res * innerHeight / innerWidth);
    c.width = W; c.height = H;
    img = g.createImageData(W, H);
  };
  fit();
  let lastT = performance.now();
  let beat = 0;
  const loop = (now) => {
    if (!alive) return;
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
    scale *= Math.exp(-dt * 0.45);
    hueOff += dt * 0.15;
    if (scale < 1e-11) { scale = 3; ti = (ti + 1) % targetsZ.length; [cx, cy] = targetsZ[ti]; sfx.whoosh(true, 0.2); }
    const maxIt = Math.min(quality.level < 0.6 ? 180 : 320, 80 + Math.floor(-Math.log10(scale) * 30));
    const d = img.data;
    for (let py = 0; py < H; py++) {
      const y0 = cy + (py / H - 0.5) * scale * (H / W);
      for (let px = 0; px < W; px++) {
        const x0 = cx + (px / W - 0.5) * scale;
        let x = 0, y = 0, i = 0, x2 = 0, y2 = 0;
        while (x2 + y2 < 4 && i < maxIt) { y = 2 * x * y + y0; x = x2 - y2 + x0; x2 = x * x; y2 = y * y; i++; }
        const o = (py * W + px) * 4;
        if (i === maxIt) { d[o] = 14; d[o + 1] = 12; d[o + 2] = 10; }
        else {
          const tt = (i / 24 + hueOff) % 1;
          const k = Math.floor(tt * PAL.length);
          const col = PAL[k];
          const n = parseInt(col.slice(1), 16);
          const shadeK = 0.35 + 0.65 * ((tt * PAL.length) % 1);
          d[o] = ((n >> 16) & 255) * shadeK; d[o + 1] = ((n >> 8) & 255) * shadeK; d[o + 2] = (n & 255) * shadeK;
        }
        d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    beat += dt;
    if (beat > 0.48) { beat = 0; tone({ freq: 110 * Math.pow(2, Math.floor(Math.random() * 5) * 3 / 12), type: 'triangle', d: 0.4, vol: 0.1, bus: 'overload' }); }
    el.querySelector('.og-info').textContent = `${tr('Tiefe', 'Depth')} 10^${Math.round(-Math.log10(scale / 3))}`;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  function end() { if (!alive) return; alive = false; el.remove(); addXP(25); onEnd?.(); }
  return { end };
}

// 4. Spam pop: popups keep coming, every close button has its own animation and sound.
const CLOSERS = [
  { cls: 'spin', snd: () => sfx.whoosh(true, 0.12) },
  { cls: 'boom', snd: () => sfx.bigPop(4) },
  { cls: 'shrink', snd: () => sfx.minimize() },
  { cls: 'fall', snd: () => sfx.thud(0.3) },
  { cls: 'jelly', snd: () => sfx.pop(9) },
  { cls: 'flip', snd: () => sfx.clack(1, 5) },
  { cls: 'melt', snd: () => sfx.water() },
  { cls: 'zap', snd: () => sfx.slice(6) },
  { cls: 'glitter', snd: () => sfx.glitter(6) },
  { cls: 'coin', snd: () => sfx.coin() },
];
const ADS = [
  ['Herzlichen Glückwunsch! Du bist der 1.000.000. Besucher!', 'Congratulations! You are visitor number 1,000,000!'],
  ['Heiße Singles in deinem Browser!', 'Hot singles in your browser!'],
  ['Dein PC ist zu langsam. Klick hier für mehr Langsamkeit.', 'Your PC is too slow. Click here for more slowness.'],
  ['Gratis Dopamin! Nur heute!', 'Free dopamine! Today only!'],
  ['Möchtest du Benachrichtigungen erlauben? Und noch eine?', 'Allow notifications? And another one?'],
  ['Achtung: Dein Konfetti ist abgelaufen.', 'Warning: your confetti has expired.'],
  ['Zappel möchte dein Freund sein.', 'Zappel wants to be your friend.'],
  ['Update verfügbar: Version 0.0.0.1-beta-final-final2', 'Update available: version 0.0.0.1-beta-final-final2'],
  ['Cookies? Nein danke, nur Kekse.', 'Cookies? No thanks, just biscuits.'],
  ['Du hast gewonnen: nichts! Abholen?', 'You won: nothing! Claim?'],
];
export function spamPop({ onHit, onEnd }) {
  let alive = true;
  let closed = 0, combo = 0, last = 0, rate = 1.1, missed = 0;
  const el = layer(tr('Spam-Pop', 'Spam pop'), () => end());
  el.classList.add('og-spam');
  const info = el.querySelector('.og-info');
  const spawn = () => {
    if (!alive) return;
    const p = document.createElement('div');
    p.className = 'spam';
    const closer = rand(CLOSERS);
    const [de, en] = rand(ADS);
    p.innerHTML = `<div class="spam-bar"><span>${tr('Wichtig!!', 'Important!!')}</span><button class="spam-x" aria-label="${tr('Schließen', 'Close')}">×</button></div><p></p><button class="btn sm primary">${tr('Ja!', 'Yes!')}</button>`;
    p.querySelector('p').textContent = tr(de, en);
    const pw = Math.min(280, innerWidth - 20);
    p.style.width = `${pw}px`;
    p.style.left = `${10 + Math.random() * (innerWidth - pw - 20)}px`;
    p.style.top = `${60 + Math.random() * (innerHeight - 220)}px`;
    p.style.setProperty('--r', `${(Math.random() - 0.5) * 8}deg`);
    el.appendChild(p);
    sfx.blip(12 + (Math.random() * 12 | 0), 0.05, 'overload');
    const kill = (good) => {
      if (p.dataset.dead) return;
      p.dataset.dead = '1';
      const r = p.getBoundingClientRect();
      if (good) {
        const now = performance.now();
        combo = now - last < 1200 ? combo + 1 : 1;
        last = now;
        closed++;
        closer.snd();
        p.classList.add('bye-' + closer.cls);
        burst(r.left + r.width - 16, r.top + 14, { count: 12, speed: 240, shape: 'mix', life: 0.5 });
        if (combo >= 30) unlock('spam_30');
        if (combo % 5 === 0) { floatText(r.left + r.width / 2, r.top, `${combo}x`); tone({ freq: 440 * Math.pow(2, Math.min(36, combo) / 12), type: 'square', d: 0.08, vol: 0.05, bus: 'overload' }); }
        onHit?.(3);
        setTimeout(() => p.remove(), 600);
      } else {
        // clicking "yes" spawns two more
        combo = 0;
        sfx.error();
        p.remove();
        spawn(); spawn();
      }
      info.textContent = `${closed} · ${combo}x`;
    };
    p.querySelector('.spam-x').addEventListener('click', (e) => { e.stopPropagation(); kill(true); });
    p.querySelector('.btn').addEventListener('click', (e) => { e.stopPropagation(); kill(false); });
    if (el.querySelectorAll('.spam:not([data-dead])').length > 24) { missed++; }
  };
  const tick = () => {
    if (!alive) return;
    spawn();
    rate = Math.max(0.18, rate * 0.96);
    setTimeout(tick, rate * 1000);
  };
  tick();
  function end() {
    if (!alive) return;
    alive = false;
    el.remove();
    submitScore('spampop', closed);
    addXP(closed);
    addKicks(Math.round(closed / 5));
    onEnd?.(closed);
  }
  return { end };
}
