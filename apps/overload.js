import { state, save } from '../core/store.js';
import { bus } from '../core/bus.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { audioReady } from '../audio/engine.js';
import { createOverloadAudio, meltdownSound } from '../audio/overload-audio.js';
import { createOverloadFX, EFFECTS } from '../fx/overload-fx.js';
import { reducedMotion, haptic } from '../fx/juice.js';
import { shake, stopShake } from '../fx/shake.js';
import { confetti, burst } from '../fx/particles.js';
import { flashesLastSecond } from '../fx/flash.js';
import { modal } from '../ui/shell.js';
import { setHysteria } from '../ui/mascot.js';
import { setBgBoost } from '../ui/background.js';
import { setExtraCursors } from '../ui/cursor.js';
import { fakeError, fakeBsod } from '../ui/errors.js';
import { openWindow, allWindows, closeWindow, isMobile } from '../core/wm.js';
import { unlock, addXP, addKicks, stat } from '../core/game.js';
import { icon } from '../assets/icons.js';
import { clickAll, roulette, endlessZoom, spamPop } from './overload-games.js';

// The red button. Safety first: a warning with explicit consent before the first
// run, reduced-motion users get a toned-down variant and nothing starts by itself,
// the panic button and long Esc stop everything, audio fades in behind the limiter.

function consent() {
  return new Promise((resolve) => {
    if (state.overload.consent) { resolve(true); return; }
    modal({
      warn: true,
      title: tr('Achtung. Ernsthaft.', 'Warning. Seriously.'),
      body: `<p>${tr('OVERLOAD enthält schnelle Bewegung, starke Farbwechsel, gedrosselte Lichtblitze und laute Sounds.', 'OVERLOAD contains fast motion, strong colour changes, throttled flashes of light and loud sounds.')}</p>
        <p>${tr('Bei lichtempfindlichen Personen kann so etwas epileptische Anfälle auslösen. Wenn du davon betroffen bist oder dir unwohl wird: nicht starten oder sofort den Panik-Knopf drücken.', 'For people with photosensitivity this kind of content can trigger seizures. If that applies to you or you feel unwell: do not start, or hit the panic button right away.')}</p>
        <ul><li>${tr('Panik-Knopf oben rechts stoppt alles', 'Panic button top right stops everything')}</li><li>${tr('Esc oder Leertaste lange halten', 'Hold Esc or Space')}</li><li>${tr('Handy schütteln oder dreimal auf die obere Leiste tippen', 'Shake your phone or triple-tap the top bar')}</li></ul>
        <p>${tr('Strobe-frei ist standardmäßig an.', 'Strobe-free is on by default.')}</p>`,
      actions: [
        { label: tr('Zurück', 'Back'), value: false },
        { label: tr('Ich verstehe, los', 'I understand, go'), kind: 'danger', value: true },
      ],
      onClose: (v) => {
        if (v) { state.overload.consent = true; save(); }
        resolve(!!v);
      },
    });
  });
}

function reducedChoice() {
  return new Promise((resolve) => {
    modal({
      title: tr('Weniger Bewegung erkannt', 'Reduced motion detected'),
      body: `<p>${tr('Dein System wünscht sich weniger Bewegung. OVERLOAD startet deshalb nicht automatisch. Es gibt eine entschärfte Variante: keine Wackler, kein Zoom, keine Glitches, keine Blitze, langsamere Farben.', 'Your system asks for less motion. So OVERLOAD will not start by itself. There is a toned-down variant: no shaking, no zoom, no glitches, no flashes, slower colours.')}</p>`,
      actions: [
        { label: tr('Zurück', 'Back'), value: 'back' },
        { label: tr('Entschärfte Variante', 'Toned-down variant'), kind: 'primary', value: 'mild' },
      ],
      onClose: (v) => resolve(v || 'back'),
    });
  });
}

export default {
  size: [720, 560],
  minW: 340,
  async mount(ctx) {
    const ok = await consent();
    if (!ok) { closeWindow(ctx.win, { force: true, silent: true }); return; }
    let mild = false;
    if (reducedMotion.matches) {
      const c = await reducedChoice();
      if (c === 'back') { closeWindow(ctx.win, { force: true, silent: true }); return; }
      mild = true;
    }
    unlock('overload_open');

    ctx.el.innerHTML = `
      <div class="ovl">
        <div class="ovl-top">
          <div class="ovl-meter" role="meter" aria-valuemin="0" aria-valuemax="100" aria-label="${tr('Overload-Pegel', 'Overload level')}"><i></i><span>0%</span></div>
        </div>
        <div class="ovl-main">
          <button class="ovl-start" data-k="start">${icon('bolt')}<span>${tr('STARTEN', 'START')}</span></button>
          <div class="ovl-ctrl">
            <label for="ovl-level">${tr('Stufe', 'Level')} <b data-k="lvl">1</b></label>
            <input type="range" min="1" max="10" step="1" value="1" id="ovl-level">
            <button class="btn danger" data-k="chaos">${icon('bolt')}${tr('Chaos-Knopf', 'Chaos button')}</button>
          </div>
        </div>
        <div class="ovl-fx" data-k="fxlist"></div>
        <div class="ovl-games">
          <button class="btn" data-g="clickall">${tr('Klick alles', 'Click everything')}</button>
          <button class="btn" data-g="roulette">${tr('Reiz-Roulette', 'Stimulus roulette')}</button>
          <button class="btn" data-g="zoom">${tr('Endlos-Zoom', 'Endless zoom')}</button>
          <button class="btn" data-g="spam">${tr('Spam-Pop', 'Spam pop')}</button>
          <button class="btn" data-g="errors">${tr('Systemfehler', 'System errors')}</button>
        </div>
        <div class="ovl-foot">
          <span>${mild ? tr('Entschärfte Variante aktiv', 'Toned-down variant active') : state.settings.strobeFree ? tr('Strobe-frei an', 'Strobe-free on') : tr('Echtes Chaos an (max. 2,5 Blitze/s)', 'Real chaos on (max 2.5 flashes/s)')}</span>
          <span data-k="dbg"></span>
        </div>
      </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const desk = document.getElementById('desktop');
    const errRoot = document.getElementById('overlay-root');

    let running = false, level = 1, meter = 0, melting = false, game = null;
    let fx = null, audio = null;
    let spamWins = [];
    let lastShout = 0;

    const slider = ctx.el.querySelector('#ovl-level');
    const fill = () => slider.style.setProperty('--fill', `${((slider.value - 1) / 9) * 100}%`);
    fill();

    const renderFx = () => {
      $('fxlist').innerHTML = EFFECTS.map((e) => {
        const active = running && (fx?.st.forced ? fx.st.forced.has(e.id) : level >= e.min) && !(mild && ['shake', 'zoom', 'glitch', 'flash', 'wave', 'rgb'].includes(e.id));
        return `<span class="${active ? 'on' : ''}">${tr(e.de, e.en)}</span>`;
      }).join('');
    };
    renderFx();

    function setLevel(l) {
      level = Math.max(1, Math.min(10, l));
      slider.value = String(level);
      fill();
      $('lvl').textContent = level;
      fx?.setLevel(level);
      audio?.setLevel(level);
      if (level >= 10) unlock('overload_10');
      renderFx();
      ctx.win.el.style.setProperty('--ovl-heat', String(level / 10));
    }

    function start() {
      if (running) return;
      if (!audioReady()) sfx.click();
      running = true;
      fx = createOverloadFX(desk, { mild });
      fx.setLevel(level);
      audio = createOverloadAudio({ onBeat, onBar });
      audio.setLevel(level);
      audio.start();
      desk.classList.add('is-overloaded');
      $('start').classList.add('is-on');
      $('start').querySelector('span').textContent = tr('STOPP', 'STOP');
      sfx.riser(1);
      shake(0.4);
      haptic('heavy');
      renderFx();
    }

    function stop(silent = false) {
      if (!running) return;
      running = false;
      audio?.stop();
      fx?.destroy();
      fx = null;
      desk.classList.remove('is-overloaded');
      setBgBoost(0);
      setHysteria(0);
      setExtraCursors([]);
      stopShake();
      $('start')?.classList.remove('is-on');
      const s = $('start')?.querySelector('span');
      if (s) s.textContent = tr('STARTEN', 'START');
      if (!silent) sfx.whoosh(false);
      killSpamWindows();
      renderFx();
    }

    function onBeat(n) {
      if (!running || !fx) return;
      fx.onBeat(n);
      if (level >= 9 && n % 2 === 0) bus.emit('overload:shout');
      // windows that multiply
      if (level >= 7 && n % 8 === 0 && spamWins.length < (level - 5) * 2 && !mild && !isMobile()) spawnSpamWindow();
      if (level >= 8 && n % 16 === 8 && !mild) fakeError(errRoot);
    }
    function onBar(bar) {
      if (!running) return;
      if (level >= 7 && !mild) setExtraCursors(Array.from({ length: Math.min(12, (level - 6) * 3) }, (_, i) => ({ dx: Math.cos(i * 2.4) * (40 + i * 12), dy: Math.sin(i * 2.4) * (40 + i * 12) })));
      else setExtraCursors([]);
      if (bar % 4 === 0 && level >= 5) addXP(level, null, true);
    }

    function spawnSpamWindow() {
      const titles = [tr('Kopie', 'Copy'), tr('Noch eine Kopie', 'Another copy'), tr('Kopie (2)', 'Copy (2)'), tr('Wer hat mich geöffnet?', 'Who opened me?'), tr('Hallo', 'Hello')];
      const w = openWindow({
        appId: 'overload-spam',
        title: titles[spamWins.length % titles.length],
        iconName: 'overload',
        width: 220 + Math.random() * 120,
        height: 140 + Math.random() * 80,
        x: Math.random() * (innerWidth - 300),
        y: 50 + Math.random() * (innerHeight - 300),
        className: 'is-spam',
        noClose: spamWins.length % 4 === 3,
        resizable: false,
      });
      w.body.innerHTML = `<div class="spam-win"><b>${spamWins.length + 1}</b><span>${tr('Ich vermehre mich.', 'I multiply.')}</span></div>`;
      w.refused = 0;
      spamWins.push(w);
      w.cleanups.push(bus.on('window:refuse', (rw) => { if (rw === w && ++w.refused >= 3) closeWindow(w, { force: true }); }));
    }
    function killSpamWindows() {
      for (const w of spamWins) closeWindow(w, { force: true, silent: true });
      spamWins = [];
    }

    function bumpMeter(v) {
      if (!running || melting) return;
      meter = Math.min(100, meter + v);
      if (meter >= 100) meltdown();
    }

    async function meltdown() {
      if (melting) return;
      melting = true;
      stat('meltdowns');
      state.overload.meltdowns++;
      save();
      bus.emit('overload:meltdown');
      meltdownSound();
      haptic('meltdown');
      setHysteria(1);
      audio?.hardStop();
      // windows fall apart with gravity
      const wins = allWindows().filter((w) => !w.minimized);
      wins.forEach((w, i) => {
        w.el.classList.add('is-melting');
        w.el.style.setProperty('--fall-d', `${0.6 + Math.random() * 0.8}s`);
        w.el.style.setProperty('--fall-r', `${(Math.random() - 0.5) * 70}deg`);
        w.el.style.setProperty('--fall-delay', `${i * 0.08}s`);
      });
      document.body.classList.add('is-meltdown');
      const melt = document.createElement('div');
      melt.className = 'melt';
      melt.innerHTML = Array.from({ length: 24 }, (_, i) => `<i style="--i:${i};--d:${(0.8 + Math.random() * 1.6).toFixed(2)}s;--c:${['#d7ff3a', '#ff5a1f', '#ff2e88', '#5ad1ff', '#f1eadb'][i % 5]}"></i>`).join('');
      document.body.appendChild(melt);
      shake(1);
      confetti(innerWidth / 2, innerHeight / 2, 200);
      await new Promise((r) => setTimeout(r, 2600));
      stop(true);
      wins.forEach((w) => { w.el.classList.remove('is-melting'); });
      melt.remove();
      document.body.classList.remove('is-meltdown');
      // reboot screen
      const rb = document.createElement('div');
      rb.className = 'calm-screen reboot';
      rb.innerHTML = `<div><pre>${tr('GEHIRN WIRD NEU GESTARTET ...\nPrüfe Restverstand ......... 12%\nSammle Pixel ein ........... OK\nMaskottchen wiederbeleben .. OK', 'REBOOTING BRAIN ...\nChecking remaining sense ... 12%\nCollecting pixels .......... OK\nReviving mascot ............ OK')}</pre><h2>${tr('Gehirn gegrillt.', 'Brain grilled.')}</h2><p>+300 XP · +120 Kicks</p></div>`;
      document.body.appendChild(rb);
      sfx.boot();
      await new Promise((r) => setTimeout(r, 2200));
      rb.remove();
      unlock('meltdown');
      addXP(300);
      addKicks(120);
      bus.emit('overload:reboot');
      meter = 0;
      melting = false;
      setLevel(1);
    }

    slider.addEventListener('input', () => { setLevel(Number(slider.value)); sfx.gear(0.4 + level / 10); if (!running) start(); });
    $('start').addEventListener('click', () => { running ? stop() : start(); });
    $('chaos').addEventListener('click', (e) => {
      if (!running) start();
      setLevel(10);
      bumpMeter(15);
      sfx.drop();
      shake(1);
      burst(e.clientX, e.clientY, { count: 60, speed: 700, shape: 'mix', life: 1 });
      confetti(innerWidth / 2, innerHeight / 3, 120);
      bus.emit('overload:shout');
    });

    const games = { clickall: clickAll, roulette, zoom: endlessZoom, spam: spamPop };
    ctx.el.querySelector('.ovl-games').addEventListener('click', (e) => {
      const g = e.target.closest('[data-g]')?.dataset.g;
      if (!g) return;
      sfx.click();
      if (g === 'errors') {
        if (!running) start();
        for (let i = 0; i < 4; i++) setTimeout(() => fakeError(errRoot), i * 180);
        setTimeout(() => fakeBsod(errRoot), 1200);
        return;
      }
      if (!running) start();
      game?.end();
      game = games[g]({ fx, onHit: (v) => bumpMeter(v * 0.15), onEnd: () => { game = null; } });
    });

    // Every click anywhere while running pushes the meter and escalates a bit.
    const onAnyClick = (e) => {
      if (!running) return;
      stat('overload_clicks');
      bumpMeter(0.35 + level * 0.06);
      if (level >= 4 && Math.random() < 0.3) burst(e.clientX, e.clientY, { count: 6 + level, speed: 200 + level * 30, shape: 'mix', life: 0.5 });
      const now = performance.now();
      if (now - lastShout > 4000 && Math.random() < 0.15) { lastShout = now; bus.emit('overload:shout'); }
    };
    ctx.listen(document, 'pointerdown', onAnyClick);

    // meter rises with time, faster at higher levels
    ctx.loop((dt) => {
      if (running && fx) {
        fx.frame(dt);
        if (!melting) bumpMeter(dt * (0.15 + level * 0.12) * (mild ? 0.5 : 1));
        setHysteria(Math.min(1, (level / 10) * 0.7 + meter / 300));
        setBgBoost(level / 10);
      }
      const m = ctx.el.querySelector('.ovl-meter');
      if (m) {
        m.querySelector('i').style.width = `${meter}%`;
        m.querySelector('span').textContent = `${Math.floor(meter)}%`;
        m.setAttribute('aria-valuenow', String(Math.floor(meter)));
        m.classList.toggle('hot', meter > 80);
      }
      if (running) $('dbg').textContent = `${tr('Blitze/s', 'flashes/s')}: ${flashesLastSecond()}`;
    });

    ctx.on('panic', () => { game?.end(); stop(true); meter = 0; });
    ctx.onClose(() => { game?.end(); stop(true); document.querySelectorAll('.fake-error, .bsod').forEach((x) => x.remove()); });
  },
};
