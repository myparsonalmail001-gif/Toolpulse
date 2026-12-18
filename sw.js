/* =====================================================================
   ToolsPulse — Service Worker
   • Lets the site install as an app ("Download & Start")
   • Pages: network first → falls back to the saved copy when offline
   • Libraries from CDNs (pdf.js, pdf-lib, JSZip …): saved after first use
   • Never touches Firebase / login / Firestore traffic
   When you change index.html, bump VERSION so phones pick up the new files.
   ===================================================================== */
const VERSION = 'tp-2026-12-18-v2';
const PAGE_CACHE = 'tp-pages-' + VERSION;
const LIB_CACHE = 'tp-libs-' + VERSION;

const PRECACHE = [
    './',
    './index.html',
    './manifest.webmanifest',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png',
    './assets/icons/maskable-512.png'
];

const LIB_HOSTS = [
    'cdnjs.cloudflare.com',
    'unpkg.com',
    'cdn.jsdelivr.net',
    'fonts.googleapis.com',
    'fonts.gstatic.com'
];

const NEVER_CACHE = [
    'firestore.googleapis.com',
    'identitytoolkit.googleapis.com',
    'securetoken.googleapis.com',
    'www.googleapis.com',
    'apis.google.com',
    'accounts.google.com',
    'firebaseapp.com',
    'cloudfunctions.net',
    'run.app',
    'gstatic.com/firebasejs'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(PAGE_CACHE)
            .then((c) => Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== PAGE_CACHE && k !== LIB_CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (!/^https?:$/.test(url.protocol)) return;
    if (NEVER_CACHE.some((h) => url.href.includes(h))) return;

    // Web pages: always try the network first so visitors get updates
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res && res.ok && url.origin === self.location.origin) {
                        const copy = res.clone();
                        caches.open(PAGE_CACHE).then((c) => c.put(req, copy));
                    }
                    return res;
                })
                .catch(() => caches.match(req, { ignoreSearch: true })
                    .then((hit) => hit || caches.match('./index.html'))
                    .then((hit) => hit || caches.match('./')))
        );
        return;
    }

    // CDN libraries: use the saved copy, refresh it in the background
    if (LIB_HOSTS.includes(url.hostname)) {
        event.respondWith(
            caches.open(LIB_CACHE).then((cache) => cache.match(req).then((hit) => {
                const net = fetch(req).then((res) => {
                    if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
                    return res;
                }).catch(() => hit);
                return hit || net;
            }))
        );
        return;
    }

    // Own files (icons, images, css): cache first, then network
    if (url.origin === self.location.origin) {
        event.respondWith(
            caches.match(req).then((hit) => hit || fetch(req).then((res) => {
                if (res && res.ok && !url.pathname.endsWith('sw.js')) {
                    const copy = res.clone();
                    caches.open(PAGE_CACHE).then((c) => c.put(req, copy));
                }
                return res;
            }))
        );
    }
});

self.addEventListener('message', (event) => {
    if (event.data === 'skipWaiting') self.skipWaiting();
});
