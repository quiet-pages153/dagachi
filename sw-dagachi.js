// 오프라인 저장. dagachi-v46는 build.py가 판 번호로 바꾼다.
const CACHE = 'dagachi-v46';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable-512.png', './apple-touch-icon.png'];
const PREFIX = CACHE.replace(/-v\d+$/, '-');
const VERSION = Number(CACHE.slice(PREFIX.length + 1));

// 새 판 설치: 파일을 모두 받은 뒤에만 저장. index.html이 이 앱 것(app-id)·같은 판이 아니면 설치를 멈춰 옛 판을 그대로 쓴다
// (version.json은 보지 않음: 서버 시차로 version.json만 늦어도 설치가 막히지 않게)
self.addEventListener('install', e => e.waitUntil((async () => {
  const files = await Promise.all(FILES.map(async file => {
    const res = await fetch(file, { cache: 'no-store' });
    if (!res.ok) throw new Error(file);
    if (file === './' || file === './index.html') {
      const html = await res.clone().text();
      if (!isMine(html) || !html.includes(`\nconst APP_V=${VERSION}, APP_ID=`)) throw new Error(file);
    }
    return [file, res];
  }));
  const c = await caches.open(CACHE);
  await Promise.all(files.map(([file, res]) => c.put(file, res)));
  await self.skipWaiting();
})()));

// 내 앱 이름이 붙은 옛 캐시만 지운다 (같은 주소의 다른 앱 캐시는 그대로)
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));

const isMine = html => html.slice(0, 600).includes('name="app-id" content="' + PREFIX.slice(0, -1) + '"');
const cached = (req, options) => caches.open(CACHE).then(c => c.match(req, options));

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  if (url.pathname.endsWith('/version.json')) return;
  // 화면: 저장본을 먼저 (빠르고 오프라인에서도 열림). 다른 앱 파일이 올라가도 저장본으로 연다
  if (req.mode === 'navigate') {
    e.respondWith(cached('./index.html').then(hit => hit || fetch(req).then(async res => {
      if (res.ok && !res.redirected && isMine(await res.clone().text())) { const c = res.clone(); caches.open(CACHE).then(x => x.put('./index.html', c)); }
      return res;
    })));
    return;
  }
  if (/\.(png|webmanifest)$/.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(req, c)); } return res; })
      .catch(() => cached(req, { ignoreSearch: true })));
    return;
  }
  e.respondWith(cached(req, { ignoreSearch: true }).then(hit => hit || fetch(req)));
});
