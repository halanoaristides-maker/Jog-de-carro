// Asfalto Neon — service worker do PWA.
// Estratégia: network-first para navegação e arquivos do app (sempre busca a
// versão nova; o cache só entra se estiver offline). Assim ninguém fica preso
// numa versão velha depois de uma atualização no servidor.
// WebSocket não passa por service worker, então o multiplayer não é afetado.
const CACHE = 'asfalto-neon-v2';
const APP_SHELL = [
  '/',
  '/index.html',
  '/style.css',
  '/game.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/audio/menu.mp3',
  '/audio/engine.mp3',
  '/audio/drift.mp3',
  '/audio/click.mp3',
  '/audio/coin.mp3',
  '/audio/beep.mp3',
  '/audio/beep-final.mp3',
  '/audio/nitro.mp3',
  '/audio/whoosh.mp3',
  '/audio/crash.mp3',
  '/audio/fanfare.mp3',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  // Só GET do mesmo domínio; o resto (e o WebSocket) segue direto pra rede.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        // Atualiza o cache com a versão fresca dos arquivos do app shell.
        if (response.status === 200 && APP_SHELL.includes(new URL(request.url).pathname)) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() =>
        caches.match(request).then((cached) => cached || caches.match('/index.html'))
      )
  );
});
