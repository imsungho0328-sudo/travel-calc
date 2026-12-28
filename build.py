"""최신 시장 환율을 받아 template.html에 넣고 index.html을 만든다."""
import json, pathlib, re, urllib.request, datetime as dt
t = open("template.html", encoding="utf-8").read()
codes = re.findall(r'([A-Z]{3}):\["', t.split("const CUR=")[1].split("\n")[0])
def usd(c):
    r = urllib.request.Request(f"https://query1.finance.yahoo.com/v8/finance/chart/{c}=X?interval=1d&range=5d", headers={"User-Agent": "Mozilla/5.0"})
    return json.load(urllib.request.urlopen(r, timeout=30))["chart"]["result"][0]["meta"]["regularMarketPrice"]
krw = usd("KRW")
rates = {c: float(f"{krw if c == 'USD' else krw / usd(c):.6g}") for c in codes}
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
t = t.replace("/*RATES*/{}", json.dumps(rates)).replace("/*STAMP*/", f"{now.year}년 {now.month}월 {now.day}일 {now:%H:%M}")
flags = {p.stem: re.sub(r">\s+<", "><", p.read_text(encoding="utf-8")).strip() for p in sorted(pathlib.Path("flags").glob("*.svg"))}
t = t.replace("/*FLAGS*/{}", json.dumps(flags))
t = t.replace("/*BUILT*/0", str(int(now.timestamp() * 1000)))
open("index.html", "w", encoding="utf-8").write(t)
print(rates)
