import { tr } from '../core/i18n.js';
import { state, save } from '../core/store.js';
import { sfx } from '../audio/sfx.js';
import { burst } from '../fx/particles.js';
import { haptic, quality } from '../fx/juice.js';
import { addXP, stat } from '../core/game.js';
import { isMobile } from '../core/wm.js';
import { icon } from '../assets/icons.js';
import { VIDEOS, CATS, SAT } from './videos.js';
import { SCENES, STORIES_DE, STORIES_EN } from './videostim-scenes.js';

// Several satisfying clips at once, the classic split with runner gameplay below,
// captions in the middle. Videos come through the official YouTube player
// (youtube-nocookie, muted, only after the user agrees). If that is declined,
// blocked or offline, the drawn clips take over.

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];

let ytPromise = null;
function loadYT() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytPromise) return ytPromise;
  ytPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => reject(new Error('blocked'));
    document.head.appendChild(s);
    setTimeout(() => reject(new Error('timeout')), 9000);
  }).catch((e) => { ytPromise = null; throw e; });
  return ytPromise;
}

const bad = () => new Set(state.video.bad);
function markBad(id) {
  if (!state.video.bad.includes(id)) { state.video.bad.push(id); save(); }
}
function poolFor(cat) {
  const b = bad();
  const cats = cat === 'all' ? SAT : [cat];
  const ids = cats.flatMap((c) => VIDEOS[c] || []).filter((id) => !b.has(id));
  return ids;
}
const catOf = (id) => Object.keys(VIDEOS).find((k) => VIDEOS[k].includes(id)) || 'all';
const catName = (id) => { const c = CATS.find((x) => x.id === id); return c ? tr(c.de, c.en) : ''; };

export default {
  size: [460, 720],
  minW: 300,
  minH: 420,
  mount(ctx) {
    const phone = isMobile();
    ctx.el.innerHTML = `<div class="vstim ${phone ? 'is-phone-feed' : ''}">
      <div class="vs-panes" data-k="panes"></div>
      <div class="vs-chips" data-k="chips"></div>
      <div class="vs-caption" aria-live="off"><span data-k="cap"></span></div>
      <div class="vs-side">
        <button class="vs-btn" data-k="like" aria-label="${tr('Gefällt mir', 'Like')}">${icon('star')}<small data-k="likes">0</small></button>
        <button class="vs-btn" data-k="sound" aria-label="${tr('Originalton', 'Original sound')}">${icon('mute')}<small>${tr('Ton', 'Sound')}</small></button>
        <button class="vs-btn" data-k="more" aria-label="${tr('Mehr Videos gleichzeitig', 'More videos at once')}">${icon('apps')}<small data-k="n">2</small></button>
        <button class="vs-btn" data-k="next" aria-label="${tr('Alles wechseln', 'Switch everything')}">${icon('shuffle')}</button>
        <button class="vs-btn" data-k="cc" aria-label="${tr('Untertitel', 'Captions')}">${icon('note')}<small>Text</small></button>
      </div>
      <div class="vs-progress"><i data-k="prog"></i></div>
      <div class="vs-note" data-k="note" hidden></div>
    </div>`;
    const root = ctx.el.querySelector('.vstim');
    const $ = (k) => ctx.el.querySelector(`[data-k="${k}"]`);
    const host = $('panes');
    const maxPanes = phone ? 2 : 4;
    let count = phone ? 1 : 2;
    let cat = 'all';
    let panes = [];
    let likes = 0;
    let mode = 'drawn'; // 'yt' or 'drawn'
    let soundOn = false;
    let captions = true;
    let closed = false;

    // ---------- consent ----------
    function askConsent() {
      return new Promise((resolve) => {
        const card = document.createElement('div');
        card.className = 'vs-consent';
        card.innerHTML = `<div>
          <h3>${tr('Echte Videos von YouTube?', 'Real videos from YouTube?')}</h3>
          <p>${tr('Die Clips kommen über den YouTube-Player. Beim Laden gehen Daten wie deine IP-Adresse an Google. Ohne das laufen die selbst gezeichneten Clips.', 'The clips come through the YouTube player. Loading them sends data such as your IP address to Google. Without that, the drawn clips play instead.')}</p>
          <p class="vs-consent-btns"><button class="btn" data-c="no">${tr('Nur eigene Clips', 'Drawn clips only')}</button><button class="btn primary" data-c="yes">${tr('YouTube laden', 'Load YouTube')}</button></p>
          <p class="legal-links"><a href="https://labtoso.de/datenschutz/" target="_blank" rel="noopener">${tr('Datenschutz', 'Privacy')}</a></p>
        </div>`;
        root.appendChild(card);
        card.addEventListener('click', (e) => {
          const c = e.target.closest('[data-c]')?.dataset.c;
          if (!c) return;
          sfx.click();
          state.video.consent = c === 'yes';
          save();
          card.remove();
          resolve(state.video.consent);
        });
      });
    }

    function note(text, ms = 3200) {
      const n = $('note');
      n.textContent = text;
      n.hidden = false;
      clearTimeout(note.t);
      note.t = setTimeout(() => { n.hidden = true; }, ms);
    }

    // ---------- panes ----------
    const slotOf = (i) => (count >= 2 && i === count - 1 && cat === 'all' ? 'game' : 'sat');

    function nextId(pane) {
      const pool = pane.slot === 'game' || cat === 'runner' ? poolFor('runner') : poolFor(cat);
      if (!pool.length) return null;
      const used = new Set(panes.map((p) => p.vid));
      const fresh = pool.filter((id) => !used.has(id));
      return pick(fresh.length ? fresh : pool);
    }

    function setLabel(pane, text) { pane.el.querySelector('.vs-label').textContent = text; }

    function makeHit(pane) {
      const hit = document.createElement('div');
      hit.className = 'vs-hit';
      pane.el.appendChild(hit);
      let s = null, lastTap = 0;
      hit.addEventListener('pointerdown', (e) => { s = { x: e.clientX, y: e.clientY }; hit.setPointerCapture(e.pointerId); });
      hit.addEventListener('pointerup', (e) => {
        if (!s) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        s = null;
        const now = performance.now();
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
          if (now - lastTap < 300) like(e.clientX, e.clientY);
          else if (soundOn && mode === 'yt') focusSound(pane);
          lastTap = now;
          return;
        }
        if (pane.kind === 'drawn' && pane.scene.input && Math.abs(dx) > Math.abs(dy)) { pane.scene.input(dx < 0 ? 'left' : 'right'); return; }
        if (pane.kind === 'drawn' && pane.scene.input && dy < -30 && Math.abs(dy) < 120) { pane.scene.input('up'); return; }
        if (Math.abs(dy) > 50 || Math.abs(dx) > 70) swap(pane, dy < 0 || dx < 0 ? -1 : 1);
      });
    }

    function makePane(i) {
      const el = document.createElement('div');
      el.className = 'vs-pane';
      el.innerHTML = '<div class="vs-media"></div><span class="vs-label"></span>';
      host.appendChild(el);
      const pane = { el, i, slot: slotOf(i), kind: mode, vid: null, player: null, ready: false, fails: 0, zap: rnd(14, 26) };
      if (mode === 'yt') mountYT(pane); else mountDrawn(pane, SCENES[i % SCENES.length]);
      makeHit(pane);
      return pane;
    }

    function mountDrawn(pane, fn) {
      pane.kind = 'drawn';
      const media = pane.el.querySelector('.vs-media');
      media.innerHTML = '';
      const cv = document.createElement('canvas');
      media.appendChild(cv);
      pane.cv = cv;
      pane.c = cv.getContext('2d');
      pane.fn = fn;
      pane.scene = fn();
      pane.w = 1; pane.h = 1;
      setLabel(pane, pane.scene.name);
      const fit = () => {
        const r = cv.getBoundingClientRect();
        const dpr = Math.min(1.5, devicePixelRatio || 1) * (quality.level < 0.6 ? 0.6 : 1);
        pane.w = Math.max(1, r.width); pane.h = Math.max(1, r.height);
        cv.width = Math.round(pane.w * dpr); cv.height = Math.round(pane.h * dpr);
        pane.c.setTransform(dpr, 0, 0, dpr, 0, 0);
      };
      pane.ro?.disconnect();
      pane.ro = new ResizeObserver(fit);
      pane.ro.observe(cv);
    }

    function mountYT(pane) {
      pane.kind = 'yt';
      const media = pane.el.querySelector('.vs-media');
      const target = document.createElement('div');
      media.appendChild(target);
      const id = nextId(pane);
      if (!id) { mountDrawn(pane, pick(SCENES)); return; }
      pane.vid = id;
      setLabel(pane, catName(catOf(id)));
      pane.started = false;
      pane.player = new window.YT.Player(target, {
        host: 'https://www.youtube-nocookie.com',
        videoId: id,
        width: '100%',
        height: '100%',
        playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, rel: 0, iv_load_policy: 3, disablekb: 1, fs: 0, modestbranding: 1, origin: location.origin },
        events: {
          onReady: (e) => {
            pane.ready = true;
            e.target.mute();
            e.target.playVideo();
            if (soundOn && pane === panes[0]) focusSound(pane);
          },
          onStateChange: (e) => {
            if (e.data === 1) {
              pane.fails = 0;
              pane.el.classList.add('is-playing');
              if (!pane.started) { pane.started = true; jumpRandom(pane); }
            }
            if (e.data === 0) swap(pane, -1, true);
          },
          onError: () => {
            markBad(pane.vid);
            pane.fails++;
            if (pane.fails > 4) { destroyPlayer(pane); mountDrawn(pane, pick(SCENES)); return; }
            loadNext(pane);
          },
        },
      });
    }

    function jumpRandom(pane) {
      const p = pane.player;
      if (!p?.getDuration) return;
      const d = p.getDuration();
      if (d > 60) p.seekTo(rnd(0.04, 0.85) * d, true);
    }

    function loadNext(pane) {
      const id = nextId(pane);
      if (!id || !pane.player?.loadVideoById) return;
      pane.vid = id;
      pane.started = false;
      pane.el.classList.remove('is-playing');
      setLabel(pane, catName(catOf(id)));
      pane.player.loadVideoById({ videoId: id });
      if (!(soundOn && pane.loud)) pane.player.mute();
    }

    function destroyPlayer(pane) {
      try { pane.player?.destroy(); } catch { /* already gone */ }
      pane.player = null;
      pane.ready = false;
    }

    function swap(pane, dir, quiet = false) {
      pane.zap = rnd(14, 26);
      if (pane.kind === 'yt') loadNext(pane);
      else {
        const others = SCENES.filter((f) => f !== pane.fn);
        mountDrawn(pane, pick(others));
      }
      pane.el.classList.remove('swipe-up', 'swipe-down'); void pane.el.offsetWidth;
      pane.el.classList.add(dir < 0 ? 'swipe-up' : 'swipe-down');
      if (!quiet) { sfx.whoosh(dir < 0, 0.12); haptic('tap'); stat('vid_swipes'); }
    }

    function layout() {
      panes.forEach((p) => { p.ro?.disconnect(); destroyPlayer(p); p.el.remove(); });
      panes = [];
      host.dataset.n = String(count);
      for (let i = 0; i < count; i++) panes.push(makePane(i));
      $('n').textContent = count;
    }

    // ---------- sound ----------
    function focusSound(pane) {
      for (const p of panes) {
        if (!p.player?.mute) continue;
        p.loud = soundOn && p === pane;
        if (p.loud) { p.player.unMute(); p.player.setVolume(70); } else p.player.mute();
        p.el.classList.toggle('is-loud', p.loud);
      }
    }
    function setSound(on) {
      soundOn = on;
      state.video.sound = on;
      save();
      $('sound').innerHTML = `${icon(on ? 'vol' : 'mute')}<small>${tr('Ton', 'Sound')}</small>`;
      $('sound').classList.toggle('is-on', on);
      if (mode === 'yt') focusSound(on ? panes[0] : null);
      if (on && mode === 'yt') note(tr('Originalton an. Tipp auf ein Video, um den Ton dorthin zu holen.', 'Original sound on. Tap a video to move the sound there.'));
    }

    // ---------- chips ----------
    function renderChips() {
      $('chips').innerHTML = CATS.map((c) => `<button class="vs-chip ${c.id === cat ? 'is-on' : ''}" data-cat="${c.id}">${tr(c.de, c.en)}</button>`).join('');
      $('chips').hidden = mode !== 'yt';
      $('sound').hidden = mode !== 'yt';
    }
    $('chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-cat]');
      if (!b) return;
      cat = b.dataset.cat;
      sfx.click();
      renderChips();
      panes.forEach((p) => { p.slot = slotOf(p.i); if (p.kind === 'yt') loadNext(p); });
    });

    // ---------- buttons ----------
    function like(x, y) {
      likes++;
      $('likes').textContent = likes > 999 ? `${(likes / 1000).toFixed(1)}k` : likes;
      burst(x, y, { count: 18, speed: 280, shape: 'mix', life: 0.6, colors: ['#ff2e88', '#ff5a1f', '#f1eadb'] });
      sfx.pop(likes % 12);
      haptic('pop');
      if (likes % 25 === 0) addXP(10, { x, y });
    }
    $('like').addEventListener('click', (e) => like(e.clientX, e.clientY));
    $('sound').addEventListener('click', () => { sfx.toggle(!soundOn); setSound(!soundOn); });
    $('more').addEventListener('click', () => { count = count >= maxPanes ? 1 : count + 1; layout(); sfx.click(); });
    $('next').addEventListener('click', () => { panes.forEach((p, i) => setTimeout(() => swap(p, -1, i > 0), i * 90)); nextStory(); });
    $('cc').addEventListener('click', () => { captions = !captions; root.classList.toggle('no-cc', !captions); sfx.toggle(captions); });

    // ---------- captions ----------
    let words = [], wi = 0, wt = 0, storyI = Math.floor(Math.random() * STORIES_DE.length);
    function nextStory() {
      storyI = (storyI + 1) % STORIES_DE.length;
      words = tr(STORIES_DE, STORIES_EN)[storyI].split(' ');
      wi = 0; wt = 0;
    }
    nextStory();

    ctx.loop((dt) => {
      wt += dt;
      if (captions && wt > 0.32) {
        wt = 0;
        wi++;
        if (wi >= words.length + 4) nextStory();
        const chunk = words.slice(Math.max(0, wi - 2), wi + 1);
        const cap = $('cap');
        cap.innerHTML = chunk.map((_, k) => `<b class="${k === chunk.length - 1 ? 'now' : ''}"></b>`).join(' ');
        cap.querySelectorAll('b').forEach((b, k) => { b.textContent = chunk[k]; });
        cap.parentElement.classList.remove('pop'); void cap.parentElement.offsetWidth; cap.parentElement.classList.add('pop');
        if (wi < words.length && !soundOn) sfx.blip(5 + (wi % 5), 0.01, 'ui');
      }
      $('prog').style.width = `${Math.min(100, (wi / (words.length + 4)) * 100)}%`;
      panes.forEach((p, i) => {
        if (p.kind === 'drawn') {
          p.scene.update(dt, p.w, p.h, !soundOn && (i === 0 || Math.random() < 0.25));
          p.scene.draw(p.c, p.w, p.h);
        } else if (p.ready) {
          // zapping: every so often jump somewhere else in the clip or to a new one
          p.zap -= dt;
          if (p.zap <= 0) {
            p.zap = rnd(14, 26);
            if (Math.random() < 0.6) jumpRandom(p); else loadNext(p);
          }
        }
      });
    });

    ctx.on('window:minimize', (w) => { if (w === ctx.win) panes.forEach((p) => p.player?.pauseVideo?.()); });
    ctx.on('window:restore', (w) => { if (w === ctx.win) panes.forEach((p) => p.player?.playVideo?.()); });
    ctx.on('panic', () => { if (soundOn) setSound(false); });
    ctx.onClose(() => { closed = true; panes.forEach((p) => { p.ro?.disconnect(); destroyPlayer(p); }); });

    // ---------- start ----------
    async function start() {
      let ok = state.video.consent;
      if (ok === null) { layout(); ok = await askConsent(); }
      if (closed) return;
      if (ok) {
        note(tr('Lade Videos ...', 'Loading videos ...'), 9000);
        try {
          await loadYT();
          if (closed) return;
          mode = 'yt';
          $('note').hidden = true;
        } catch {
          note(tr('YouTube ist gerade nicht erreichbar. Es laufen die eigenen Clips.', 'YouTube is not reachable right now. Drawn clips are playing.'));
        }
      }
      renderChips();
      layout();
      if (mode === 'yt' && state.video.sound) setSound(true);
    }
    renderChips();
    start();
  },
};
