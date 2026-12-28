// 실시간 환율: Yahoo Finance의 달러 환율을 받아 외화 1단위당 원화로 바꿔 준다.
// 통화를 추가할 때는 template.html의 CUR에도 넣는다.
const CODES = "JPY USD EUR VND THB TWD CNY HKD PHP SGD MYR IDR GBP CHF AUD NZD CAD TRY CZK HUF MOP KHR LAK MNT INR AED DKK NOK SEK PLN RON RSD ALL BAM MKD RUB GEL AMD AZN KZT UZS NPR LKR MVR PKR BDT BND QAR SAR OMR BHD KWD JOD ILS EGP MAD TND KES TZS UGX RWF ZAR NAD ZMW MUR SCR MGA MXN BRL ARS CLP PEN COP BOB PYG UYU CRC GTQ DOP JMD BSD XPF".split(" ");
const PAIR = { RON: "EURRON=X" }; // 달러 환율 갱신이 멈춘 통화는 유로 환율로 계산한다

async function quotes(symbols) {
  const r = await fetch(`https://query1.finance.yahoo.com/v7/finance/spark?symbols=${symbols.join(",")}&range=1d&interval=1d`,
    { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`환율 응답 ${r.status}`);
  return (await r.json()).spark.result.map(x => [x.symbol, x.response?.[0]?.meta?.regularMarketPrice]);
}

export default async function handler(req, res) {
  try {
    const symbols = ["KRW=X", ...CODES.filter(c => c !== "USD").map(c => PAIR[c] || `${c}=X`)], jobs = [];
    for (let i = 0; i < symbols.length; i += 20) jobs.push(quotes(symbols.slice(i, i + 20))); // 한 번에 20개까지
    const done = await Promise.allSettled(jobs);
    const price = Object.fromEntries(done.filter(x => x.status === "fulfilled").flatMap(x => x.value)), krw = price["KRW=X"];
    if (!(krw > 0)) throw new Error("원화 환율 없음");
    const rates = { USD: krw };
    for (const c of CODES) {
      const p = PAIR[c] ? price[PAIR[c]] * price["EUR=X"] : price[`${c}=X`];
      if (c !== "USD" && p > 0) rates[c] = krw / p;
    }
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
