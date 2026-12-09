"""Public fundamental observations, refreshed independently per series."""
import datetime as dt
import json
import math
import subprocess
import threading
import time
from xml.etree import ElementTree as ET
from zoneinfo import ZoneInfo

URLS = {"activity":"https://api.blockchain.info/charts/n-transactions?timespan=2years&format=json&sampled=false",
        "real":"https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_real_yield_curve&field_tdr_date_value="}
for asset,symbol in (("sp","SP500"),("csi","SH000300"),("csi500","SH000905")):
    for metric in ("pe","roe"):
        URLS[asset+metric]=f"https://danjuanfunds.com/djapi/index_eva/{metric}_history/{symbol}?day=all"
# 情绪与供给：实时拉取（原先只在 data/research.js 里有快照）
URLS.update({"fng":"https://api.alternative.me/fng/?limit=0",
             "vix":"https://cdn.cboe.com/api/global/us_indices/daily_prices/VIX_History.csv",
             "gvz":"https://cdn.cboe.com/api/global/us_indices/daily_prices/GVZ_History.csv",
             "supply":"https://api.blockchain.info/charts/total-bitcoins?timespan=5years&format=json&sampled=true"})
locks={key:threading.Lock() for key in URLS}
cache={}

def read(url):
    return subprocess.check_output(["curl","-fsSL","-A","Mozilla/5.0","--max-time","10",url],stderr=subprocess.DEVNULL)

def load(key):
    today=dt.datetime.now(dt.timezone.utc).date()
    url=URLS[key]
    if key=="real":
        rows=[]
        for year in (today.year-1,today.year):
            root=ET.fromstring(read(url+str(year)))
            for entry in root.findall(".//{*}properties"):
                value=entry.findtext("{*}TC_10YEAR")
                if value:
                    rows.append((entry.findtext("{*}NEW_DATE")[:10],float(value)))
    elif key=="fng":
        rows=[(dt.datetime.fromtimestamp(int(r["timestamp"]),dt.timezone.utc).date().isoformat(),float(r["value"])) for r in json.loads(read(url))["data"]]
    elif key in ("vix","gvz"):
        import csv,io
        col="CLOSE" if key=="vix" else "GVZ"
        rows=[(dt.datetime.strptime(r["DATE"],"%m/%d/%Y").date().isoformat(),float(r[col])) for r in csv.DictReader(io.StringIO(read(url).decode("utf-8-sig"))) if r.get(col)]
        rows=[r for r in rows if r[0]>="2010-01-01"]
    elif key=="supply":
        rows=[(dt.datetime.fromtimestamp(r["x"],dt.timezone.utc).date().isoformat(),r["y"]/10000) for r in json.loads(read(url))["values"]]
    elif key=="activity":
        points=sorted((dt.datetime.fromtimestamp(r["x"],dt.timezone.utc).date(),float(r["y"])) for r in json.loads(read(url))["values"])
        rows=[(day.isoformat(),sum(v for _,v in points[i-29:i+1])/30/10000) for i,(day,_) in enumerate(points) if i>=29 and (day-points[i-29][0]).days==29 and day<today]
    else:
        metric="roe" if key.endswith("roe") else "pe"
        records=json.loads(read(url))["data"]["index_eva_"+metric+"_growths"]
        rows=[(dt.datetime.fromtimestamp(r["ts"]/1000,ZoneInfo("Asia/Shanghai")).date().isoformat(),r[metric]*(100 if metric=="roe" else 1)) for r in records if r.get(metric) is not None]
    values=sorted({d:round(v,5) for d,v in rows if math.isfinite(v) and d<=today.isoformat()}.items())
    if len(values)<12:
        raise ValueError("Insufficient observations")
    return {"rows":values,"key":key}

def get(key):
    with locks[key]:
        expiry,old=cache.get(key,(0,None))
        if time.monotonic()<expiry:
            return old
        try:
            value=load(key)
        except (ValueError,KeyError,TypeError,OSError,ET.ParseError,subprocess.SubprocessError):
            if not old:
                raise
            value=dict(old,stale=True)
        cache[key]=(time.monotonic()+(60 if value.get("stale") else 3600),value)
        return value
