"""我的账本用到的后端：截图 OCR（本机）、代码查找、任意代码的历史与报价。

- OCR 调用 macOS Vision（scripts/ocr.swift 编译成 data/bin/gc-ocr），图片只在本机处理、处理完即删。
- 代码查找：中文名/6 位数字走腾讯证券 smartbox，英文代码走 Yahoo Finance search。
- 历史与报价：Yahoo Finance chart API（美股、港股 .HK、A 股 .SS/.SZ、加密 -USD、汇率 =X）。
"""
import datetime as dt
import json
import os
import re
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from urllib.parse import quote, urlencode
from zoneinfo import ZoneInfo

from series import CACHE_DIR, ROOT, START, curl, ok

BIN = ROOT / "data" / "bin" / "gc-ocr"
SRC = ROOT / "scripts" / "ocr.swift"
SYM_RE = re.compile(r"^[A-Za-z0-9.^=\-]{1,24}$")
build_lock = threading.Lock()


# ------------------------------------------------------------------ OCR
def ocr_binary():
    with build_lock:
        if not BIN.exists() or BIN.stat().st_mtime < SRC.stat().st_mtime:
            BIN.parent.mkdir(parents=True, exist_ok=True)
            subprocess.check_call(["swiftc", "-O", str(SRC), "-o", str(BIN)],
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=300)
    return BIN


def ocr(image: bytes):
    if len(image) > 20 * 1024 * 1024:
        raise ValueError("图片太大")
    fd, path = tempfile.mkstemp(suffix=".img")
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(image)
        out = subprocess.check_output([str(ocr_binary()), path], timeout=60, stderr=subprocess.DEVNULL)
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass
    data = json.loads(out)
    data["rows"], data["summary"] = parse(data["lines"])
    return data


HEAD_WORDS = ("市值", "持仓", "盈亏", "成本", "现价", "数量", "名称", "代码", "今日", "总资产", "资产", "账户", "可用", "仓位",
              "收益", "股票", "基金", "全部", "排序", "价格", "最新", "涨跌", "份额", "持有", "金额", "币种", "当日", "累计",
              "Market", "Value", "Qty", "Cost", "Price", "Total", "P/L", "Shares", "Symbol", "Name", "Balance")
BADGES = {"HK", "US", "SH", "SZ", "港", "美", "沪", "深", "融", "R", "ETF", "C", "N", "A", "B", "LOF"}
NUM_RE = re.compile(r"^[+\-−]?\$?(?:HK\$|¥|￥)?\d[\d,.]*(?:万|亿|K|M)?%?$")
GLUED_RE = re.compile(r"^(\d{5,6}|[A-Z]{1,5})(SH|SZ|HK|US|沪|深|港|美)$")
CODE_RE = re.compile(r"^(?:\d{6}|\d{5}|\d{4}\.HK|[A-Z]{1,5}(?:\.[A-Z]{1,2})?|[A-Z]{2,6}-USD)$")


def to_num(t):
    s = t.replace(",", "").replace("−", "-").replace("$", "").replace("HK", "").replace("¥", "").replace("￥", "")
    pct = s.endswith("%")
    s = s.rstrip("%")
    if s.count(".") > 1:  # OCR 把千分位逗号读成了点：167.440.00
        head, _, tail = s.rpartition(".")
        s = head.replace(".", "") + "." + tail
    mult = 1
    for suf, m in (("万", 1e4), ("亿", 1e8), ("K", 1e3), ("M", 1e6)):
        if s.endswith(suf):
            s, mult = s[:-len(suf)], m
    try:
        return float(s) * mult, pct
    except ValueError:
        return None, pct


def tokens(lines):
    """把每行按空格拆成词，按字符比例估计每个词的横坐标。"""
    out = []
    for ln in lines:
        text = ln["text"].strip()
        parts = text.split()
        if not parts:
            continue
        total = max(1, len(text))
        pos = 0
        for p in parts:
            i = text.index(p, pos)
            pos = i + len(p)
            m = GLUED_RE.match(p)
            if m:
                p = m.group(1)
            out.append({"t": p, "x": ln["x"] + ln["w"] * (i + len(p) / 2) / total, "y": ln["y"] + ln["h"] / 2, "h": ln["h"]})
    return out


def is_name(t):
    s = t["t"]
    if NUM_RE.match(s) or s in BADGES or len(s) < 2 and not re.search(r"[一-鿿]", s):
        return False
    if any(w == s or (w in s and re.search(r"[/()（）:：]", s)) or (s.startswith(w) and len(s) <= 6) for w in HEAD_WORDS):
        return False
    return bool(re.search(r"[一-鿿A-Za-z]", s)) and t["x"] < 0.5


def parse(lines):
    """启发式：左侧的名称文字作为一行持仓的锚点；锚点之间的数字归到这一行；再用 数量×价格≈市值 推断各列。"""
    toks = tokens(lines)
    if not toks:
        return [], {}
    anchors = sorted([t for t in toks if is_name(t)], key=lambda t: t["y"])
    # 名称的第二行（英文名、代码）并入上一锚点
    groups = []
    for a in anchors:
        if groups and a["y"] - groups[-1][-1]["y"] < 1.5 * max(a["h"], groups[-1][-1]["h"]):
            groups[-1].append(a)
        else:
            groups.append([a])
    summary = {}
    first_y = groups[0][0]["y"] - groups[0][0]["h"] if groups else 1
    head = [t for t in toks if t["y"] < first_y]
    for i, t in enumerate(head):
        for key, words in (("total", ("总资产", "总市值", "资产净值", "Total")), ("cash", ("可用", "现金", "余额", "Cash"))):
            if any(w in t["t"] for w in words) and key not in summary:
                near = [u for u in head if u is not t and to_num(u["t"])[0] is not None and not to_num(u["t"])[1]
                        and abs(u["y"] - t["y"]) < 3 * t["h"] + 0.02]
                if near:
                    summary[key] = to_num(min(near, key=lambda u: abs(u["y"] - t["y"]) * 3 + abs(u["x"] - t["x"]))["t"])[0]
    alltext = " ".join(t["t"] for t in toks)
    for ccy, words in (("HKD", ("HKD", "港币", "港元", "HK$")), ("USD", ("USD", "美元", "US$")), ("CNY", ("CNY", "人民币", "RMB", "¥", "￥"))):
        if any(w in alltext for w in words):
            summary["ccy"] = ccy
            break
    rows = []
    for gi, g in enumerate(groups):
        top = g[0]["y"] - g[0]["h"] * 0.8
        bottom = groups[gi + 1][0]["y"] - groups[gi + 1][0]["h"] * 0.8 if gi + 1 < len(groups) else top + 6 * g[0]["h"] + 0.04
        band = [t for t in toks if top <= t["y"] < bottom and t not in g]
        names = [t["t"] for t in g if not CODE_RE.match(t["t"])]
        codes = [t["t"] for t in g + band if CODE_RE.match(t["t"]) and not re.fullmatch(r"[A-Z]", t["t"])]
        nums, pcts, raw = [], [], []
        for t in band:
            v, p = to_num(t["t"])
            if v is None:
                continue
            if p:
                pcts.append(v)
            else:
                nums.append(abs(v)); raw.append(t["t"])
        row = {"name": " ".join(names) or (codes[0] if codes else ""), "code": next((c for c in codes if re.fullmatch(r"\d{5,6}|[A-Z0-9.\-]+", c)), ""),
               "qty": None, "price": None, "mv": None, "cost": None, "tokens": [t["t"] for t in g + band]}
        best = None
        cand = [n for n in nums if n > 0]
        craw = [r for n, r in zip(nums, raw) if n > 0]
        dec = lambda x: "." in craw[x] and not re.search(r"\.0+$", craw[x])
        for i, a in enumerate(cand):
            for j, b in enumerate(cand):
                if j <= i:
                    continue
                for k, c in enumerate(cand):
                    if k in (i, j) or c < max(a, b):
                        continue
                    err = abs(a * b - c) / c
                    if err < 0.012 and (best is None or err < best[0]):
                        best = (err, i, j, k)
        if best:
            _, i, j, k = best
            a, b = cand[i], cand[j]
            # 数量通常不带小数；都不带时看哪个旁边有接近的成本价；再不行，大的当数量
            ai, bi = "." not in craw[i], "." not in craw[j]
            near = lambda x, y: any(0.5 < n / x < 2 and n != x for z, n in enumerate(cand) if z not in (i, j, k))
            if ai != bi:
                qty, px = (a, b) if ai else (b, a)
            elif near(a, b) != near(b, a):
                qty, px = (b, a) if near(a, b) else (a, b)
            else:
                qty, px = max(a, b), min(a, b)
            row.update(qty=qty, price=px, mv=cand[k])
            rest = [n for x, n in enumerate(cand) if x not in (i, j, k) and 0.2 < n / px < 5 and abs(n - px) / px > 1e-4]
            if rest:
                row["cost"] = min(rest, key=lambda n: abs(n - px))
        elif cand:
            row["mv"] = max(cand)
        if row["name"] and (row["mv"] or row["qty"]):
            rows.append(row)
    return rows, summary


# ------------------------------------------------------------------ 查找
def lookup(q):
    q = q.strip()[:40]
    if not q:
        return []
    out = []
    if re.search(r"[一-鿿]", q) or re.fullmatch(r"\d{5,6}", q):
        raw = curl("https://smartbox.gtimg.cn/s3/?" + urlencode({"v": 2, "q": q, "t": "all", "c": 1}), 8).decode("utf-8", "replace")
        m = re.search(r'v_hint="(.*)"', raw)
        body = json.loads('"' + m.group(1) + '"') if m else ""
        for item in body.split("^"):
            f = item.split("~")
            if len(f) < 5 or f[0] == "N":
                continue
            mkt, code, name, kind = f[0], f[1], f[2], f[4]
            if mkt == "sh":
                out.append({"sym": code + ".SS", "name": name, "exch": "上交所", "ccy": "CNY", "type": kind})
            elif mkt == "sz":
                out.append({"sym": code + ".SZ", "name": name, "exch": "深交所", "ccy": "CNY", "type": kind})
            elif mkt == "hk":
                out.append({"sym": f"{int(code):04d}.HK", "name": name, "exch": "港交所", "ccy": "HKD", "type": kind})
            elif mkt == "us":
                out.append({"sym": code.split(".")[0].upper(), "name": name, "exch": "美股", "ccy": "USD", "type": kind})
            elif mkt == "jj":
                out.append({"sym": "", "fund": code, "name": name, "exch": "场外基金", "ccy": "CNY", "type": "基金（手动估值）"})
    if not re.search(r"[一-鿿]", q):
        try:
            data = json.loads(curl("https://query2.finance.yahoo.com/v1/finance/search?" + urlencode({"q": q, "quotesCount": 8, "newsCount": 0}), 8))
            for it in data.get("quotes", []):
                if it.get("symbol") and it.get("quoteType") in ("EQUITY", "ETF", "INDEX", "CRYPTOCURRENCY", "MUTUALFUND", "FUTURE", "CURRENCY"):
                    out.append({"sym": it["symbol"], "name": it.get("shortname") or it.get("longname") or it["symbol"],
                                "exch": it.get("exchDisp", ""), "ccy": "", "type": it.get("typeDisp", "")})
        except (OSError, ValueError, subprocess.SubprocessError):
            pass
    rank = lambda o: 2 if o["type"] in ("ZS", "INDEX", "Index") else 1 if o.get("fund") else 0
    seen, uniq = set(), []
    for o in sorted(out, key=rank):
        k = o["sym"] or o.get("fund")
        if k not in seen:
            seen.add(k)
            uniq.append(o)
    return uniq[:10]


# ------------------------------------------------------------------ 历史与报价
hist_mem, quote_mem = {}, {}
sym_locks = {}


def check(sym):
    if not SYM_RE.match(sym):
        raise KeyError(sym)
    return sym


def yahoo_chart(sym, params):
    last = None
    for host in ("query1", "query2"):
        try:
            url = f"https://{host}.finance.yahoo.com/v8/finance/chart/{quote(sym, safe='')}?{urlencode(params)}"
            return json.loads(curl(url))["chart"]["result"][0]
        except (ValueError, KeyError, IndexError, TypeError, subprocess.SubprocessError) as e:
            last = e
    raise last


def history(sym):
    sym = check(sym)
    lock = sym_locks.setdefault(sym, threading.Lock())
    path = CACHE_DIR / "sym" / (re.sub(r"[^A-Za-z0-9.\-]", "_", sym) + ".json")
    expiry, data = hist_mem.get(sym, (0, None))
    if data is not None and time.monotonic() < expiry:
        return data
    with lock:
        try:
            r = yahoo_chart(sym, {"period1": int(dt.datetime(START.year, START.month, START.day, tzinfo=dt.timezone.utc).timestamp()),
                                  "period2": int(time.time()) + 86400, "interval": "1d"})
            meta, q = r["meta"], r["indicators"]["quote"][0]
            zone = ZoneInfo(meta.get("exchangeTimezoneName") or "UTC")
            rows = {}
            for i, stamp in enumerate(r.get("timestamp") or []):
                o, h, l, c, v = (q[k][i] for k in ("open", "high", "low", "close", "volume"))
                if not ok(c):
                    continue
                o, h, l = (x if ok(x) else c for x in (o, h, l))
                day = dt.datetime.fromtimestamp(stamp, zone).date().isoformat()
                rows[day] = [day, round(o, 6), round(max(h, o, c), 6), round(min(l, o, c), 6), round(c, 6), v or 0]
            if not rows:
                raise ValueError("empty")
            data = {"sym": sym, "name": meta.get("longName") or meta.get("shortName") or sym, "currency": meta.get("currency") or "USD",
                    "source": "Yahoo Finance", "fields": ["date", "open", "high", "low", "close", "volume"],
                    "rows": [rows[d] for d in sorted(rows)], "fetchedAt": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")}
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
        except (OSError, ValueError, KeyError, IndexError, TypeError, subprocess.SubprocessError):
            if data is None and path.is_file():
                data = dict(json.loads(path.read_text()), stale=True)
            if data is None:
                raise
        hist_mem[sym] = (time.monotonic() + 30 * 60, data)
        return data


def live(sym):
    sym = check(sym)
    expiry, data = quote_mem.get(sym, (0, None))
    if data is not None and time.monotonic() < expiry:
        return data
    try:
        r = yahoo_chart(sym, {"range": "1d", "interval": "5m"})
        m = r["meta"]
        price, prev = m.get("regularMarketPrice"), m.get("chartPreviousClose") or m.get("previousClose")
        if not ok(price, prev):
            raise ValueError("bad quote")
        per = (m.get("currentTradingPeriod") or {}).get("regular") or {}
        now = time.time()
        off = not (per.get("start", 0) <= now <= per.get("end", 0))
        data = {"sym": sym, "price": price, "previous": prev, "change": (price / prev - 1) * 100,
                "asOf": dt.datetime.fromtimestamp(m.get("regularMarketTime") or now, dt.timezone.utc).isoformat(timespec="seconds"),
                "currency": m.get("currency") or "USD", "name": m.get("longName") or m.get("shortName") or sym,
                "source": "Yahoo Finance", "off": off}
    except (OSError, ValueError, KeyError, IndexError, TypeError, subprocess.SubprocessError):
        if data is None:
            raise
        data = dict(data, stale=True)
    quote_mem[sym] = (time.monotonic() + 20, data)
    return data
