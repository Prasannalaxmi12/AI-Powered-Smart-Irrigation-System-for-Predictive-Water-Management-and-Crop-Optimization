const CACHE_NAME = 'krishi-jal-cache-v5';
const STATIC_ASSETS = [
  '/manifest.json',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch((err) => {
        console.warn('Some static assets could not be pre-cached:', err);
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const requestUrl = new URL(event.request.url);

  // Bypass Next.js internal static assets, CSS, JS chunks, and HMR
  // Never intercept or cache Next.js build hashes in service worker
  if (
    requestUrl.pathname.startsWith('/_next/') ||
    requestUrl.pathname.startsWith('/__next') ||
    requestUrl.pathname.startsWith('/api/') === false && requestUrl.pathname.includes('.') && !requestUrl.pathname.endsWith('.html') && !requestUrl.pathname.endsWith('.svg') && !requestUrl.pathname.endsWith('.png') ||
    event.request.method !== 'GET'
  ) {
    return;
  }

  // API Requests: Network first with transparent offline cached fallback
  // CRITICAL RULE: Never present cached telemetry as live hardware data!
  if (requestUrl.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              // Store in cache with custom metadata headers
              cache.put(event.request, clone);
            });
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          if (cached) {
            try {
              const data = await cached.json();
              // Explicitly label as stale offline data
              const staleData = {
                ...data,
                is_stale: true,
                is_offline_cached: true,
                cached_at: new Date().toISOString(),
                offline_notice: "CAUTION: You are offline. Showing cached agricultural telemetry. Do NOT treat as live sensor data."
              };
              return new Response(JSON.stringify(staleData), {
                headers: {
                  'Content-Type': 'application/json',
                  'X-Data-Stale': 'true',
                  'X-Offline-Cached': 'true'
                }
              });
            } catch (e) {
              return cached;
            }
          }
          return new Response(JSON.stringify({
            error: "OFFLINE_UNAVAILABLE",
            is_stale: true,
            is_offline_cached: true,
            message: "No network connectivity and no offline cache available for this telemetry request."
          }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        })
    );
    return;
  }

  // Navigation / Static Page Requests: Stale-While-Revalidate
  const isHtmlNavigation = event.request.mode === 'navigate';
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => (isHtmlNavigation ? (cached || caches.match('/')) : cached));

      return cached || fetchPromise;
    })
  );
});


// Push Notification Handler
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Krishi Jal Irrigation Alert',
    body: 'Agricultural threshold update from field sensors.',
    url: '/alerts'
  };

  if (event.data) {
    try {
      payload = event.data.json();
    } catch (e) {
      payload.body = event.data.text();
    }
  }

  const options = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    vibrate: [200, 100, 200],
    data: { url: payload.url || '/alerts' },
    actions: [
      { action: 'open', title: 'View Alert' },
      { action: 'close', title: 'Dismiss' }
    ]
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action !== 'close') {
    const targetUrl = event.notification.data?.url || '/alerts';
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.includes(targetUrl) && 'focus' in client) {
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
      })
    );
  }
});
