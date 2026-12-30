// Cloudflare용 입구. Vercel에서 쓰던 api/ 파일을 그대로 불러 써서 두 곳에서 똑같이 돌아간다.
// 나머지 파일은 Cloudflare가 바로 보내 주고, 맞는 파일이 없을 때만 여기로 온다.
import rates from "./api/rates.js";
import share from "./api/share.js";

async function run(handler, request) {
  const headers = new Headers(), out = { status: 200, body: "" };
  const req = { method: request.method, headers: { "x-real-ip": request.headers.get("cf-connecting-ip") || "" } };
  if (request.method === "POST") {
    const text = await request.text();
    try { req.body = JSON.parse(text); } catch { req.body = null; }
  }
  await handler(req, {
    set statusCode(n) { out.status = n; }, get statusCode() { return out.status; },
    setHeader: (k, v) => headers.set(k, v), end: b => { out.body = b; },
  });
  return new Response(out.body, { status: out.status, headers });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/share") return run(share, request);
    if (url.pathname === "/api/rates") { // 1시간 동안은 받아 둔 환율을 나눠 쓴다
      const key = new Request(url.origin + url.pathname), hit = await caches.default.match(key);
      if (hit) return hit;
      const res = await run(rates, request);
      if (res.ok) ctx.waitUntil(caches.default.put(key, res.clone()));
      return res;
    }
    if (url.pathname === "/") return env.ASSETS.fetch(new Request(new URL("/index.html", url), request));
    return env.ASSETS.fetch(request);
  },
};
