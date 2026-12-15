import { inst, sequencer, note } from './music.js';
import { sfx, tone, hiss } from './sfx.js';
import { setBusLevel, getCtx } from './engine.js';

// Overload soundtrack. Layers switch on with the level; tempo climbs; every
// 8 bars a riser into a bass drop. Everything runs on the "overload" bus,
// which fades in over a few seconds and sits behind the master limiter.

const ROOT = 55;
const PROG = [0, 0, -4, -2, 0, 3, -4, -5];

export function createOverloadAudio({ onBeat, onBar }) {
  let level = 1;
  let climb = 0;
  const seq = sequencer({
    bpm: 124,
    onStep: (i, t) => {
      const s = i % 16;
      const bar = Math.floor(i / 16);
      const chord = PROG[bar % PROG.length];
      const L = level;
      const rel = Math.max(0, t - getCtx().currentTime);
      if (s % 4 === 0) {
        setTimeout(() => onBeat?.(i / 4), rel * 1000);
        if (s === 0) setTimeout(() => onBar?.(bar), rel * 1000);
      }
      const B = 'overload';
      // drums
      if (s % 4 === 0) inst.kick(t, B, 1);
      if (L >= 1 && s % 2 === 1) inst.hat(t, B, 0.6 + L * 0.04);
      if (L >= 4 && (s === 4 || s === 12)) inst.clap(t, B, 1);
      if (L >= 7 && s % 4 === 3) inst.snare(t, B, 0.5);
      if (L >= 9 && s % 2 === 0) inst.hat(t, B, 0.8, s % 8 === 6);
      // bass
      if (L >= 2 && s % 2 === 0) inst.bass(t, note(ROOT, chord + (s % 8 === 6 ? 12 : 0)), 0.1, B, 0.9);
      // rising arpeggio, climbs an octave over 4 bars
      if (L >= 3) {
        const arp = [0, 3, 7, 12, 15, 19, 24, 19];
        const div = L >= 8 ? 1 : 2;
        if (s % div === 0) inst.lead(t, note(ROOT * 4, chord + arp[(s / div) % arp.length] + Math.floor((bar % 4) * 3)), 0.07, B, 0.7 + L * 0.03);
      }
      if (L >= 7 && s % 4 === 2) inst.lead(t, note(ROOT * 8, chord + [7, 10, 12, 15][(s / 4) | 0]), 0.09, B, 0.5);
      // ratchets
      if (L >= 6 && s === 14 && bar % 2 === 1) sfx.ratchet(8, B);
      // riser into drop every 8 bars
      if (L >= 5 && bar % 8 === 6 && s === 0) sfx.riser((60 / seq.bpm) * 8, B);
      if (L >= 5 && bar % 8 === 0 && s === 0 && bar > 0) { tone({ freq: 110, slide: 0.25, a: 0.01, d: 1, vol: 0.5, when: rel, bus: B }); hiss({ a: 0.01, d: 0.7, vol: 0.2, freq: 400, sweep: 0.2, q: 0.7, when: rel, bus: B }); }
      // endlessly climbing combo tone
      if (L >= 9 && s % 4 === 0) { climb++; tone({ freq: 220 * Math.pow(2, ((climb % 36) / 12)), type: 'square', d: 0.06, vol: 0.04, filter: 3500, when: rel, bus: B }); }
      // chord stabs at 10
      if (L >= 10 && (s === 0 || s === 6 || s === 10)) [0, 3, 7, 10].forEach((n) => tone({ freq: note(ROOT * 4, chord + n), type: 'sawtooth', d: 0.12, vol: 0.03, filter: 2500, when: rel, bus: B }));
    },
  });

  return {
    start() {
      setBusLevel('overload', 0, 0.01);
      const ok = seq.start();
      setBusLevel('overload', 1, 4);
      return ok;
    },
    stop() { setBusLevel('overload', 0, 0.3); setTimeout(() => seq.stop(), 350); },
    hardStop() { seq.stop(); setBusLevel('overload', 0, 0.02); },
    setLevel(l) { level = l; seq.bpm = 118 + l * 7; },
    get running() { return seq.running; },
  };
}

export function meltdownSound() {
  const B = 'overload';
  tone({ freq: 880, slide: 0.05, a: 0.01, d: 2.4, vol: 0.18, type: 'sawtooth', filter: 3000, bus: B });
  tone({ freq: 440, slide: 0.06, a: 0.01, d: 2.4, vol: 0.14, type: 'square', filter: 2000, bus: B });
  hiss({ a: 0.05, d: 2.2, vol: 0.25, freq: 6000, sweep: 0.03, q: 0.7, bus: B });
  sfx.drop();
}
