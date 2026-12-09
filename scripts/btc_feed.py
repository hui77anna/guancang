"""Read-only BTC/USD last trades and UTC daily candles from Coinbase Exchange."""
import datetime as dt
import json
import math
import subprocess
import threading
import time

BASE = "https://api.exchange.coinbase.com/products/BTC-USD/"
CACHE = {}
LOCKS = {"ticker": threading.Lock(), "candles": threading.Lock()}
TTL = {"ticker": 3, "candles": 25}


def price(raw):
    value = float(raw)
    if not math.isfinite(value) or value <= 0:
        raise ValueError("Invalid BTC price")
    return value


def fetch(kind):
    tail = "ticker" if kind == "ticker" else "candles?granularity=86400"
    body = json.loads(subprocess.check_output(
        ["curl", "-fsSL", "--max-time", "6", BASE + tail], stderr=subprocess.DEVNULL))
    now = dt.datetime.now(dt.timezone.utc)
    result = {"symbol":"BTC-USD", "source":"Coinbase Exchange", "checkedAt":now.isoformat()}
    if kind == "ticker":
        raw_time = body["time"]
        if not raw_time.endswith("Z"):
            raise ValueError("Expected UTC trade timestamp")
        stamp = dt.datetime.fromisoformat(raw_time[:-1][:26] + "+00:00")
        if stamp > now + dt.timedelta(seconds=5):
            raise ValueError("Unexpected trade timestamp")
        result.update(price=price(body["price"]), tradedAt=stamp.isoformat())
    else:
        rows = {}
        for stamp, low, high, opening, close, volume in body:
            day = dt.datetime.fromtimestamp(stamp, dt.timezone.utc).date()
            close, opening, high, low = map(price, (close, opening, high, low))
            volume = float(volume)
            if min(opening, close) < low or max(opening, close) > high or not math.isfinite(volume) or volume < 0:
                raise ValueError("Invalid candle")
            if day <= now.date():
                rows[day.isoformat()] = [day.isoformat(), close, opening, high, low, volume]
        if not rows:
            raise ValueError("Missing daily candles")
        result["rows"] = [rows[d] for d in sorted(rows)]
    return result


def get(kind):
    with LOCKS[kind]:
        expiry, previous = CACHE.get(kind, (0, None))
        if time.monotonic() < expiry:
            return previous
        try:
            data = fetch(kind)
            if kind == "ticker" and previous and data["tradedAt"] < previous["tradedAt"]:
                raise ValueError("Trade timestamp regressed")
        except (ValueError, KeyError, IndexError, TypeError, OSError, subprocess.SubprocessError):
            if not previous:
                raise
            data = dict(previous, stale=True)
        CACHE[kind] = (time.monotonic() + TTL[kind], data)
        return data
