/* Service worker — cho phép mở dashboard khi mất mạng.
 * - Trang HTML và tệp cùng nguồn khác: mạng trước, mất mạng thì dùng bản đã lưu (luôn lấy bản mới khi có mạng).
 * - fonts/ và vendor/ (tên tệp có số phiên bản): lấy bản đã lưu trước.
 * - Không can thiệp yêu cầu tới máy chủ khác (Google Sheet, Apps Script, Cloudflare Worker): dữ liệu nhiệm vụ
 *   khi mất mạng lấy từ bản dashboard đã lưu trên trình duyệt (localStorage), không lấy từ bộ đệm này.
 * Đổi PHIEN_BAN khi đổi danh sách tệp để xóa bộ đệm cũ.
 */
const PHIEN_BAN = 'dhnv-v1';
const TAI_TRUOC = [
  './', 'index.html', 'dashboard.webmanifest', 'dashboard-icon-192.png', 'dashboard-icon-180.png',
  'vendor/chart-4.5.1.umd.min.js', 'vendor/xlsx-0.18.5.full.min.js',
  'fonts/be-vietnam-pro-latin-400.woff2', 'fonts/be-vietnam-pro-latin-500.woff2',
  'fonts/be-vietnam-pro-latin-600.woff2', 'fonts/be-vietnam-pro-latin-700.woff2',
  'fonts/be-vietnam-pro-vietnamese-400.woff2', 'fonts/be-vietnam-pro-vietnamese-500.woff2',
  'fonts/be-vietnam-pro-vietnamese-600.woff2', 'fonts/be-vietnam-pro-vietnamese-700.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PHIEN_BAN).then((c) => c.addAll(TAI_TRUOC)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('dhnv-') && k !== PHIEN_BAN).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function coDinh(url) { return /\/(fonts|vendor)\//.test(url.pathname); }

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (coDinh(url)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(PHIEN_BAN).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith(fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(PHIEN_BAN).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, {ignoreSearch: req.mode === 'navigate'})
    .then((hit) => hit || (req.mode === 'navigate' ? caches.match('index.html') : undefined))
    .then((hit) => hit || Response.error())));
});
