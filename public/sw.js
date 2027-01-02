const CACHE_NAME = 'wannajoin-shell-v163';

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './discovery.css',
  './first-visit-tour.css',
  './help-requests.css',
  './calendar.css',
  './meeting-map.css',
  './assets/auth/google-logo.png',
  './assets/auth/apple-logo.svg',
  './assets/auth/google-sans-medium.ttf',
  './config.js',
  './manifest.json',
  './favicon.ico',
  './apple-touch-icon.png',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/modal-dialog.js',
  './js/calendar-view.js',
  './js/ui/calendar.js',
  './js/auth.js',
  './vendor/supabase.js',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/leaflet.css',
  './js/constants.js',
  './js/categories.js',
  './js/activity-dictionary.js',
  './js/activity-intent.js',
  './js/activity-cancellation.js',
  './js/discovery.js',
  './js/activity-order.js',
  './js/activity-links.js',
  './js/address-search.js',
  './js/distance-filter.js',
  './js/activity-data.js',
  './js/comment-notifications.js',
  './js/notifications.js',
  './js/ui/comments.js',
  './js/ui/inline-comments.js',
  './js/ui/post-comments.js',
  './js/ui/activity-likes.js',
  './js/ui/activity-actions.js',
  './js/ui/share-sheet.js',
  './js/safety.js',
  './js/store.js',
  './js/demo-store.js',
  './js/live-store.js',
  './js/ui/explore.js',
  './js/ui/first-visit-tour.js',
  './js/ui/post.js',
  './js/ui/location-picker.js',
  './js/ui/time-controls.js',
  './js/ui/inline-time-input.js',
  './js/time-values.js',
  './js/ui/meeting-map.js',
  './js/ui/category-picker.js',
  './js/ui/looping-category-strip.js',
  './js/ui/category-wheel.js',
  './js/ui/create-category-input.js',
  './js/ui/date-strip.js',
  './js/ui/active.js',
  './js/ui/feed.js',
  './js/ui/me.js',
  './js/ui/moderation-modal.js',
  './legal/privacy.html',
  './legal/terms.html',
  './legal/child-safety.html',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        try {
          const entries = await Promise.allSettled(APP_SHELL_ASSETS.map(async (asset) => {
            // A new URL bypasses both an older worker and the browser's HTTP cache.
            const url = new URL(asset, self.location.href);
            url.searchParams.set('__shell', CACHE_NAME);
            const response = await fetch(url, { cache: 'no-store' });
            if (!response.ok) throw new Error(`Could not cache ${asset}: ${response.status}`);
            // Consume each response immediately so pending bodies cannot stall later fetches.
            await cache.put(asset, response);
          }));
          const failure = entries.find(entry => entry.status === 'rejected');
          if (failure) throw failure.reason;
        } catch (error) {
          await caches.delete(CACHE_NAME);
          throw error;
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (e.g., Supabase API, Storage, or ESM CDN)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Keep side-by-side Antigravity Edition independent of the root shell cache
  if (url.pathname.includes('/antigravity/')) {
    return;
  }

  // Network-first for HTML navigation so fresh updates land cleanly, with cached fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Cache-first for static app shell assets, falling back to network
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});

