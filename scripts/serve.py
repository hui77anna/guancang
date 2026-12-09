"""Serve the workbench and its daily-bar API on loopback. Python 3.9+, curl."""
import argparse
import datetime as dt
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import mimetypes
import subprocess
import threading
import time
from urllib.parse import parse_qs, urlencode, urlsplit
import webbrowser
from zoneinfo import ZoneInfo

import industry
import market_quotes
import btc_feed
import funds
import series
import portfolio
from refresh import ASSETS, ROOT, yahoo

SYMBOLS = {key: ASSETS[key] for key in ("csi", "btc", "gold", "sp")}
PUBLIC = {"guancang.html", "pro.html", "index.html", "style.css", "engine.js", "app.js", "study.js", "strategy.js", "replay.js"}
CACHE_SECONDS = 300
cache = {}
locks = {key: threading.Lock() for key in SYMBOLS}
raw = (ROOT / "data/markets.js").read_text()
snapshot = json.loads(raw.split("=", 1)[1].strip().rstrip(";"))


def tencent_recent(since):
    now = dt.datetime.now(ZoneInfo("Asia/Shanghai"))
    # Start within the snapshot overlap and stay below Tencent's per-call cap.
    result = []
    for year in range(since.year, now.year + 1):
        start = max(since, dt.date(year, 1, 1))
        end = min(now.date(), dt.date(year, 12, 31))
        query = urlencode({"param": f"sh000300,day,{start},{end},640,qfq"})
        data = subprocess.check_output(["curl", "-fsSL", "--max-time", "12",
            "https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?" + query], text=True)
        series = json.loads(data)["data"]["sh000300"]
        for date, opening, close, high, low, volume, *_ in series.get("day", []):
            if date == now.date().isoformat() and now.time() < dt.time(15, 10):
                continue
            result.append([date, *map(float, (close, opening, high, low, volume))])
    return result, "腾讯证券"


def load_history(key):
    base = snapshot[key]["rows"]
    since = dt.date.fromisoformat(base[-1][0]) - dt.timedelta(days=120)
    if key == "csi":
        fresh, source = tencent_recent(since)
    else:
        for host in ("query1", "query2"):
            try:
                values, source = yahoo(SYMBOLS[key], host, since)
                fresh = [[date, *row] for date, row in values]
                break
            except (ValueError, TypeError, KeyError, IndexError, subprocess.SubprocessError):
                if host == "query2":
                    raise
    rows = {}
    for day, close, opening, high, low, volume in fresh:
        dt.date.fromisoformat(day)
        prices = [close, opening, high, low]
        if not all(isinstance(v, (int,float)) and math.isfinite(v) and v > 0 for v in prices):
            continue
        if high < max(close, opening) - .00001 or low > min(close, opening) + .00001:
            continue
        if volume is not None and (not math.isfinite(volume) or volume < 0):
            continue
        rows[day] = [day, close, opening, high, low, volume]
    if not rows or max(rows) < base[-1][0] or min(rows) > base[-1][0]:
        raise ValueError("No overlapping, up-to-date daily bars")
    combined = {row[0]: row for row in base}
    combined.update(rows)
    return {"asset": key, "symbol": SYMBOLS[key], "source": source, "apiFrom": min(rows),
            "snapshotSource": snapshot[key]["source"], "asOf": max(rows),
            "rows": [combined[day] for day in sorted(combined)],
            "checkedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")}


class Handler(BaseHTTPRequestHandler):
    def send_bytes(self, status, content, kind):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        try:
            self.wfile.write(content)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def respond(self, status, data):
        self.send_bytes(status, json.dumps(data, ensure_ascii=False, allow_nan=False,
                                         separators=(",", ":")).encode(), "application/json; charset=utf-8")

    def do_POST(self):
        path = urlsplit(self.path).path
        if path != "/api/ocr":
            return self.send_error(404)
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            n = 0
        if not 0 < n <= 20 * 1024 * 1024:
            return self.respond(413, {"error": "图片为空或超过 20MB"})
        body = self.rfile.read(n)
        try:
            return self.respond(200, portfolio.ocr(body))
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            self.log_error("ocr %s", type(error).__name__)
            return self.respond(502, {"error": "本机文字识别失败"})

    def do_GET(self):
        from urllib.parse import unquote
        path = unquote(urlsplit(self.path).path)
        qs = parse_qs(urlsplit(self.path).query)
        if path in ("/api/lookup", "/api/hist", "/api/q"):
            arg = (qs.get("q") or qs.get("sym") or [""])[0]
            try:
                if path == "/api/lookup":
                    return self.respond(200, portfolio.lookup(arg))
                return self.respond(200, portfolio.history(arg) if path == "/api/hist" else portfolio.live(arg))
            except KeyError:
                return self.respond(404, {"error": "代码格式不对"})
            except (OSError, ValueError, IndexError, TypeError, subprocess.SubprocessError) as error:
                self.log_error("%s %s %s", path, arg, type(error).__name__)
                return self.respond(502, {"error": "查不到这个代码的行情"})
        if path.startswith("/api/industry/"):
            key=path.removeprefix("/api/industry/")
            if key not in industry.URLS:
                return self.respond(404, {"error":"未知指标"})
            try:
                return self.respond(200, industry.get(key))
            except Exception as error:
                self.log_error("industry %s %s",key,type(error).__name__)
                return self.respond(502, {"error":"指标接口暂不可用"})
        if path.startswith("/api/quote/"):
            key=path.removeprefix("/api/quote/")
            if key not in market_quotes.SYMBOLS:
                return self.respond(404, {"error":"未知标的"})
            try:
                return self.respond(200, market_quotes.get(key))
            except (ValueError,KeyError,IndexError,TypeError,OSError,subprocess.SubprocessError):
                return self.respond(502, {"error":"报价暂不可用"})
        if path in ("/api/btc/ticker", "/api/btc/candles"):
            try:
                return self.respond(200, btc_feed.get(path.rsplit("/", 1)[1]))
            except (ValueError, KeyError, IndexError, TypeError, OSError, subprocess.SubprocessError):
                return self.respond(502, {"error":"Coinbase 行情暂不可用"})
        if path.startswith("/api/series-quote/"):
            key = path.removeprefix("/api/series-quote/")
            try:
                return self.respond(200, series.live_quote(key))
            except KeyError:
                return self.respond(404, {"error": "未知标的"})
            except (OSError, ValueError, IndexError, subprocess.SubprocessError):
                return self.respond(502, {"error": "报价暂不可用"})
        if path == "/api/series":
            return self.respond(200, series.catalog())
        if path.startswith("/api/series/"):
            key = path.removeprefix("/api/series/")
            if key not in series.CATALOG:
                return self.respond(404, {"error": "未知标的"})
            try:
                return self.respond(200, series.get(key))
            except (OSError, ValueError, KeyError, IndexError, TypeError, subprocess.SubprocessError) as error:
                self.log_error("series %s %s", key, type(error).__name__)
                return self.respond(502, {"error": "行情接口暂不可用"})
        if path == "/api/funds":
            return self.respond(200, funds.FUNDS)
        if path.startswith("/api/funds/"):
            parts = path.split("/")
            if len(parts) != 5 or parts[3] not in funds.FUNDS or parts[4] not in funds.TTL:
                return self.respond(404, {"error":"未知基金或数据类型"})
            try:
                return self.respond(200, funds.get(parts[3], parts[4]))
            except Exception as error:
                self.log_error("fund feed %s %s: %s", parts[3], parts[4], type(error).__name__)
                return self.respond(502, {"error":"数据源暂时不可用"})
        if path.startswith("/api/history/"):
            key = path.rsplit("/", 1)[1]
            if key not in SYMBOLS or path != "/api/history/" + key:
                return self.respond(404, {"error": "未知标的"})
            with locks[key]:
                entry = cache.get(key)
                if entry is None or time.monotonic() - entry[0] >= CACHE_SECONDS:
                    try:
                        entry = time.monotonic(), load_history(key)
                        cache[key] = entry
                    except (OSError, ValueError, TypeError, KeyError, IndexError, subprocess.SubprocessError) as error:
                        self.log_error("upstream %s: %s", key, type(error).__name__)
                        if entry:
                            return self.respond(200, {**entry[1], "stale": True})
                        return self.respond(502, {"error": "行情接口暂不可用"})
            return self.respond(200, entry[1])
        name = path.lstrip("/") or "index.html"
        target = (ROOT / name).resolve()
        if not (name in PUBLIC or any(name.startswith(d + "/") and (ROOT/d) in target.parents for d in ("data", "pro", "gc", "竞品研究"))):
            return self.send_error(404)
        if not target.is_file():
            return self.send_error(404)
        return self.send_bytes(200, target.read_bytes(), mimetypes.guess_type(name)[0] or "application/octet-stream")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", default=0, type=int)
    parser.add_argument("--open", action="store_true")
    parser.add_argument("--page", default="/#research/csi")
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        url = f"http://127.0.0.1:{server.server_port}{args.page}"
        print(url, flush=True)
        if args.open:
            webbrowser.open(url)
        server.serve_forever()
