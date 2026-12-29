"""최신 기준 환율과 국기를 template.html에 넣고 index.html을 만든다."""
import base64, datetime as dt, json, pathlib, re, urllib.request
t = pathlib.Path("template.html").read_text(encoding="utf-8")
codes = re.findall(r'([A-Z]{3}):\["', t.split("const CUR=")[1].split("\n")[0])
url = "https://api.frankfurter.dev/v2/rates?base=USD&quotes=KRW," + ",".join(codes)
q = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "travel-calc-build"}), timeout=30))
price = {x["quote"]: x["rate"] for x in q} | {"USD": 1}
day = next(x["date"] for x in q if x["quote"] == "KRW")
rates = {c: float(f"{price['KRW'] / price[c]:.6g}") for c in codes}  # 빠진 통화가 있으면 여기서 멈춘다
flags = {p.stem: re.sub(r">\s+<", "><", p.read_text(encoding="utf-8")).strip() for p in sorted(pathlib.Path("flags").glob("*.svg"))}
flags |= {p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode() for p in sorted(pathlib.Path("flags").glob("*.webp"))}
now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9)))
for a, b in {"/*RATES*/{}": json.dumps(rates), "/*FLAGS*/{}": json.dumps(flags), "/*BUILT*/0": str(int(now.timestamp() * 1000)),
             "/*DAY*/": day}.items():
    t = t.replace(a, b)
pathlib.Path("index.html").write_text(t, encoding="utf-8")
pathlib.Path("version.json").write_text(json.dumps({"built": int(now.timestamp() * 1000)}))  # 켜 둔 앱이 새 버전을 알아보는 값
print(len(rates), "통화", len(flags), "국기", len(t) // 1024, "KB")
