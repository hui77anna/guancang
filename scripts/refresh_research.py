"""Update independent sentiment and fundamental series from their public sources."""
import concurrent.futures
import csv
import datetime as dt
import io
import json
import math
import os
import subprocess
import tempfile
from pathlib import Path
from zoneinfo import ZoneInfo

SOURCES = {
    "fng": "https://api.alternative.me/fng/?limit=0",
    "vix": "https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv",
    "gvz": "https://cdn.cboe.com/api/global/us_indices/daily_prices/GVZ_History.csv",
    "qvix": "https://1.optbbs.com/d/csv/d/k.csv",
    "supply": "https://api.blockchain.info/charts/total-bitcoins?timespan=5years&format=json&sampled=true",
    "csipe": "https://danjuanfunds.com/djapi/index_eva/pe_history/SH000300?day=all",
    "sppe": "https://danjuanfunds.com/djapi/index_eva/pe_history/SP500?day=all",
}
END = dt.datetime.now(dt.timezone.utc).date().isoformat()


def convert(key, raw):
    def date(value, zone=dt.timezone.utc):
        return dt.datetime.fromtimestamp(float(value), zone).date().isoformat()
    if key == "qvix":
        rows = []
        for row in list(csv.reader(io.StringIO(raw.decode("gbk"))))[1:]:
            try:
                close = float(row[12])
                if close > 0:
                    rows.append((dt.datetime.strptime(row[0], "%Y/%m/%d").date().isoformat(), close))
            except (ValueError, IndexError):
                continue
    elif key in ("vix", "gvz"):
        column = "CLOSE" if key == "vix" else "GVZ"
        rows = [(dt.datetime.strptime(r["DATE"], "%m/%d/%Y").date().isoformat(), float(r[column]))
                for r in csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))) if r.get(column)]
    elif key == "fng":
        rows = [(date(r["timestamp"]), int(r["value"])) for r in json.loads(raw)["data"]]
    elif key == "supply":
        rows = [(date(r["x"]), r["y"]/10000) for r in json.loads(raw)["values"]]
    else:
        rows = [(date(r["ts"]/1000, ZoneInfo("Asia/Shanghai")), r["pe"])
                for r in json.loads(raw)["data"]["index_eva_pe_growths"]]
    rows = sorted({d:round(v, 5) for d,v in rows if "2020-01-01" <= d < END and math.isfinite(v)}.items())
    if len(rows) < 50:
        raise ValueError(f"{key}: history incomplete")
    return rows


def download(key):
    raw = subprocess.check_output(["curl", "-fLsS", "--max-time", "45", "--retry", "1",
                                    "-A", "Mozilla/5.0", SOURCES[key]])
    return key, convert(key, raw)


def save(series):
    folder = Path(__file__).resolve().parents[1] / "data"
    with tempfile.NamedTemporaryFile("w", dir=folder, delete=False, encoding="utf8") as out:
        out.write("window.RESEARCH_DATA=" + json.dumps(series, separators=(",", ":")) + ";\n")
    os.replace(out.name, folder / "research.js")


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        save(dict(pool.map(download, SOURCES)))
