import { makeCanvas } from '../core/apps.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { stat, unlock, addXP } from '../core/game.js';
import { state } from '../core/store.js';

// Falling sand on a cell grid. One byte per cell for the material, one for
// per-cell variation. Rendering goes through a small ImageData scaled up.

const EMPTY = 0, SAND = 1, WATER = 2, WALL = 3, FIRE = 4, PLANT = 5, SMOKE = 6, LAVA = 7, GUNPOWDER = 8, ICE = 9, SPARK = 10;
const MATS = [
  { id: SAND, de: 'Sand', en: 'Sand', c: [226, 196, 120] },
  { id: WATER, de: 'Wasser', en: 'Water', c: [60, 130, 220] },
  { id: WALL, de: 'Stein', en: 'Stone', c: [110, 104, 94] },
  { id: PLANT, de: 'Pflanze', en: 'Plant', c: [90, 190, 70] },
  { id: FIRE, de: 'Feuer', en: 'Fire', c: [255, 110, 30] },
  { id: LAVA, de: 'Lava', en: 'Lava', c: [255, 70, 20] },
  { id: GUNPOWDER, de: 'Pulver', en: 'Powder', c: [70, 64, 60] },
  { id: ICE, de: 'Eis', en: 'Ice', c: [170, 220, 255] },
  { id: SPARK, de: 'Funken', en: 'Sparks', c: [255, 240, 140] },
  { id: EMPTY, de: 'Radierer', en: 'Eraser', c: [0, 0, 0] },
];

export default {
  size: [660, 520],
  mount(ctx) {
    const view = makeCanvas(ctx, { alpha: false });
    const bar = document.createElement('div');
    bar.className = 'app-toolbar';
    bar.innerHTML = MATS.map((m, i) => `<button class="btn sm" data-m="${i}" aria-pressed="${i === 0}"><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:rgb(${m.c.join(',')})${m.id === EMPTY ? ';border:1px solid var(--muted)' : ''}"></i>${tr(m.de, m.en)}</button>`).join('') +
      `<span class="spacer"></span><button class="btn sm" data-k="size">${tr('Pinsel', 'Brush')} 3</button><button class="btn sm" data-k="clear">${tr('Leeren', 'Clear')}</button>`;
    ctx.el.appendChild(bar);

    const CELL = 4;
    let W = 0, H = 0, grid, varr, img, off, octx;
    let mat = 0, brush = 3, frame = 0, poured = 0;
    let tiltX = 0;

    function alloc() {
      const nw = Math.max(40, Math.floor(view.w / CELL)), nh = Math.max(40, Math.floor(view.h / CELL));
      const ng = new Uint8Array(nw * nh), nv = new Uint8Array(nw * nh);
      if (grid) for (let y = 0; y < Math.min(H, nh); y++) for (let x = 0; x < Math.min(W, nw); x++) { ng[(nh - 1 - y) * nw + x] = grid[(H - 1 - y) * W + x]; nv[(nh - 1 - y) * nw + x] = varr[(H - 1 - y) * W + x]; }
      W = nw; H = nh; grid = ng; varr = nv;
      off = document.createElement('canvas'); off.width = W; off.height = H;
      octx = off.getContext('2d');
      img = octx.createImageData(W, H);
    }
    view.onfit = alloc;

    bar.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.m !== undefined) {
        mat = Number(b.dataset.m);
        bar.querySelectorAll('[data-m]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        sfx.click();
      } else if (b.dataset.k === 'size') {
        brush = brush >= 9 ? 1 : brush + 2;
        b.textContent = `${tr('Pinsel', 'Brush')} ${brush}`;
        sfx.gear();
      } else if (b.dataset.k === 'clear') {
        grid.fill(0);
        sfx.whoosh(false);
      }
    });

    let pointer = null;
    view.canvas.addEventListener('pointerdown', (e) => { view.canvas.setPointerCapture(e.pointerId); pointer = view.toLocal(e); });
    view.canvas.addEventListener('pointermove', (e) => { if (pointer) pointer = view.toLocal(e); });
    view.canvas.addEventListener('pointerup', () => { pointer = null; });
    view.canvas.addEventListener('pointercancel', () => { pointer = null; });
    ctx.listen(window, 'deviceorientation', (e) => { if (state.settings.gyro) tiltX = Math.max(-1, Math.min(1, (e.gamma || 0) / 30)); });

    const idx = (x, y) => y * W + x;
    const get = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? WALL : grid[y * W + x]);
    const swap = (a, b) => { const t = grid[a]; grid[a] = grid[b]; grid[b] = t; const u = varr[a]; varr[a] = varr[b]; varr[b] = u; };
    const set = (x, y, m) => { if (x >= 0 && y >= 0 && x < W && y < H) { grid[idx(x, y)] = m; varr[idx(x, y)] = (Math.random() * 255) | 0; } };

    function paint() {
      if (!pointer) return;
      const cx = Math.floor(pointer.x / CELL), cy = Math.floor(pointer.y / CELL);
      const m = MATS[mat].id;
      let added = 0;
      for (let dy = -brush; dy <= brush; dy++) for (let dx = -brush; dx <= brush; dx++) {
        if (dx * dx + dy * dy > brush * brush) continue;
        if (m !== EMPTY && m !== WALL && m !== PLANT && m !== ICE && Math.random() > 0.35) continue;
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        if (m === EMPTY || grid[idx(x, y)] === EMPTY) { set(x, y, m); added++; }
      }
      if (added && m !== EMPTY) {
        poured += added;
        if (frame % 4 === 0) {
          const n = stat('sand', poured);
          poured = 0;
          if (n >= 10000) unlock('sand_10k');
          if (m === WATER) sfx.water();
          else if (m === FIRE || m === SPARK || m === LAVA) sfx.knack(0.3);
          else sfx.gear(0.25);
        }
      }
    }

    function step() {
      frame++;
      const ltr = frame % 2 === 0;
      let explosions = 0;
      for (let y = H - 1; y >= 0; y--) {
        for (let i = 0; i < W; i++) {
          const x = ltr ? i : W - 1 - i;
          const p = idx(x, y);
          const m = grid[p];
          if (m === EMPTY || m === WALL) continue;
          const dir = Math.random() < 0.5 + tiltX * 0.4 ? 1 : -1;
          switch (m) {
            case SAND: case GUNPOWDER: {
              const below = get(x, y + 1);
              if (below === EMPTY || below === WATER) swap(p, idx(x, y + 1));
              else if (get(x + dir, y + 1) === EMPTY || get(x + dir, y + 1) === WATER) swap(p, idx(x + dir, y + 1));
              else if (get(x - dir, y + 1) === EMPTY) swap(p, idx(x - dir, y + 1));
              if (m === GUNPOWDER) {
                for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                  const n = get(x + ax, y + ay);
                  if ((n === FIRE || n === LAVA || n === SPARK) && Math.random() < 0.7) {
                    explosions++;
                    for (let k = 0; k < 14; k++) { const ex = x + ((Math.random() * 9) | 0) - 4, ey = y + ((Math.random() * 9) | 0) - 4; if (get(ex, ey) !== WALL) set(ex, ey, Math.random() < 0.5 ? FIRE : SPARK); }
                    break;
                  }
                }
              }
              break;
            }
            case WATER: {
              if (get(x, y + 1) === EMPTY) swap(p, idx(x, y + 1));
              else if (get(x + dir, y + 1) === EMPTY) swap(p, idx(x + dir, y + 1));
              else if (get(x + dir, y) === EMPTY) swap(p, idx(x + dir, y));
              else if (get(x - dir, y) === EMPTY) swap(p, idx(x - dir, y));
              break;
            }
            case LAVA: {
              if (frame % 2 === 0) {
                if (get(x, y + 1) === EMPTY) swap(p, idx(x, y + 1));
                else if (get(x + dir, y + 1) === EMPTY) swap(p, idx(x + dir, y + 1));
                else if (get(x + dir, y) === EMPTY && Math.random() < 0.3) swap(p, idx(x + dir, y));
              }
              for (const [ax, ay] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
                const n = get(x + ax, y + ay);
                if (n === WATER) { set(x + ax, y + ay, SMOKE); set(x, y, WALL); break; }
                if (n === PLANT || n === ICE) set(x + ax, y + ay, n === ICE ? WATER : FIRE);
                if (n === SAND && Math.random() < 0.002) set(x + ax, y + ay, LAVA);
              }
              if (Math.random() < 0.004 && get(x, y - 1) === EMPTY) set(x, y - 1, SMOKE);
              break;
            }
            case FIRE: case SPARK: {
              if (Math.random() < (m === SPARK ? 0.08 : 0.06)) { grid[p] = Math.random() < 0.4 ? SMOKE : EMPTY; break; }
              const up = m === SPARK ? (Math.random() < 0.5 ? 1 : -1) : -1;
              const nx = x + ((Math.random() * 3) | 0) - 1;
              if (get(nx, y + up) === EMPTY) swap(p, idx(nx, y + up));
              for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const n = get(x + ax, y + ay);
                if (n === PLANT && Math.random() < 0.25) set(x + ax, y + ay, FIRE);
                if (n === WATER) { grid[p] = SMOKE; break; }
                if (n === ICE && Math.random() < 0.1) set(x + ax, y + ay, WATER);
              }
              break;
            }
            case SMOKE: {
              if (Math.random() < 0.02) { grid[p] = EMPTY; break; }
              const nx = x + ((Math.random() * 3) | 0) - 1;
              if (get(nx, y - 1) === EMPTY) swap(p, idx(nx, y - 1));
              break;
            }
            case PLANT: {
              if (Math.random() < 0.02) {
                for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                  if (get(x + ax, y + ay) === WATER) { set(x + ax, y + ay, PLANT); break; }
                }
              }
              break;
            }
            case ICE: {
              if (Math.random() < 0.004) {
                const ax = ((Math.random() * 3) | 0) - 1, ay = ((Math.random() * 3) | 0) - 1;
                if (get(x + ax, y + ay) === WATER) set(x + ax, y + ay, ICE);
              }
              break;
            }
          }
        }
      }
      if (explosions) { sfx.thud(0.25); sfx.shatter(); if (explosions > 5) addXP(2); }
    }

    function render() {
      const d = img.data;
      const t = frame;
      for (let i = 0, n = W * H; i < n; i++) {
        const m = grid[i];
        const o = i * 4;
        if (m === EMPTY) { d[o] = 24; d[o + 1] = 21; d[o + 2] = 17; d[o + 3] = 255; continue; }
        const vv = varr[i] / 255 - 0.5;
        let r, g, b;
        switch (m) {
          case SAND: r = 226 + vv * 30; g = 196 + vv * 30; b = 120 + vv * 20; break;
          case WATER: r = 50; g = 120 + vv * 30 + Math.sin((i + t) * 0.15) * 8; b = 215; break;
          case WALL: r = g = b = 104 + vv * 24; g -= 4; b -= 10; break;
          case FIRE: { const f = Math.random(); r = 255; g = 90 + f * 120; b = 20 + f * 30; break; }
          case SPARK: r = 255; g = 230 + vv * 25; b = 120 + Math.random() * 100; break;
          case SMOKE: r = g = b = 70 + vv * 30; break;
          case PLANT: r = 70 + vv * 30; g = 180 + vv * 40; b = 60; break;
          case LAVA: r = 255; g = 60 + Math.sin((i + t) * 0.2) * 40 + 40; b = 20; break;
          case GUNPOWDER: r = 72 + vv * 30; g = 66 + vv * 30; b = 60 + vv * 30; break;
          case ICE: r = 175 + vv * 30; g = 220 + vv * 20; b = 255; break;
          default: r = g = b = 255;
        }
        d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
      }
      octx.putImageData(img, 0, 0);
      const c = view.ctx;
      c.imageSmoothingEnabled = false;
      c.drawImage(off, 0, 0, W * CELL, H * CELL);
      if (pointer) {
        c.strokeStyle = getComputedStyle(document.body).getPropertyValue('--accent').trim();
        c.lineWidth = 1.5;
        c.beginPath(); c.arc(pointer.x, pointer.y, brush * CELL, 0, 6.3); c.stroke();
      }
    }

    ctx.loop(() => {
      if (!grid) return;
      paint();
      step();
      render();
    });
  },
};
