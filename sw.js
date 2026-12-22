// Service worker: cachea solo la shell de la app (nunca vídeo ni frames de cámara).
const CACHE = 'ufc-ar-v1';
const SHELL = [
  '.', 'index.html', 'css/styles.css', 'manifest.webmanifest',
  'js/main.js', 'js/camera.js', 'js/vision.js', 'js/combat.js', 'js/bot.js',
  'js/mode-finger.js', 'js/mode-duel.js', 'js/hud.js', 'js/audio.js',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // Solo mismo origen: los CDN (Three.js/MediaPipe) van a red para no servir versiones viejas.
  if (new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    })),
  );
});
