import { tr } from '../core/i18n.js';
import { sfx, tone, hiss } from '../audio/sfx.js';
import { burst } from '../fx/particles.js';
import { haptic, quality } from '../fx/juice.js';
import { addXP, stat } from '../core/game.js';
import { icon } from '../assets/icons.js';

// Split-screen "background video" brain food, all rendered live: soap cutting,
// a three-lane track runner, a hydraulic press, plinko, plus big word-by-word
// captions in the middle. Swipe a pane to skip to the next clip, double tap to like.

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
const PASTEL = [['#f7b2c4', '#f9d0db'], ['#b5e4ca', '#d7f2e3'], ['#f8d49a', '#fbe6c3'], ['#bfc8ff', '#dde2ff'], ['#d7ff3a', '#ecffa6'], ['#ffb38f', '#ffd6c2']];

// ---------- scenes ----------
function soapScene() {
  let block, slices, knife, timer;
  const reset = (w) => {
    const [a, b] = pick(PASTEL);
    block = { x: w * 0.18, len: w * 0.64, a, b, layers: 3 + ((Math.random() * 3) | 0) };
    slices = []; knife = { y: 0, phase: 'up' }; timer = 0.4;
  };
  return {
    name: tr('Seife schneiden', 'Soap cutting'),
    update(dt, w, h, audible) {
      if (!block) reset(w);
      timer -= dt;
      const top = h * 0.42, bh = h * 0.28;
      if (knife.phase === 'up' && timer <= 0) knife.phase = 'down';
      if (knife.phase === 'down') {
        knife.y += dt * 4.5;
        if (knife.y >= 1) {
          knife.y = 1; knife.phase = 'lift';
          const sw = Math.min(block.len, w * rnd(0.05, 0.09));
          block.len -= sw;
          const cubes = 2 + ((Math.random() * 3) | 0);
          for (let i = 0; i < cubes; i++) slices.push({ x: block.x + block.len + sw / 2, y: top + (i / cubes) * bh, w: sw, h: bh / cubes, vx: rnd(30, 110), vy: rnd(-40, 20), r: 0, vr: rnd(-3, 3), a: block.a, b: block.b, i });
          if (audible) {
            for (let k = 0; k < 7; k++) hiss({ d: 0.012, vol: 0.12, freq: rnd(2500, 6000), q: 6, when: k * 0.012 + Math.random() * 0.01, bus: 'sfx' });
            hiss({ d: 0.07, vol: 0.05, freq: 1200, q: 1, bus: 'sfx' });
          }
          stat('vid_soap');
        }
      }
      if (knife.phase === 'lift') { knife.y -= dt * 3; if (knife.y <= 0) { knife.y = 0; knife.phase = 'up'; timer = rnd(0.25, 0.55); } }
      if (block.len < w * 0.04) reset(w);
      for (const s of slices) {
        s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt;
        const floor = h * 0.88 - s.h / 2;
        if (s.y > floor) { s.y = floor; s.vy *= -0.25; s.vx *= 0.6; s.vr *= 0.5; }
      }
      if (slices.length > 60) slices.splice(0, slices.length - 60);
    },
    draw(c, w, h) {
      c.fillStyle = '#e9e1d4'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#d8cfc0'; c.fillRect(0, h * 0.88, w, h * 0.12);
      if (!block) return;
      const top = h * 0.42, bh = h * 0.28;
      for (let l = 0; l < block.layers; l++) {
        c.fillStyle = l % 2 ? block.b : block.a;
        c.fillRect(block.x, top + (l / block.layers) * bh, block.len, bh / block.layers + 1);
      }
      c.fillStyle = 'rgba(255,255,255,.35)';
      for (let i = 0; i < 18; i++) c.fillRect(block.x + ((i * 53) % Math.max(1, block.len)), top + ((i * 37) % bh), 2, 2);
      for (const s of slices) {
        c.save(); c.translate(s.x, s.y); c.rotate(s.r);
        c.fillStyle = s.i % 2 ? s.b : s.a; c.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
        c.strokeStyle = 'rgba(0,0,0,.08)'; c.strokeRect(-s.w / 2, -s.h / 2, s.w, s.h);
        c.restore();
      }
      const kx = block.x + block.len + 2;
      const ky = top - h * 0.3 + knife.y * (h * 0.3 + bh);
      c.fillStyle = '#9aa3ad'; c.fillRect(kx - 2, ky - h * 0.32, 5, h * 0.32);
      c.fillStyle = '#3a2f28'; c.fillRect(kx - 9, ky - h * 0.42, 19, h * 0.11);
      c.fillStyle = '#ffffff88'; c.fillRect(kx + 2, ky - h * 0.32, 1, h * 0.32);
    },
  };
}

function runnerScene() {
  const st = { lane: 1, px: 1, jump: 0, vj: 0, speed: 1, obs: [], coins: [], t: 0, score: 0, manualUntil: 0, crash: 0 };
  const LANES = [-1, 0, 1];
  const spawn = () => {
    const lane = (Math.random() * 3) | 0;
    const kind = Math.random() < 0.55 ? 'train' : Math.random() < 0.5 ? 'barrier' : 'low';
    st.obs.push({ lane, z: 1, kind, len: kind === 'train' ? rnd(0.25, 0.5) : 0.03 });
    if (Math.random() < 0.7) { const cl = (lane + 1 + ((Math.random() * 2) | 0)) % 3; for (let i = 0; i < 5; i++) st.coins.push({ lane: cl, z: 1 + i * 0.06 }); }
  };
  return {
    name: tr('Gleis-Runner', 'Track runner'),
    input(dir) {
      st.manualUntil = performance.now() + 5000;
      if (dir === 'left') st.lane = Math.max(0, st.lane - 1);
      if (dir === 'right') st.lane = Math.min(2, st.lane + 1);
      if (dir === 'up' && st.jump === 0) st.vj = 2.6;
    },
    update(dt, w, h, audible) {
      st.t += dt;
      st.speed = Math.min(2.4, 1 + st.t / 60);
      const v = dt * 0.55 * st.speed;
      if (Math.random() < dt * 1.3 * st.speed && !st.obs.some((o) => o.z > 0.8)) spawn();
      for (const o of st.obs) o.z -= v;
      for (const c of st.coins) c.z -= v;
      st.obs = st.obs.filter((o) => o.z + o.len > -0.05);
      // autopilot: dodge what is coming in this lane
      if (performance.now() > st.manualUntil) {
        const danger = (ln) => st.obs.some((o) => o.lane === ln && o.z < 0.35 && o.z + o.len > 0.02 && o.kind !== 'low');
        if (danger(st.lane)) { const opts = [st.lane - 1, st.lane + 1].filter((l) => l >= 0 && l < 3 && !danger(l)); if (opts.length) st.lane = pick(opts); }
        if (st.obs.some((o) => o.lane === st.lane && o.kind === 'low' && o.z < 0.12 && o.z > 0.04) && st.jump === 0) st.vj = 2.6;
        if (!danger(st.lane)) { const c = st.coins.find((k) => k.z < 0.4 && k.z > 0.1); if (c && !danger(c.lane) && Math.random() < 0.05) st.lane = c.lane; }
      }
      st.px += (st.lane - st.px) * Math.min(1, dt * 12);
      st.vj -= 9 * dt; st.jump = Math.max(0, st.jump + st.vj * dt); if (st.jump === 0) st.vj = Math.max(0, st.vj);
      for (let i = st.coins.length - 1; i >= 0; i--) {
        const c = st.coins[i];
        if (c.z < 0.04 && c.z > -0.02 && Math.round(st.px) === c.lane) { st.coins.splice(i, 1); st.score++; if (audible) tone({ freq: 1320 + (st.score % 5) * 110, type: 'square', d: 0.05, vol: 0.04, filter: 5000 }); }
        else if (c.z < -0.05) st.coins.splice(i, 1);
      }
      for (const o of st.obs) {
        if (o.lane === Math.round(st.px) && o.z < 0.03 && o.z + o.len > 0 && !(o.kind === 'low' && st.jump > 0.25) && !o.hit) {
          o.hit = true; st.crash = 0.4; st.t = Math.max(0, st.t - 10);
          if (audible) sfx.thud(0.3);
        }
      }
      st.crash = Math.max(0, st.crash - dt);
    },
    draw(c, w, h) {
      const hor = h * 0.3, vx = w / 2;
      const g = c.createLinearGradient(0, 0, 0, hor);
      g.addColorStop(0, '#6cc3ff'); g.addColorStop(1, '#c8ecff');
      c.fillStyle = g; c.fillRect(0, 0, w, hor);
      c.fillStyle = '#6b6156'; c.fillRect(0, hor, w, h - hor);
      // buildings
      c.fillStyle = '#8f8576';
      for (let i = 0; i < 8; i++) { const bx = ((i * 97 + st.t * 6) % (w + 60)) - 30; c.fillRect(bx, hor - 24 - (i * 13) % 40, 26, 30 + (i * 13) % 40); }
      const proj = (lane, z) => { const s = 1 / (0.25 + z * 3.2); return { x: vx + lane * w * 0.26 * s, y: hor + (h - hor) * s * 0.25, s }; };
      // rails and ties
      c.strokeStyle = '#3d362f'; c.lineWidth = 2;
      for (const L of [-1.5, -0.5, 0.5, 1.5]) { const a = proj(L, 1), b = proj(L, -0.06); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
      c.strokeStyle = '#4a4239';
      for (let k = 0; k < 24; k++) {
        const z = ((k / 24) - (st.t * 0.55 * st.speed) % (1 / 24)) ;
        if (z < -0.05) continue;
        const a = proj(-1.6, z), b = proj(1.6, z);
        c.lineWidth = Math.max(1, 3 * a.s * 0.3); c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
      const items = [...st.obs.map((o) => ({ ...o, t: 'o' })), ...st.coins.map((k) => ({ ...k, t: 'c' }))].sort((a, b) => b.z - a.z);
      for (const it of items) {
        if (it.z > 1.05) continue;
        const L = LANES[it.lane];
        if (it.t === 'c') {
          const p = proj(L, Math.max(-0.04, it.z));
          c.fillStyle = '#ffd34d'; c.beginPath(); c.ellipse(p.x, p.y - 18 * p.s * 0.35, 7 * p.s * 0.35 * Math.abs(Math.sin(st.t * 5)) + 1, 7 * p.s * 0.35, 0, 0, 6.3); c.fill();
        } else if (it.kind === 'train') {
          const f = proj(L, Math.max(-0.04, it.z)), b = proj(L, Math.max(-0.04, it.z + it.len));
          const fw = w * 0.11 * f.s * 0.3, bw = w * 0.11 * b.s * 0.3, fh = 70 * f.s * 0.3, bhh = 70 * b.s * 0.3;
          c.fillStyle = '#a23a2a'; c.beginPath(); c.moveTo(b.x - bw, b.y - bhh); c.lineTo(b.x + bw, b.y - bhh); c.lineTo(f.x + fw, f.y - fh); c.lineTo(f.x - fw, f.y - fh); c.fill();
          c.fillStyle = '#d04a32'; c.fillRect(f.x - fw, f.y - fh, fw * 2, fh);
          c.fillStyle = '#ffe9a8'; c.fillRect(f.x - fw * 0.7, f.y - fh * 0.85, fw * 1.4, fh * 0.3);
        } else {
          const p = proj(L, Math.max(-0.04, it.z));
          const bw = w * 0.1 * p.s * 0.3, bh = (it.kind === 'low' ? 18 : 46) * p.s * 0.3;
          c.fillStyle = '#f1eadb'; c.fillRect(p.x - bw, p.y - bh, bw * 2, bh);
          c.fillStyle = '#ff5a1f'; for (let s = 0; s < 4; s++) c.fillRect(p.x - bw + s * bw / 2, p.y - bh, bw / 4, bh);
        }
      }
      // player: a little acid-green blob in sneakers
      const p = proj(st.px - 1, 0.0);
      const y = p.y - st.jump * 60 - 4;
      const bob = Math.sin(st.t * 18) * 3;
      c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(p.x, p.y, 16, 5, 0, 0, 6.3); c.fill();
      c.fillStyle = st.crash > 0 && Math.floor(st.crash * 20) % 2 ? '#ffffff' : '#d7ff3a';
      c.beginPath(); c.ellipse(p.x, y - 26 + bob, 15, 18, 0, 0, 6.3); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, y - 30 + bob, 6, 0, 6.3); c.fill();
      c.fillStyle = '#13110e'; c.beginPath(); c.arc(p.x, y - 31 + bob, 3, 0, 6.3); c.fill();
      c.fillStyle = '#ff5a1f'; c.fillRect(p.x - 12, y - 8 + Math.sin(st.t * 18) * 3, 9, 5); c.fillRect(p.x + 3, y - 8 - Math.sin(st.t * 18) * 3, 9, 5);
      c.fillStyle = '#13110e'; c.font = '700 14px "JB Mono", monospace'; c.textAlign = 'right';
      c.fillText(`${st.score}`, w - 12, 22);
    },
  };
}

function pressScene() {
  const OBJ = ['ball', 'cube', 'jelly', 'can', 'cake'];
  let obj, plate, t, parts;
  const reset = () => { obj = { kind: pick(OBJ), sq: 0, color: pick(['#ff5a1f', '#d7ff3a', '#5ad1ff', '#ff2e88', '#f8d49a']), popped: false }; plate = 0; t = 0; parts = []; };
  reset();
  return {
    name: tr('Hydraulikpresse', 'Hydraulic press'),
    update(dt, w, h, audible) {
      t += dt;
      const floor = h * 0.8, size = Math.min(w, h) * 0.22;
      const contact = floor - size;
      const speed = h * 0.09;
      plate += speed * dt;
      const py = h * 0.08 + plate;
      if (py > contact) {
        obj.sq = Math.min(0.92, (py - contact) / size);
        if (audible && Math.random() < 0.25) hiss({ d: 0.03, vol: 0.06, freq: rnd(200, 600), q: 2 });
        if (obj.sq > 0.55 && !obj.popped && obj.kind !== 'cube') {
          obj.popped = true;
          for (let i = 0; i < 40; i++) parts.push({ x: w / 2, y: floor - 6, vx: rnd(-420, 420), vy: rnd(-260, -40), life: 1.2 });
          if (audible) { sfx.bigPop(2); hiss({ d: 0.3, vol: 0.2, freq: 800, sweep: 0.3 }); }
          stat('vid_press');
        }
      }
      for (const p of parts) { p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.y > floor) { p.y = floor; p.vy *= -0.3; p.vx *= 0.7; } }
      if (obj.sq >= 0.9) { if (!obj.done) { obj.done = t; if (audible) sfx.thud(0.4); } else if (t - obj.done > 0.9) reset(); }
    },
    draw(c, w, h) {
      c.fillStyle = '#1e2226'; c.fillRect(0, 0, w, h);
      const floor = h * 0.8, size = Math.min(w, h) * 0.22;
      c.fillStyle = '#3a4048'; c.fillRect(0, floor, w, h - floor);
      c.fillStyle = '#2b3036'; c.fillRect(w * 0.12, 0, w * 0.05, floor); c.fillRect(w * 0.83, 0, w * 0.05, floor);
      const py = Math.min(h * 0.08 + plate, floor - size * 0.08);
      c.fillStyle = '#8a929c'; c.fillRect(w / 2 - 12, 0, 24, py - 20);
      c.fillStyle = '#c3cad2'; c.fillRect(w * 0.2, py - 22, w * 0.6, 22);
      const sy = 1 - obj.sq, sx = 1 + obj.sq * (obj.kind === 'cube' ? 0.3 : 1.2);
      c.save();
      c.translate(w / 2, floor);
      c.scale(sx, sy);
      c.fillStyle = obj.color;
      if (!obj.popped) {
        if (obj.kind === 'ball' || obj.kind === 'jelly') { c.beginPath(); c.arc(0, -size / 2, size / 2, 0, 6.3); c.fill(); c.fillStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.arc(-size * 0.15, -size * 0.65, size * 0.12, 0, 6.3); c.fill(); }
        else if (obj.kind === 'can') { c.fillRect(-size * 0.3, -size, size * 0.6, size); c.fillStyle = '#fff'; c.fillRect(-size * 0.3, -size * 0.6, size * 0.6, size * 0.2); }
        else if (obj.kind === 'cake') { c.fillRect(-size * 0.5, -size * 0.7, size, size * 0.7); c.fillStyle = '#fff3e0'; c.fillRect(-size * 0.5, -size * 0.8, size, size * 0.15); }
        else { c.fillRect(-size / 2, -size, size, size); }
      } else { c.beginPath(); c.ellipse(0, -3, size * 0.7, 6, 0, 0, 6.3); c.fill(); }
      c.restore();
      for (const p of parts) { if (p.life <= 0) continue; c.fillStyle = obj.color; c.globalAlpha = Math.min(1, p.life); c.beginPath(); c.arc(p.x, p.y, 4, 0, 6.3); c.fill(); }
      c.globalAlpha = 1;
    },
  };
}

function plinkoScene() {
  const balls = [];
  const pegs = [];
  let W = 0, H = 0, t = 0;
  const slotsN = 9;
  const lit = new Array(slotsN).fill(0);
  const build = (w, h) => {
    pegs.length = 0; W = w; H = h;
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const n = r + 3;
      for (let i = 0; i < n; i++) pegs.push({ x: w / 2 + (i - (n - 1) / 2) * (w / 12), y: h * 0.15 + r * (h * 0.065) });
    }
  };
  return {
    name: 'Plinko',
    update(dt, w, h, audible) {
      if (w !== W || h !== H) build(w, h);
      t += dt;
      if (balls.length < 14 && Math.random() < dt * 3) balls.push({ x: w / 2 + rnd(-6, 6), y: h * 0.06, vx: 0, vy: 0, c: pick(['#d7ff3a', '#ff5a1f', '#ff2e88', '#5ad1ff']) });
      const r = 5, pr = 3;
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i];
        b.vy += 700 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
        for (const p of pegs) {
          const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy);
          if (d < r + pr) {
            const nx = dx / d, ny = dy / d;
            b.x = p.x + nx * (r + pr); b.y = p.y + ny * (r + pr);
            const dot = b.vx * nx + b.vy * ny;
            b.vx -= 1.5 * dot * nx; b.vy -= 1.5 * dot * ny;
            b.vx += rnd(-15, 15);
            if (audible && Math.random() < 0.35) tone({ freq: 1800 + p.y, type: 'sine', d: 0.03, vol: 0.025 });
          }
        }
        if (b.x < 10 || b.x > w - 10) b.vx *= -0.6;
        if (b.y > h * 0.86) {
          const slot = Math.max(0, Math.min(slotsN - 1, Math.floor((b.x / w) * slotsN)));
          lit[slot] = 1;
          if (audible) tone({ freq: 220 * Math.pow(2, [0, 2, 4, 7, 9, 7, 4, 2, 0][slot] / 12) * 2, type: 'triangle', d: 0.2, vol: 0.06 });
          balls.splice(i, 1);
          stat('vid_plinko');
        }
      }
      for (let i = 0; i < slotsN; i++) lit[i] = Math.max(0, lit[i] - dt * 2);
    },
    draw(c, w, h) {
      c.fillStyle = '#171a2b'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#5a628f';
      for (const p of pegs) { c.beginPath(); c.arc(p.x, p.y, 3, 0, 6.3); c.fill(); }
      const sw = w / slotsN;
      for (let i = 0; i < slotsN; i++) {
        c.fillStyle = `rgba(215,255,58,${0.15 + lit[i] * 0.85})`;
        c.fillRect(i * sw + 2, h * 0.86, sw - 4, h * 0.14);
      }
      for (const b of balls) { c.fillStyle = b.c; c.beginPath(); c.arc(b.x, b.y, 5, 0, 6.3); c.fill(); }
    },
  };
}

const SCENES = [soapScene, runnerScene, pressScene, plinkoScene];

const STORIES_DE = [
  'Mein Mitbewohner hat heimlich meinen Joghurt gegessen und dann einen neuen gekauft. Aber in der falschen Sorte. Seitdem reden wir nur noch über Zettel am Kühlschrank.',
  'Ich hab mich beim Bewerbungsgespräch vorgestellt und der Chef war mein Ex. Er hat mich trotzdem eingestellt. Jetzt bin ich seine Chefin.',
  'Fun Fact: Ein Tag auf der Venus dauert länger als ein Jahr auf der Venus. Ich hab das eben gelesen und muss mich jetzt hinlegen.',
  'Meine Oma hat aus Versehen ihr Handy auf TikTok live gestellt und eine Stunde lang Kartoffeln geschält. 40.000 Leute haben zugeguckt.',
  'Wusstest du, dass Kraken drei Herzen haben? Und trotzdem ruft mich keiner zurück.',
  'Ich wollte nur kurz eine Folge gucken. Das war vor sechs Stunden. Ich weiß nicht mehr, welcher Tag ist.',
];
const STORIES_EN = [
  'My roommate secretly ate my yogurt and then bought a new one. But the wrong flavour. Since then we only talk through notes on the fridge.',
  'I walked into a job interview and the boss was my ex. He hired me anyway. Now I am his boss.',
  'Fun fact: a day on Venus is longer than a year on Venus. I just read that and need to lie down.',
  'My grandma accidentally went live on TikTok and peeled potatoes for an hour. 40,000 people watched.',
  'Did you know octopuses have three hearts? And still nobody calls me back.',
  'I only wanted to watch one episode. That was six hours ago. I no longer know what day it is.',
];

export default {
  size: [440, 700],
  minW: 300,
  minH: 420,
  mount(ctx) {
    ctx.el.innerHTML = `<div class="vstim">
      <div class="vs-panes" data-k="panes"></div>
      <div class="vs-caption" aria-live="off"><span data-k="cap"></span></div>
      <div class="vs-side">
        <button class="vs-btn" data-k="like" aria-label="${tr('Gefällt mir', 'Like')}">${icon('star')}<small data-k="likes">0</small></button>
        <button class="vs-btn" data-k="more" aria-label="${tr('Mehr Videos gleichzeitig', 'More videos at once')}">${icon('apps')}<small data-k="n">2</small></button>
        <button class="vs-btn" data-k="next" aria-label="${tr('Nächster Clip', 'Next clip')}">${icon('shuffle')}</button>
      </div>
      <div class="vs-progress"><i data-k="prog"></i></div>
    </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const host = $('panes');
    let panes = [];
    let count = 2;
    let likes = 0;
    let clipT = 0;

    function makePane(sceneFn) {
      const el = document.createElement('div');
      el.className = 'vs-pane';
      const cv = document.createElement('canvas');
      const label = document.createElement('span');
      label.className = 'vs-label';
      el.append(cv, label);
      host.appendChild(el);
      const pane = { el, cv, c: cv.getContext('2d'), scene: sceneFn(), fn: sceneFn, w: 1, h: 1 };
      label.textContent = pane.scene.name;
      const fit = () => {
        const r = cv.getBoundingClientRect();
        const dpr = Math.min(1.5, devicePixelRatio || 1) * (quality.level < 0.6 ? 0.6 : 1);
        pane.w = Math.max(1, r.width); pane.h = Math.max(1, r.height);
        cv.width = Math.round(pane.w * dpr); cv.height = Math.round(pane.h * dpr);
        pane.c.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      pane.ro = new ResizeObserver(fit);
      pane.ro.observe(cv);
      // swipe: left/right/up controls the runner, a long vertical swipe skips the clip
      let s = null, lastTap = 0;
      el.addEventListener('pointerdown', (e) => { s = { x: e.clientX, y: e.clientY, t: performance.now() }; el.setPointerCapture(e.pointerId); });
      el.addEventListener('pointerup', (e) => {
        if (!s) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        const now = performance.now();
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
          if (now - lastTap < 300) like(e.clientX, e.clientY);
          lastTap = now;
        } else if (pane.scene.input && Math.abs(dx) > Math.abs(dy)) pane.scene.input(dx < 0 ? 'left' : 'right');
        else if (pane.scene.input && dy < -30 && Math.abs(dy) < 120) pane.scene.input('up');
        else if (Math.abs(dy) > 60) swap(pane, dy < 0 ? -1 : 1);
        s = null;
      });
      return pane;
    }

    function layout() {
      panes.forEach((p) => { p.ro.disconnect(); p.el.remove(); });
      const order = [...SCENES].sort(() => Math.random() - 0.5);
      panes = Array.from({ length: count }, (_, i) => makePane(order[i % order.length]));
      host.dataset.n = String(count);
      $('n').textContent = count;
    }

    function swap(pane, dir) {
      const others = SCENES.filter((f) => f !== pane.fn);
      pane.fn = pick(others);
      pane.scene = pane.fn();
      pane.el.querySelector('.vs-label').textContent = pane.scene.name;
      pane.el.classList.remove('swipe-up', 'swipe-down'); void pane.el.offsetWidth;
      pane.el.classList.add(dir < 0 ? 'swipe-up' : 'swipe-down');
      sfx.whoosh(dir < 0, 0.12);
      haptic('tap');
      stat('vid_swipes');
    }

    function like(x, y) {
      likes++;
      $('likes').textContent = likes > 999 ? `${(likes / 1000).toFixed(1)}k` : likes;
      burst(x, y, { count: 16, speed: 260, shape: 'mix', life: 0.6, colors: ['#ff2e88', '#ff5a1f', '#f1eadb'] });
      sfx.pop(likes % 12);
      haptic('pop');
      if (likes % 25 === 0) addXP(10, { x, y });
    }

    $('like').addEventListener('click', (e) => like(e.clientX, e.clientY));
    $('more').addEventListener('click', () => { count = count >= 4 ? 1 : count + 1; layout(); sfx.click(); });
    $('next').addEventListener('click', () => { panes.forEach((p, i) => setTimeout(() => swap(p, -1), i * 90)); nextStory(); });

    // captions: word by word, the current word gets the accent colour
    let words = [], wi = 0, wt = 0, storyI = Math.floor(Math.random() * STORIES_DE.length);
    function nextStory() {
      storyI = (storyI + 1) % STORIES_DE.length;
      words = tr(STORIES_DE, STORIES_EN)[storyI].split(' ');
      wi = 0; wt = 0; clipT = 0;
    }
    nextStory();

    layout();
    ctx.loop((dt) => {
      clipT += dt;
      wt += dt;
      const wordDur = 0.32;
      if (wt > wordDur) {
        wt = 0;
        wi++;
        if (wi >= words.length + 4) nextStory();
        const chunk = words.slice(Math.max(0, wi - 2), wi + 1);
        const cap = $('cap');
        cap.innerHTML = chunk.map((wd, k) => `<b class="${k === chunk.length - 1 ? 'now' : ''}"></b>`).join(' ');
        cap.querySelectorAll('b').forEach((b, k) => { b.textContent = chunk[k]; });
        cap.parentElement.classList.remove('pop'); void cap.parentElement.offsetWidth; cap.parentElement.classList.add('pop');
        if (wi < words.length) sfx.blip(5 + (wi % 5), 0.012, 'ui');
      }
      $('prog').style.width = `${Math.min(100, (wi / (words.length + 4)) * 100)}%`;
      // only the first pane makes most of the noise, the rest stay quiet-ish
      panes.forEach((p, i) => {
        p.scene.update(dt, p.w, p.h, i === 0 || Math.random() < 0.25);
        p.scene.draw(p.c, p.w, p.h);
      });
    });
    ctx.onClose(() => panes.forEach((p) => p.ro.disconnect()));
  },
};
