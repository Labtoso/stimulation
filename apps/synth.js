import { tr } from '../core/i18n.js';
import { colors } from '../core/colors.js';
import { sfx } from '../audio/sfx.js';
import { inst, sequencer, note } from '../audio/music.js';
import { getAnalyser, audioReady, getCtx } from '../audio/engine.js';
import { burst } from '../fx/particles.js';
import { haptic } from '../fx/juice.js';
import { stat, unlock } from '../core/game.js';
import { icon } from '../assets/icons.js';

// 16 pads plus a two-octave keyboard, and a 2-bar looper that quantizes to 16ths.

const BPM = 110;
const STEPS = 32;
const ROOT = 130.81; // C3
const SCALE = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 22, 24];
const KEYMAP = 'awsedftgzhujkolpöä';

const PADS = [
  { de: 'Kick', en: 'Kick', play: (t) => inst.kick(t) },
  { de: 'Snare', en: 'Snare', play: (t) => inst.snare(t) },
  { de: 'Klatsch', en: 'Clap', play: (t) => inst.clap(t) },
  { de: 'Hat', en: 'Hat', play: (t) => inst.hat(t, 'music', 1.2) },
  { de: 'Bass C', en: 'Bass C', play: (t) => inst.bass(t, note(ROOT / 2, 0), 0.3) },
  { de: 'Bass Es', en: 'Bass Eb', play: (t) => inst.bass(t, note(ROOT / 2, 3), 0.3) },
  { de: 'Bass F', en: 'Bass F', play: (t) => inst.bass(t, note(ROOT / 2, 5), 0.3) },
  { de: 'Bass G', en: 'Bass G', play: (t) => inst.bass(t, note(ROOT / 2, 7), 0.3) },
  { de: 'Akkord i', en: 'Chord i', play: (t) => [0, 3, 7].forEach((n) => inst.pluck(t, note(ROOT * 2, n))) },
  { de: 'Akkord VI', en: 'Chord VI', play: (t) => [-4, 0, 3].forEach((n) => inst.pluck(t, note(ROOT * 2, n))) },
  { de: 'Akkord III', en: 'Chord III', play: (t) => [3, 7, 10].forEach((n) => inst.pluck(t, note(ROOT * 2, n))) },
  { de: 'Akkord VII', en: 'Chord VII', play: (t) => [-2, 2, 5].forEach((n) => inst.pluck(t, note(ROOT * 2, n))) },
  { de: 'Offen', en: 'Open hat', play: (t) => inst.hat(t, 'music', 1, true) },
  { de: 'Laser', en: 'Laser', play: () => { sfx.whoosh(false, 0.12); sfx.blip(24, 0.08, 'music'); } },
  { de: 'Rassel', en: 'Ratchet', play: () => sfx.ratchet(6, 'music') },
  { de: 'Drop', en: 'Drop', play: () => sfx.drop() },
];

export default {
  size: [740, 520],
  minW: 360,
  mount(ctx) {
    ctx.el.innerHTML = `
      <div class="synth">
        <div class="s-top">
          <button class="btn sm" data-k="rec">${icon('rec')}<span>${tr('Aufnehmen', 'Record')}</span></button>
          <button class="btn sm" data-k="play">${icon('play')}<span>Loop</span></button>
          <button class="btn sm" data-k="metro" aria-pressed="false">${tr('Metronom', 'Metronome')}</button>
          <button class="btn sm" data-k="clear">${tr('Löschen', 'Clear')}</button>
          <div class="s-steps" data-k="steps">${Array.from({ length: STEPS }, (_, i) => `<i class="${i % 4 === 0 ? 'beat' : ''}"></i>`).join('')}</div>
        </div>
        <canvas class="s-viz" data-k="viz"></canvas>
        <div class="s-pads" data-k="pads">${PADS.map((p, i) => `<button class="s-pad r${Math.floor(i / 4)}" data-i="${i}"><span>${tr(p.de, p.en)}</span></button>`).join('')}</div>
        <div class="s-keys" data-k="keys">${SCALE.map((n, i) => `<button class="s-key" data-n="${n}"><span>${KEYMAP[i] ? KEYMAP[i].toUpperCase() : ''}</span></button>`).join('')}</div>
      </div>`;
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);

    let loop = []; // { step, type: 'pad'|'key', v }
    let recording = false, looping = false, metro = false, cur = -1;
    const stepEls = [...$('steps').children];
    let notes = 0;

    const seq = sequencer({
      bpm: BPM,
      onStep: (i, t) => {
        const s = i % STEPS;
        cur = s;
        setTimeout(() => stepEls.forEach((el, k) => el.classList.toggle('on', k === s)), Math.max(0, (t - getCtx().currentTime) * 1000));
        if (metro && s % 4 === 0) sfx.blip(s % 16 === 0 ? 24 : 19, 0.04, 'music');
        if (looping) for (const ev of loop) if (ev.step === s) trigger(ev.type, ev.v, t, false);
      },
    });
    ctx.onClose(() => seq.stop());
    ctx.on('window:minimize', (w) => { if (w === ctx.win) seq.stop(); });
    ctx.on('window:restore', (w) => { if (w === ctx.win && (looping || metro)) ensureSeq(); });

    function ensureSeq() { if (!seq.running) seq.start(); }

    function trigger(type, v, t, live = true) {
      if (!audioReady()) return;
      if (type === 'pad') PADS[v].play(t);
      else inst.lead(t ?? 0, note(ROOT * 2, v), 0.22, 'music', 1.4);
      const el = type === 'pad' ? ctx.el.querySelector(`.s-pad[data-i="${v}"]`) : ctx.el.querySelector(`.s-key[data-n="${v}"]`);
      if (el) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
      if (live) {
        notes++;
        if (notes % 10 === 0) stat('synth_notes', 10);
        haptic('tap');
        if (el) { const r = el.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, { count: 6, speed: 140, life: 0.35, size: 2.5 }); }
        if (recording && cur >= 0) {
          loop.push({ step: cur, type, v });
          if (!state.loopUnlocked) { state.loopUnlocked = true; unlock('synth_loop'); }
        }
      }
    }
    const state = {};

    $('pads').addEventListener('pointerdown', (e) => { const b = e.target.closest('.s-pad'); if (b) trigger('pad', Number(b.dataset.i)); });
    $('keys').addEventListener('pointerdown', (e) => { const b = e.target.closest('.s-key'); if (b) trigger('key', Number(b.dataset.n)); });
    ctx.listen(window, 'keydown', (e) => {
      if (e.repeat || !ctx.win.el.classList.contains('is-focused') || e.altKey || e.ctrlKey || e.metaKey) return;
      const i = KEYMAP.indexOf(e.key.toLowerCase());
      if (i >= 0 && i < SCALE.length) { trigger('key', SCALE[i]); e.preventDefault(); }
      const d = '1234567890'.indexOf(e.key);
      if (d >= 0) trigger('pad', d);
    });

    $('rec').addEventListener('click', () => {
      recording = !recording;
      $('rec').setAttribute('aria-pressed', String(recording));
      ensureSeq();
      if (recording) { looping = true; $('play').setAttribute('aria-pressed', 'true'); }
      sfx.toggle(recording);
    });
    $('play').addEventListener('click', () => {
      looping = !looping;
      $('play').setAttribute('aria-pressed', String(looping));
      if (looping) ensureSeq();
      else if (!metro) { seq.stop(); stepEls.forEach((el) => el.classList.remove('on')); }
      sfx.click();
    });
    $('metro').addEventListener('click', () => {
      metro = !metro;
      $('metro').setAttribute('aria-pressed', String(metro));
      if (metro) ensureSeq(); else if (!looping) seq.stop();
      sfx.click();
    });
    $('clear').addEventListener('click', () => { loop = []; sfx.whoosh(false); });

    const viz = $('viz');
    const vctx = viz.getContext('2d');
    const data = new Uint8Array(256);
    ctx.loop(() => {
      const r = viz.getBoundingClientRect();
      if (viz.width !== Math.round(r.width * 2)) { viz.width = Math.round(r.width * 2); viz.height = Math.round(r.height * 2); }
      const W = viz.width, H = viz.height;
      vctx.clearRect(0, 0, W, H);
      const an = getAnalyser();
      if (!an) return;
      an.getByteFrequencyData(data);
      const n = 64;
      const bw = W / n;
      const accent = colors['accent'];
      vctx.fillStyle = accent;
      for (let i = 0; i < n; i++) {
        const vv = data[Math.floor(i * 1.6)] / 255;
        const h = Math.max(2, vv * H);
        vctx.globalAlpha = 0.35 + vv * 0.65;
        vctx.fillRect(i * bw + 1, H - h, bw - 2, h);
      }
      vctx.globalAlpha = 1;
    });
  },
};
