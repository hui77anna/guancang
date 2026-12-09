"""Adjusted monthly OHLC for the linked holdings chart (complete market months)."""
import datetime as dt
import json
import math
from collections import defaultdict
from zoneinfo import ZoneInfo

ADDITIONAL = 'AAPL AXP BAC CMG COIN CRSP HLT KO PS QSR TSLA UBER'.split()

def aggregate(cache, symbol, expected_days, start, end):
    key = {'BRK-B': 'brk', 'SPY': 'spy'}.get(symbol, symbol)
    j = json.loads((cache / ('price-' + key)).read_bytes())['chart']['result'][0]
    assert j['meta']['symbol'] == symbol and j['meta']['currency'] == 'USD' and j['meta']['dataGranularity'] == '1d'
    zone = ZoneInfo(j['meta']['exchangeTimezoneName'])
    quote = j['indicators']['quote'][0]
    adjusted = j['indicators']['adjclose'][0]['adjclose']
    by_month = defaultdict(list)
    for i, timestamp in enumerate(j['timestamp']):
        day = dt.datetime.fromtimestamp(timestamp, zone).date().isoformat()
        if not start <= day <= end:
            continue
        values = [quote[k][i] for k in ('open','high','low','close')] + [adjusted[i]]
        if not all(isinstance(v,(int,float)) and math.isfinite(v) and v > 0 for v in values):
            continue
        opening, high, low, close, adj = values
        if low > min(opening, close) * 1.00001 or high < max(opening, close) * .99999:
            raise ValueError(f'Inconsistent OHLC: {symbol} {day}')
        factor = adj / close
        by_month[day[:7]].append((day,opening*factor,high*factor,low*factor,adj))
    result = []
    peak = 0.
    first_trade = dt.datetime.fromtimestamp(j['meta']['firstTradeDate'],zone).date().isoformat()
    for month, rows in sorted(by_month.items()):
        # An IPO month starts on the listing day. Gaps in an otherwise complete month
        # must not be disguised as a monthly high or low.
        wanted = {d for d in expected_days[month] if d >= first_trade}
        complete = {r[0] for r in rows} == wanted
        if rows[-1][0] != max(expected_days[month]):
            raise ValueError(f'Missing month-end close: {symbol} {month}')
        close = rows[-1][4]
        peak = max(peak,close)
        values = [rows[0][1], max(r[2] for r in rows), min(r[3] for r in rows)] if complete else [None]*3
        result.append([rows[-1][0], *values, close, 100*(close/peak-1)])
    if not result or result[-1][0] != end:
        raise ValueError(f'Missing final month: {symbol}')
    return result
