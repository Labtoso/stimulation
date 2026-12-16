// Offline cache. Bump VERSION when files change so clients pick up the new build.
const VERSION = 'stimos-10';
const FILES = [
  './',
  'apps/achievements.js',
  'apps/calc.js',
  'apps/chain.js',
  'apps/domino.js',
  'apps/fabrik.js',
  'apps/fidget.js',
  'apps/glowdraw.js',
  'apps/lootbox.js',
  'apps/overload-games.js',
  'apps/overload.js',
  'apps/poplab.js',
  'apps/readme.js',
  'apps/rhythm.js',
  'apps/runaway.js',
  'apps/sandbox.js',
  'apps/settings.js',
  'apps/shop.js',
  'apps/slicer.js',
  'apps/soap.js',
  'apps/synth.js',
  'apps/taskmgr.js',
  'apps/trash.js',
  'apps/videostim.js',
  'apps/videostim-scenes.js',
  'apps/videos.js',
  'apps/whack.js',
  'apps/zen.js',
  'assets/fonts/bricolage.woff2',
  'assets/fonts/jbmono-400.woff2',
  'assets/fonts/jbmono-600.woff2',
  'assets/icon-192.png',
  'assets/icon-512.png',
  'assets/icon-maskable.png',
  'assets/icon.svg',
  'assets/icons.js',
  'audio/engine.js',
  'audio/music.js',
  'audio/overload-audio.js',
  'audio/sfx.js',
  'core/apps.js',
  'core/bus.js',
  'core/game.js',
  'core/i18n.js',
  'core/main.js',
  'core/store.js',
  'core/wm.js',
  'css/apps.css',
  'css/os.css',
  'css/phone.css',
  'fx/flash.js',
  'fx/juice.js',
  'fx/overload-fx.js',
  'fx/particles.js',
  'fx/shake.js',
  'index.html',
  'manifest.webmanifest',
  'ui/background.js',
  'ui/boot.js',
  'ui/cursor.js',
  'ui/errors.js',
  'ui/mascot.js',
  'ui/panic.js',
  'ui/phone.js',
  'ui/shell.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Network first so a new deploy shows up right away; the cache is the offline fallback.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./'))),
  );
});
