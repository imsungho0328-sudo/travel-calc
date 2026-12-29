// 같이 쓰는 여행 가계부를 맡아 둔다. 내용은 휴대폰에서 잠근 채로 오므로 서버는 읽을 수 없다.
// id는 초대 코드에서 만든 값이고, 코드 자체는 서버로 오지 않는다. 저장소는 Upstash Redis(Vercel Storage에서 연결).
const find = re => process.env[Object.keys(process.env).find(k => re.test(k))];
const DAYS = 400, MAX = 7e5;

// 버전이 다를 때만 내용을 준다. "0"은 없음, "-1"은 공유를 끝낸 여행
const GET = `local v=redis.call('HGET',KEYS[1],'v')
if not v then return {'0'} end
if v==ARGV[1] or v=='-1' then return {v} end
return {v,redis.call('HGET',KEYS[1],'d')}`;
// 그사이 다른 사람이 바꿨으면 저장하지 않고 최신 내용을 돌려준다. 새로 만드는 횟수는 하루 60번까지
const PUT = `local v=redis.call('HGET',KEYS[1],'v') or '0'
if v=='-1' then return {'no',v} end
if v~=ARGV[1] then return {'no',v,redis.call('HGET',KEYS[1],'d') or ''} end
if v=='0' then
  local n=redis.call('INCR',KEYS[2])
  if n==1 then redis.call('EXPIRE',KEYS[2],86400) end
  if n>60 then return {'many'} end
end
redis.call('HSET',KEYS[1],'v',ARGV[2],'d',ARGV[3])
redis.call('EXPIRE',KEYS[1],ARGV[4])
return {'ok',ARGV[2]}`;
const END = `if redis.call('EXISTS',KEYS[1])==1 then
  redis.call('HSET',KEYS[1],'v','-1')
  redis.call('HDEL',KEYS[1],'d')
end
return {'ok','-1'}`;

export default async function handler(req, res) {
  const url = find(/(KV_REST_API|REDIS_REST)_URL$/), token = find(/(KV_REST_API|REDIS_REST)_TOKEN$/);
  const send = (status, body, cache = "no-store") => {
    res.statusCode = status;
    res.setHeader("Cache-Control", cache);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(body));
  };
  // 저장소가 연결됐는지 알려 준다. 연결 전에는 앱이 버튼을 숨긴다
  if (req.method === "GET") return send(200, { on: !!(url && token) }, "public, max-age=0, s-maxage=3600");
  if (req.method !== "POST") return send(405, { error: "POST만 받습니다" });
  if (!url || !token) return send(503, { error: "저장소가 연결되지 않았습니다" });
  try {
    const { op, id, v, d } = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) || {};
    if (!/^[0-9a-f]{64}$/.test(id) || (op !== "end" && !/^\d{1,16}$/.test(v))) return send(400, { error: "잘못된 요청" });
    if (op === "put" && !(typeof d === "string" && /^[\w+/=]+$/.test(d))) return send(400, { error: "잘못된 요청" });
    if (op === "put" && d.length > MAX) return send(413, { error: "기록이 너무 많습니다" });
    const run = async (script, keys, args) => {
      const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(["EVAL", script, String(keys.length), ...keys, ...args]), signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      if (!r.ok || j.error) throw new Error(`저장소 응답 ${r.status} ${j.error || ""}`);
      return j.result.map(String);
    };
    const key = "trip:" + id;
    if (op === "get") { const [n, data] = await run(GET, [key], [v]); return send(200, { v: n, d: data }); }
    if (op === "end") { await run(END, [key], []); return send(200, { v: "-1" }); }
    if (op === "put") {
      const ip = String(req.headers["x-real-ip"] || "").slice(0, 60);
      const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token + ip))).toString("hex").slice(0, 24);
      const next = `${Date.now()}${String(Math.floor(Math.random() * 1000)).padStart(3, "0")}`;
      const [s, n, data] = await run(PUT, [key, "new:" + hash], [v, next, d, String(DAYS * 86400)]);
      if (s === "many") return send(429, { error: "오늘은 더 만들 수 없습니다" });
      return send(s === "ok" ? 200 : 409, { v: n, d: data || undefined });
    }
    send(400, { error: "잘못된 요청" });
  } catch (e) {
    console.error(e);
    send(502, { error: "저장소에 연결하지 못했습니다" });
  }
}
