import { quality, juice } from './juice.js';
import { requestFlash, smoothLightness } from './flash.js';
import { shake } from './shake.js';
import { confetti, burst } from './particles.js';
import { icon } from '../assets/icons.js';

// Fullscreen overload renderer. Sits inside #desktop right above the wallpaper,
// so the desktop zoom/shake applies to it and windows stay on top.
// Intensity comes from motion, colour, particles and sound. Large brightness
// changes always go through the flash guard.

const GLYPHS = ['🤯', '🔥', '💥', '✨', '🎉', '🍕', '🐸', '🧠', '⚡', '🌀', '💫', '🎈', '🍩', '🦄', '🤪', '👁️', '🫠', '🥨'];
// Palette is chosen, not a rainbow: acid, signal orange, hot pink, ice blue, cream.
const PALETTE = ['#d7ff3a', '#ff5a1f', '#ff2e88', '#5ad1ff', '#f1eadb', '#8a5cff'];

export const EFFECTS = [
  { id: 'storm', min: 1, de: 'Partikelsturm', en: 'Particle storm' },
  { id: 'hue', min: 1, de: 'Farbwechsel', en: 'Colour shift' },
  { id: 'zoom', min: 2, de: 'Zoom-Pulsen', en: 'Zoom pulse' },
  { id: 'shake', min: 3, de: 'Kamera-Shake', en: 'Camera shake' },
  { id: 'glyphs', min: 4, de: 'Emoji-Schwarm', en: 'Emoji swarm' },
  { id: 'confetti', min: 4, de: 'Konfetti', en: 'Confetti' },
  { id: 'rgb', min: 5, de: 'RGB-Split', en: 'RGB split' },
  { id: 'tunnel', min: 5, de: 'Tunnel', en: 'Tunnel' },
  { id: 'wave', min: 6, de: 'Wellen', en: 'Waves' },
  { id: 'glitch', min: 7, de: 'Glitch', en: 'Glitch' },
  { id: 'fractal', min: 7, de: 'Fraktal', en: 'Fractal' },
  { id: 'sort', min: 8, de: 'Pixel-Sorting', en: 'Pixel sorting' },
  { id: 'flash', min: 9, de: 'Blitze (gedrosselt)', en: 'Flashes (throttled)' },
];

// Emoji text is slow to rasterize, so each glyph is drawn once into a sprite.
const sprites = new Map();
function sprite(g) {
  let c = sprites.get(g);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 72;
    const x = c.getContext('2d');
    x.font = '56px system-ui, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(g, 36, 40);
    sprites.set(g, c);
  }
  return c;
}

export function createOverloadFX(desk, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'ovl-layer';
  canvas.setAttribute('aria-hidden', 'true');
  const bg = desk.querySelector('#bg');
  bg.after(canvas);
  const ctx = canvas.getContext('2d');
  let w = 0, h = 0, dpr = 1;
  const scaleDown = () => (quality.level < 0.7 ? 0.5 : 0.75);
  const resize = () => {
    dpr = Math.min(1.5, devicePixelRatio || 1) * scaleDown();
    w = innerWidth; h = innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  addEventListener('resize', resize);

  const st = {
    level: 1, mild: !!opts.mild, forced: null, t: 0, beat: 0, beatPulse: 0, hue: 70, bgL: 6, flash: 0, flashA: 0,
    streaks: [], glyphs: [], rings: [], running: true, meter: 0,
  };
  const on = (id) => {
    if (st.forced) return st.forced.has(id);
    const e = EFFECTS.find((x) => x.id === id);
    if (st.mild && ['shake', 'zoom', 'glitch', 'flash', 'wave', 'rgb'].includes(id)) return false;
    return e && st.level >= e.min;
  };

  // offscreen for pixel sorting
  const sortC = document.createElement('canvas');
  sortC.width = 160; sortC.height = 90;
  const sctx = sortC.getContext('2d', { willReadFrequently: true });

  function spawnStreak() {
    const a = Math.random() * Math.PI * 2;
    st.streaks.push({ a, r: 10 + Math.random() * 40, v: 200 + Math.random() * 600, c: PALETTE[(Math.random() * PALETTE.length) | 0], wd: 1 + Math.random() * 2.5 });
  }
  function spawnGlyph() {
    st.glyphs.push({ x: Math.random() * w, y: h + 40, vx: (Math.random() - 0.5) * 120, vy: -(60 + Math.random() * 220), rot: 0, vr: (Math.random() - 0.5) * 4, s: 22 + Math.random() * 40, g: GLYPHS[(Math.random() * GLYPHS.length) | 0] });
  }

  function onBeat(n) {
    st.beat = n;
    st.beatPulse = 1;
    const L = st.level;
    if (on('shake')) shake(0.08 + L * 0.025);
    if (on('confetti') && n % (L >= 8 ? 2 : 4) === 0) confetti(Math.random() * w, h * (0.3 + Math.random() * 0.4), 20 + L * 6);
    if (on('tunnel')) st.rings.push({ z: 0.02, rot: Math.random() * 6, sides: 3 + (n % 5), c: PALETTE[n % PALETTE.length] });
    if (on('flash') && n % 4 === 0) {
      const f = requestFlash(1);
      st.flashA = f.ok ? f.alpha : f.alpha;
      st.flashLarge = f.ok;
      st.flash = st.flashA > 0 ? 1 : 0;
    }
    if (on('storm') && L >= 6) burst(w / 2 + (Math.random() - 0.5) * w * 0.6, h / 2 + (Math.random() - 0.5) * h * 0.5, { count: 10 + L * 2, speed: 500, shape: 'mix', life: 0.7, colors: PALETTE });
  }

  function frame(dt) {
    const L = st.level;
    const j = Math.max(0.3, Math.min(1.6, juice()));
    st.t += dt;
    st.beatPulse = Math.max(0, st.beatPulse - dt * 3.5);

    // background: hue drifts, lightness stays low and may only move slowly
    if (on('hue')) st.hue = (st.hue + dt * (8 + L * 6)) % 360;
    const targetL = 5 + Math.min(7, L * 0.7) + st.beatPulse * 2;
    st.bgL = smoothLightness(st.bgL, targetL, dt, 12);
    const trail = on('storm') ? 0.22 + (10 - L) * 0.03 : 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = trail;
    ctx.fillStyle = `hsl(${st.hue} 45% ${st.bgL}%)`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    const cx = w / 2, cy = h / 2;
    const wv = on('wave') ? (4 + L * 3) * j : 0;
    const warpX = (x, y) => (wv ? x + Math.sin(y * 0.018 + st.t * 5) * wv : x);

    if (on('tunnel')) {
      ctx.lineWidth = 3;
      for (let i = st.rings.length - 1; i >= 0; i--) {
        const r = st.rings[i];
        r.z *= 1 + dt * (1.2 + L * 0.15);
        r.rot += dt * 0.8;
        if (r.z > 2.2) { st.rings.splice(i, 1); continue; }
        const R = r.z * Math.max(w, h);
        ctx.strokeStyle = r.c;
        ctx.globalAlpha = Math.min(1, (2.2 - r.z) * 0.8);
        ctx.beginPath();
        for (let k = 0; k <= r.sides; k++) { const a = r.rot + (k / r.sides) * Math.PI * 2; const y = cy + Math.sin(a) * R, x = warpX(cx + Math.cos(a) * R, y); k ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    if (on('fractal')) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(st.t * 0.3);
      const depth = quality.level < 0.6 ? 6 : 8;
      const ang = 0.5 + Math.sin(st.t * 0.7) * 0.35;
      ctx.lineCap = 'round';
      const branch = (len, d) => {
        if (d === 0) return;
        ctx.strokeStyle = PALETTE[d % PALETTE.length];
        ctx.lineWidth = d * 0.7;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -len); ctx.stroke();
        ctx.translate(0, -len);
        ctx.save(); ctx.rotate(ang); branch(len * 0.7, d - 1); ctx.restore();
        ctx.save(); ctx.rotate(-ang); branch(len * 0.7, d - 1); ctx.restore();
        ctx.translate(0, len);
      };
      ctx.globalAlpha = 0.75;
      for (let k = 0; k < 5; k++) { ctx.rotate((Math.PI * 2) / 5); branch(Math.min(w, h) * 0.13 * (1 + st.beatPulse * 0.2), depth); }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    if (on('storm')) {
      const want = Math.round((30 + L * 26) * quality.level * Math.min(1.2, j));
      while (st.streaks.length < want) spawnStreak();
      ctx.lineCap = 'round';
      for (let i = st.streaks.length - 1; i >= 0; i--) {
        const s = st.streaks[i];
        s.r += s.v * dt * (1 + st.beatPulse * 1.5) * (0.6 + L * 0.12);
        s.v *= 1 + dt * 1.5;
        const x1 = cx + Math.cos(s.a) * s.r, y1 = cy + Math.sin(s.a) * s.r;
        const x0 = cx + Math.cos(s.a) * s.r * 0.86, y0 = cy + Math.sin(s.a) * s.r * 0.86;
        if (s.r > Math.max(w, h)) { st.streaks.splice(i, 1); continue; }
        ctx.strokeStyle = s.c;
        ctx.lineWidth = s.wd * (1 + s.r / 600);
        ctx.beginPath(); ctx.moveTo(warpX(x0, y0), y0); ctx.lineTo(warpX(x1, y1), y1); ctx.stroke();
      }
    }

    if (on('glyphs')) {
      const want = Math.round((L - 3) * 6 * quality.level);
      if (st.glyphs.length < want && Math.random() < 0.6) spawnGlyph();
      for (let i = st.glyphs.length - 1; i >= 0; i--) {
        const g = st.glyphs[i];
        g.x += g.vx * dt; g.y += g.vy * dt; g.rot += g.vr * dt;
        g.vx += Math.sin(st.t * 2 + i) * 30 * dt;
        if (g.y < -60) { st.glyphs.splice(i, 1); continue; }
        ctx.save();
        ctx.translate(g.x, g.y);
        ctx.rotate(g.rot);
        const sz = g.s * (1 + st.beatPulse * 0.35);
        ctx.drawImage(sprite(g.g), -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      }
    }

    // post effects on the layer itself
    if (on('rgb') && quality.level > 0.45) {
      const o = (2 + L * 0.8 + st.beatPulse * 6) * j;
      // ghost copies, no additive blending: brightness never accumulates
      ctx.globalAlpha = 0.22;
      ctx.drawImage(canvas, o, 0, w, h);
      ctx.drawImage(canvas, -o, o * 0.3, w, h);
      ctx.globalAlpha = 1;
    }
    if (on('glitch')) {
      const n = Math.round((L - 5) * 1.5 * Math.random());
      for (let k = 0; k < n; k++) {
        const gy = Math.random() * h, gh = 4 + Math.random() * 40;
        const gx = (Math.random() - 0.5) * 80 * j;
        ctx.drawImage(canvas, 0, gy * dpr, canvas.width, gh * dpr, gx, gy, w, gh);
      }
    }
    if (on('sort') && quality.level > 0.5 && (st.sortTick = (st.sortTick || 0) + 1) % 4 === 0) {
      const by = (Math.sin(st.t * 0.8) * 0.5 + 0.5) * (h - h / 4);
      sctx.drawImage(canvas, 0, by * dpr, canvas.width, (h / 4) * dpr, 0, 0, 160, 90);
      const img = sctx.getImageData(0, 0, 160, 90);
      const d = img.data;
      for (let x = 0; x < 160; x++) {
        const col = [];
        for (let y = 0; y < 90; y++) { const i = (y * 160 + x) * 4; col.push([d[i], d[i + 1], d[i + 2]]); }
        col.sort((a, b) => (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]));
        for (let y = 0; y < 90; y++) { const i = (y * 160 + x) * 4; d[i] = col[y][0]; d[i + 1] = col[y][1]; d[i + 2] = col[y][2]; }
      }
      sctx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = 0.8;
      ctx.drawImage(sortC, 0, by, w, h / 4);
      ctx.globalAlpha = 1;
      ctx.imageSmoothingEnabled = true;
    }

    // flash: large only if the guard allowed it, otherwise a small low-contrast vignette pop
    if (st.flash > 0) {
      st.flash = Math.max(0, st.flash - dt * 6);
      if (st.flashLarge) {
        ctx.globalAlpha = st.flash * st.flashA;
        ctx.fillStyle = '#f1eadb';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.globalAlpha = st.flash * 0.35;
        ctx.fillStyle = PALETTE[st.beat % PALETTE.length];
        ctx.beginPath(); ctx.arc(cx, cy, Math.min(w, h) * 0.12, 0, 6.3); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // desktop transforms
    const zoom = on('zoom') ? 1 + st.beatPulse * 0.012 * L * j : 1;
    desk.style.scale = String(zoom);
  }

  const api = {
    st,
    canvas,
    onBeat,
    frame,
    setLevel(l) { st.level = l; },
    setMild(m) { st.mild = m; },
    force(set) { st.forced = set; },
    destroy() {
      st.running = false;
      removeEventListener('resize', resize);
      canvas.remove();
      desk.style.scale = '';
      desk.style.rotate = '';
      desk.style.removeProperty('--ovl-filter');
    },
    iconSvg: icon,
  };
  if (location.search.includes('fxdebug')) window.__ovl = api;
  return api;
}
