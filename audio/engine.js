import { state } from '../core/store.js';
import { bus } from '../core/bus.js';

// Master chain: buses -> master gain -> compressor -> soft clipper -> ceiling -> out.
// The ceiling never exceeds 0.85 and the compressor is set up as a brickwall-ish limiter,
// so stacking many layers in Overload cannot clip or get painfully loud.

let ctx = null;
let master, comp, clip, ceiling, analyser;
const buses = {};
let noiseBuf = null;
let started = false;

export function audioReady() { return started && ctx && ctx.state === 'running'; }
export function getCtx() { return ctx; }
export function getBus(name) { return buses[name] || buses.sfx; }
export function getAnalyser() { return analyser; }

function makeClipCurve(amount = 2.2) {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}

export function unlockAudio() {
  if (started) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = 0;

  comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 4;
  comp.ratio.value = 20;
  comp.attack.value = 0.002;
  comp.release.value = 0.12;

  clip = ctx.createWaveShaper();
  clip.curve = makeClipCurve();
  clip.oversample = '2x';

  ceiling = ctx.createGain();
  ceiling.gain.value = 0.8;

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

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  started = true;
  applyVolume(true);
  if (ctx.state === 'suspended') ctx.resume();
  bus.emit('audio:ready');
  return ctx;
}

export function noise() { return noiseBuf; }

// Volume always ramps up from silence instead of jumping.
export function applyVolume(fromZero = false) {
  if (!started) return;
  const target = state.settings.muted ? 0 : Math.pow(state.settings.volume, 1.6);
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
