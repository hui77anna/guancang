"""Assemble six illustrated cases with point-in-time holdings and source links."""
import json
from pathlib import Path

from actions import COIN_LISTING, HEDGE, NETFLIX_ENTRY, NETFLIX_EXIT, NVDA_RELEASE, signed

BASE = Path(__file__).parent / 'lieflat'
FED = 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20200315a.htm'
APPLE = 'https://www.apple.com/newsroom/2024/08/apple-reports-third-quarter-results/'
COIN_RELEASE = 'https://investor.coinbase.com/news/news-details/2021/Coinbase-Releases-First-Quarter-2021-Shareholder-Letter/default.aspx'
NAV = 'https://pershingsquareholdings.com/performance/nav/'

# Windows are deliberately local to each decision. No future snapshots are projected backward.
SETTINGS = {
    'NVDA': ('德鲁肯米勒', '英伟达', '2022-01', '2023-12', '财报前已加仓英伟达', '3 月末已增持，5 月 15 日申报公开，距 5 月 24 日财报还有 9 天。'),
    'NTRA': ('德鲁肯米勒', 'Natera', '2025-01', '2026-11', 'Natera 大涨之前，股数已增加', '二季度净买入，三季度股数略减，但持仓权重随股价上涨而上升。'),
    'AAPL': ('巴菲特旗下伯克希尔', '苹果', '2023-02', '2025-01', '减持苹果后，错过了部分上涨', '二季度大幅减仓，随后三个月苹果股价继续上涨。'),
    'COIN': ('凯茜·伍德旗下 ARKK', 'Coinbase', '2021-04', '2022-03', '上市当月已持有 Coinbase', '4 月底已有仓位，随后三个月股价下跌。两次权重记录无法确定净买入数量。'),
}


def event(day, label, url):
    return [day, label, url]


def quarterly_points(rows, symbol, start, end, by_weight=False):
    points = []
    for row in rows:
        if not start <= row['d'][:7] <= end:
            continue
        position = next((p for p in row['p'] if p['s'] == symbol), None)
        if by_weight and position is None:
            continue
        value = position['w'] if by_weight else (position['q'] if position else 0)
        if value is not None:
            points.append([row['d'], value, row['url']])
    return points


def equity_figure(c, reports):
    s = c['symbol']
    manager, name, first, last, title, sub = SETTINGS[s]
    ark = s == 'COIN'
    p = c['position']
    if ark:
        events = [event('2021-04-14', 'Coinbase 开始公开交易', COIN_LISTING),
                  event(c['asof'], 'ARKK 月末持仓占净资产 2.37%', c['url']),
                  event('2021-05-13', 'Coinbase 发布一季度股东信', COIN_RELEASE)]
    else:
        events = [event(c['prior'], '上季末股数，作为比较起点', c['prior_url']),
                  event(c['asof'], '期末已确认净' + ('增持' if c['delta_q'] > 0 else '减持'), c['url'])]
    if s == 'AAPL':
        events.append(event('2024-08-01', '苹果发布 2024 财年三季度业绩', APPLE))
    if s == 'NTRA':
        events.append(event('2026-08-06', 'Natera 公布二季度业绩',
                            'https://www.natera.com/company/news/natera-reports-second-quarter-2026-financial-results/'))
    events.append(event(c['filed'], ('N-PORT' if ark else '13F') + ' 公开，可查期末持仓', c['url']))
    if s == 'NVDA':
        events.append(event('2023-05-24', '英伟达发布财报及新一季指引', NVDA_RELEASE))
    events.append(event(c['next_asof'], '下期持仓日，结算观察期收益', c['next_url']))
    scope = '期初 ETF 净资产' if ark else '期初非期权 13F 组合市值'
    snapshots = quarterly_points(reports[c['firm']], s, first, last, ark)
    change = (f'{p["w"]:.2f}%' if ark else signed(c['delta_q'] / 10000) + ' 万股')
    if not ark and abs(c['delta_q']) >= 1e8:
        change = signed(c['delta_q'] / 1e8) + ' 亿股'
    origin = c['asof'][5:].replace('-', '/') if ark else c['prior'][5:].replace('-', '/') + ' → ' + c['asof'][5:].replace('-', '/')
    method = ('若维持 4 月末整笔已知持仓，以零收益现金作对照。' if ark else
              '季报只能定位调仓季度。若将净增减股数维持至下期末，以零收益现金作对照。')
    return dict(key=s, manager=manager, name=name, symbol=s, title=title, sub=sub,
                first=first, last=last, events=sorted(events), window=[c['start'], c['end']],
                metrics=[['月末已知权重' if ark else '已确认的净股数变化', change, origin + '　' + ('占基金净资产' if ark else '相邻两期首报')],
                         ['随后三个月股价收益', signed(100*c['ret'])+'%', f'{c["start"][5:]} 至 {c["end"][5:]}　同期 SPY {signed(100*c["market"])}%'],
                         ['持仓影响估算' if ark else ('少获得的组合收益 · 估算' if c['pp'] < 0 else '加仓贡献 · 估算'), signed(c['pp']) + ' 个百分点', scope + '　现金对照']],
                holdings=snapshots, mode='weight' if ark else 'quantity',
                singled=[c['prior'], c['asof'], c['next_asof']], method=method,
                source='SEC N-PORT / TickerInside' if ark else 'SEC 13F 季度首报',
                evidence=f'公开日后首个交易日 {c["execution"]} 收盘至 {c["end"]}，{s} 收益 {signed(100*c["follow"])}%，同期 SPY {signed(100*c["follow_spy"])}%。')


def manager_figures(reports):
    row = next(r for r in reports['psh'] if r['d'] == '2022-03-31')
    shares = next(p['q'] for p in row['p'] if p['s'] == 'NFLX')
    nflx = dict(key='NFLX', manager='比尔·阿卡曼', name='Netflix', symbol='NFLX',
                first='2021-04', last='2022-11', title='买入 Netflix 后，财报次日清仓',
                sub='1 月公开建仓，4 月清仓。管理人在致股东信中给出了这笔投资对基金回报的影响。',
                metrics=[['建仓信披露股数', '>310 万股', '2022-01-26　管理人披露'],
                         ['三月末持有', f'{shares/10000:.2f} 万股', '2022-03-31　季末首报'],
                         ['这笔投资对年内回报的影响', '−4 个百分点', '旗下基金　管理人披露']],
                events=[event('2022-01-26','致股东信公开建仓',NETFLIX_ENTRY),
                        event(row['d'],'季末仍持有 311 万股',row['url']),
                        event('2022-04-19','Netflix 报告订户下滑',
                              'https://s22.q4cdn.com/959853165/files/doc_financials/2022/q1/FINAL-Q1-22-Shareholder-Letter.pdf'),
                        event('2022-04-20','管理人宣布清仓并披露损失',NETFLIX_EXIT),
                        event(row['f'],'一季度 13F 在清仓后公开',row['url'])],
                mode='quantity', holdings=quarterly_points(reports['psh'],'NFLX','2021-04','2022-11'),
                singled=[row['d'],'2022-04-20'], lower_bound=['2022-01-26',3100000,NETFLIX_ENTRY],
                window=['2022-01-26','2022-04-20'],
                source='Pershing Square 股东信、SEC 13F', method='−4 个百分点为管理人归因。三角形标示建仓信披露的股数下限。',
                evidence='2022 年 4 月 20 日管理人披露已售清；5 月 16 日公开的 13F 记录的是 3 月末仍持有的仓位。')
    nflx['holdings'].append(['2022-04-20',0,NETFLIX_EXIT])
    nflx['holdings'].sort()
    hedge = dict(key='HEDGE', manager='比尔·阿卡曼', name='信用对冲', symbol='SPY',
                 first='2019-12', last='2020-07', title='三月公开对冲，市场下跌中平仓',
                 sub='上图以标普 500 ETF（SPY）呈现市场背景。信用对冲的回款和成本取自管理人投资者信。',
                 metrics=[['集团对冲回款', '约 26 亿美元', '2020-03-23　完成平仓'],
                          ['集团保费及佣金', '约 0.27 亿美元', '管理人披露的合计成本'],
                          ['回款减保费及佣金', '约 25.7 亿美元', '集团旗下基金合计　按披露数相减']],
                 events=[event('2020-03-03','管理人已公开持有信用对冲',HEDGE),
                         event('2020-03-15','美联储降息至 0–0.25%',FED),
                         event('2020-03-23','集团完成对冲平仓',HEDGE),
                         event('2020-03-25','投资者信公开回款与成本',HEDGE)],
                 mode='status',holdings=[['2020-03-03','已披露持有',HEDGE],['2020-03-23','已平仓',HEDGE]],
                 singled=[],window=['2020-03-03','2020-03-23'], source='Pershing Square 投资者信、美联储',
                 method='集团数字覆盖旗下基金。PSH 单只基金回款约 21 亿美元，3 月净值收益为 +11.1%。',
                 evidence='3 月 3 日披露时市场已经下跌。3 月 23 日完成平仓，3 月 25 日管理人公布回款。', extra=[['PSH 官网净值', NAV]])
    return [nflx, hedge]


def render_gallery(out, cases, reports, bars):
    by_symbol = {c['symbol']: c for c in cases}
    figures = [equity_figure(by_symbol[s], reports) for s in SETTINGS] + manager_figures(reports)
    for figure in figures:
        figure['bars'] = [r for r in bars[figure['symbol']] if figure['first'] <= r[0][:7] <= figure['last']]
        assert all(r[1] is not None for r in figure['bars'])
    data = json.dumps(figures, ensure_ascii=False, allow_nan=False, separators=(',', ':')).replace('</', '<\\/')
    mono = (BASE/'mono-tokens.js').read_text().replace('</script', r'<\/script')
    result = ((BASE/'cases.html').read_text().replace('/*__MONO__*/', mono)
              .replace('/*__FIGURES__*/', data).replace('/*__CHART__*/', (BASE/'cases.js').read_text()))
    out.write_text(result)
    return figures
