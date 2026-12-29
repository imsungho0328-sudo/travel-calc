// 오프라인 지원: 인터넷이 되면 항상 최신 페이지를, 안 되거나 느리면 저장해 둔 페이지를 연다.
const CACHE = "travel-calc-v1";
const FILES = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-mask-512.png"]; // 아이콘 2판
self.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

async function save(req, res) {
  if (res.ok) { const copy = res.clone(); await (await caches.open(CACHE)).put(req, copy); }
  return res;
}
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.pathname.includes("/api/") || u.pathname.endsWith("/version.json")) return; // 환율은 페이지가 따로 보관한다
  if (e.request.mode === "navigate") {
    const net = fetch(e.request).then(r => save("./", r));
    e.waitUntil(net.catch(() => {}));
    const slow = new Promise(r => setTimeout(r, 3000)).then(() => caches.match("./")).then(r => r || net);
    e.respondWith(Promise.race([net, slow]).catch(() => caches.match("./").then(r => r || Response.error())));
  } else if (u.origin === location.origin || /^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(x => save(e.request, x))));
  }
});
