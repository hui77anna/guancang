import React,{useEffect,useState} from 'react'
import { Button } from './ui/button'
import { Card } from './ui/card'

type Feed={source:string,url:string,stale?:boolean,checkedAt:string}
type Profile=Feed & {facts:Record<string,string>,date:string,aumDate?:string,metrics:{label:string,value:string,date:string}[],returns:string[][],performanceDate:string,sectors:[string,string][],sectorDate:string}
type Position=Feed & {date:string,rows:[string,string,number][]}
type Quote=Feed & {price:number,time:string,status:string,realtime:boolean,change:string,volume:string|number}
type Bar=[string,number,number,number,number,number|null]
type History=Feed & {rows:Bar[],dividends:[string,number][]}
const n=(v:number,d=2)=>v.toLocaleString('zh-CN',{minimumFractionDigits:d,maximumFractionDigits:d})
const labels:Record<string,string>={mo1:'近 1 月',ytd:'今年以来',yr1:'1 年',yr3:'3 年',yr5:'5 年',yr10:'10 年'}
function useFeed<T>(symbol:string,kind:string,poll=0){
  const [data,set]=useState<T|null>(null),[error,fail]=useState(false)
  useEffect(()=>{
    const ctrl=new AbortController()
    let working=false
    async function load(){
      if(working||document.hidden)return
      working=true
      try{
        const get=async(path:string)=>{const r=await fetch(path,{signal:ctrl.signal,cache:'no-cache'});if(!r.ok)throw Error();return r.json()}
        let value
        try{value=await get('/api/funds/'+symbol+'/'+kind)}catch(err){
          if(ctrl.signal.aborted)throw err
          value={...await get('data/funds/'+symbol+'/'+kind+'.json'),stale:true}
        }
        if(!ctrl.signal.aborted&&value.symbol===symbol){set(value);fail(false)}
      }catch{if(!ctrl.signal.aborted){fail(true);set(old=>old?{...old,stale:true}:null)}}
      finally{working=false}
    }
    load()
    const timer=poll?window.setInterval(load,poll):undefined
    document.addEventListener('visibilitychange',load)
    return ()=>{ctrl.abort();clearInterval(timer);document.removeEventListener('visibilitychange',load)}
  },[symbol,kind,poll])
  return {data,error}
}
function Source({data,date}:{data:Feed,date?:string}){
  return <small className="fund-source">{date&&date+' · '}<a href={data.url} target="_blank" rel="noreferrer">{data.source} ↗</a>{data.stale?' · 已保存快照':''}</small>
}
function Waiting({error}:{error:boolean}){return <p role="status" className="fund-muted">{error?'暂时无法读取此项数据。':'正在读取数据…'}</p>}
function Metrics({items}:{items:(string|undefined)[][]}){return <dl className="fund-metrics">{items.map(([label,value,date])=><div key={label}><dt>{label}</dt><dd>{value||'—'}</dd>{date&&<small>{date}</small>}</div>)}</dl>}
function Chart({data,period}:{data:History,period:string}){
  const rows=data.rows, last=rows.at(-1)!
  const cut=new Date(last[0].slice(0,10)+'T00:00:00Z')
  const months:Record<string,number>={'1月':1,'3月':3,'1年':12,'5年':60}
  if(months[period])cut.setUTCMonth(cut.getUTCMonth()-months[period])
  const points=period==='分时'?rows:rows.filter(r=>r[0]>=cut.toISOString().slice(0,10))
  const [cursor,select]=useState<number|null>(null)
  const i=Math.min(cursor??points.length-1,points.length-1),bar=points[i]
  if(!bar)return <p>此区间暂无交易记录</p>
  const values=points.map(r=>r[4]), min=Math.min(...values),max=Math.max(...values)
  const x=(idx:number)=>66+idx*910/Math.max(1,points.length-1),y=(v:number)=>18+172*(max-v)/(max-min||1)
  const path=values.map((v,i)=>(i?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)).join(' ')
  const change=(last[4]/points[0][4]-1)*100
  let peak=values[0],dd=0
  for(const price of values){peak=Math.max(peak,price);dd=Math.min(dd,price/peak-1)}
  return <><div className="fund-chart-summary">区间价格涨跌 <b className={change<0?'negative':'positive'}>{n(change)}%</b><span>区间最大回撤 <b>{n(dd*100)}%</b></span></div>
    <svg role="slider" aria-label="选择行情时间点" aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={i+1} aria-valuetext={bar[0]} tabIndex={0} viewBox="0 0 1000 222" preserveAspectRatio="none" className="fund-chart" onKeyDown={e=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();select(e.key==='Home'?0:e.key==='End'?points.length-1:Math.max(0,Math.min(points.length-1,i+(e.key==='ArrowLeft'?-1:1))))}}} onPointerMove={e=>{const box=e.currentTarget.getBoundingClientRect();select(Math.max(0,Math.min(points.length-1,Math.round((((e.clientX-box.left)/box.width)*1000-66)/910*(points.length-1)))))}} onPointerLeave={()=>select(null)}>
    {[0,.25,.5,.75,1].map(a=><g key={a}><line x1="66" x2="976" y1={18+172*a} y2={18+172*a} stroke="var(--grid)" strokeDasharray="4 5"/><text x="58" y={22+172*a} textAnchor="end">{n(max-(max-min)*a)}</text></g>)}
    <path d={path} fill="none" stroke="#5085bb" strokeWidth="2" vectorEffect="non-scaling-stroke"/><line x1={x(i)} x2={x(i)} y1="12" y2="192" stroke="var(--muted)" strokeDasharray="3 4"/><circle cx={x(i)} cy={y(bar[4])} r="3.5" fill="#5085bb"/>
    {[0,.5,1].map(a=>{const j=Math.round((points.length-1)*a);return <text key={a} x={x(j)} y="216" textAnchor={a===0?'start':a===1?'end':'middle'}>{period==='分时'?points[j][0].slice(11):points[j][0]}</text>})}</svg>
    <div className="fund-readout"><b>{bar[0]} ET</b>{['开','高','低','收'].map((s,k)=><span key={s}>{s} {n(Number(bar[k+1]))}</span>)}<span>量 {bar[5]==null?'—':n(bar[5],0)}</span></div>
    <Source data={data} date={period==='分时'?'5 分钟线 · 美东时间':'日收盘价 · 未计现金分红'}/></>
}
function Holdings({data}:{data:Position}){
  const [search,setSearch]=useState(''),[limit,setLimit]=useState(10)
  const rows=data.rows.filter(r=>(r[0]+' '+r[1]).toLowerCase().includes(search.trim().toLowerCase()))
  return <><div className="fund-card-head"><div><h3>全部持仓</h3><Source data={data} date={data.date}/></div><input aria-label="搜索持仓" placeholder="搜索代码或公司" value={search} onChange={e=>{setSearch(e.target.value);setLimit(10)}}/></div>
  <p className="fund-muted">披露 {data.rows.length} 项（含现金等） · 前十大占比 {n(data.rows.slice(0,10).reduce((a,r)=>a+r[2],0))}%</p><div className="fund-scroll"><table><thead><tr><th>代码</th><th>持仓名称</th><th>基金权重</th></tr></thead><tbody>{rows.slice(0,limit).map((r,i)=><tr key={i}><td>{r[0]}</td><td>{r[1]}</td><td>{n(r[2],3)}%</td></tr>)}</tbody></table></div>
  {!rows.length&&<p>没有匹配的持仓</p>}{rows.length>limit&&<Button variant="outline" size="sm" onClick={()=>setLimit(limit+50)}>查看更多（{limit} / {rows.length}）</Button>}</>
}
const sections=['行情与概况','持仓与行业','业绩与分红']
export function FundResearch({symbol}:{symbol:string}){
  const [catalog,setCatalog]=useState<Record<string,string>>({}),[tab,setTab]=useState(0),[period,setPeriod]=useState('1年')
  useEffect(()=>{const ctrl=new AbortController();fetch('data/funds/catalog.json',{signal:ctrl.signal}).then(r=>r.json()).then(setCatalog).catch(()=>{});return ()=>ctrl.abort()},[])
  const profile=useFeed<Profile>(symbol,'profile'),quote=useFeed<Quote>(symbol,'quote',30000),hist=useFeed<History>(symbol,'history'),hold=useFeed<Position>(symbol,'holdings')
  const f=profile.data?.facts,q=quote.data,p=profile.data,h=hist.data
  const state=q?.stale?'已保存报价':q?.status==='Closed'?'已收盘':q?.realtime?'实时行情':q?.status==='OpenD 行情'?'OpenD 最新报价':'最新报价 · 实时性未确认'
  return <><header className="hero"><div><h1>美股基金</h1></div><label className="fund-select">研究标的 <select value={symbol} onChange={e=>{location.hash='funds/'+e.target.value}}>{Object.entries(catalog).map(([s,v])=><option key={s} value={s}>{s} · {v}</option>)}</select></label></header><nav className="work-tabs" aria-label="基本面研究范围"><a href="#research">多资产</a><a className="active" href={"#funds/"+symbol}>美股 ETF</a></nav>
  <Card className="fund-card fund-lead"><div className="fund-card-head"><div><small className="fund-muted">美国股票 ETF</small><h2>{symbol} <span>{catalog[symbol]}</span></h2><p>{f?.['fund-name']}</p></div><div className="fund-price">{q?<><b>${n(q.price)}</b><strong className={q.change.startsWith('-')?'negative':'positive'}>{q.change}</strong><small>{state} · {q.time} ET</small><Source data={q}/></>:<Waiting error={quote.error}/>}</div></div>
    {f&&p?<Metrics items={[['每份净值',f.nav,f['nav-date']],['基金资产规模',f.aum,p.aumDate],['年度费用率',f['expense-ratio']],['跟踪指数',f.benchmark]]}/>:<Waiting error={profile.error}/>}</Card>
  <nav aria-label="基金研究视图" className="fund-tabs">{sections.map((s,i)=><Button key={s} variant="ghost" size="sm" aria-pressed={tab===i} onClick={()=>setTab(i)}>{s}</Button>)}</nav>
  {tab===0&&<><Card className="fund-card"><div className="fund-card-head"><h3>市场价格 <small>USD</small></h3><div className="fund-periods">{['分时','1月','3月','1年','5年'].map(v=><Button key={v} size="sm" variant="ghost" aria-pressed={period===v} onClick={()=>setPeriod(v)}>{v}</Button>)}</div></div>
    {period==='分时'?<Intraday symbol={symbol}/>:h?<Chart key={period} data={h} period={period}/>:<Waiting error={hist.error}/>}</Card>
    <div className="fund-columns"><Card className="fund-card"><h3>基金档案</h3>{p&&f?<><Metrics items={[['发行商',p.source],['投资方式',f['investment-style']],['成立日期',f['inception-date']],['上市交易所',f['primary-exchange-name']],['投资地区',f['investment-geography']],['ISIN',f.isin]]}/><Source data={p} date={p.date}/></>:<Waiting error={profile.error}/>}</Card>
    <Card className="fund-card"><h3>估值与收益率</h3>{p?<><Metrics items={p.metrics.map(m=>[m.label,m.value,m.date])}/><Source data={p}/></>:<Waiting error={profile.error}/>}</Card></div></>}
  {tab===1&&<div className="fund-columns holdings"><Card className="fund-card">{hold.data?<Holdings data={hold.data}/>:<Waiting error={hold.error}/>}</Card><Card className="fund-card"><h3>行业配置</h3>{p?<>{p.sectors.length?p.sectors.map(([s,v])=><div key={s} className="fund-sector"><div><span>{s}</span><b>{v}</b></div><progress aria-label={s} value={parseFloat(v)} max="100"/></div>):<p>发行商暂未披露行业拆分</p>}<Source data={p} date={p.sectorDate}/></>:<Waiting error={profile.error}/>}</Card></div>}
  {tab===2&&<div className="fund-columns"><Card className="fund-card"><h3>基金与基准收益</h3>{p?<><p className="fund-muted">净值总回报，含分红再投资。多年期显示年化收益。</p><table><thead><tr><th>区间</th><th>基金</th><th>基准</th></tr></thead><tbody>{p.returns.map(([k,f,b])=><tr key={k}><td>{labels[k]}</td><td>{f}</td><td>{b||'—'}</td></tr>)}</tbody></table><Source data={p} date={p.performanceDate}/></>:<Waiting error={profile.error}/>}</Card>
  <Card className="fund-card"><h3>历史现金分红</h3>{h?<><div className="fund-scroll dividends"><table><thead><tr><th>除息日</th><th>每份分红（USD）</th></tr></thead><tbody>{h.dividends.map(([date,value])=><tr key={date}><td>{date}</td><td>{n(value,4)}</td></tr>)}</tbody></table></div><Source data={h} date="近五年"/></>:<Waiting error={hist.error}/>}</Card></div>}</>
}
function Intraday({symbol}:{symbol:string}){const {data,error}=useFeed<History>(symbol,'intraday',60000);return data?<Chart data={data} period="分时"/>:<Waiting error={error}/>}
