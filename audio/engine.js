import { state } from '../core/store.js';
import { bus } from '../core/bus.js';

// Master chain: buses -> master gain -> compressor -> soft clipper -> ceiling -> out.
// The ceiling never exceeds 0.85 and the compressor is set up as a brickwall-ish limiter,
// so stacking many layers in Overload cannot clip or get painfully loud.

let ctx = null;
let master, comp, clip, ceiling, analyser, verbIn;
const buses = {};
let noiseBuf = null;
let started = false;

export function audioReady() { return started && ctx && ctx.state === 'running'; }
export function getCtx() { return ctx; }
export function getBus(name) { return buses[name] || buses.sfx; }
export function getAnalyser() { return analyser; }
export function getSend() { return verbIn; }

// Small bright room: stereo noise with an exponential tail that gets darker as
// it decays, plus a few early reflections. Built once, used by every sound.
function makeImpulse(dur = 1.6) {
  const rate = ctx.sampleRate;
  const len = Math.floor(rate * dur);
  const buf = ctx.createBuffer(2, len, rate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const k = 0.9 - t * 0.75;
      lp += (Math.random() * 2 - 1 - lp) * k;
      d[i] = lp * Math.pow(1 - t, 3.2);
    }
    for (const [ms, g] of [[11, 0.5], [19, 0.35], [29, 0.28], [41, 0.2]]) {
      const at = Math.floor(rate * (ms + ch * 3) / 1000);
      if (at < len) d[at] += g * (ch ? -1 : 1);
    }
  }
  return buf;
}

function makeClipCurve(amount = 2.2) {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

// iOS mutes Web Audio while the ringer switch is on silent unless the page
// holds a "playback" audio session. Newer Safari has navigator.audioSession,
// older ones switch over when an <audio> element plays, so we loop a tiny
// silent WAV once on the first gesture.
let silentEl = null;
function silentWav() {
  const rate = 8000, n = 800;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
function iosSession() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* not supported */ }
  if (!silentEl) {
    silentEl = document.createElement('audio');
    silentEl.setAttribute('playsinline', '');
    silentEl.loop = true;
    silentEl.src = silentWav();
    silentEl.volume = 0.01;
  }
  silentEl.play().catch(() => {});
}

export function unlockAudio() {
  iosSession();
  if (started) {
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = 0;

  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.knee.value = 8;
  comp.ratio.value = 12;
  comp.attack.value = 0.003;
  comp.release.value = 0.15;

  clip = ctx.createWaveShaper();
  clip.curve = makeClipCurve(1.5);
  clip.oversample = 'none';

  ceiling = ctx.createGain();
  ceiling.gain.value = 0.9;

  analyser = ctx.createAnalyser();
  analyser.fftSize = 512;

  master.connect(comp).connect(clip).connect(ceiling);
  ceiling.connect(analyser);
  ceiling.connect(ctx.destination);

  for (const name of ['sfx', 'ui', 'music', 'overload', 'ambient']) {
    const g = ctx.createGain();
    g.gain.value = name === 'ui' ? 0.7 : 1;
    g.connect(master);
    buses[name] = g;
  }

  verbIn = ctx.createGain();
  const pre = ctx.createDelay(0.1);
  pre.delayTime.value = 0.016;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 280;
  const conv = ctx.createConvolver();
  conv.buffer = makeImpulse();
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  verbIn.connect(pre).connect(hp).connect(conv).connect(wet).connect(master);

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  started = true;
  applyVolume(true);
  // A short blip from a buffer source is what finally unlocks some mobile browsers.
  const b = ctx.createBufferSource();
  b.buffer = ctx.createBuffer(1, 1, 22050);
  b.connect(ctx.destination);
  b.start(0);
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  ctx.onstatechange = () => bus.emit('audio:state', ctx.state);
  bus.emit('audio:ready');
  return ctx;
}

// Keep trying on every kind of gesture: Safari only counts touchend/click,
// Chrome already accepts pointerdown. Also resume after the tab comes back.
const kick = () => { if (!started || ctx.state !== 'running') unlockAudio(); };
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, kick, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && started && ctx.state !== 'running') ctx.resume().catch(() => {}); });

export function noise() { return noiseBuf; }

// Volume always ramps up from silence instead of jumping.
export function applyVolume(fromZero = false) {
  if (!started) return;
  // Makeup gain in front of the limiter: individual sounds are mixed quietly so
  // dozens can overlap, this brings the sum back up, the limiter caps the peaks.
  const target = state.settings.muted ? 0 : Math.pow(state.settings.volume, 1.2) * 2.5;
  const now = ctx.currentTime;
  master.gain.cancelScheduledValues(now);
  if (fromZero) master.gain.setValueAtTime(0, now);
  else master.gain.setValueAtTime(master.gain.value, now);
  master.gain.linearRampToValueAtTime(target, now + (fromZero ? 2.5 : 0.25));
}

export function setBusLevel(name, value, time = 0.3) {
  if (!started || !buses[name]) return;
  const p = buses[name].gain;
  p.cancelScheduledValues(ctx.currentTime);
  p.setValueAtTime(p.value, ctx.currentTime);
  p.linearRampToValueAtTime(value, ctx.currentTime + time);
}

// Hard stop for the panic button: everything to zero within ~80 ms, then bring
// the shared buses back at a calm level while the overload bus stays silent.
export function panicSilence() {
  if (!started) return;
  const now = ctx.currentTime;
  for (const [name, g] of Object.entries(buses)) {
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + 0.08);
    if (name !== 'overload') g.gain.linearRampToValueAtTime(name === 'ui' ? 0.7 : 1, now + 1.5);
  }
  bus.emit('audio:panic');
}

bus.on('settings', ({ key }) => {
  if (key === 'volume' || key === 'muted') applyVolume();
});
