"""Read-only moomoo cross-check of US 13F reported exits. Never access trade accounts."""
import argparse
import datetime as dt
import json
import re
import socket
from pathlib import Path

BASE = Path(__file__).resolve().parent
CACHE = BASE / 'frozen/moo-check.json'
NAMES = {'duq': ('Duquesne Family Office',), 'brk': ('Berkshire Hathaway',),
         'psh': ('Pershing Square Capital Management',)}


def norm(name):
    return re.sub(r'(llc|incorporated|inc|lp)$', '', re.sub('[^a-z0-9]', '', name.lower()))


def pages(method, **args):
    cursor, seen, rows = None, set(), []
    while True:
        ret, frame, nxt, total = method(count=200, page=cursor, **args)
        if ret != 0:
            raise RuntimeError(f'{method.__name__} 查询失败，请检查权限、频率和 OpenD 版本')
        rows.extend(frame.to_dict('records'))
        if not nxt:
            if total and len(rows) < total:
                raise RuntimeError('返回分页不完整')
            return rows
        if nxt in seen or len(seen) >= 500:
            raise RuntimeError('分页游标异常')
        seen.add(nxt)
        cursor = nxt


def dates(ts):
    # Only accept an exact quarter end. Vendors may use US, UTC or HK midnight.
    n = int(ts)
    if 19000101 <= n <= 21001231:
        return {dt.datetime.strptime(str(n), '%Y%m%d').date().isoformat()}
    if n > 10**12:
        n /= 1000
    from zoneinfo import ZoneInfo
    days = set()
    for zone in ('UTC', 'America/New_York', 'Asia/Hong_Kong'):
        t = dt.datetime.fromtimestamp(n, ZoneInfo(zone))
        if t.hour == t.minute == t.second == 0:
            days.add(t.date().isoformat())
    return days


def match(manager, rows, audit, reports):
    index = {}
    for key, (symbol, _, qty) in audit['reported'].items():
        k, cusip, day = key.split('|')
        if k != manager:
            continue
        rr = reports[k]
        i = next((i for i, r in enumerate(rr) if r['d'] == day), None)
        if not i or rr[i]['scope'] != rr[i-1]['scope']:
            continue
        prior = rr[i-1].get('revised', rr[i-1]['p'])
        if not any(x['id']==cusip and x['s']==symbol and x['q']==qty for x in prior):
            continue
        if any(x['id']==cusip or x['s']==symbol for x in rr[i]['p']+rr[i].get('revised', [])):
            continue
        index.setdefault((day, 'US.'+symbol, qty), []).append(key)
    found = {}
    for row in rows:
        try:
            days = dates(row['holding_date'])
            qty = abs(int(row['change_shares']))
            if qty == 0 or qty != abs(float(row['change_shares'])):
                continue
            if str(row['portfolio_pct']) not in ('None','N/A','nan','--') and float(row['portfolio_pct']) != 0:
                continue
            keys = [key for day in days for key in index.get((day,row['security'],qty), [])]
            if len(keys)==1:
                found[keys[0]] = [row['security'][3:], qty]
        except (ValueError, TypeError, OverflowError, OSError):
            continue
    return found


def collect(ctx, api, audit, reports, ids):
    found = {}
    for k, names in NAMES.items():
        if not any(key.startswith(k+'|') for key in audit['reported']):
            continue
        candidates = pages(ctx.get_institution_list, market=api.Market.US, name_part=names[0].split()[0])
        valid = {int(x['institution_id']):x['institution_name'] for x in candidates
                 if norm(x['institution_name']) in {norm(n) for n in names}}
        if k in ids:
            valid = {i:n for i,n in valid.items() if i==ids[k]}
        if len(valid)!=1:
            raise RuntimeError(f'{k} 机构匹配不唯一，未写入。请核对候选 {[(x["institution_id"],x["institution_name"]) for x in candidates[:12]]}')
        inst = next(iter(valid))
        rows = pages(ctx.get_institution_holding_change, market=api.Market.US,
                     institution_id=inst, change_type=api.InstitutionHoldingChangeType.SOLD_OUT)
        matches = match(k, rows, audit, reports)
        print(k, valid[inst], inst, '清仓记录',len(rows),'匹配',len(matches))
        found.update(matches)
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',type=int,default=11111)
    parser.add_argument('--id',action='append',default=[],metavar='duq=123')
    args = parser.parse_args()
    ids = {k:int(v) for k,v in (item.split('=',1) for item in args.id)}
    if ids.keys() - NAMES.keys():
        parser.error('未知机构')
    with socket.create_connection(('127.0.0.1',args.port),timeout=3):
        pass
    import moomoo as api
    audit = json.loads((BASE/'frozen/holding-audit.json').read_text())
    reports = json.loads((BASE/'frozen/study.json').read_text())['data']['reports']
    ctx = api.OpenQuoteContext(host='127.0.0.1',port=args.port)
    try:
        matches = collect(ctx, api, audit, reports, ids)
    finally:
        ctx.close()
    if not matches:
        raise RuntimeError('没有同日、同股、同数量的退出记录，保留原数据。')
    old = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    tmp = CACHE.with_suffix('.tmp')
    tmp.write_text(json.dumps({**old,**matches},indent=2,sort_keys=True)+'\n')
    tmp.replace(CACHE)
    print('已保存核验标记，不含原始行情或账户资料。')


if __name__=='__main__':
    try:
        main()
    except (OSError,RuntimeError) as exc:
        raise SystemExit(f'未更新，请检查本机 moomoo OpenD 是否已登录并监听指定端口。{exc}')
