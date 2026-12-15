"""Build the offline investor study from public filings and adjusted price histories."""
import argparse
import bisect
import calendar
import csv
import datetime as dt
import io
import json
import math
import re
import subprocess
import zipfile
from collections import defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo
from lieflat_market import ADDITIONAL, aggregate
from actions import calculate_cases, render_action_study
from case_figures import render_gallery

START, END = '2019-12-31', '2026-11-30'
LAST_13F = '2026-09-30'
PSH_URL = 'https://pershingsquareholdings.com/performance/nav/'
ARK_CSV = 'https://assets.ark-funds.com/fund-documents/funds-etf-csv/ARK_INNOVATION_ETF_ARKK_HOLDINGS.csv'
ARK_Q = 'https://tickerinside.com/api/v1/quarterly/arkk.json'
FIRMS = {'duq': '1536411', 'psh': '1336528', 'psi': '2026053', 'brk': '1067983'}
LABEL = {'duq': 'Duquesne', 'psh': 'Pershing Square', 'brk': '伯克希尔', 'ark': 'ARKK', 'spy': 'SPY'}
EVENTS = [
    ['2020-03-15','疫情期间降息至近零','美联储将联邦基金利率目标区间降至 0–0.25%。','https://www.federalreserve.gov/newsevents/pressreleases/monetary20200315a.htm'],
    ['2020-03-25','PSH 公开对冲结果','Pershing Square 在投资者信中披露，3 月 23 日已平掉信用对冲，PSH 获得约 21 亿美元回款。','https://pershingsquareholdings.com/https-pershingsquareholdings-com-pershing-square-capital-management-l-p-releases-letter-to-investors/'],
    ['2022-03-16','美联储启动加息','美联储将联邦基金利率目标区间上调至 0.25–0.50%。','https://www.federalreserve.gov/newsevents/pressreleases/monetary20220316a.htm'],
    ['2023-03-10','硅谷银行关闭','加州监管机构关闭硅谷银行，并指定 FDIC 接管。','https://www.fdic.gov/bank-failures/bridge-transfer-agreement-silicon-valley-bank-santa-clara-ca.pdf'],
    ['2024-09-18','美联储降息 50 基点','美联储将联邦基金利率目标区间下调至 4.75–5.00%。','https://www.federalreserve.gov/newsevents/pressreleases/monetary20240918a.htm'],
    ['2025-04-02','美国公布对等关税令','美国公布对等关税行政令，各项税率按命令列明的日期分批生效。','https://www.whitehouse.gov/presidential-actions/2025/04/regulating-imports-with-a-reciprocal-tariff-to-rectify-trade-practices-that-contribute-to-large-and-persistent-annual-united-states-goods-trade-deficits/'],
    ['2026-01-01','伯克希尔 CEO 交接','Greg Abel 接任伯克希尔 CEO。此后的股价与持仓延续公司序列。','https://www.berkshirehathaway.com/news/may0525.pdf'],
]

def fetch(path, url):
    if not path.exists():
        temp = path.with_suffix('.part')
        subprocess.run(['curl','-fsSL','--retry','2','--connect-timeout','8','--max-time','40','-A','Mozilla/5.0',url,'-o',str(temp)],check=True)
        temp.replace(path)
    return path

def get_json(path, url):
    return json.loads(fetch(path,url).read_bytes())

def accession_url(cik, acc):
    return f'https://www.sec.gov/Archives/edgar/data/{int(cik)}/{acc.replace("-","")}/{acc}-index.htm'

def portfolio(rows):
    total=sum(r[4] for r in rows if not r[8])
    out=[dict(id=r[3],s=r[0] or r[3],n=r[1],w=100*r[4]/total,v=r[4]*1000,q=r[6]) for r in rows if not r[8]]
    assert abs(sum(p['w'] for p in out)-100)<1e-5 and len({p['id'] for p in out})==len(out)
    return sorted(out,key=lambda p:-p['w'])

def restate(cache,firm,cik,entries,initial):
    # Additional holdings supplement the prior disclosure. A restatement replaces it.
    slugs={'brk':'berkshire-hathaway-inc','duq':'duquesne-family-office-llc','psh':'pershing-square-capital-management-l-p','psi':'pershing-square-inc'}
    manager='https://13f.info/manager/'+cik.zfill(10)+'-'+slugs[firm]
    page=fetch(cache/('psi-page' if firm=='psi' else firm+'-manager'),manager).read_text()
    current={(r[3],r[8]):r[:] for r in initial}
    amendments=[]
    for filed,acc in sorted(entries):
        num=acc.replace('-','')
        match=re.search(r'href="/13f/'+num+r'-[^"]*?-(new-holdings|restatement)"',page)
        if not match: raise ValueError('Unknown amendment type for '+acc)
        mode=match[1]
        source='https://13f.info/data/13f/'+num
        rows=get_json(cache/('amend-'+acc),source)['data']
        if mode=='restatement': current={}
        for row in rows:
            key=(row[3],row[8])
            if key in current:
                cur=current[key];cur[4]+=row[4];cur[6]+=row[6]
            else: current[key]=row[:]
        amendments.append(dict(d=filed,url=accession_url(cik,acc),source=source,mode=mode))
    return portfolio(list(current.values())),amendments

def quarterlies(cache):
    all_reports = defaultdict(list)
    csv_rows = []
    for firm,cik in FIRMS.items():
        indexname = {'duq':'duq-index','psh':'pscm-index'}.get(firm,firm+'-index')
        idx = get_json(cache/indexname,f'https://data.sec.gov/submissions/CIK{int(cik):010}.json')['filings']['recent']
        data = list(zip(idx['form'],idx['reportDate'],idx['filingDate'],idx['accessionNumber']))
        for form,day,filed,acc in data:
            if form!='13F-HR' or not '2019-09-30'<=day<=LAST_13F: continue
            if firm=='psi' and day<'2026-06-30' or firm=='psh' and day>='2026-06-30': continue
            key='psh' if firm=='psi' else firm
            url=accession_url(cik,acc)
            source='https://13f.info/data/13f/'+acc.replace('-','')
            rows=get_json(cache/(firm+'-'+day),source)['data']
            total=sum(r[4] for r in rows if not r[8])
            for ticker,name,cls,cusip,v,_,shares,unit,opt in rows:
                w=None if opt else 100*v/total
                csv_rows.append([LABEL[key],cik,day,filed,'13F-HR 首报',ticker,cusip,name,cls,opt,shares,unit or '',v*1000,w,url,source])
            pos=portfolio(rows)
            revs=[(f,a) for typ,d,f,a in data if typ=='13F-HR/A' and d==day and f<='2026-12-07']
            report=dict(d=day,f=filed,url=url,source=source,scope=firm,amend=[],p=pos)
            if revs: report['revised'],report['amend']=restate(cache,firm,cik,revs,rows)
            all_reports[key].append(report)
    for key,items in all_reports.items():
        items.sort(key=lambda r:r['d'])
        assert len(items)==29 and len({r['d'] for r in items})==29,(key,len(items))

    for meta in get_json(cache/'ark-quarter',ARK_Q)['report_list']:
        day=meta['holdings_as_of']
        if day>'2026-07-31': continue
        source=f'https://tickerinside.com/api/v1/history/arkk/{day}.json'
        data=get_json(cache/('ark-'+day),source)
        assert data['holdings_as_of']==day and data['ticker']=='ARKK'
        path=data['filing_url'].strip('/').split('/')[-1]
        acc=f'{path[:10]}-{path[10:12]}-{path[12:]}'
        url=accession_url('1579982',acc)
        pos=[]
        for ticker,w in data['holdings'].items():
            pos.append(dict(id=ticker,s=ticker,n=ticker,w=w,v=None,q=None))
            csv_rows.append(['ARKK','1579982',day,data['filed'],'N-PORT 已匹配股票',ticker,'','','','',None,'',None,w,url,source])
        all_reports['ark'].append(dict(d=day,f=data['filed'],url=url,source=source,scope='N-PORT',amend=[],p=sorted(pos,key=lambda p:-p['w']),mapped=sum(p['w'] for p in pos)))

    daily=csv.DictReader(fetch(cache/'ark-official.csv',ARK_CSV).read_text('utf-8-sig').splitlines())
    pos=[]
    for r in daily:
        if r.get('fund')!='ARKK': continue
        day=dt.datetime.strptime(r['date'],'%m/%d/%Y').date().isoformat()
        if day!='2026-12-04':
            raise ValueError('Issuer CSV has rolled to a new date. Use the archived snapshot for this edition.')
        s=r['ticker'] or r['company']; ident=r['ticker'] or r['cusip']
        w=float(r['weight (%)'].strip('%')); v=float(r['market value ($)'].replace(',','').strip('$'))
        q=float(r['shares'].replace(',',''))
        pos.append(dict(id=ident,s=s,n=r['company'],w=w,v=v,q=q))
        csv_rows.append(['ARKK','1579982',day,'','发行方日持仓',r['ticker'],r['cusip'],r['company'],'','',q,'',v,w,ARK_CSV,ARK_CSV])
    assert 99<sum(p['w'] for p in pos)<101
    all_reports['ark'].append(dict(d=day,f=None,url=ARK_CSV,source=ARK_CSV,scope='发行方日表',amend=[],p=sorted(pos,key=lambda p:-p['w'])))
    all_reports['ark'].sort(key=lambda r:r['d'])
    assert len(all_reports['ark'])==27
    return all_reports,csv_rows

def prices(cache,symbol):
    name={'BRK-B':'brk','SPY':'spy'}.get(symbol,symbol)
    path=cache/('price-'+name)
    for arg in ['range=10y&interval=1d','period1=1567296000&period2=1796601600&interval=1d','interval=1d&range=10y']:
        for host in ['query2','query1']:
            try:
                j=get_json(path,f'https://{host}.finance.yahoo.com/v8/finance/chart/{symbol}?{arg}')['chart']['result'][0]
                if j['meta']['symbol']!=symbol or j['meta']['dataGranularity']!='1d':
                    raise ValueError('Wrong instrument or interval')
                zone=ZoneInfo(j['meta']['exchangeTimezoneName'])
                return {dt.datetime.fromtimestamp(t,zone).date().isoformat():p for t,p in zip(j['timestamp'],j['indicators']['adjclose'][0]['adjclose'],strict=True) if p is not None and math.isfinite(p) and p>0}
            except (ValueError,subprocess.CalledProcessError):
                path.unlink(missing_ok=True)
    raise ValueError('Missing daily prices for '+symbol)

def monthend(day):
    d=dt.date.fromisoformat(day)
    return d.replace(day=calendar.monthrange(d.year,d.month)[1]).isoformat()

def monthly_psh(cache):
    text=fetch(cache/'psh.html',PSH_URL).read_text()
    rows={}
    for g in re.findall(r'<ul class="psh_table_row is-monthly">(.*?)</ul>',text,re.S):
        k=dict(re.findall(r'class="([^"]+)" .*?<span>(.*?)</span>',g))
        day=dt.datetime.strptime(k['as-of-date'],'%d %b %Y').date().isoformat()
        if START<=day<=END: rows[monthend(day)]=(float(k['ytdreturn'].strip('%')),float(k['mtdreturn'].strip('%')),day)
    return rows

def stats(levels):
    peak=levels[0][1]; peakday=levels[0][0]; worst=0; start=end=peakday; rows=[]
    for day,v in levels:
        if v>=peak: peak,peakday=v,day
        dd=v/peak-1
        if dd<worst: worst,start,end=dd,peakday,day
        rows.append(dd)
    return rows,dict(total=levels[-1][1]/levels[0][1]-1,dd=worst,peak=start,trough=end)

def performance(cache,reports):
    assets={s:prices(cache,s) for s in sorted({'BRK-B','ARKK','SPY'}|{p['s'] for r in reports['duq'] for p in r['p'][:3]})}
    days=sorted(d for d in assets['SPY'] if '2019-10-01'<=d<=END)
    trades={}; basket_csv=[]
    for r in reports['duq']:
        eff=days[bisect.bisect_right(days,r['f'])]
        top=r['p'][:3]; cover=sum(x['w'] for x in top)
        trades[eff]=[(x['s'],x['w']/cover) for x in top]
        for x in top: basket_csv.append([r['d'],r['f'],eff,x['s'],x['w'],cover,x['w']/cover*100,r['url']])
    units={}; wealth=1.; daily=[]
    for day in days:
        if units: wealth=sum(n*assets[s][day] for s,n in units.items())
        if day in trades: units={s:wealth*w/assets[s][day] for s,w in trades[day]}
        if day>=START:
            assert units
            daily.append((day,{'duq':wealth,'brk':assets['BRK-B'][day],'ark':assets['ARKK'][day],'spy':assets['SPY'][day]}))
    assert daily[0][0]==START and daily[-1][0]==END
    monthly={}
    for day,lev in daily: monthly[monthend(day)]=(day,{**lev})
    official=monthly_psh(cache)
    assert set(monthly)==set(official) and len(monthly)==84
    psh_base=1.; prev_year=None
    for day,(_,lev) in monthly.items():
        if day==START: lev['psh']=1.; continue
        if day[:4]!=prev_year:
            psh_base=prior if prev_year else 1.;prev_year=day[:4]
        lev['psh']=psh_base*(1+official[day][0]/100)
        prior=lev['psh']
    series={}; daily_csv=[]; monthly_csv=[]
    for key in ['psh','brk','ark','spy','duq']:
        base=monthly[START][1][key]
        obs=[(d,m[1][key]/base) for d,m in monthly.items()]
        draw,sm=stats(obs)
        pts=[]; prev=1.
        for (d,l),dd in zip(obs,draw):
            m=l/prev-1;pts.append([d,l-1,dd,m]);prev=l
            monthly_csv.append([('Duquesne 13F 前三模拟' if key=='duq' else LABEL[key]),d,official[d][2] if key=='psh' else monthly[d][0],l,m if d!=START else None,l-1,dd,official[d][1] if key=='psh' else None])
        if key!='psh':
            obs_d=[(d,z[key]/base) for d,z in daily]
            dds,ds=stats(obs_d);sm['daily']=ds
            for (d,l),dd in zip(obs_d,dds): daily_csv.append([('Duquesne 13F 前三模拟' if key=='duq' else LABEL[key]),d,l,l-1,dd])
        series[key]=dict(pts=pts,**sm)
        if key=='psh': series[key]['officialMTD']={d:r[1]/100 for d,r in official.items()}
    return series,monthly_csv,daily_csv,basket_csv,assets,official

def write_csv(z,name,headers,rows):
    out=io.StringIO(newline='');w=csv.writer(out);w.writerow(headers);w.writerows(rows)
    z.writestr(name,out.getvalue().encode('utf-8-sig'))

def main():
    ap=argparse.ArgumentParser();ap.add_argument('cache',type=Path);ap.add_argument('output',type=Path);args=ap.parse_args()
    args.cache.mkdir(parents=True,exist_ok=True);args.output.mkdir(parents=True,exist_ok=True)
    reports,holdings=quarterlies(args.cache)
    series,monthly,daily,basket,assets,official=performance(args.cache,reports)
    trading_days=defaultdict(list)
    for day in assets['SPY']:
        if '2019-12-01'<=day<=END: trading_days[day[:7]].append(day)
    extra_prices={symbol:prices(args.cache,symbol) for symbol in ADDITIONAL}
    action_cases=calculate_cases(reports,{**assets,**extra_prices})
    bars={symbol:aggregate(args.cache,symbol,trading_days,'2019-12-01',END)
          for symbol in sorted(set(assets)|set(ADDITIONAL))}
    with zipfile.ZipFile(args.output/'研究数据.zip','w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('数据口径.txt',"""本版观察期为 2019-12-31 至 2026-11-30，以美元计价。日期均为当地日历日。
月度、日度表现文件中的收益和回撤使用小数。例如 -0.25 表示 -25%。持仓和调仓权重列使用百分数。
PSH 以官网费后、含分派的年度累计收益在年末衔接成指数。官网收益公布至小数点后一位。事件表的单月数采用官网 MTD。
其他实盘序列使用 Yahoo Finance 美元复权收盘价。BRK.B 为公司股价，ARKK 和 SPY 为 ETF 市价。复权价格文件覆盖调仓计算所需交易日。
Duquesne 没有公开净值，本包展示的是前三大非期权持仓模拟。按首报确定证券和目标权重，在首次披露后第一个交易日收盘成交。模拟未扣任何费用。
首报持仓明细来自 SEC 13F（经 13F.info 整理）；金额已从千美元转为美元。含修订的文件按披露日排序。重述替换此前版本，新增项合入此前持仓。每个季度附原始链接。
Pershing Square 自 2026Q2 切换至 Inc. 合并申报范围。管理机构持仓与 PSH 基金净值口径不同。
ARKK 季度文件仅含 TickerInside 能匹配代码的股票（部分证券使用后续代码），权重占基金净资产，字段缺失处为空。来源 https://tickerinside.com/etf/arkk/ 数据许可 CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ 。末期另附 ARK 官方 2026-12-04 日持仓。
市场数据、SEC 及公司披露的链接见相应 CSV 和交互报告。历史事件月收益为整月表现，不构成单日事件归因。
""".encode('utf-8-sig'))
        write_csv(z,'证券日复权价格.csv',['代码','交易日','复权收盘价_USD','来源'],([sym,d,p,'https://finance.yahoo.com/quote/'+sym+'/history/'] for sym,values in assets.items() for d,p in sorted(values.items()) if '2019-10-01'<=d<=END))
        write_csv(z,'PSH官方收益.csv',['官网观测日','自然月末','年初至今收益_%','当月收益_%','来源'],([r[2],d,r[0],r[1],PSH_URL] for d,r in sorted(official.items())))
        write_csv(z,'月度收益回撤.csv',['对象','自然月末','原始观测日期','财富指数_起点1','当月收益_小数','累计收益_小数','月末回撤_小数','PSH官网当月收益_%'],monthly)
        write_csv(z,'日度收益回撤.csv',['对象','交易日','财富指数_起点1','累计收益_小数','日收盘回撤_小数'],daily)
        write_csv(z,'持仓明细.csv',['对象','CIK','持仓截至','披露日','报告类型','代码','CUSIP','证券名称','类别','期权方向','申报数量','数量类别_如有','申报市值_USD','权重_%','原始来源','取数来源'],sorted(holdings,key=lambda r:(r[0],r[2],-(r[13] or 0))))
        reconstructed=[]
        for key in ('duq','psh','brk'):
            for r in reports[key]:
                links=[r['url']]+[a['url'] for a in r['amend']]
                last=max([r['f']]+[a['d'] for a in r['amend']])
                for p in r.get('revised',r['p']):
                    reconstructed.append([LABEL[key],r['d'],r['f'],last,p['id'],p['s'],p['n'],p['v'],p['q'],p['w'],' | '.join(links)])
        write_csv(z,'13F含修订的非期权持仓.csv',['机构','持仓截至','首报日','最后采用的申报日','CUSIP','代码','证券','市值_USD','数量','权重_%','首报与修订来源'],reconstructed)
        write_csv(z,'模拟组合调仓.csv',['持仓截至','首次申报日','模拟建仓收盘日','代码','原非期权组合权重_%','前三合计覆盖_%','模拟目标权重_%','原始申报'],basket)
        write_csv(z,'历史事件.csv',['日期','事件','内容','出处'],EVENTS)
        write_csv(z,'调仓案例.csv',['机构','代码','上期持仓截至','本期持仓截至','本期申报公开日','计价起点','申报后模拟起点','观察终点','净股数_未知为空','敞口_%','股票随后收益_小数','SPY随后收益_小数','申报后股票收益_小数','申报后SPY收益_小数','现金对照贡献_百分点','SPY对照贡献_百分点','上期依据','本期依据'],
                  ([LABEL[c['firm']],c['symbol'],c['prior'],c['asof'],c['filed'],c['start'],c['execution'],c['end'],c['delta_q'],c['delta_w'],c['ret'],c['market'],c['follow'],c['follow_spy'],c['pp'],c['vs_spy'],c['prior_url'],c['url']] for c in action_cases))
        write_csv(z,'月K与月末回撤.csv',['代码','当月最后交易日','复权开盘_USD','复权最高_USD','复权最低_USD','复权收盘_USD','月末回撤_%'],
                  ([symbol,*row] for symbol,rows in bars.items() for row in rows))
    payload=dict(holdingAudit=json.loads((Path(__file__).parent/'frozen/holding-audit.json').read_text()),issuerEvents=json.loads((Path(__file__).parent/'frozen/issuer-events.json').read_text()),series=series,reports=reports,events=EVENTS,context=json.loads((Path(__file__).parent/'frozen/context.json').read_text()))
    moo_file = Path(__file__).resolve().parent / 'frozen/moo-check.json'
    payload['mooChecks'] = json.loads(moo_file.read_text()) if moo_file.exists() else {}
    raw=json.dumps(payload,ensure_ascii=False,separators=(',',':'),allow_nan=False).replace('</','<\\/')
    base=Path(__file__).parent
    style=(base/'lieflat/history.css').read_text()
    script=((base/'lieflat/mono-tokens.js').read_text()+'\n'+(base/'lieflat/history.js').read_text()).replace('</script',r'<\/script')
    markets=json.dumps(bars,separators=(',',':'),allow_nan=False)
    evidence=[{key:c[key] for key in ('firm','symbol','prior','asof','filed','end')} for c in action_cases]
    evidence.append(dict(firm='psh',symbol='NFLX',prior='2022-01-21',asof='2022-01-26',filed='2022-01-26',end='2022-04-20'))
    script=script.replace('/*__CASES__*/',json.dumps(evidence,separators=(',',':')))
    render_action_study(args.output/'调仓与后续收益.html',action_cases)
    cases = render_gallery(args.output/'调仓案例图集.html', action_cases, reports, bars)
    report_script = (base/'report.js').read_text()
    report = (base/'report.html').read_text()
    panels = report[report.index('<section id="perf"'):report.index('<section id="atlas"')]
    project = base.resolve().parents[1]
    # Classic scripts can load from a file URL. Bundle the UI, styles and research data together.
    native_entry = ('import {mountPeers as render} from "./gc/peers.js";\nimport * as PEER_LW from "./gc/peer-lw.js";\n'
                    + script + '\n' + report_script
                    + '\nconst study={mountPeerReport,data:' + raw + ',bars:' + markets
                    + ',panels:' + json.dumps(panels,ensure_ascii=False)
                    + ',cases:' + json.dumps(cases,ensure_ascii=False,separators=(',',':'),allow_nan=False) + '};\n'
                    + 'export function mountPeers(host){return render(host,study)}')
    bundle = subprocess.run([project/'node_modules/.bin/esbuild', '--bundle', '--format=iife',
                             '--global-name=GuancangPeers', '--target=es2022', '--charset=utf8',
                             '--loader:.css=text','--loader:.webp=dataurl', '--minify-whitespace', '--log-level=warning'],
                            cwd=project, input=native_entry, text=True, stdout=subprocess.PIPE, check=True)
    (args.output/'观仓研究模块.js').write_text(bundle.stdout)
    for source,target in [('report.html','投资者收益与持仓.html'),('lieflat/history.html','持仓变化图.html')]:
        template=(base/source).read_text()
        html=(template.replace('/*__DATA__*/',raw).replace('/*__MONTHLY_BARS__*/',markets)
              .replace('/*__LIEFLAT_CSS__*/',style).replace('/*__LIEFLAT_JS__*/',script)
              .replace('/*__REPORT_JS__*/',report_script))
        (args.output/target).write_text(html)
    print(json.dumps({k:{i:v for i,v in r.items() if i not in ('pts','officialMTD')} for k,r in series.items()},indent=1))
    print('Holdings rows:',len(holdings),'Monthly:',len(monthly),'Daily:',len(daily),'Rebalances:',len(basket)//3)

if __name__=='__main__':main()
