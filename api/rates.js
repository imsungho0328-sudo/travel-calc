// 실시간 환율: Yahoo Finance의 달러 환율을 받아 외화 1단위당 원화로 바꿔 준다.
const CODES = "JPY USD EUR VND THB TWD CNY HKD PHP SGD MYR IDR GBP CHF AUD NZD CAD TRY CZK HUF MOP KHR LAK MNT INR AED".split(" ");

async function usd(code) {
  const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${code}=X?interval=1d&range=5d`,
    { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`${code} ${r.status}`);
  const p = (await r.json()).chart.result[0].meta.regularMarketPrice;
  if (!(p > 0)) throw new Error(`${code} 값 없음`);
  return p;
}

export default async function handler(req, res) {
  try {
    const krw = await usd("KRW");
    const got = await Promise.allSettled(CODES.map(async c => [c, c === "USD" ? krw : krw / await usd(c)]));
    const rates = Object.fromEntries(got.filter(x => x.status === "fulfilled").map(x => x.value));
    // 60초 동안은 모든 방문자가 같은 결과를 나눠 쓴다
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ at: Date.now(), rates }));
  } catch (e) {
    console.error(e);
    res.statusCode = 502;
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify({ error: "환율을 받아오지 못했습니다" }));
  }
}
