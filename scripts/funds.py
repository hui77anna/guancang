"""Read-only US equity ETF data. Cached snapshots preserve publishers' observation dates."""
import datetime as dt
import io
import json
import math
import re
import socket
import subprocess
import threading
import time
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree as ET
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1] / "data" / "funds"
FUNDS = {"SPY":"标普 500", "DIA":"道琼斯工业平均", "MDY":"标普中盘 400",
         "XLK":"信息技术", "XLF":"金融", "XLV":"医疗保健", "XLY":"非必需消费",
         "XLP":"必需消费", "XLI":"工业", "XLE":"能源", "XLU":"公用事业",
         "XLB":"原材料", "XLRE":"房地产", "XLC":"通信服务"}
ET_ZONE = ZoneInfo("America/New_York")
METRICS = {"Number of Holdings":"持仓数量", "Price/Book Ratio":"市净率",
           "Price/Earnings Ratio FY1":"预期市盈率（FY1）", "30 Day SEC Yield":"30 日 SEC 收益率",
           "Fund Distribution Yield":"过去一年分配收益率", "30-Day Median Bid/Ask Spread":"30 日买卖价差中位数",
           "Premium/Discount":"收盘折溢价（发行商口径）"}
CACHE = {}
TTL = {"profile":21600,"holdings":21600,"history":900,"quote":20,"intraday":60}
LOCK = {(s,k):threading.Lock() for s in FUNDS for k in TTL}


def download(url):
    return subprocess.check_output(["curl", "-fsSL", "--max-time", "12", "--connect-timeout", "5",
                                    "-A", "Mozilla/5.0", url], stderr=subprocess.DEVNULL)


def issuer(symbol):
    slugs = {"SPY":"sp-500","DIA":"dow-jones-industrial-average","MDY":"sp-midcap-400"}
    if symbol in slugs:
        return "https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-" + slugs[symbol] + "-etf-trust-" + symbol.lower()
    return "https://www.ssga.com/mainfund/" + symbol


class FundPage(HTMLParser):
    def __init__(self):
        super().__init__()
        self.objects = {}
        self.metrics = {}
        self.heading = self.key = self.value = ""
        self.cell = None

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "input" and (attrs.get("value") or "").startswith("{"):
            data = json.loads(attrs["value"])
            if data.get("label"):
                self.objects[data["label"]] = data
            if "index-perf-ann-net-total-mon" in data:
                self.objects.update(data)
        if tag == "h2":
            self.heading = ""
            self.cell = tag
        if tag == "th":
            self.key = ""
            self.cell = tag
        if tag == "td":
            self.value = ""
            self.cell = tag

    def handle_data(self, value):
        if self.cell == "h2":
            self.heading += " " + value.strip()
        if self.cell == "th" and not self.key:
            self.key = value.strip()
        if self.cell == "td":
            self.value += value.strip()

    def handle_endtag(self, tag):
        if tag == self.cell:
            self.cell = None
            if tag == "td" and self.key in METRICS and self.key not in self.metrics and "Index Characteristics" not in self.heading:
                self.metrics[self.key] = {"label":METRICS[self.key],"value":self.value,
                    "date":self.heading.partition("as of")[2].strip()}


def profile(symbol):
    parser = FundPage()
    parser.feed(download(issuer(symbol)).decode())
    obj = parser.objects
    info = obj["Fund Quick Info"]
    attrs = {k:v["value"] for k,v in info["attrs"].items()}
    if attrs["fund-ticker"] != symbol:
        raise ValueError("Unexpected fund")
    perf = obj.get("fund-perf-ann-net-total-mon-before-tax", {})
    bench = obj.get("index-perf-ann-net-total-mon", {})
    sectors = obj.get("Fund Sector Breakdown") or obj.get("Fund Industry Allocation", {})
    return {"source":"State Street","url":issuer(symbol),"facts":attrs,"date":info.get("asOfDateSimple"),
        "aumDate":info["attrs"].get("aum",{}).get("asOfDateSimple"),"metrics":list(parser.metrics.values()),"performanceDate":perf.get("asOfDateSimple"),
        "returns":[[k,v["value"],bench.get("attrs",{}).get(k,{}).get("value")]
                   for k,v in perf.get("attrs",{}).items() if k in ("mo1","ytd","yr1","yr3","yr5","yr10")],
        "sectorDate":sectors.get("asOfDateSimple"),"sectors":[[r["name"]["value"],r["weight"]["value"]]
                     for r in sectors.get("attrArray",[])]}


def holdings(symbol):
    url = "https://www.ssga.com/library-content/products/fund-data/etfs/us/holdings-daily-us-en-" + symbol.lower() + ".xlsx"
    with zipfile.ZipFile(io.BytesIO(download(url))) as book:
        strings = ["".join(v.text or "" for v in item.iterfind(".//{*}t"))
                   for item in ET.fromstring(book.read("xl/sharedStrings.xml"))]
        sheet = ET.fromstring(book.read("xl/worksheets/sheet1.xml"))
    positions = []
    cols = {}
    date = ""
    found_symbol = False
    for row in sheet.iterfind(".//{*}row"):
        values = {}
        for cell in row.iterfind("{*}c"):
            val = cell.findtext("{*}v", "")
            if cell.get("t") == "s" and val:
                val = strings[int(val)]
            values[re.sub(r"\d", "", cell.get("r"))] = val
        if values.get("B") == symbol:
            found_symbol = True
        if values.get("B","").lower().startswith("as of "):
            date = values["B"][6:]
        if "Weight" in values.values() and "Ticker" in values.values():
            cols = {v:k for k,v in values.items()}
        elif cols:
            weight = values.get(cols["Weight"], "")
            try:
                weight = float(weight)
            except ValueError:
                continue
            if math.isfinite(weight) and values.get(cols["Name"]):
                positions.append([values.get(cols["Ticker"], ""),values[cols["Name"]],weight])
    if not found_symbol or not date or not positions:
        raise ValueError("Incomplete holdings")
    return {"date":date,"source":"State Street","url":url,"rows":sorted(positions,key=lambda x:-x[2])}


def opend_quote(symbol):
    # The local gateway performs login and market-data authorization.
    try:
        with socket.create_connection(("127.0.0.1",11111),timeout=0.2):
            pass
    except OSError:
        return None
    try:
        import moomoo as api
    except ImportError:
        try:
            import futu as api
        except ImportError:
            return None
    ctx = api.OpenQuoteContext(host="127.0.0.1", port=11111)
    try:
        code = "US." + symbol
        if ctx.subscribe([code],[api.SubType.QUOTE],subscribe_push=False)[0] != api.RET_OK:
            return None
        rc, frame = ctx.get_stock_quote([code])
        if rc != api.RET_OK:
            return None
        row = frame.iloc[0]
        stamp = dt.datetime.fromisoformat(str(row.data_date) + " " + str(row.data_time)).replace(tzinfo=ET_ZONE)
        price, prev = float(row.last_price), float(row.prev_close_price)
        if not price > 0 or not prev > 0:
            return None
        return {"price":price,"change":f"{(price/prev-1)*100:+.2f}%","time":stamp.isoformat(),
                "volume":float(row.volume),"status":"OpenD 行情","realtime":False,
                "source":"moomoo OpenD","url":"https://www.moomoo.com/etfs/"+symbol+"-US"}
    finally:
        ctx.close()


def quote(symbol):
    try:
        result = opend_quote(symbol)
        if result:
            return result
    except Exception:
        pass
    url = "https://api.nasdaq.com/api/quote/"+symbol+"/info?assetclass=etf"
    obj = json.loads(download(url))["data"]
    if not obj or obj["symbol"] != symbol:
        raise ValueError("No quote")
    data = obj["primaryData"]
    return {"price":float(data["lastSalePrice"].replace("$","").replace(",","")),"change":data["percentageChange"],
        "time":data["lastTradeTimestamp"],"volume":data.get("volume"),"status":obj["marketStatus"],
        "realtime":data.get("isRealTime") is True,"source":"Nasdaq","url":url}


def bars(symbol, kind):
    intraday = kind == "intraday"
    query = "range=1d&interval=5m" if intraday else "range=5y&interval=1d&events=div"
    for host in ("query1","query2"):
        url = f"https://{host}.finance.yahoo.com/v8/finance/chart/{symbol}?{query}"
        try:
            data = json.loads(download(url))["chart"]["result"][0]
            if data["meta"]["symbol"] != symbol:
                raise ValueError("Unexpected ticker")
            q = data["indicators"]["quote"][0]
            rows = []
            for i,t in enumerate(data["timestamp"]):
                vals = [q[k][i] for k in ("open","high","low","close","volume")]
                if not all(isinstance(v,(int,float)) and math.isfinite(v) and v > 0 for v in vals[:4]):
                    continue
                stamp = dt.datetime.fromtimestamp(t,ET_ZONE)
                rows.append([stamp.strftime("%Y-%m-%d %H:%M" if intraday else "%Y-%m-%d"),*vals])
            if not rows:
                raise ValueError("No history")
            divs = sorted([[dt.datetime.fromtimestamp(d["date"],ET_ZONE).date().isoformat(),d["amount"]]
                        for d in (data.get("events") or {}).get("dividends",{}).values()], reverse=True)
            return {"source":"Yahoo Finance","url":"https://finance.yahoo.com/quote/"+symbol+"/history/","rows":rows,"dividends":divs}
        except (OSError,KeyError,IndexError,TypeError,ValueError,subprocess.SubprocessError):
            if host == "query2":
                raise


def fetch(symbol, kind):
    fn = {"profile":profile,"holdings":holdings,"quote":quote}.get(kind)
    result = fn(symbol) if fn else bars(symbol,kind)
    return dict(result,symbol=symbol,checkedAt=dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"))


def get(symbol, kind):
    key = (symbol,kind)
    with LOCK[key]:
        entry = CACHE.get(key)
        now = time.monotonic()
        if entry and now < entry[0]:
            return entry[1]
        try:
            result = fetch(symbol,kind)
            ttl = TTL[kind]
        except Exception:
            path = ROOT / symbol / (kind+".json")
            if entry:
                result = entry[1]
            elif path.is_file():
                result = json.loads(path.read_text())
            else:
                raise
            result = dict(result,stale=True)
            ttl = 30
        CACHE[key] = (time.monotonic()+ttl,result)
        return result
