/* Compound service worker: keeps a copy of the app's own files so it opens offline.
   It only ever touches files from this site. It never sees or stores your imported data,
   which lives in the browser's own storage, not in this cache. */
'use strict';
const VERSION = 'compound-0.9.53-2027-01-01T1928';
const SHELL = [
  './', 'index.html', 'version.js', 'app.css', 'app.js', 'data.js', 'runtime.js', 'sports.js', 'prose.js', 'sync.js', 'settings.js', 'store.js',
  'import.js', 'import-worker.js', 'notes.js', 'welcome.js', 'vendor/d3.min.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-64.png',
  'sample-data/runs.csv', 'sample-data/swims.csv', 'sample-data/sleep.csv', 'sample-data/nights.csv',
  'sample-data/peaks.csv', 'sample-data/strokes.csv', 'sample-data/swimpeaks.csv', 'sample-data/other.csv', 'sample-data/days.csv', 'sample-data/details.csv', 'sample-data/terrain.csv',
  'sample-data/settings.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* Network first, so updates show up as soon as you are online; the cached copy when offline. */
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    // no-cache: always ask the server whether the file changed, so a new version shows on the next load
    fetch(req, {cache: 'no-cache'}).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, {ignoreSearch: true}).then(r => r || caches.match('index.html')))
  );
});
