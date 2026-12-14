// 构建网页专用的主屏入口与离线缓存。原生包和独立 HTML 无需这些外部文件。
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const index = 'dist/index.html';
const html = fs.readFileSync(index, 'utf8').replace('</head>', `
  <link rel="manifest" href="./manifest.webmanifest">
  <link rel="apple-touch-icon" href="./cloudpop-180.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-title" content="口袋玩具铺">
  <script>
    if (window.isSecureContext && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js').catch(console.warn);
    }
  </script>
</head>`);
fs.writeFileSync(index, html);
const files = ['index.html', 'manifest.webmanifest', 'cloudpop-180.png', 'cloudpop-512.png',
  ...fs.readdirSync('dist/assets').map(file => 'assets/' + file)];
const hash = createHash('sha256');
for (const file of files) hash.update(fs.readFileSync('dist/' + file));
fs.writeFileSync('dist/sw.js', `
const prefix = 'cloudpop-isles:' + self.registration.scope + ':';
const version = prefix + '${hash.digest('hex').slice(0, 16)}';
const files = ${JSON.stringify(files)};
self.addEventListener('install', event => {
  event.waitUntil(caches.open(version).then(cache => cache.addAll(files)));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith(prefix) && key !== version).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  const path = url.href.split('?')[0].slice(self.registration.scope.length) || 'index.html';
  if (files.includes(path)) {
    event.respondWith(caches.open(version).then(cache => cache.match(path)).then(hit => hit || fetch(event.request)));
  }
});
`);
