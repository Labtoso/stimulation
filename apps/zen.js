import { makeCanvas } from '../core/apps.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { getCtx, getBus, audioReady } from '../audio/engine.js';
import { stat, unlock, addXP } from '../core/game.js';

// The calm counterweight: a low-res wave equation for the water surface,
// a few koi that drift towards your finger and scatter on splashes,
// optional rain and a soft drone.

export default {
  size: [660, 500],
  mount(ctx) {
    const v = makeCanvas(ctx, { alpha: false });
    const ui = document.createElement('div');
    ui.className = 'app-toolbar';
    ui.innerHTML = `<button class="btn sm" data-k="rain" aria-pressed="false">${tr('Regen', 'Rain')}</button><button class="btn sm" data-k="drone" aria-pressed="true">${tr('Summen', 'Hum')}</button><button class="btn sm" data-k="food">${tr('Füttern', 'Feed')}</button><span class="spacer"></span><span class="chip-stat" data-k="calm"></span>`;
    ctx.el.appendChild(ui);
    const $ = (k) => ui.querySelector(`[data-k="${k}"]`);

    const S = 4; // pixels per cell
    let W = 0, H = 0, a, b, img, off, octx;
    v.onfit = () => {
      W = Math.max(20, Math.floor(v.w / S)); H = Math.max(20, Math.floor(v.h / S));
      a = new Float32Array(W * H); b = new Float32Array(W * H);
      off = document.createElement('canvas'); off.width = W; off.height = H;
      octx = off.getContext('2d'); img = octx.createImageData(W, H);
      for (const f of fish) { f.x = Math.min(f.x, v.w - 10); f.y = Math.min(f.y, v.h - 10); }
    };

    const fish = Array.from({ length: 7 }, (_, i) => ({
      x: 100 + Math.random() * 400, y: 100 + Math.random() * 250, a: Math.random() * 6.28, sp: 30 + Math.random() * 20,
      len: 26 + Math.random() * 16, phase: Math.random() * 6, color: i % 3 === 0 ? '#ff7a2f' : i % 3 === 1 ? '#f1eadb' : '#e8452c', spots: i % 2 === 0,
    }));
    const pads = Array.from({ length: 4 }, () => ({ x: Math.random(), y: Math.random(), r: 22 + Math.random() * 20, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.05 }));
    const food = [];
    let target = null, rain = false, droneOn = true, drone = null;
    let calmTime = 0, taps = [];

    function drop(x, y, strength = 1) {
      const cx = Math.floor(x / S), cy = Math.floor(y / S);
      const r = 2;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const px = cx + dx, py = cy + dy;
        if (px > 0 && py > 0 && px < W - 1 && py < H - 1) a[py * W + px] += 160 * strength * (1 - Math.hypot(dx, dy) / (r + 1));
      }
    }

    function startDrone() {
      if (!audioReady() || drone) return;
      const ac = getCtx();
      const g = ac.createGain(); g.gain.value = 0;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
      const oscs = [65.41, 98, 130.81, 196].map((fr, i) => { const o = ac.createOscillator(); o.type = i % 2 ? 'sine' : 'triangle'; o.frequency.value = fr; o.detune.value = (Math.random() - 0.5) * 8; o.connect(f); o.start(); return o; });
      const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 180; lfo.connect(lg).connect(f.frequency); lfo.start();
      f.connect(g).connect(getBus('ambient'));
      g.gain.setTargetAtTime(0.05, ac.currentTime, 2);
      drone = { g, oscs: [...oscs, lfo] };
    }
    function stopDrone() {
      if (!drone) return;
      const ac = getCtx();
      drone.g.gain.setTargetAtTime(0, ac.currentTime, 0.4);
      const d = drone; drone = null;
      setTimeout(() => d.oscs.forEach((o) => o.stop()), 2000);
    }
    startDrone();
    ctx.onClose(stopDrone);
    ctx.on('panic', () => {});

    $('rain').addEventListener('click', () => { rain = !rain; $('rain').setAttribute('aria-pressed', String(rain)); sfx.click(0.5); });
    $('drone').addEventListener('click', () => { droneOn = !droneOn; $('drone').setAttribute('aria-pressed', String(droneOn)); droneOn ? startDrone() : stopDrone(); });
    $('food').addEventListener('click', () => {
      for (let i = 0; i < 8; i++) food.push({ x: v.w * (0.3 + Math.random() * 0.4), y: v.h * (0.3 + Math.random() * 0.4), life: 12 });
      sfx.glitter(4);
    });

    v.canvas.addEventListener('pointerdown', (e) => {
      v.canvas.setPointerCapture(e.pointerId);
      const p = v.toLocal(e);
      drop(p.x, p.y, 1);
      sfx.water();
      stat('zen_drops');
      target = p;
      const now = performance.now();
      taps = taps.filter((t) => now - t < 1000); taps.push(now);
      if (taps.length > 5) calmTime = 0;
      for (const f of fish) { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < 90) { f.a = Math.atan2(f.y - p.y, f.x - p.x); f.sp = 160; } }
    });
    v.canvas.addEventListener('pointermove', (e) => {
      const p = v.toLocal(e);
      target = p;
      if (e.buttons) { drop(p.x, p.y, 0.25); if (Math.random() < 0.15) sfx.water(); }
    });
    v.canvas.addEventListener('pointerleave', () => { target = null; });

    let zenDone = false;
    ctx.loop((dt, t) => {
      if (!a) return;
      calmTime += dt;
      $('calm').textContent = tr(`Ruhe ${Math.floor(calmTime)}s`, `Calm ${Math.floor(calmTime)}s`);
      if (calmTime > 60 && !zenDone) { zenDone = true; unlock('zen_60'); addXP(20); }
      if (rain && Math.random() < 0.35) { drop(Math.random() * v.w, Math.random() * v.h, 0.35); if (Math.random() < 0.2) sfx.water(); }

      // wave equation, two buffers
      const damp = 0.985;
      for (let y = 1; y < H - 1; y++) {
        for (let x = 1; x < W - 1; x++) {
          const i = y * W + x;
          b[i] = ((a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) / 2 - b[i]) * damp;
        }
      }
      const tmp = a; a = b; b = tmp;

      // shade: slope -> light
      const d = img.data;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = y * W + x;
          const sx = x < W - 1 ? a[i + 1] - a[i] : 0;
          const sy = y < H - 1 ? a[i + W] - a[i] : 0;
          const l = Math.max(-40, Math.min(60, (sx + sy) * 0.8));
          const depth = 0.5 + 0.5 * Math.sin(x * 0.03 + t / 4000) * Math.cos(y * 0.04);
          const o = i * 4;
          d[o] = 18 + depth * 6 + l * 0.5;
          d[o + 1] = 40 + depth * 16 + l * 0.9;
          d[o + 2] = 44 + depth * 18 + l;
          d[o + 3] = 255;
        }
      }
      octx.putImageData(img, 0, 0);
      const c = v.ctx;
      c.imageSmoothingEnabled = true;

      // fish below the surface highlight
      c.fillStyle = '#0f1e20';
      c.fillRect(0, 0, v.w, v.h);
      for (const f of fish) {
        let goal = null;
        if (food.length) { let best = 1e9; for (const fd of food) { const dd = Math.hypot(fd.x - f.x, fd.y - f.y); if (dd < best) { best = dd; goal = fd; } } }
        else if (target) goal = target;
        if (goal) {
          const ga = Math.atan2(goal.y - f.y, goal.x - f.x);
          let da = ga - f.a; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
          f.a += da * dt * 1.2;
          if (goal.life !== undefined && Math.hypot(goal.x - f.x, goal.y - f.y) < 12) { goal.life = 0; sfx.pop(2); drop(goal.x, goal.y, 0.2); }
        } else f.a += Math.sin(t / 1500 + f.phase) * dt * 0.6;
        f.sp += (34 - f.sp) * dt * 0.8;
        f.x += Math.cos(f.a) * f.sp * dt; f.y += Math.sin(f.a) * f.sp * dt;
        if (f.x < 20 || f.x > v.w - 20) { f.a = Math.PI - f.a; f.x = Math.max(20, Math.min(v.w - 20, f.x)); }
        if (f.y < 20 || f.y > v.h - 20) { f.a = -f.a; f.y = Math.max(20, Math.min(v.h - 20, f.y)); }
        f.phase += dt * (f.sp / 10);
        drawFish(c, f);
      }
      for (let i = food.length - 1; i >= 0; i--) { food[i].life -= dt; if (food[i].life <= 0) food.splice(i, 1); }
      c.globalAlpha = 0.72;
      c.drawImage(off, 0, 0, W * S, H * S);
      c.globalAlpha = 1;
      c.fillStyle = '#e8c06a';
      for (const fd of food) { c.beginPath(); c.arc(fd.x, fd.y, 2.5, 0, 6.3); c.fill(); }
      for (const p of pads) {
        p.rot += p.vr * dt;
        const px = p.x * v.w, py = p.y * v.h;
        const wob = a[Math.min(H - 1, Math.floor(py / S)) * W + Math.min(W - 1, Math.floor(px / S))] * 0.02;
        c.save(); c.translate(px, py + wob); c.rotate(p.rot);
        c.fillStyle = '#3f7a3a';
        c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, p.r, 0.25, Math.PI * 2 - 0.05); c.closePath(); c.fill();
        c.strokeStyle = '#5a9a4f'; c.lineWidth = 1.2;
        c.beginPath(); for (let k = 0; k < 5; k++) { const an = 0.6 + k * 1.15; c.moveTo(0, 0); c.lineTo(Math.cos(an) * p.r * 0.85, Math.sin(an) * p.r * 0.85); } c.stroke();
        c.restore();
      }
    });

    function drawFish(c, f) {
      c.save();
      c.translate(f.x, f.y);
      c.rotate(f.a);
      const L = f.len;
      const wig = Math.sin(f.phase) * 0.35;
      c.fillStyle = f.color;
      c.beginPath();
      c.moveTo(L * 0.5, 0);
      c.quadraticCurveTo(L * 0.2, -L * 0.22, -L * 0.3, -L * 0.08);
      c.quadraticCurveTo(-L * 0.45, Math.sin(f.phase) * 3, -L * 0.3, L * 0.08);
      c.quadraticCurveTo(L * 0.2, L * 0.22, L * 0.5, 0);
      c.fill();
      c.save(); c.translate(-L * 0.38, 0); c.rotate(wig);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-L * 0.3, -L * 0.18); c.lineTo(-L * 0.24, 0); c.lineTo(-L * 0.3, L * 0.18); c.closePath(); c.fill();
      c.restore();
      if (f.spots) { c.fillStyle = '#13110e'; c.beginPath(); c.arc(L * 0.05, -L * 0.04, L * 0.06, 0, 6.3); c.arc(-L * 0.12, L * 0.05, L * 0.05, 0, 6.3); c.fill(); }
      c.restore();
    }
  },
};
