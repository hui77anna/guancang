"""Timestamped research-page quotes. UTC instants and exchange session dates are separate."""
import datetime as dt
import json
import math
import os
import re
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import subprocess
import threading
import time
from urllib.parse import quote
from zoneinfo import ZoneInfo

SYMBOLS = {"gold":"GC=F", "sp":"^GSPC", "sptr":"^SP500TR", "csi":"000300.SS"}
locks = {key:threading.Lock() for key in SYMBOLS}
cache = {}


def read(url):
    return subprocess.check_output(["curl","-fsSL","--max-time","6","-A","Mozilla/5.0",url], stderr=subprocess.DEVNULL)


def public_quote(key):
    now = dt.datetime.now(dt.timezone.utc)
    if key == "csi":
        fields = read("https://qt.gtimg.cn/q=sh000300").decode("gbk").split("~")
        if fields[2] != "000300":
            raise ValueError("Unexpected symbol")
        zone = ZoneInfo("Asia/Shanghai")
        stamp = dt.datetime.strptime(fields[30],"%Y%m%d%H%M%S").replace(tzinfo=zone)
        price,previous,opening,high,low = (float(fields[i]) for i in (3,4,5,33,34))
        local = now.astimezone(zone)
        off = local.weekday()>=5 or not (dt.time(9,30)<=local.time()<dt.time(11,30) or dt.time(13)<=local.time()<dt.time(15))
        rows = [[stamp.date().isoformat(),price,opening,high,low,float(fields[6])]]
        source = "腾讯证券"
    else:
        for host in ("query1","query2"):
            try:
                url=f"https://{host}.finance.yahoo.com/v8/finance/chart/{quote(SYMBOLS[key],safe='')}?range=5d&interval=1d"
                data=json.loads(read(url))["chart"]["result"][0]
                break
            except (ValueError,KeyError,IndexError,TypeError,subprocess.SubprocessError):
                if host=="query2":
                    raise
        m=data["meta"]
        if m["symbol"]!=SYMBOLS[key]:
            raise ValueError("Unexpected symbol")
        price=float(m["regularMarketPrice"])
        zone=ZoneInfo(m["exchangeTimezoneName"])
        stamp=dt.datetime.fromtimestamp(m["regularMarketTime"],zone)
        period=m["currentTradingPeriod"]["regular"]
        off=not period["start"]<=now.timestamp()<period["end"]
        if key=="gold":
            eastern=now.astimezone(ZoneInfo("America/New_York"))
            weekday,hour=eastern.weekday(),eastern.hour
            off=off or weekday==5 or (weekday==4 and hour>=17) or (weekday==6 and hour<18) or hour==17
        q=data["indicators"]["quote"][0]
        rows=[]
        for i,t in enumerate(data["timestamp"]):
            day=dt.datetime.fromtimestamp(t,zone).date().isoformat()
            vals=[q[k][i] for k in ("close","open","high","low","volume")]
            if all(isinstance(v,(int,float)) and math.isfinite(v) and v>0 for v in vals[:4]):
                rows.append([day,*vals])
        previous=rows[-2][1] if len(rows)>1 else m.get("previousClose")
        source="Yahoo Finance"
    if not math.isfinite(price) or price<=0 or stamp>now+dt.timedelta(seconds=60):
        raise ValueError("Invalid quote")
    return dict(asset=key,price=price,change=(price/previous-1)*100 if previous else None,
                asOf=stamp.isoformat(),source=source,off=off,rows=rows)


def json_request(url, headers, payload=None):
    body = json.dumps(payload).encode() if payload else None
    with urlopen(Request(url, data=body, headers=headers), timeout=4) as response:
        return json.load(response)


def licensed_quote(key, token):
    now = dt.datetime.now(dt.timezone.utc)
    label = '较前收'
    if key == 'csi':
        symbol = '000300.SH'
        result = json_request('https://api.tushare.pro', {'Content-Type': 'application/json'}, {
            'api_name': 'rt_idx_k', 'token': token, 'params': {'ts_code': symbol},
            'fields': 'ts_code,trade_time,close,pre_close'})
        if result.get('code') != 0:
            raise ValueError('Tushare rejected request')
        data = result['data']
        row = dict(zip(data['fields'], data['items'][0]))
        if row['ts_code'] != symbol:
            raise ValueError('Unexpected index')
        raw_time = str(row['trade_time'])
        zone = ZoneInfo('Asia/Shanghai')
        if len(raw_time) < 14:
            raise ValueError('Missing intraday time')
        stamp = (dt.datetime.strptime(raw_time, '%Y%m%d%H%M%S') if raw_time.isdigit()
                 else dt.datetime.fromisoformat(raw_time))
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=zone)
        local = now.astimezone(zone)
        off = local.weekday() >= 5 or not (dt.time(9,30) <= local.time() < dt.time(11,30)
                                           or dt.time(13) <= local.time() < dt.time(15))
        price, previous = row['close'], row['pre_close']
        source, mode = 'Tushare', 'real'
    else:
        path = ('/v3/snapshot/indices?ticker=I%3ASPX' if key == 'sp'
                else '/futures/v1/snapshot?product_code=GC&limit=1000')
        response = json_request('https://api.massive.com' + path, {'Authorization': 'Bearer ' + token})
        rows = response['results']
        source = 'Massive'
        if key == 'sp':
            row = rows[0]
            symbol = 'I:SPX'
            if row.get('ticker') != symbol:
                raise ValueError('Unexpected index')
            price, previous = row['value'], row.get('session', {}).get('previous_close')
            nanos = row['last_updated']
            off = row.get('market_status') == 'closed'
            mode = {'REAL-TIME':'real', 'DELAYED':'delayed'}.get(row.get('timeframe'), 'unknown')
        else:
            contracts = (r for r in rows if r.get('product_code') == 'GC'
                         and re.fullmatch(r'GC[FGHJKMNQUVXZ][0-9]{1,2}', r.get('ticker',''))
                         and r.get('last_trade') and (r.get('session') or {}).get('volume', 0))
            row = max(contracts, key=lambda r: r['session']['volume'])
            symbol = row['ticker']
            price, nanos = row['last_trade']['price'], row['last_trade']['last_updated']
            previous, label = row['session'].get('previous_settlement'), '较前结算'
            local = now.astimezone(ZoneInfo('America/New_York'))
            off = (local.weekday() == 5 or local.hour == 17 or
                   (local.weekday() == 4 and local.hour >= 17) or
                   (local.weekday() == 6 and local.hour < 18))
            # This endpoint has two documented tiers: live or ten minutes delayed.
            mode = 'real' if 0 <= now.timestamp() - nanos / 1e9 < 60 else 'unknown'
        stamp = dt.datetime.fromtimestamp(nanos / 1e9, dt.timezone.utc)
    age = (now - stamp).total_seconds()
    price = float(price)
    if age < -5 or not math.isfinite(price) or price <= 0:
        raise ValueError('Invalid quote')
    if mode == 'real' and age > 90 and not off:
        mode = 'old'
    previous = float(previous) if previous else None
    change = (price / previous - 1) * 100 if previous and previous > 0 else None
    return dict(asset=key, price=price, change=change, changeLabel=label, asOf=stamp.isoformat(),
                source=source + ' · ' + symbol, mode=mode, off=off, rows=[])


def load(key):
    if key == 'sptr':
        return public_quote(key)
    token = os.environ.get('TUSHARE_TOKEN' if key == 'csi' else 'MASSIVE_API_KEY')
    reason = '实时源未配置'
    if token:
        try:
            return licensed_quote(key, token)
        except HTTPError as error:
            reason = '实时源鉴权失败' if error.code in (401, 403) else '实时源暂不可用'
        except (ValueError, KeyError, IndexError, TypeError, OSError, OverflowError):
            reason = '实时源未返回有效报价'
    return dict(public_quote(key), feedNotice=reason)


def get(key):
    with locks[key]:
        expiry,old=cache.get(key,(0,None))
        if time.monotonic()<expiry:
            return old
        try:
            data=load(key)
            if old and dt.datetime.fromisoformat(data["asOf"]) < dt.datetime.fromisoformat(old["asOf"]):
                raise ValueError("Older quote")
        except (ValueError,KeyError,IndexError,TypeError,OSError,subprocess.SubprocessError):
            if not old:
                raise
            data=dict(old,stale=True)
        cache[key]=(time.monotonic()+10,data)
        return data
