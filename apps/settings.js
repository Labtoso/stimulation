import { state, setSetting, resetAll, save } from '../core/store.js';
import { tr } from '../core/i18n.js';
import { owns, shopItems } from '../core/game.js';
import { sfx } from '../audio/sfx.js';
import { burst, confetti } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic } from '../fx/juice.js';
import { modal } from '../ui/shell.js';

const juiceLabels = [
  ['Trocken wie Knäckebrot', 'Dry as a cracker'], ['Fast nichts', 'Barely anything'], ['Ein Hauch', 'A hint'], ['Dezent', 'Subtle'],
  ['Angenehm', 'Pleasant'], ['Saftig', 'Juicy'], ['Sehr saftig', 'Very juicy'], ['Normal (für uns)', 'Normal (for us)'],
  ['Tropft schon', 'Dripping'], ['Klebrig', 'Sticky'], ['Absurd', 'Absurd'], ['ELF', 'ELEVEN'],
];

export default {
  size: [520, 600],
  mount(ctx) {
    const s = state.settings;
    const themes = [['default', tr('Dunkel', 'Dark')], ['terminal', 'Terminal'], ['paper', tr('Papier', 'Paper')], ['contrast', tr('Kontrast', 'Contrast')], ['signal', 'Signal']];
    const cursors = [['default', tr('Normal', 'Normal')], ['comet', tr('Komet', 'Comet')], ['blob', tr('Glibber', 'Goo')], ['cross', tr('Kreuz', 'Cross')]];
    const packs = [['default', tr('Standard', 'Default')], ['wood', tr('Holz', 'Wood')], ['crystal', tr('Kristall', 'Crystal')], ['typewriter', tr('Tipp', 'Type')]];
    ctx.el.innerHTML = `
      <div class="pad settings">
        <section>
          <h3>Juice</h3>
          <p class="hint">${tr('Skaliert alle Effekte. 0 ist Steuererklärung, 11 ist Kindergeburtstag auf Zucker.', 'Scales every effect. 0 is a tax return, 11 is a sugar-high birthday party.')}</p>
          <div class="juice-row"><input type="range" min="0" max="11" step="1" id="s-juice" aria-label="Juice"><output id="s-juice-out" class="juice-out"></output></div>
        </section>
        <section>
          <h3>${tr('Ton', 'Sound')}</h3>
          <div class="row"><label for="s-vol">${tr('Lautstärke', 'Volume')}</label><input type="range" min="0" max="1" step="0.01" id="s-vol"></div>
          <div class="row"><span>${tr('Stumm', 'Mute')}</span><button class="switch" role="switch" id="s-mute"></button></div>
          <div class="row"><span>${tr('Klick-Sound', 'Click sound')}</span><div class="seg" id="s-pack">${packs.map(([k, l]) => `<button data-v="${k}" data-lock="${k === 'default' ? '' : 'sound:' + k}">${l}</button>`).join('')}</div></div>
          <div class="row"><span>${tr('Zappel quatscht mit Ton', 'Zappel talks with sound')}</span><button class="switch" role="switch" id="s-voice"></button></div>
        </section>
        <section>
          <h3>${tr('Aussehen', 'Look')}</h3>
          <div class="row wrap"><span>Theme</span><div class="seg" id="s-theme">${themes.map(([k, l]) => `<button data-v="${k}" data-lock="${k === 'default' ? '' : 'theme:' + k}">${l}</button>`).join('')}</div></div>
          <div class="row wrap"><span>Cursor</span><div class="seg" id="s-cursor">${cursors.map(([k, l]) => `<button data-v="${k}" data-lock="${k === 'default' ? '' : 'cursor:' + k}">${l}</button>`).join('')}</div></div>
          <div class="row"><span>${tr('CRT-Scanlines', 'CRT scanlines')}</span><button class="switch" role="switch" id="s-crt"></button></div>
          <div class="row"><span>${tr('Maskottchen', 'Mascot')}</span><button class="switch" role="switch" id="s-mascot"></button></div>
        </section>
        <section>
          <h3>${tr('Gerät', 'Device')}</h3>
          <div class="row"><span>${tr('Vibration', 'Haptics')}</span><button class="switch" role="switch" id="s-hap"></button></div>
          <div class="row"><span>${tr('Neigungssteuerung (Gyro)', 'Tilt control (gyro)')}</span><button class="switch" role="switch" id="s-gyro"></button></div>
          <div class="row"><span>${tr('Sprache', 'Language')}</span><div class="seg" id="s-lang"><button data-v="de">Deutsch</button><button data-v="en">English</button></div></div>
        </section>
        <section>
          <h3>Overload</h3>
          <div class="row"><span>${tr('Strobe-frei (empfohlen)', 'Strobe-free (recommended)')}</span><button class="switch" role="switch" id="s-strobe"></button></div>
          <p class="hint">${tr('Auch ohne Strobe-frei gibt es nie mehr als drei helle Wechsel pro Sekunde über große Flächen.', 'Even with strobe-free off there are never more than three bright changes per second over large areas.')}</p>
        </section>
        <section>
          <h3>Video Stimulation</h3>
          <div class="row"><span>${tr('Echte Videos von YouTube', 'Real videos from YouTube')}</span><button class="switch" role="switch" id="s-yt"></button></div>
          <p class="hint">${tr('Wenn an, lädt der Video-Feed den YouTube-Player. Dabei gehen Daten an Google. Aus heißt: nur die selbst gezeichneten Clips.', 'When on, the video feed loads the YouTube player, which sends data to Google. Off means drawn clips only.')}</p>
        </section>
        <section>
          <h3>System</h3>
          <div class="row wrap gap">
            <button class="btn" id="s-install">${tr('Als App installieren', 'Install as app')}</button>
            <button class="btn danger" id="s-reset">${tr('Alles zurücksetzen', 'Reset everything')}</button>
          </div>
          <p class="hint">${tr('Fortschritt liegt nur in deinem Browser (localStorage). Kein Server, kein Konto. YouTube lädt nur, wenn du es oben erlaubst.', 'Progress lives only in your browser (localStorage). No server, no account. YouTube only loads if you allow it above.')}</p>
          <p class="hint legal-links"><a href="https://labtoso.de/impressum/" target="_blank" rel="noopener">${tr('Impressum', 'Imprint')}</a><a href="https://labtoso.de/datenschutz/" target="_blank" rel="noopener">${tr('Datenschutz', 'Privacy')}</a></p>
        </section>
      </div>`;

    const $ = (q) => ctx.el.querySelector(q);
    const fill = (el) => el.style.setProperty('--fill', `${((el.value - el.min) / (el.max - el.min)) * 100}%`);

    const jr = $('#s-juice'), jo = $('#s-juice-out');
    jr.value = s.juice; fill(jr);
    const showJuice = () => { const [de, en] = juiceLabels[Number(jr.value)]; jo.textContent = `${jr.value} · ${tr(de, en)}`; };
    showJuice();
    let lastJ = Number(jr.value);
    jr.addEventListener('input', () => {
      const v = Number(jr.value);
      setSetting('juice', v);
      fill(jr); showJuice();
      if (v !== lastJ) {
        sfx.gear(0.5 + v / 11);
        const r = jr.getBoundingClientRect();
        burst(r.left + (v / 11) * r.width, r.top + 12, { count: 4 + v * 2, speed: 80 + v * 40, life: 0.4 + v * 0.04 });
        if (v === 11) { confetti(r.left + r.width, r.top, 60); shake(0.5); sfx.levelUp(); }
        lastJ = v;
      }
    });

    const vr = $('#s-vol');
    vr.value = s.volume; fill(vr);
    vr.addEventListener('input', () => { setSetting('volume', Number(vr.value)); fill(vr); });
    vr.addEventListener('change', () => sfx.pop(Math.round(Number(vr.value) * 10)));

    const sw = (id, key, invert = false, after) => {
      const el = $(id);
      const val = () => (invert ? !state.settings[key] : !!state.settings[key]);
      el.setAttribute('aria-checked', String(val()));
      el.addEventListener('click', () => {
        const nv = !val();
        setSetting(key, invert ? !nv : nv);
        el.setAttribute('aria-checked', String(nv));
        sfx.toggle(nv);
        haptic('click');
        after?.(nv);
      });
    };
    sw('#s-mute', 'muted');
    sw('#s-hap', 'haptics');
    sw('#s-mascot', 'mascot');
    sw('#s-strobe', 'strobeFree', false, (on) => {
      if (!on) {
        modal({
          warn: true,
          title: tr('Echtes Chaos?', 'Real chaos?'),
          body: `<p>${tr('Damit werden helle Flächen-Blitze im Overload erlaubt (weiterhin maximal 3 pro Sekunde). Bei Lichtempfindlichkeit oder Epilepsie bitte anlassen.', 'This allows bright full-area flashes in Overload (still at most 3 per second). Please keep it on if you are sensitive to light or have epilepsy.')}</p>`,
          actions: [
            { label: tr('Doch lieber sicher', 'Keep it safe'), value: 'safe', onClick: () => { setSetting('strobeFree', true); $('#s-strobe').setAttribute('aria-checked', 'true'); } },
            { label: tr('Ja, bewusst', 'Yes, on purpose'), kind: 'danger', value: 'ok' },
          ],
        });
      }
    });
    if (state.settings.mascotVoice === undefined) state.settings.mascotVoice = false;
    sw('#s-voice', 'mascotVoice');
    sw('#s-crt', 'crt');
    sw('#s-gyro', 'gyro', false, async (on) => {
      if (on && typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
        try {
          const r = await DeviceOrientationEvent.requestPermission();
          if (r !== 'granted') { setSetting('gyro', false); $('#s-gyro').setAttribute('aria-checked', 'false'); }
        } catch { setSetting('gyro', false); $('#s-gyro').setAttribute('aria-checked', 'false'); }
      }
    });

    const seg = (id, key) => {
      const host = $(id);
      const paint = () => host.querySelectorAll('button').forEach((b) => {
        b.setAttribute('aria-pressed', String(state.settings[key] === b.dataset.v || (!state.settings[key] && b.dataset.v === 'default')));
        const lock = b.dataset.lock;
        b.classList.toggle('is-locked', !!lock && !owns(lock));
        if (lock && !owns(lock)) b.title = tr('Im Shop freischalten', 'Unlock in the shop');
      });
      paint();
      host.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const lock = b.dataset.lock;
        if (lock && !owns(lock)) {
          sfx.denied();
          const item = shopItems.find((i) => i.id === lock);
          b.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 250 });
          ctx.win.el.dispatchEvent(new CustomEvent('locked', { detail: item }));
          return;
        }
        setSetting(key, b.dataset.v);
        sfx.click();
        paint();
      });
    };
    seg('#s-theme', 'theme');
    seg('#s-cursor', 'cursor');
    seg('#s-pack', 'clickPack');
    seg('#s-lang', 'lang');

    const yt = $('#s-yt');
    yt.setAttribute('aria-checked', String(state.video.consent === true));
    yt.addEventListener('click', () => {
      state.video.consent = state.video.consent !== true;
      save();
      yt.setAttribute('aria-checked', String(state.video.consent));
      sfx.toggle(state.video.consent);
    });

    $('#s-install').addEventListener('click', async () => {
      const p = window.__installPrompt;
      if (p) { p.prompt(); window.__installPrompt = null; }
      else modal({ title: tr('Installieren', 'Install'), body: `<p>${tr('Im Browser-Menü auf "Zum Startbildschirm" oder "App installieren" tippen. Auf dem iPhone: Teilen, dann "Zum Home-Bildschirm".', 'Use "Add to home screen" or "Install app" in the browser menu. On iPhone: Share, then "Add to Home Screen".')}</p>`, actions: [{ label: 'OK', kind: 'primary' }] });
    });
    $('#s-reset').addEventListener('click', () => {
      modal({
        warn: true,
        title: tr('Wirklich alles weg?', 'Really wipe everything?'),
        body: `<p>${tr('XP, Kicks, Achievements, Einstellungen. Alles. Zappel vergisst dich auch.', 'XP, Kicks, achievements, settings. Everything. Zappel forgets you too.')}</p>`,
        actions: [{ label: tr('Nein', 'No') }, { label: tr('Ja, alles löschen', 'Yes, wipe it'), kind: 'danger', onClick: resetAll }],
      });
    });
  },
};
