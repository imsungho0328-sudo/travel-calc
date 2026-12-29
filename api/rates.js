// 오늘의 환율: Frankfurter(https://frankfurter.dev)의 기준 환율을 외화 1단위당 원화로 바꿔 준다.
// 여러 중앙은행의 발표를 섞은 값이라 하루 한 번에서 몇 번 바뀐다. 무료이며 상업적 이용이 가능하다.
// 통화를 추가할 때는 template.html의 CUR에도 넣는다.
const CODES = "JPY USD EUR VND THB TWD CNY HKD PHP SGD MYR IDR GBP CHF AUD NZD CAD TRY CZK HUF MOP KHR LAK MNT INR AED DKK NOK SEK PLN RON RSD ALL BAM MKD RUB GEL AMD AZN KZT UZS NPR LKR MVR PKR BDT BND QAR SAR OMR BHD KWD JOD ILS EGP MAD TND KES TZS UGX RWF ZAR NAD ZMW MUR SCR MGA MXN BRL ARS CLP PEN COP BOB PYG UYU CRC GTQ DOP JMD BSD XPF".split(" ");

export default async function handler(req, res) {
  try {
    const r = await fetch(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=KRW,${CODES.join(",")}`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`환율 응답 ${r.status}`);
    const list = await r.json(), krw = list.find(x => x.quote === "KRW");
    if (!(krw?.rate > 0)) throw new Error("원화 환율 없음");
    const rates = { USD: krw.rate };
    for (const { quote, rate } of list) if (CODES.includes(quote) && rate > 0) rates[quote] = krw.rate / (quote === "USD" ? 1 : rate);
    // 1시간 동안은 모든 방문자가 같은 결과를 나눠 쓴다. 그 뒤 하루까지는 지난 값을 먼저 주고 뒤에서 새로 받는다
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ at: Date.now(), day: krw.date, rates }));
  } catch (e) {
    console.error(e);
    res.statusCode = 502;
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify({ error: "환율을 받아오지 못했습니다" }));
  }
}
