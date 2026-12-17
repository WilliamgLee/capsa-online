// Service worker Blackjack Malam: bikin web bisa dibuka offline (mode solo) dan menerima notifikasi undangan.
const C = 'bm-v5';
const SHELL = ['/capsa', '/capsa/style.css', '/capsa/app.js', '/capsa/frames.js', '/capsa/fx3d.js', '/capsa/audio.js', '/capsa/net.js', '/capsa/firebase-config.js', '/capsa/manifest.webmanifest', '/capsa/icons/icon-192.png',
  '/capsa/snd/bigwin.mp3', '/capsa/snd/chip.mp3', '/capsa/snd/lose.mp3', '/capsa/snd/pot.mp3', '/capsa/snd/qc0.mp3', '/capsa/snd/qc1.mp3', '/capsa/snd/qc2.mp3', '/capsa/snd/qc3.mp3', '/capsa/snd/qc4.mp3', '/capsa/snd/qc5.mp3', '/capsa/snd/qc6.mp3', '/capsa/snd/qc7.mp3', '/capsa/snd/vo_bigwin.mp3', '/capsa/snd/vo_congrats.mp3', '/capsa/snd/vo_lose.mp3', '/capsa/snd/vo_win.mp3', '/capsa/snd/win.mp3', '/capsa/snd/a_fold.mp3', '/capsa/snd/a_check.mp3', '/capsa/snd/a_call.mp3', '/capsa/snd/a_raise.mp3', '/capsa/snd/a_allin.mp3', '/capsa/snd/a_hit.mp3', '/capsa/snd/a_stand.mp3', '/capsa/snd/a_double.mp3', '/capsa/snd/a_split.mp3', '/capsa/snd/a_pass.mp3', '/capsa/snd/a_tutup.mp3', '/capsa/snd/fx_spark.mp3', '/capsa/snd/fx_fire.mp3', '/capsa/snd/fx_ice.mp3', '/capsa/snd/fx_bolt.mp3', '/capsa/snd/fx_confetti.mp3', '/capsa/snd/buy.mp3', '/capsa/snd/fx_goldrain.mp3', '/capsa/snd/fx_dragon.mp3', '/capsa/snd/fx_blackhole.mp3', '/capsa/snd/fx_tsunami.mp3', '/capsa/snd/fx_meteor.mp3'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Strategi: suara & ikon ambil dari cache dulu (jarang berubah). Halaman, CSS, JS ambil dari jaringan dulu
// supaya update langsung kelihatan; kalau offline baru pakai salinan di cache.
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (/^\/capsa\/(snd|icons)\//.test(u.pathname)) {
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })));
    return;
  }
  e.respondWith(fetch(r).then(res => { if (res.ok && res.type === 'basic') { const cp = res.clone(); caches.open(C).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('/capsa'))));
});
// Notifikasi undangan dari server (/api/push)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  const url = typeof d.url === 'string' && d.url.startsWith('/capsa') ? d.url : '/capsa';
  e.waitUntil(self.registration.showNotification(String(d.title || 'Blackjack Malam').slice(0, 60), {
    body: String(d.body || '').slice(0, 140), icon: '/capsa/icons/icon-192.png', badge: '/capsa/icons/icon-192.png',
    tag: String(d.tag || 'bm'), renotify: true, data: { url } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = new URL(e.notification.data && e.notification.data.url || '/capsa', location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(location.origin)) return c.navigate(url).then(w => (w || c).focus()).catch(() => c.focus());
    return self.clients.openWindow(url);
  }));
});
