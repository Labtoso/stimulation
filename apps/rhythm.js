import { makeCanvas } from '../core/apps.js';
import { tr } from '../core/i18n.js';
import { sfx } from '../audio/sfx.js';
import { getCtx, audioReady } from '../audio/engine.js';
import { inst, sequencer, note } from '../audio/music.js';
import { burst, floatText } from '../fx/particles.js';
import { shake } from '../fx/shake.js';
import { haptic, juice } from '../fx/juice.js';
import { addXP, stat, unlock, submitScore } from '../core/game.js';

// Four lanes, notes generated from the same pattern that drives the synth band,
// so every note sits on a real beat. Keys D F J K or tap the lanes.

const KEYS = ['d', 'f', 'j', 'k'];
const SONGS = [
  { name: 'Knusperkeks', bpm: 104, root: 110, prog: [0, 0, 5, 3], seed: 3 },
  { name: 'Turbo Tante', bpm: 124, root: 98, prog: [0, 7, 5, 10], seed: 11 },
  { name: 'Mitternachtssnack', bpm: 92, root: 123.47, prog: [0, 3, 8, 7], seed: 23 },
];

function rng(seed) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; }

export default {
  size: [480, 620],
  mount(ctx) {
    const v = makeCanvas(ctx);
    const ui = document.createElement('div');
    ui.className = 'app-toolbar';
    ui.innerHTML = `<span class="chip-stat">${tr('Punkte', 'Score')} <b data-k="score">0</b></span><span class="chip-stat">Combo <b data-k="combo">0</b></span><span class="spacer"></span><button class="btn sm" data-k="song"></button>`;
    ctx.el.appendChild(ui);
    const overlay = document.createElement('div');
    overlay.className = 'center-msg';
    ctx.el.appendChild(overlay);
    const $ = (k) => ui.querySelector(`[data-k="${k}"]`);

    let songI = 0;
    let notes = [], hits = [], seq = null, startT = 0, endT = 0;
    let score = 0, combo = 0, perfectRun = 0, playing = false;
    const laneFlash = [0, 0, 0, 0];
    const judge = [];
    let pulse = 0;
    const TRAVEL = 1.6;

    const setSongLabel = () => { $('song').textContent = `${tr('Song', 'Song')}: ${SONGS[songI].name}`; };
    setSongLabel();
    const showMenu = (title, sub) => {
      overlay.style.display = '';
      overlay.innerHTML = `<div><h3>${title}</h3><p>${sub}</p><button class="btn primary" data-k="go">${tr('Los', 'Go')}</button></div>`;
      overlay.querySelector('[data-k="go"]').addEventListener('click', start);
    };
    showMenu('Rhythm Tap', tr('Tasten D F J K oder auf die Spuren tippen.', 'Keys D F J K or tap the lanes.'));

    $('song').addEventListener('click', () => { if (playing) return; songI = (songI + 1) % SONGS.length; setSongLabel(); sfx.click(); });

    function start() {
      if (!audioReady()) { sfx.denied(); return; }
      overlay.style.display = 'none';
      const song = SONGS[songI];
      const r = rng(song.seed);
      notes = []; score = 0; combo = 0; perfectRun = 0;
      $('score').textContent = '0'; $('combo').textContent = '0';
      const bars = 16;
      const spb = 60 / song.bpm / 4;
      const pattern = [];
      // Build a chart: 1 bar count-in, then notes on kicks, snares and some offbeats.
      for (let b = 1; b < bars; b++) {
        const density = b < 4 ? 0.25 : b < 10 ? 0.45 : 0.62;
        for (let s = 0; s < 16; s++) {
          const strong = s % 4 === 0;
          if (strong || (s % 2 === 0 && r() < density) || (r() < density * 0.25)) {
            const lane = strong ? (s / 4 + b) % 4 : Math.floor(r() * 4);
            pattern.push({ step: b * 16 + s, lane });
          }
        }
      }
      seq = sequencer({
        bpm: song.bpm,
        onStep: (i, t) => {
          if (i >= bars * 16) return;
          const bar = Math.floor(i / 16), s = i % 16;
          const chord = song.prog[bar % 4];
          if (s % 4 === 0) inst.kick(t);
          if (s === 4 || s === 12) inst.snare(t);
          if (s % 2 === 1) inst.hat(t, 'music', 0.7);
          if (s % 4 === 2 || s === 0) inst.bass(t, note(song.root / 2, chord + (s === 14 ? 7 : 0)), 0.18);
          if (bar > 0 && s % 2 === 0) {
            const arp = [0, 3, 7, 12, 7, 3, 10, 7];
            inst.lead(t, note(song.root * 2, chord + arp[(s / 2) % arp.length]), 0.12);
          }
          if (s === 0) inst.pad(t, note(song.root, chord), spb * 16);
        },
      });
      startT = seq.start(getCtx().currentTime + 0.15);
      for (const p of pattern) notes.push({ t: startT + p.step * spb, lane: p.lane, hit: false, miss: false });
      endT = startT + bars * 16 * spb + 0.6;
      playing = true;
    }

    function stopSong(done) {
      playing = false;
      seq?.stop();
      if (done) {
        const rank = submitScore('rhythm-' + songI, score);
        sfx.fanfare();
        addXP(Math.round(score / 200), null);
        showMenu(`${score}`, tr(`Punkte. Platz ${rank} in deiner Bestenliste.`, `points. Rank ${rank} on your leaderboard.`));
      }
    }
    ctx.onClose(() => seq?.stop());

    function press(lane) {
      if (!playing) return;
      laneFlash[lane] = 1;
      const now = getCtx().currentTime;
      let best = null, bestD = 1;
      for (const n of notes) {
        if (n.hit || n.miss || n.lane !== lane) continue;
        const d = Math.abs(n.t - now);
        if (d < bestD) { bestD = d; best = n; }
      }
      const r = v.canvas.getBoundingClientRect();
      const lx = r.left + (lane + 0.5) * (v.w / 4), ly = r.top + v.h - 90;
      if (best && bestD < 0.13) {
        best.hit = true;
        const perfect = bestD < 0.05;
        combo++;
        score += Math.round((perfect ? 300 : 120) * (1 + combo / 25));
        $('score').textContent = score; $('combo').textContent = combo;
        judge.push({ text: perfect ? 'PERFEKT' : 'GUT', lane, life: 0.6, perfect });
        if (perfect) {
          perfectRun++;
          stat('rhythm_perfect');
          if (perfectRun >= 20) unlock('rhythm_perfect_20');
          pulse = 1;
          burst(lx, ly, { count: 18, speed: 320, shape: 'mix', life: 0.6 });
          burst(lx, ly, { count: 8, speed: 220, shape: 'ring', life: 0.4, gravity: 0 });
          shake(0.12 + Math.min(0.2, combo / 200));
          haptic(combo % 10 === 0 ? 'combo' : 'pop');
          if (combo % 10 === 0) floatText(lx, ly - 40, `${combo}x`);
        } else {
          perfectRun = 0;
          burst(lx, ly, { count: 6, speed: 160, life: 0.4 });
          haptic('tap');
        }
        sfx.blip([0, 3, 7, 10][lane] + 12, 0.06, 'sfx');
      } else {
        sfx.blip(-12, 0.04, 'sfx');
      }
    }

    v.canvas.addEventListener('pointerdown', (e) => { const p = v.toLocal(e); press(Math.min(3, Math.floor(p.x / (v.w / 4)))); });
    ctx.listen(window, 'keydown', (e) => {
      if (ctx.win.minimized || !ctx.win.el.classList.contains('is-focused')) return;
      const i = KEYS.indexOf(e.key.toLowerCase());
      if (i >= 0 && !e.repeat) { e.preventDefault(); press(i); }
    });

    ctx.loop((dt) => {
      const c = v.ctx;
      const cs = getComputedStyle(document.body);
      const accent = cs.getPropertyValue('--accent').trim();
      const accent2 = cs.getPropertyValue('--accent-2').trim();
      const j = Math.min(1.5, juice());
      pulse = Math.max(0, pulse - dt * 3);
      c.fillStyle = cs.getPropertyValue('--bg-2').trim();
      c.fillRect(0, 0, v.w, v.h);
      const lw = v.w / 4;
      const hitY = v.h - 90;
      // lanes
      for (let i = 0; i < 4; i++) {
        laneFlash[i] = Math.max(0, laneFlash[i] - dt * 5);
        c.fillStyle = i % 2 ? 'rgba(255,255,255,.02)' : 'rgba(255,255,255,.035)';
        c.fillRect(i * lw, 0, lw, v.h);
        if (laneFlash[i] > 0) {
          const g = c.createLinearGradient(0, hitY, 0, hitY - 220);
          g.addColorStop(0, `rgba(215,255,58,${0.22 * laneFlash[i]})`);
          g.addColorStop(1, 'rgba(215,255,58,0)');
          c.fillStyle = g;
          c.fillRect(i * lw, hitY - 220, lw, 220);
        }
      }
      // hit line, pumps on perfect
      c.strokeStyle = accent;
      c.lineWidth = 3 + pulse * 5 * j;
      c.beginPath(); c.moveTo(0, hitY); c.lineTo(v.w, hitY); c.stroke();
      for (let i = 0; i < 4; i++) {
        c.strokeStyle = cs.getPropertyValue('--line-2').trim();
        c.lineWidth = 2;
        c.beginPath(); c.arc((i + 0.5) * lw, hitY, 20 + laneFlash[i] * 6, 0, 6.3); c.stroke();
        c.fillStyle = cs.getPropertyValue('--muted').trim();
        c.font = '600 12px "JB Mono", monospace';
        c.textAlign = 'center';
        c.fillText(KEYS[i].toUpperCase(), (i + 0.5) * lw, hitY + 44);
      }
      if (playing) {
        const now = getCtx().currentTime;
        for (const n of notes) {
          if (n.hit) continue;
          const dtn = n.t - now;
          if (!n.miss && dtn < -0.13) {
            n.miss = true; combo = 0; perfectRun = 0; $('combo').textContent = '0';
            judge.push({ text: 'MIST', lane: n.lane, life: 0.5, perfect: false });
          }
          if (dtn > TRAVEL || dtn < -0.3) continue;
          const y = hitY - (dtn / TRAVEL) * (hitY + 20);
          const x = (n.lane + 0.5) * lw;
          c.globalAlpha = n.miss ? 0.25 : 1;
          c.fillStyle = n.lane % 3 === 0 ? accent : accent2;
          c.beginPath();
          const rw = lw * 0.32, rh = 12;
          c.roundRect ? c.roundRect(x - rw, y - rh / 2, rw * 2, rh, 6) : c.rect(x - rw, y - rh / 2, rw * 2, rh);
          c.fill();
          c.globalAlpha = 1;
        }
        if (now > endT) stopSong(true);
      }
      for (let i = judge.length - 1; i >= 0; i--) {
        const jd = judge[i];
        jd.life -= dt;
        if (jd.life <= 0) { judge.splice(i, 1); continue; }
        c.globalAlpha = Math.min(1, jd.life * 2);
        c.fillStyle = jd.perfect ? accent : jd.text === 'MIST' ? '#ff3b2f' : cs.getPropertyValue('--text').trim();
        c.font = `800 ${jd.perfect ? 18 : 14}px Bricolage, sans-serif`;
        c.textAlign = 'center';
        const label = jd.text === 'PERFEKT' ? tr('PERFEKT', 'PERFECT') : jd.text === 'GUT' ? tr('GUT', 'GOOD') : tr('MIST', 'MISS');
        c.fillText(label, (jd.lane + 0.5) * lw, hitY - 40 - (0.6 - jd.life) * 60);
        c.globalAlpha = 1;
      }
    });
  },
};
