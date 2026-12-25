// Permite instalar la app y abrirla sin internet.
const CACHE = 'mi-ahorro-v24';
const ARCHIVOS = ['./', 'index.html', 'estilos.css?v=24', 'app.js?v=24', 'manifest.json', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS))));
// Primero busca la versión nueva en internet; si no hay señal, usa la copia.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (new URL(e.request.url).origin !== location.origin) return;   // GitHub se consulta directo, sin copia
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok){ const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
