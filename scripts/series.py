"""Long daily history (2015 起) for every asset the Pro dashboard can show or backtest.

Sources: Yahoo Finance chart API (US/HK indices, crypto, gold futures, FX)
and Tencent Securities K-line API (A-share indices). Results are cached in
memory for 15 minutes and on disk under data/cache/, so the page still works
offline with the last good download.
"""
import datetime as dt
import json
import math
import subprocess
import threading
import time
from pathlib import Path
from urllib.parse import quote, urlencode
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
CACHE_DIR = ROOT / "data" / "cache"
START = dt.date(2015, 1, 1)
TTL = 15 * 60

# key: (name, code shown to users, provider, provider symbol, currency, group)
CATALOG = {
    "btc":    ("比特币",       "BTC-USD",   "yahoo",   "BTC-USD",   "USD", "加密资产"),
    "gold":   ("黄金",         "COMEX GC",  "yahoo",   "GC=F",      "USD", "大宗商品"),
    "csi":    ("沪深300",      "000300.SH", "tencent", "sh000300",  "CNY", "A股"),
    "sp":     ("标普500",      "SPX",       "yahoo",   "^GSPC",     "USD", "美股"),
    "sse50":  ("上证50",       "000016.SH", "tencent", "sh000016",  "CNY", "A股"),
    "csi500": ("中证500",      "000905.SH", "tencent", "sh000905",  "CNY", "A股"),
    "cyb":    ("创业板指",     "399006.SZ", "tencent", "sz399006",  "CNY", "A股"),
    "shcomp": ("上证指数",     "000001.SH", "tencent", "sh000001",  "CNY", "A股"),
    "ndx":    ("纳斯达克100",  "NDX",       "yahoo",   "^NDX",      "USD", "美股"),
    "dji":    ("道琼斯",       "DJI",       "yahoo",   "^DJI",      "USD", "美股"),
    "hsi":    ("恒生指数",     "HSI",       "yahoo",   "^HSI",      "HKD", "港股"),
    "tlt":    ("美债20年+",    "TLT",       "yahoo",   "TLT",       "USD", "债券"),
    "eth":    ("以太坊",       "ETH-USD",   "yahoo",   "ETH-USD",   "USD", "加密资产"),
    "usdcny": ("美元兑人民币", "USDCNY",    "yahoo",   "CNY=X",     "CNY", "汇率"),
}
locks = {key: threading.Lock() for key in CATALOG}
memory = {}


def curl(url, seconds=20):
    return subprocess.check_output(["curl", "-fsSL", "--max-time", str(seconds), "--retry", "1",
                                    "-A", "Mozilla/5.0", url], stderr=subprocess.DEVNULL)


def ok(*values):
    return all(isinstance(v, (int, float)) and math.isfinite(v) and v > 0 for v in values)


def from_yahoo(symbol):
    query = urlencode({"period1": int(dt.datetime(START.year, START.month, START.day, tzinfo=dt.timezone.utc).timestamp()),
                       "period2": int(time.time()) + 86400, "interval": "1d"})
    last_error = None
    for host in ("query1", "query2"):
        try:
            url = f"https://{host}.finance.yahoo.com/v8/finance/chart/{quote(symbol, safe='')}?{query}"
            result = json.loads(curl(url))["chart"]["result"][0]
            break
        except (ValueError, KeyError, IndexError, TypeError, subprocess.SubprocessError) as error:
            last_error = error
    else:
        raise last_error
    zone = ZoneInfo(result["meta"]["exchangeTimezoneName"])
    q = result["indicators"]["quote"][0]
    rows = {}
    for i, stamp in enumerate(result["timestamp"]):
        o, h, l, c, v = (q[k][i] for k in ("open", "high", "low", "close", "volume"))
        if not ok(c):
            continue
        o, h, l = (x if ok(x) else c for x in (o, h, l))
        day = dt.datetime.fromtimestamp(stamp, zone).date().isoformat()
        rows[day] = [day, round(o, 6), round(max(h, o, c), 6), round(min(l, o, c), 6), round(c, 6), v or 0]
    return [rows[d] for d in sorted(rows)]


def from_tencent(symbol):
    today = dt.datetime.now(ZoneInfo("Asia/Shanghai")).date()
    rows = {}
    for year in range(START.year, today.year + 1):
        query = urlencode({"param": f"{symbol},day,{year}-01-01,{year}-12-31,640,qfq"})
        data = json.loads(curl("https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?" + query))["data"][symbol]
        for day, o, c, h, l, v, *_ in data.get("day", data.get("qfqday", [])):
            o, c, h, l, v = map(float, (o, c, h, l, v))
            if ok(o, c, h, l):
                rows[day] = [day, o, h, l, c, v]
    return [rows[d] for d in sorted(rows)]


def download(key):
    name, code, provider, symbol, currency, group = CATALOG[key]
    rows = from_yahoo(symbol) if provider == "yahoo" else from_tencent(symbol)
    if len(rows) < 250:
        raise ValueError(f"{key}: only {len(rows)} rows")
    return {"key": key, "name": name, "code": code, "currency": currency, "group": group,
            "source": "Yahoo Finance" if provider == "yahoo" else "腾讯证券",
            "fetchedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "fields": ["date", "open", "high", "low", "close", "volume"], "rows": rows}


refreshing = set()


def fetch_and_store(key):
    """Download one series, write the disk cache and the memory cache. Raises on failure."""
    path = CACHE_DIR / f"{key}.json"
    with locks[key]:
        data = download(key)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
        tmp.replace(path)
        memory[key] = (time.monotonic() + TTL, data)
        return data


def refresh_later(key):
    """Refresh in a background thread; requests keep getting the cached copy meanwhile."""
    if key in refreshing:
        return
    refreshing.add(key)

    def run():
        try:
            fetch_and_store(key)
        except (OSError, ValueError, KeyError, IndexError, TypeError, subprocess.SubprocessError):
            old = memory.get(key, (0, None))[1]
            if old is not None:  # retry in a minute
                memory[key] = (time.monotonic() + 60, dict(old, stale=True))
        finally:
            refreshing.discard(key)
    threading.Thread(target=run, daemon=True).start()


def get(key):
    """Stale-while-revalidate: answer from memory or disk at once, refresh when expired."""
    expiry, data = memory.get(key, (0, None))
    if data is None:
        path = CACHE_DIR / f"{key}.json"
        if path.is_file():
            try:
                data = json.loads(path.read_text())
                memory[key] = (0, data)
            except (OSError, ValueError):
                data = None
    if data is None:
        return fetch_and_store(key)  # first ever download: wait for it
    if time.monotonic() >= expiry:
        refresh_later(key)
    return data


def catalog():
    return [{"key": k, "name": v[0], "code": v[1], "currency": v[4], "group": v[5]} for k, v in CATALOG.items()]


quote_cache = {}


def live_quote(key):
    """Live quote for A-share indices from Tencent (qt.gtimg.cn), cached 10 s."""
    name, code, provider, symbol, currency, group = CATALOG[key]
    if provider != "tencent":
        raise KeyError(key)
    expiry, data = quote_cache.get(key, (0, None))
    if time.monotonic() < expiry:
        return data
    try:
        fields = curl(f"https://qt.gtimg.cn/q={symbol}", 6).decode("gbk").split("~")
        if fields[2] != symbol[2:]:
            raise ValueError("Unexpected symbol")
        zone = ZoneInfo("Asia/Shanghai")
        stamp = dt.datetime.strptime(fields[30], "%Y%m%d%H%M%S").replace(tzinfo=zone)
        price, previous = float(fields[3]), float(fields[4])
        if not ok(price, previous):
            raise ValueError("Invalid quote")
        now = dt.datetime.now(zone)
        off = now.weekday() >= 5 or not (dt.time(9, 30) <= now.time() < dt.time(11, 30) or dt.time(13) <= now.time() < dt.time(15))
        data = {"asset": key, "price": price, "previous": previous, "change": (price / previous - 1) * 100,
                "asOf": stamp.isoformat(), "source": "腾讯证券", "off": off}
    except (OSError, ValueError, IndexError, subprocess.SubprocessError):
        if data is None:
            raise
        data = dict(data, stale=True)
    quote_cache[key] = (time.monotonic() + 10, data)
    return data
