import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { burst } from '../fx/particles.js';
import { haptic, juice } from '../fx/juice.js';
import { stat, unlock, addXP } from '../core/game.js';

// Things that exist only to be fiddled with. Every control has its own sound.

export default {
  size: [640, 540],
  className: 'fidget-app',
  mount(ctx) {
    ctx.el.innerHTML = `
      <div class="fidget">
        <div class="f-card f-switches"><h4>${tr('Kippschalter', 'Toggles')}</h4><div class="f-row" data-k="switches"></div></div>
        <div class="f-card f-key"><h4>${tr('Großer Knopf', 'Big button')}</h4><button class="f-bigkey" aria-label="${tr('Großer Knopf', 'Big button')}"><span></span></button><small data-k="presses">0</small></div>
        <div class="f-card f-knob"><h4>${tr('Drehknopf', 'Knob')}</h4><div class="f-knobwrap"><div class="f-dial" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="40" aria-valuenow="0" aria-label="${tr('Drehknopf', 'Knob')}"><i></i></div></div><small data-k="knob">0</small></div>
        <div class="f-card f-slider"><h4>${tr('Rastschieber', 'Notched slider')}</h4><div class="f-track" data-k="track"><div class="f-thumb" tabindex="0" role="slider" aria-valuemin="0" aria-valuemax="12" aria-label="${tr('Rastschieber', 'Notched slider')}"></div></div></div>
        <div class="f-card f-gears"><h4>${tr('Zahnräder (zieh dran)', 'Gears (drag them)')}</h4><canvas data-k="gears"></canvas></div>
        <div class="f-card f-wheel"><h4>${tr('Klickrad', 'Click wheel')}</h4><div class="f-wheelring" data-k="wheel"><div class="f-wheelhub" data-k="hub">0</div></div></div>
      </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const count = (at) => {
      const n = stat('fidget');
      if (n >= 500) unlock('fidget_500');
      if (n % 50 === 0) addXP(8, at);
    };
    const at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

    // toggles
    const sw = $('switches');
    for (let i = 0; i < 6; i++) {
      const b = document.createElement('button');
      b.className = 'f-toggle';
      b.setAttribute('role', 'switch');
      b.setAttribute('aria-checked', 'false');
      b.setAttribute('aria-label', `${tr('Schalter', 'Switch')} ${i + 1}`);
      b.innerHTML = '<i></i>';
      b.addEventListener('click', () => {
        const on = b.getAttribute('aria-checked') !== 'true';
        b.setAttribute('aria-checked', String(on));
        sfx.toggle(on);
        sfx.knack(0.8);
        haptic('click');
        const p = at(b);
        if (on) burst(p.x, p.y, { count: 6, speed: 120, life: 0.35, size: 2 });
        count(p);
        if ([...sw.children].every((x) => x.getAttribute('aria-checked') === 'true')) { sfx.glitter(8); burst(p.x, p.y - 20, { count: 30, speed: 260, shape: 'mix' }); }
      });
      sw.appendChild(b);
    }

    // big key
    const key = ctx.el.querySelector('.f-bigkey');
    let presses = 0;
    key.addEventListener('pointerdown', () => { key.classList.add('down'); sfx.knack(1); sfx.thud(0.12); haptic('heavy'); });
    const up = () => {
      if (!key.classList.contains('down')) return;
      key.classList.remove('down');
      presses++;
      $('presses').textContent = presses;
      sfx.clack(0.5, 7);
      const p = at(key);
      burst(p.x, p.y, { count: 8 + Math.min(20, presses / 3), speed: 200, life: 0.5, shape: presses % 10 === 0 ? 'ring' : 'dot' });
      if (presses % 10 === 0) sfx.coin();
      count(p);
    };
    key.addEventListener('pointerup', up);
    key.addEventListener('pointerleave', up);
    key.addEventListener('keydown', (e) => { if (e.key === 'Enter') { key.classList.add('down'); setTimeout(up, 90); } });

    // knob: drag in a circle, 40 detents per turn
    const dial = ctx.el.querySelector('.f-dial');
    let angle = 0, lastDetent = 0, knobDrag = null;
    const setDial = () => {
      dial.style.transform = `rotate(${angle}deg)`;
      const det = Math.round(angle / 9);
      if (det !== lastDetent) {
        const steps = Math.abs(det - lastDetent);
        for (let i = 0; i < Math.min(steps, 3); i++) setTimeout(() => sfx.gear(0.9), i * 18);
        haptic('tap');
        lastDetent = det;
        const val = ((det % 40) + 40) % 40;
        $('knob').textContent = val;
        dial.setAttribute('aria-valuenow', String(val));
        count(at(dial));
      }
    };
    dial.addEventListener('pointerdown', (e) => {
      dial.setPointerCapture(e.pointerId);
      const c = at(dial);
      knobDrag = { a0: Math.atan2(e.clientY - c.y, e.clientX - c.x), start: angle, c };
    });
    dial.addEventListener('pointermove', (e) => {
      if (!knobDrag) return;
      const a = Math.atan2(e.clientY - knobDrag.c.y, e.clientX - knobDrag.c.x);
      let d = (a - knobDrag.a0) * 180 / Math.PI;
      if (d > 180) d -= 360; if (d < -180) d += 360;
      angle += d;
      knobDrag.a0 = a;
      setDial();
    });
    dial.addEventListener('pointerup', () => { knobDrag = null; });
    dial.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { angle += 9; setDial(); } if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { angle -= 9; setDial(); } });

    // notched slider: thumb snaps to 13 detents with a spring
    const track = $('track'), thumb = track.querySelector('.f-thumb');
    let pos = 0, target = 0, vel = 0, sDrag = false, lastNotch = 0;
    const NOTCH = 12;
    const fromEvent = (e) => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
    thumb.addEventListener('pointerdown', (e) => { thumb.setPointerCapture(e.pointerId); sDrag = true; thumb.classList.add('grab'); });
    thumb.addEventListener('pointermove', (e) => { if (sDrag) { target = fromEvent(e); } });
    thumb.addEventListener('pointerup', () => { sDrag = false; thumb.classList.remove('grab'); target = Math.round(target * NOTCH) / NOTCH; });
    track.addEventListener('pointerdown', (e) => { if (e.target === track) { target = Math.round(fromEvent(e) * NOTCH) / NOTCH; } });
    thumb.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') target = Math.min(1, Math.round(target * NOTCH + 1) / NOTCH); if (e.key === 'ArrowLeft') target = Math.max(0, Math.round(target * NOTCH - 1) / NOTCH); });

    // gears
    const gc = $('gears');
    const g2 = gc.getContext('2d');
    const gears = [
      { x: 0.28, y: 0.55, r: 46, teeth: 14, a: 0 },
      { x: 0.62, y: 0.42, r: 32, teeth: 10, a: 0 },
      { x: 0.84, y: 0.7, r: 22, teeth: 7, a: 0 },
    ];
    let gvel = 0, gDrag = null, toothAcc = 0;
    const fitGears = () => { const r = gc.getBoundingClientRect(); gc.width = r.width * 2; gc.height = r.height * 2; };
    new ResizeObserver(fitGears).observe(gc);
    gc.addEventListener('pointerdown', (e) => { gc.setPointerCapture(e.pointerId); const r = gc.getBoundingClientRect(); gDrag = { cx: r.left + gears[0].x * r.width, cy: r.top + gears[0].y * r.height, a: null }; });
    gc.addEventListener('pointermove', (e) => {
      if (!gDrag) return;
      const a = Math.atan2(e.clientY - gDrag.cy, e.clientX - gDrag.cx);
      if (gDrag.a !== null) { let d = a - gDrag.a; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; gvel = d * 60; }
      gDrag.a = a;
    });
    gc.addEventListener('pointerup', () => { gDrag = null; });

    // click wheel
    const wheel = $('wheel'), hub = $('hub');
    let wAngle = null, wAcc = 0, wCount = 0;
    wheel.addEventListener('pointerdown', (e) => { wheel.setPointerCapture(e.pointerId); wAngle = null; });
    wheel.addEventListener('pointermove', (e) => {
      if (!e.buttons && e.pointerType === 'mouse') return;
      const c = at(wheel);
      const a = Math.atan2(e.clientY - c.y, e.clientX - c.x);
      if (wAngle !== null) {
        let d = a - wAngle; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
        wAcc += d;
        while (Math.abs(wAcc) > 0.26) {
          const dir = Math.sign(wAcc);
          wAcc -= dir * 0.26;
          wCount += dir;
          hub.textContent = wCount;
          sfx.blip(((wCount % 12) + 12) % 12, 0.035, 'ui');
          sfx.gear(0.4);
          count(c);
        }
      }
      wAngle = a;
    });
    wheel.addEventListener('pointerup', () => { wAngle = null; });
    hub.addEventListener('click', () => { wCount = 0; hub.textContent = '0'; sfx.pop(4); });

    ctx.loop((dt) => {
      // slider spring
      const j = Math.min(1.4, juice());
      if (!sDrag) {
        vel += (target - pos) * 420 * dt - vel * 18 * dt;
        pos += vel * dt;
      } else { pos += (target - pos) * Math.min(1, dt * 30); vel = 0; }
      thumb.style.left = `${pos * 100}%`;
      thumb.style.transform = `translate(-50%, -50%) scaleX(${1 + Math.min(0.4, Math.abs(vel) * 0.3 * j)})`;
      const notch = Math.round(pos * NOTCH);
      if (notch !== lastNotch) { sfx.knack(0.6); haptic('tap'); lastNotch = notch; thumb.setAttribute('aria-valuenow', String(notch)); count(at(thumb)); }

      // gears
      if (!gDrag) gvel *= Math.exp(-0.8 * dt);
      gears[0].a += gvel * dt;
      gears[1].a = -gears[0].a * gears[0].teeth / gears[1].teeth + 0.15;
      gears[2].a = gears[0].a * gears[0].teeth / gears[2].teeth;
      toothAcc += Math.abs(gvel * dt) * gears[0].teeth / (Math.PI * 2);
      if (toothAcc >= 1) { toothAcc -= Math.floor(toothAcc); sfx.gear(Math.min(1, Math.abs(gvel) / 8)); }
      const W = gc.width, H = gc.height;
      g2.clearRect(0, 0, W, H);
      const cs = getComputedStyle(document.body);
      gears.forEach((g, i) => {
        const x = g.x * W, y = g.y * H, r = g.r * 2 * Math.min(1, W / 520);
        g2.save(); g2.translate(x, y); g2.rotate(g.a);
        g2.beginPath();
        for (let t = 0; t < g.teeth * 2; t++) {
          const a0 = (t / (g.teeth * 2)) * Math.PI * 2, a1 = ((t + 1) / (g.teeth * 2)) * Math.PI * 2;
          const rr = t % 2 ? r : r * 1.18;
          g2.lineTo(Math.cos(a0) * rr, Math.sin(a0) * rr);
          g2.lineTo(Math.cos(a1) * rr, Math.sin(a1) * rr);
        }
        g2.closePath();
        g2.fillStyle = i === 0 ? cs.getPropertyValue('--accent').trim() : i === 1 ? cs.getPropertyValue('--accent-2').trim() : cs.getPropertyValue('--text').trim();
        g2.fill();
        g2.fillStyle = cs.getPropertyValue('--surface').trim();
        g2.beginPath(); g2.arc(0, 0, r * 0.32, 0, 6.3); g2.fill();
        g2.fillRect(-r * 0.06, -r * 0.7, r * 0.12, r * 0.4);
        g2.restore();
      });
    });
  },
};
