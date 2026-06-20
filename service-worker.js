/*
 * ============================================================
 *  Tyagi Library Manager — Service Worker
 *  Cache-first strategy: serves from cache instantly, then
 *  updates silently in the background. Bump CACHE_VERSION
 *  whenever you update the app files to force a refresh.
 * ============================================================
 */

const CACHE_VERSION  = 'v1.0.0';
const CACHE_NAME     = `tyagi-library-${CACHE_VERSION}`;

/* Every file the app needs to work 100% offline */
const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './service-worker.js',
    './icon.svg'
];

/* ── INSTALL: pre-cache the whole app shell ── */
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())   // activate immediately, don't wait for old SW to die
    );
});

/* ── ACTIVATE: delete stale caches from old versions ── */
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key.startsWith('tyagi-library-') && key !== CACHE_NAME)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())  // take control of all open tabs immediately
    );
});

/* ── FETCH: cache-first, network fallback ── */
self.addEventListener('fetch', (event) => {
    /* Only intercept GET requests for our own origin */
    if (event.request.method !== 'GET') return;

    event.respondWith(
        caches.match(event.request)
            .then(cached => {
                if (cached) {
                    /*
                     * Serve cached version immediately (fast!), then update the
                     * cache silently in the background so next visit gets fresh
                     * content (stale-while-revalidate pattern).
                     */
                    const networkFetch = fetch(event.request)
                        .then(response => {
                            if (response && response.status === 200 && response.type !== 'opaque') {
                                caches.open(CACHE_NAME)
                                    .then(cache => cache.put(event.request, response.clone()));
                            }
                            return response;
                        })
                        .catch(() => { /* offline — cache already served */ });

                    return cached;
                }

                /*
                 * Not cached yet — fetch from network and cache for next time.
                 * If network fails too, this will throw and the browser shows
                 * its own offline page (shouldn't happen once app is installed).
                 */
                return fetch(event.request)
                    .then(response => {
                        if (response && response.status === 200 && response.type !== 'opaque') {
                            const clone = response.clone();
                            caches.open(CACHE_NAME)
                                .then(cache => cache.put(event.request, clone));
                        }
                        return response;
                    });
            })
    );
});

/* ── MESSAGE: force immediate update when new SW is waiting ── */
self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});
