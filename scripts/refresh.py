"""Refresh the dashboard's validated daily closes. Uses only Python and curl."""
import concurrent.futures
import datetime as dt
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile
import time
from urllib.parse import quote, urlencode
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
ASSETS = {"btc": "BTC-USD", "gold": "GC=F", "csi": "000300.SS", "sp": "^GSPC", "sse": "000016.SS"}
START = dt.date(2020, 1, 1)


def fetch(url):
    response = subprocess.check_output(["curl", "--fail", "--silent", "--show-error",
        "--location", "--max-time", "35", "--retry", "1", "--user-agent",
        "Mozilla/5.0", url], text=True)
    return json.loads(response)


def yahoo(symbol, host, since=START):
    query = urlencode({"period1": int(dt.datetime.combine(since, dt.time(), tzinfo=dt.timezone.utc).timestamp()), "period2": int(time.time()), "interval": "1d"})
    url = f"https://{host}.finance.yahoo.com/v8/finance/chart/{quote(symbol, safe='')}?{query}"
    result = fetch(url)["chart"]["result"][0]
    meta = result["meta"]
    zone = ZoneInfo(meta["exchangeTimezoneName"])
    now = dt.datetime.now(zone)
    today = now.date()
    # Always omit the current exchange day, including any provisional daily bar.
    rows = {}
    quote_data = result["indicators"]["quote"][0]
    for i, stamp in enumerate(result["timestamp"]):
        close = quote_data["close"][i]
        day = dt.datetime.fromtimestamp(stamp, zone).date()
        if START <= day < today and close and math.isfinite(close) and close > 0:
            rows[day.isoformat()] = [round(close, 6), *(quote_data[field][i] for field in ("open","high","low","volume"))]
    return sorted(rows.items()), "Yahoo Finance"


def tencent(symbol):
    ticker = "sh" + symbol.split(".")[0]
    today = dt.datetime.now(ZoneInfo("Asia/Shanghai")).date()
    rows = {}
    for year in range(START.year, today.year + 1):
        query = urlencode({"param": f"{ticker},day,{year}-01-01,{year}-12-31,640,qfq"})
        data = fetch("https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?" + query)["data"][ticker]
        for date, opening, close, high, low, volume, *_ in data.get("day", data.get("qfqday", [])):
            if date < today.isoformat() and float(close) > 0:
                rows[date] = [float(x) for x in (close, opening, high, low, volume)]
    return sorted(rows.items()), "腾讯证券"


def download(item):
    key, symbol = item
    getters = [lambda host=host: yahoo(symbol, host) for host in ("query1", "query2")]
    if symbol.endswith(".SS"):
        getters.append(lambda: tencent(symbol))
    errors = []
    for getter in getters:
        try:
            rows, source = getter()
            if len(rows) < 720 or (dt.date.fromisoformat(rows[-1][0]) - dt.date.fromisoformat(rows[0][0])).days < 1095:
                raise ValueError(f"历史覆盖不足 ({len(rows)} 条)")
            print(f"{symbol}: {source}, {len(rows)} rows, {rows[0][0]} – {rows[-1][0]}", flush=True)
            return key, {"source": source, "symbol": symbol, "rows": [[date, *values] for date, values in rows]}
        except (OSError, ValueError, TypeError, KeyError, IndexError, subprocess.SubprocessError) as error:
            errors.append(str(error))
    raise RuntimeError(f"{symbol}: " + " / ".join(errors))


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        data = dict(pool.map(download, ASSETS.items()))
    # Replace all series together so an interrupted refresh keeps the previous snapshot.
    target = ROOT / "data" / "markets.js"
    with tempfile.NamedTemporaryFile("w", encoding="utf-8", dir=target.parent, delete=False) as out:
        out.write("window.MARKETS=" + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    os.replace(out.name, target)
