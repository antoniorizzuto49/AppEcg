/* Service worker di AppEcg, generato in fase di build da vite.config.ts.
 * - Guscio dell'app (HTML, JS, CSS, font, icone): salvato all'installazione.
 * - Tracciati (signals/*.json): salvati alla prima apertura, poi serviti dalla cache
 *   e aggiornati in background quando c'è rete.
 */
const VERSION = '__VERSION__';
const SHELL_CACHE = `appecg-shell-${VERSION}`;
const SIGNAL_CACHE = 'appecg-signals-v1';
const PRECACHE = __PRECACHE__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('appecg-shell-') && k !== SHELL_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Pagine: prima la rete (per avere sempre l'ultima versione), offline il guscio salvato
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html', { ignoreSearch: true, ignoreVary: true })),
    );
    return;
  }

  // Tracciati: cache subito, aggiornamento in background
  if (url.pathname.includes('/signals/')) {
    event.respondWith(
      caches.open(SIGNAL_CACHE).then(async (cache) => {
        const hit = await cache.match(req, { ignoreVary: true });
        const update = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit ?? update;
      }),
    );
    return;
  }

  // Resto del guscio (file con hash nel nome): prima la cache
  // ignoreVary: alcuni server rispondono con "Vary: Origin" e gli script modulo inviano Origin
  event.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => hit ?? fetch(req)));
});
