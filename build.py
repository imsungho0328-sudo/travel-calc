"""최신 시장 환율과 국기를 template.html에 넣고 index.html을 만든다."""
import base64, datetime as dt, json, pathlib, re, urllib.request
t = pathlib.Path("template.html").read_text(encoding="utf-8")
codes = re.findall(r'([A-Z]{3}):\["', t.split("const CUR=")[1].split("\n")[0])
PAIR = {"RON": "EURRON=X"}  # api/rates.js와 같게 유지
symbols = ["KRW=X"] + [PAIR.get(c, c + "=X") for c in codes if c != "USD"]
price = {}
for i in range(0, len(symbols), 20):
    url = "https://query1.finance.yahoo.com/v7/finance/spark?range=1d&interval=1d&symbols=" + ",".join(symbols[i:i + 20])
    q = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30))
    price |= {x["symbol"]: x["response"][0]["meta"]["regularMarketPrice"] for x in q["spark"]["result"]}
krw = price["KRW=X"]
per = lambda c: 1 if c == "USD" else price[PAIR[c]] * price["EUR=X"] if c in PAIR else price[c + "=X"]
rates = {c: float(f"{krw / per(c):.6g}") for c in codes}
flags = {p.stem: re.sub(r">\s+<", "><", p.read_text(encoding="utf-8")).strip() for p in sorted(pathlib.Path("flags").glob("*.svg"))}
flags |= {p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode() for p in sorted(pathlib.Path("flags").glob("*.webp"))}
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
for a, b in {"/*RATES*/{}": json.dumps(rates), "/*FLAGS*/{}": json.dumps(flags), "/*BUILT*/0": str(int(now.timestamp() * 1000)),
             "/*STAMP*/": f"{now.year}년 {now.month}월 {now.day}일 {now:%H:%M}"}.items():
    t = t.replace(a, b)
pathlib.Path("index.html").write_text(t, encoding="utf-8")
print(len(rates), "통화", len(flags), "국기", len(t) // 1024, "KB")
