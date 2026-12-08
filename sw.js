/* Service Worker — guarda o app no aparelho para funcionar 100% offline.
   Não é preciso mudar CACHE_VERSION a cada alteração: o app busca a versão nova sozinho.
   Mude só se adicionar/remover arquivos da lista ASSETS. */
const CACHE_VERSION = 'financas-v3.4.0';

const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/db.js',
  './js/store.js',
  './js/utils.js',
  './js/ui.js',
  './js/backup.js',
  './js/forms.js',
  './js/icons.js',
  './js/views/dashboard.js',
  './js/views/transactions.js',
  './js/views/subscriptions.js',
  './js/views/settings.js',
  './js/views/invoices.js',
  './js/views/installments.js',
  './js/views/people.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Rede primeiro (com limite de tempo) e cache como reserva:
   com internet, o app sempre abre a versão mais recente publicada;
   sem internet ou com rede lenta, abre instantaneamente pelo cache. */
const NETWORK_TIMEOUT_MS = 2500;

function networkFirst(request, cacheKey) {
  return caches.open(CACHE_VERSION).then((cache) => {
    const fromNetwork = fetch(request, { cache: 'no-store' }).then((res) => {
      if (res && res.ok) cache.put(cacheKey || request, res.clone());
      return res;
    });
    const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS));
    const fallback = () => cache.match(cacheKey || request, { ignoreSearch: true });
    return Promise.race([fromNetwork.catch(() => null), timeout])
      .then((res) => res || fallback().then((cached) => cached || fromNetwork));
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navegações (abrir o app) usam sempre o index.html.
  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(new Request('./index.html'), './index.html'));
    return;
  }
  event.respondWith(networkFirst(req));
});
