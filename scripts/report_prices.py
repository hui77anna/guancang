"""Build the PDF replay from its frozen monthly inputs; fetch the supplemental Nasdaq benchmark."""
import csv
import datetime as dt
import json
import concurrent.futures
import subprocess
from pathlib import Path
from urllib.parse import quote
from zoneinfo import ZoneInfo
from tempfile import NamedTemporaryFile
import os

SYMBOLS = {"ndx":"^NDX","sp":"^SP500TR", "mid":"510500.SS", "sse":"510050.SS", "btc":"BTC-USD",
           "gold":"GC=F", "bond":"511010.SS", "fx":"USDCNY=X"}
END = "2026-11"


def parse(raw):
    r = json.loads(raw)["chart"]["result"][0]
    zone = ZoneInfo(r["meta"]["exchangeTimezoneName"])
    months = {}
    for t, price in zip(r["timestamp"], r["indicators"]["adjclose"][0]["adjclose"]):
        month = dt.datetime.fromtimestamp(t, zone).strftime("%Y-%m")
        if price and price > 0 and month <= END:
            months[month] = round(price, 8)
    return months


def download(item):
    key,symbol = item
    for host in ("query1","query2"):
        url = f"https://{host}.finance.yahoo.com/v8/finance/chart/{quote(symbol,safe='')}?period1=1325376000&period2=1796083200&interval=1d"
        try:
            raw = subprocess.check_output(["curl","-fLsS","--max-time","40","-A","Mozilla/5.0",url])
            values = parse(raw)
            if len(values) > 120 and END in values:
                return key,values
        except (ValueError, KeyError, TypeError, IndexError, subprocess.SubprocessError):
            continue
    raise RuntimeError(f"No complete daily history for {symbol}")


def save(series):
    # The published experiment has a fixed vintage. Later quote revisions and
    # dividend adjustments must not change historical report results.
    folder = Path(__file__).resolve().parents[1] / "data"
    for name, columns in [
        ("report-monthly.csv", {"sp":"SPXTR","mid":"CSI500","sse":"SSE50","btc":"BTC","gold":"GOLD","fx":"FX"}),
        ("report-bond.csv", {"bond":"BOND"}),
    ]:
        with (folder / "report" / name).open() as stream:
            rows = list(csv.DictReader(stream))
        for key, column in columns.items():
            series[key] = {r["Date"][:7]:float(r[column]) for r in rows if r["Date"][:7] <= END and r[column]}
    for key,monthly in series.items():
        first = min(monthly)
        for year in range(2012, 2027):
            for m in range(1,13):
                month=f"{year}-{m:02d}"
                if first <= month <= END and month not in monthly:
                    raise ValueError(f"Missing {key} observation in {month}")
        if first > "2014-10" or END not in monthly:
            raise ValueError(f"Incomplete history for {key}")
    folder = Path(__file__).resolve().parents[1] / "data"
    with NamedTemporaryFile("w",dir=folder,delete=False) as out:
        out.write("window.REPORT_PRICES="+json.dumps(series,separators=(",",":"))+";\n")
    os.replace(out.name,folder/"report-prices.js")


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        save(dict(pool.map(download,[("ndx", SYMBOLS["ndx"])])))
