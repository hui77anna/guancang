"""Dated, non-random case studies from two consecutive filings or manager letters."""
from bisect import bisect_right
from datetime import date
from html import escape

NETFLIX_ENTRY='https://pershingsquareholdings.com/https-pershingsquareholdings-com-p10305/'
NETFLIX_EXIT='https://pershingsquareholdings.com/https-pershingsquareholdings-com-pershing-square-holdings-ltd-releases-letter-to-shareholders/'
HEDGE='https://pershingsquareholdings.com/https-pershingsquareholdings-com-pershing-square-capital-management-l-p-releases-letter-to-investors/'
NVDA_RELEASE='https://nvidianews.nvidia.com/news/nvidia-announces-financial-results-for-first-quarter-fiscal-2024'
COIN_LISTING='https://www.sec.gov/Archives/edgar/data/1679788/000167978822000031/coin-20211231.htm'
FIRMS={'duq':'Duquesne','psh':'Pershing Square','brk':'伯克希尔','ark':'ARKK'}
# Each equity example uses the next report end. Dates are selected for illustration.
SAMPLES=[('duq','NTRA','2026-06-30'),('duq','NVDA','2023-03-31'),
         ('brk','AAPL','2024-06-30'),('ark','COIN','2021-04-30')]

def calculate_cases(reports, prices):
    calendar=sorted(prices['SPY'])
    cases=[]
    for firm,symbol,day in SAMPLES:
        data=reports[firm]
        i=next(i for i,r in enumerate(data) if r['d']==day)
        old,cur,nxt=data[i-1:i+2]
        assert old['scope']==cur['scope']
        position=next(p for p in cur['p'] if p['s']==symbol)
        prev=next((p for p in old['p'] if p['id']==position['id']),None)
        after=next((p for p in nxt['p'] if p['id']==position['id']),None)
        start=calendar[bisect_right(calendar,day)-1]
        follow=calendar[bisect_right(calendar,cur['f'])]
        end=calendar[bisect_right(calendar,nxt['d'])-1]
        assert start<follow<end
        def ret(ticker,reference):
            series=prices[ticker]
            return series[end]/series[reference]-1
        r=ret(symbol,start);benchmark=ret('SPY',start)
        dq=None if firm=='ark' else position['q']-prev['q']
        weight=position['w'] if dq is None else position['w']*dq/position['q']
        cases.append(dict(firm=firm,symbol=symbol,prior=old['d'],asof=day,execution=follow,
            filed=cur['f'],start=start,end=end,next_asof=nxt['d'],prev=prev,position=position,after=after,
            prior_url=old['url'],url=cur['url'],next_url=nxt['url'],delta_q=dq,delta_w=weight,
            ret=r,market=benchmark,follow=ret(symbol,follow),follow_spy=ret('SPY',follow),
            pp=weight*r,vs_spy=weight*(r-benchmark),
            usd_equiv=None if dq is None else position['v']*dq/position['q']*r))
    return cases

def link(url,label):
    return f'<a href="{escape(url,quote=True)}">{escape(label)} ↗</a>'

def signed(n,precision=2):
    return f'{n:+,.{precision}f}'.replace('-','−')

def render_action_study(out,cases):
    sections=[];table=[]
    chart=lambda k,s:link(f'持仓变化图.html?firm={k}&symbol={s}','对照行情与持仓图')
    for c in cases:
        k,s=c['firm'],c['symbol'];p=c['position'];prior=c['prev'];after=c['after'];dq=c['delta_q']
        title={'NTRA':'三季度股价大涨，加仓发生在二季度','NVDA':'财报前已加仓，市场也已看到申报',
               'AAPL':'提前减持，随后一个季度股价上涨','COIN':'4 月末已持有，随后三个月跑输大盘'}[s]
        scope= '基金净资产' if k=='ark' else '期初非期权 13F 持仓市值'
        filing_type='N-PORT' if k=='ark' else '13F'
        timing=(f'{c["prior"]} 至 {c["asof"]}，申报股数由 {prior["q"]:,} 股变为 {p["q"]:,} 股，'
                f'净变化 {signed(dq,0)} 股。' if dq is not None else
                'COIN 于 2021-04-14 开始公开交易。4 月 30 日 ARKK 已披露持有该股，权重为基金净资产的 2.3669%。这份季度数据没有股数，也无法确定首次成交日。')
        more=''
        extra=[]
        if s=='NTRA':
            more=(f'到 {c["next_asof"]}，股数又减少 {p["q"]-after["q"]:,} 股，权重却从 {p["w"]:.2f}% 升至 {after["w"]:.2f}%。'
                  '要找上涨前的动作，应看二季度已经增加的股数。三季度的权重跳升包含价格效应。')
        if s=='NVDA':
            more='英伟达 5 月 24 日披露财报并给出下一季度 110 亿美元的收入指引。一季度末距公告 54 个日历日，5 月 15 日的 13F 也比公告早 9 天。只凭申报，无法判断经理加仓时预见了哪项消息。'
            extra=[link(NVDA_RELEASE,'英伟达财报')]
        if s=='AAPL':
            more='负的估算值表示，相对保留原股数并将差额按零收益现金处理，少获得了一部分上涨收益。卖出资金的实际用途、税负和公司的整体收益须另行核对。'
        if s=='COIN':
            more=f'到 7 月末，COIN 权重升至 {after["w"]:.2f}%。缺少可比股数和基金份额变动，无法由权重反推出净买入多少。情景仅衡量 4 月末整笔已知敞口。'
            extra=[link(COIN_LISTING,'Coinbase 上市记录')]
        table.append(f'<tr><td>{FIRMS[k]} · {s}</td><td>{c["asof"]}</td><td>{signed(dq,0)+" 股" if dq is not None else "已持有 2.37%"}</td><td>{signed(100*c["ret"])}%</td><td>{signed(100*c["market"])}%</td><td>{signed(c["pp"])} 个百分点</td></tr>')
        baseline=('把本期净变化的股数按期末价格估值' if dq is not None else '使用 4 月末全部 COIN 持仓权重')
        sections.append(f'''<article><h3>{FIRMS[k]} · {s}　{title}</h3><p>{timing}</p><p><b>随后行情</b>　{c['start']} 至 {c['end']}，{s} 的含分配收益为 {signed(100*c['ret'])}%，SPY 为 {signed(100*c['market'])}%。{baseline}，并假设下一期维持这部分敞口，以零收益现金为对照，估计影响为{scope}的 <strong>{signed(c['pp'])} 个百分点</strong>。若差额投资于 SPY，估计影响为 {signed(c['vs_spy'])} 个百分点。</p><p><b>申报之后还有多少行情</b>　这份 {filing_type} 于 {c['filed']} 公开。从下一交易日 {c['execution']} 收盘至同一终点，单独持有 {s} 的收益为 {signed(100*c['follow'])}%，同期 SPY 为 {signed(100*c['follow_spy'])}%。</p><p>{more}</p><footer>{'　'.join([link(c['prior_url'],'上期申报'),link(c['url'],'本期申报'),link(c['next_url'],'下期申报'),*extra,chart(k,s)])}</footer></article>''')
    out.write_text('''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>调仓是否领先行情</title><style>
:root{font:16px/1.68 -apple-system,"PingFang SC","Microsoft YaHei",sans-serif;color:#17343b;background:#fafbf8}*{box-sizing:border-box}main{max-width:1060px;margin:auto;padding:28px clamp(16px,4vw,44px) 55px}h1,h2{font-family:"Songti SC",serif;line-height:1.3}h1{font-size:clamp(30px,4.5vw,47px);margin:6px 0 10px}h2{font-size:24px;margin:30px 0 12px}h3{font-size:17px;margin:0}p{margin:.5em 0}a{color:#126358;text-underline-offset:3px}article{border-top:1px solid #cbd8d2;padding:16px 0 12px}footer,small,.note{font-size:13px;color:#4e6768}table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}.wrap{overflow:auto;background:white}th,td{text-align:right;white-space:nowrap;border-bottom:1px solid #d6ded9;padding:9px}td:first-child,th:first-child{text-align:left}th{background:#eaf0ec}strong{color:#0a5f53}nav{margin:19px 0;font-size:14px}
</style><main><small>四家机构的案例核对　·　美元</small><h1>调仓是否领先行情？</h1>
<p>先看行情发生前已经改变的股数，再核对这部分增减仓后来赚了多少、少亏了多少，或错过了多少上涨。申报公开日决定外部投资者何时能看到这份证据。</p>
<nav><a href="调仓案例图集.html">看六张调仓案例图 ↗</a>　<a href="#verified">管理人披露的结果</a>　<a href="#estimates">按持仓估算</a>　<a href="#method">计算口径</a></nav>
<h2 id="verified">能从管理人披露中核对的盈亏</h2><article><h3>阿卡曼 · 信用对冲　市场继续下跌前已公开对冲</h3><p>2020 年 3 月 3 日，Pershing Square 已对外披露持有对冲。3 月 23 日完成平仓，集团旗下基金合计取得约 26 亿美元回款，合计保费及佣金约 2,700 万美元。集团层面两者相减约为 25.7 亿美元。PSH 单只基金的回款约 21 亿美元，信中未单列其成本。PSH 当月费后净值上涨 11.1%，基金月收益还包括股票等其他敞口。</p><footer>'''+link(HEDGE,'3 月 25 日投资者信')+'　'+link('https://pershingsquareholdings.com/performance/nav/','PSH 官方收益')+'''</footer></article>
<article><h3>阿卡曼 · Netflix　已提前建仓，最终拖累基金</h3><p>2022 年 1 月 26 日，管理人公开称过去几个交易日已买入超过 310 万股。4 月 19 日 Netflix 公布订户表现，4 月 20 日管理人宣布卖清，并披露这笔投资使 Pershing Square 旗下基金年初至今回报少了 <strong>4 个百分点</strong>。3 月末持仓直到 5 月 16 日才在 13F 中公开，晚于管理人公开宣布清仓。</p><footer>'''+link(NETFLIX_ENTRY,'1 月建仓信')+'　'+link(NETFLIX_EXIT,'4 月清仓及归因信')+'　'+link('https://www.sec.gov/Archives/edgar/data/1336528/000117266122001442/0001172661-22-001442-index.htm','一季度 13F')+'　'+chart('psh','NFLX')+'''</footer></article>
<h2 id="estimates">季末股数能支持怎样的估算</h2><p>四个案例都从确认持仓的期末一路观察到下一报告期末。最后一列使用“维持净增减仓、差额持有零收益现金”的情景。ARKK 单列已知仓位敞口，无法从两期股数估算调仓量。</p><div class="wrap"><table><thead><tr><th>对象</th><th>动作确认截至</th><th>净股数或已知仓位</th><th>股票随后收益</th><th>同期 SPY</th><th>估算影响</th></tr></thead><tbody>'''+''.join(table)+'</tbody></table></div>'+''.join(sections)+'''<h2 id="method">估算口径与证据边界</h2>
<p>13F 案例采用同一申报主体、同一 CUSIP 的相邻两次首报。列示的三段动作区间内没有该股票拆股。正的股数差代表期末净增加，负的代表期末净减少。区间内买卖先后、成交价、对冲以及未披露资产不能由两个端点还原。</p>
<p>增减仓敞口 = （本期股数 − 上期股数）÷ 本期股数 × 本期非期权 13F 权重。现金对照下的估算影响 = 增减仓敞口 × 下一期股票复权收益。以 SPY 为对照时，使用股票收益减去 SPY 收益。百分比权重乘以小数收益，得到贡献的百分点。期末遇休市取此前最后一个交易日。申报后比较统一从公开日后的首个交易日收盘开始，不含税费。</p>
<p>这里用的是申报日能确认的仓位和随后市场价格。基金实绩归因需要管理人披露或完整的成交、资金记录支持。案例包含正例和反例，按说明力选取，不能用来估计管理人的胜率或持续预测能力。</p><footer>'''+link('https://www.sec.gov/rules-regulations/staff-guidance/frequently-asked-questions-about-form-13f','SEC 的 13F 口径')+'　'+link('持仓变化图.html','交互图表')+'　'+link('研究数据.zip','底层研究数据')+'</footer></main></html>')
