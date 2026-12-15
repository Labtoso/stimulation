import { makeCanvas } from '../core/apps.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { getCtx, getBus, audioReady } from '../audio/engine.js';
import { stat, unlock } from '../core/game.js';
import { juice } from '../fx/juice.js';

// Kaleidoscope painting. Every stroke is copied around the centre N times
// (optionally mirrored). The paint layer fades slowly so strokes leave trails.
// While drawing, a soft tone follows the stroke speed.

const BRUSHES = ['neon', 'ribbon', 'dust', 'chalk'];

export default {
  size: [660, 560],
  mount(ctx) {
    const v = makeCanvas(ctx, { alpha: false });
    const bar = document.createElement('div');
    bar.className = 'app-toolbar';
    bar.innerHTML = `
      <button class="btn sm" data-k="sym">${tr('Symmetrie', 'Symmetry')} 6x</button>
      <button class="btn sm" data-k="mirror" aria-pressed="true">${tr('Spiegeln', 'Mirror')}</button>
      <button class="btn sm" data-k="brush">${tr('Pinsel', 'Brush')}: Neon</button>
      <button class="btn sm" data-k="fade" aria-pressed="true">${tr('Nachleuchten', 'Afterglow')}</button>
      <span class="spacer"></span>
      <button class="btn sm" data-k="clear">${tr('Leeren', 'Clear')}</button>
      <button class="btn sm" data-k="save">${tr('Speichern', 'Save')}</button>`;
    ctx.el.appendChild(bar);
    const $ = (k) => bar.querySelector(`[data-k="${k}"]`);

    const syms = [1, 2, 3, 4, 6, 8, 12];
    let symI = 4, mirror = true, brushI = 0, fade = true, hue = 70;
    let drawing = null;
    let voice = null;

    // paint into a persistent offscreen layer
    let layer, lctx;
    v.onfit = (w, h) => {
      const old = layer;
      layer = document.createElement('canvas');
      layer.width = Math.round(w * v.dpr); layer.height = Math.round(h * v.dpr);
      lctx = layer.getContext('2d');
      lctx.fillStyle = '#0d0c0a'; lctx.fillRect(0, 0, layer.width, layer.height);
      if (old) lctx.drawImage(old, (layer.width - old.width) / 2, (layer.height - old.height) / 2);
      lctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    };

    bar.addEventListener('click', (e) => {
      const k = e.target.closest('button')?.dataset.k;
      if (!k) return;
      sfx.click();
      if (k === 'sym') { symI = (symI + 1) % syms.length; $('sym').textContent = `${tr('Symmetrie', 'Symmetry')} ${syms[symI]}x`; }
      if (k === 'mirror') { mirror = !mirror; $('mirror').setAttribute('aria-pressed', String(mirror)); }
      if (k === 'brush') { brushI = (brushI + 1) % BRUSHES.length; $('brush').textContent = `${tr('Pinsel', 'Brush')}: ${[tr('Neon', 'Neon'), tr('Band', 'Ribbon'), tr('Staub', 'Dust'), tr('Kreide', 'Chalk')][brushI]}`; }
      if (k === 'fade') { fade = !fade; $('fade').setAttribute('aria-pressed', String(fade)); }
      if (k === 'clear') { lctx.save(); lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.fillStyle = '#0d0c0a'; lctx.fillRect(0, 0, layer.width, layer.height); lctx.restore(); sfx.whoosh(false); }
      if (k === 'save') {
        const a = document.createElement('a');
        a.download = `glow-${Date.now()}.png`;
        a.href = layer.toDataURL('image/png');
        a.click();
        sfx.coin();
      }
    });

    function startVoice() {
      if (!audioReady()) return;
      const ac = getCtx();
      const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'triangle'; o2.type = 'sine';
      o.frequency.value = 220; o2.frequency.value = 330;
      f.type = 'lowpass'; f.frequency.value = 1200;
      g.gain.value = 0;
      o.connect(f); o2.connect(f); f.connect(g).connect(getBus('sfx'));
      o.start(); o2.start();
      g.gain.setTargetAtTime(0.06, ac.currentTime, 0.05);
      voice = { o, o2, g, f };
    }
    function updateVoice(speed, y) {
      if (!voice) return;
      const ac = getCtx();
      const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
      const n = scale[Math.max(0, Math.min(scale.length - 1, Math.floor((1 - y / v.h) * scale.length)))];
      const f0 = 146.83 * Math.pow(2, n / 12);
      voice.o.frequency.setTargetAtTime(f0, ac.currentTime, 0.04);
      voice.o2.frequency.setTargetAtTime(f0 * 1.5, ac.currentTime, 0.04);
      voice.f.frequency.setTargetAtTime(600 + Math.min(4000, speed * 6), ac.currentTime, 0.05);
      voice.g.gain.setTargetAtTime(Math.min(0.09, 0.025 + speed / 6000), ac.currentTime, 0.05);
    }
    function stopVoice() {
      if (!voice) return;
      const ac = getCtx();
      const { o, o2, g } = voice;
      g.gain.setTargetAtTime(0, ac.currentTime, 0.08);
      setTimeout(() => { o.stop(); o2.stop(); }, 500);
      voice = null;
    }
    ctx.onClose(stopVoice);

    v.canvas.addEventListener('pointerdown', (e) => {
      v.canvas.setPointerCapture(e.pointerId);
      const p = v.toLocal(e);
      drawing = { last: p, t: performance.now() };
      startVoice();
      stat('draw_strokes');
      if (syms[symI] === 12) unlock('draw_12');
    });
    v.canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs) {
        const p = v.toLocal(ev);
        const now = performance.now();
        const dt = Math.max(1, now - drawing.t);
        const speed = Math.hypot(p.x - drawing.last.x, p.y - drawing.last.y) / dt * 1000;
        stroke(drawing.last, p, speed);
        updateVoice(speed, p.y);
        drawing.last = p; drawing.t = now;
      }
    });
    const end = () => { drawing = null; stopVoice(); };
    v.canvas.addEventListener('pointerup', end);
    v.canvas.addEventListener('pointercancel', end);

    function stroke(a, b, speed) {
      const cx = v.w / 2, cy = v.h / 2;
      const n = syms[symI];
      hue = (hue + 0.8 + speed / 900) % 360;
      const width = BRUSHES[brushI] === 'ribbon' ? Math.max(2, 22 - speed / 80) : BRUSHES[brushI] === 'chalk' ? 3 : 2.5 + Math.min(6, speed / 300);
      const j = Math.min(1.5, Math.max(0.3, juice()));
      lctx.save();
      lctx.globalCompositeOperation = 'lighter';
      lctx.lineCap = 'round';
      lctx.lineJoin = 'round';
      for (let i = 0; i < n; i++) {
        for (const m of mirror && n > 1 ? [1, -1] : [1]) {
          lctx.save();
          lctx.translate(cx, cy);
          lctx.rotate((i / n) * Math.PI * 2);
          lctx.scale(1, m);
          const ax = a.x - cx, ay = a.y - cy, bx = b.x - cx, by = b.y - cy;
          const col = `hsl(${(hue + i * (n > 6 ? 8 : 0)) % 360} 95% 60%)`;
          switch (BRUSHES[brushI]) {
            case 'neon':
              lctx.strokeStyle = col; lctx.globalAlpha = 0.18 * j; lctx.lineWidth = width * 4;
              lctx.beginPath(); lctx.moveTo(ax, ay); lctx.lineTo(bx, by); lctx.stroke();
              lctx.globalAlpha = 0.9; lctx.lineWidth = width; lctx.strokeStyle = `hsl(${hue} 100% 80%)`;
              lctx.beginPath(); lctx.moveTo(ax, ay); lctx.lineTo(bx, by); lctx.stroke();
              break;
            case 'ribbon':
              lctx.strokeStyle = col; lctx.globalAlpha = 0.35; lctx.lineWidth = width;
              lctx.beginPath(); lctx.moveTo(ax, ay); lctx.lineTo(bx, by); lctx.stroke();
              break;
            case 'dust':
              lctx.fillStyle = col;
              for (let k = 0; k < 4; k++) { lctx.globalAlpha = Math.random() * 0.8; lctx.fillRect(bx + (Math.random() - 0.5) * 16, by + (Math.random() - 0.5) * 16, 1.6, 1.6); }
              break;
            default:
              lctx.strokeStyle = col; lctx.globalAlpha = 0.5; lctx.lineWidth = width; lctx.setLineDash([2, 3]);
              lctx.beginPath(); lctx.moveTo(ax, ay); lctx.lineTo(bx + (Math.random() - 0.5) * 2, by + (Math.random() - 0.5) * 2); lctx.stroke();
          }
          lctx.restore();
        }
      }
      lctx.restore();
    }

    ctx.loop(() => {
      if (!layer) return;
      if (fade) {
        lctx.save();
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.globalCompositeOperation = 'source-over';
        lctx.globalAlpha = 0.012;
        lctx.fillStyle = '#0d0c0a';
        lctx.fillRect(0, 0, layer.width, layer.height);
        lctx.restore();
      }
      const c = v.ctx;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(layer, 0, 0);
      c.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      // symmetry guides
      const n = syms[symI];
      c.strokeStyle = 'rgba(241,234,219,.06)';
      c.lineWidth = 1;
      c.beginPath();
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2;
        c.moveTo(v.w / 2, v.h / 2);
        c.lineTo(v.w / 2 + Math.cos(ang) * 2000, v.h / 2 + Math.sin(ang) * 2000);
      }
      c.stroke();
    });
  },
};
