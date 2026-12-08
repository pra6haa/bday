'use strict';
// Online: always use the newest file. Offline: use the saved copy.
const CACHE = 'story';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(respond(request));
});

async function respond(request) {
  try {
    const fresh = await fetch(request);
    if (fresh.status === 200) {
      const copy = fresh.clone();
      caches.open(CACHE).then((c) => c.put(request.url, copy)).catch(() => {});
    }
    return fresh;
  } catch (err) {
    const saved = await caches.match(request.url, { ignoreSearch: true });
    if (!saved) throw err;
    const range = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') || '');
    if (!range) return saved;
    // Audio asks for pieces of a file (required by iPhone Safari)
    const blob = await saved.blob();
    const start = Number(range[1]);
    const end = range[2] ? Math.min(Number(range[2]), blob.size - 1) : blob.size - 1;
    return new Response(blob.slice(start, end + 1), {
      status: 206,
      headers: {
        'Content-Type': saved.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Range': `bytes ${start}-${end}/${blob.size}`,
        'Content-Length': String(end - start + 1)
      }
    });
  }
}
