// Red primero (para recibir versiones nuevas) y copia local si no hay internet.
const CACHE = 'senselights-v8';
const FILES = ['./', 'index.html', 'css/app.css', 'src/ui/app.js', 'src/ui/store.js', 'src/audio/capture.js', 'src/audio/worklet.js', 'src/audio/dsp.js', 'src/audio/demo.js', 'src/show/engine.js', 'src/show/escenario.js', 'src/show/catalogo.js', 'src/emulator/escenario.js', 'src/show/tempo.js', 'src/show/sections.js', 'src/show/looks.js', 'src/emulator/emulator.js', 'src/fixture/piratesix.js', 'src/fixture/movimientos.js', 'src/fixture/patrones-aros.js', 'src/salida/ry.js', 'src/salida/tablas.js', 'src/ui/calibrar.js', 'src/show/calibracion.js'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
