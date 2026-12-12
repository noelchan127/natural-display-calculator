/* Quill Calculator website: offline support. Copyright (C) 2026 Noel Chan. SPDX-License-Identifier: GPL-3.0-or-later
   Only the website registers this (never the apps or the offline file). The whole calculator is one page, so this
   keeps a copy of that page and the icons. The page is fetched fresh whenever the network answers within a few
   seconds, so a new release shows up on the next visit; otherwise the saved copy is used. Nothing else is sent. */
'use strict';
const CACHE = 'quill-site-v1';
const SHELL = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

/* Network first with a time limit, then the saved copy. */
function fresh(req, key) {
  return new Promise(resolve => {
    let done = false;
    const fallback = () => caches.match(key, { ignoreSearch: true }).then(r => { if (!done && r) { done = true; resolve(r); } return r; });
    const timer = setTimeout(fallback, 4000);
    fetch(req).then(res => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(key, copy));
        if (!done) { done = true; clearTimeout(timer); resolve(res); }
      } else throw new Error('bad response');
    }).catch(() => { clearTimeout(timer); fallback().then(r => { if (!done) { done = true; resolve(r || Response.error()); } }); });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (req.mode === 'navigate') { e.respondWith(fresh(req, './')); return; }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
