import { setupWorkbench } from './workbench'
import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { createRoot } from 'react-dom/client'
import { Plus, X, Check, Pencil, SlidersHorizontal, Layers, Link2, Minus, RotateCcw } from 'lucide-react'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Badge } from './ui/badge'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'
import { Popover, PopoverTrigger, PopoverContent } from './ui/popover'
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty, CommandGroup } from './ui/command'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'
import { Plot } from './plots'
import { markets, frequencies, loadWorkspace, workingMixId, adjustWeight, save, library, defaultMix, percent, category, colors, validWeights } from './model'
import type { Spec, Series, Point, Mix } from './model'

type Plans = Record<string,{name:string;weights:number[]}>
type Compute = (spec:Spec, regular:boolean, years:number)=>Point[]
type Intent = { mix: Mix } | { plan: string }
let dispatch: ((intent:Intent)=>void) | undefined, pending:Intent | undefined
function navigate(intent:Intent) {
  if(dispatch)dispatch(intent);else pending=intent
  location.hash='portfolio/compare'
}
let root: ReturnType<typeof createRoot> | undefined
Object.assign(window,{AtlasWorkbench:setupWorkbench(),AtlasCompare:{
  mount(plans:Plans, compute:Compute) {
    if(!root){root=createRoot(document.getElementById('compare-view')!);root.render(<Workspace plans={plans} compute={compute}/>)}
  },
  addPlan:(id:string,swing:boolean)=>navigate({plan:id+(swing?'-swing':'')}),
  importMix:(weights:Mix['weights'],frequency:Mix['frequency'])=>navigate({mix:{...defaultMix(),weights,frequency}}),
}})

function Workspace({plans,compute}:{plans:Plans;compute:Compute}) {
  const [v,set]=useState(loadWorkspace), [open,setOpen]=useState(false), [draft,edit]=useState<Mix|null>(null)
  const [focus,setFocus]=useState<number|null>(null), [storageNotice,setStorageNotice]=useState(false)
  const [riskLimit,setRiskLimit]=useState(20)
  const working=v.saved.find(m=>m.id===workingMixId)!
  function updateWorking(patch:Partial<Mix>){
    set(prev=>({...prev,saved:prev.saved.map(m=>m.id===workingMixId?{...m,...patch}:m),selected:prev.selected.includes(workingMixId)?prev.selected:[workingMixId,...prev.selected]}))
  }
  const specs=useMemo(()=>library(plans,v.saved),[plans,v.saved])
  const selected=useMemo(()=>v.selected.map(id=>specs.find(s=>s.id===id)).filter((s):s is Spec=>!!s),[specs,v.selected])
  const limited=selected.some(s=>s.kind==='asset'?s.asset==='csi':s.kind==='mix'&&s.weights.csi>0)
  const years=limited?Math.min(5,v.years):v.years
  const series:Series[]=useMemo(()=>selected.map(spec=>{
    const index=specs.indexOf(spec)
    const color=spec.id===workingMixId?'#3279bd':colors[index] || `light-dark(hsl(${Math.round(index*137.508)%360} 52% 40%),hsl(${Math.round(index*137.508)%360} 60% 66%))`
    return {spec,color,points:compute(spec,v.regular,years)}
  }),[selected,specs,compute,v.regular,years])
  useEffect(()=>{setFocus(null)},[series])
  useEffect(()=>{setStorageNotice(!save(v))},[v])
  useEffect(()=>{
    dispatch=intent=>{if('mix' in intent)edit(intent.mix);else set(prev=>({...prev,selected:[...new Set([...prev.selected,intent.plan])]}))}
    if(pending){dispatch(pending);pending=undefined}
    const close=()=>{if(location.hash!=='#portfolio/compare'){setOpen(false);edit(null)}}
    window.addEventListener('hashchange',close)
    return ()=>{dispatch=undefined;window.removeEventListener('hashchange',close)}
  },[])
  function toggle(id:string){set(prev=>({...prev,selected:prev.selected.includes(id)?prev.selected.filter(k=>k!==id):[...prev.selected,id]}))}
  function commit(m:Mix){
    const item={...m,name:m.name.trim(),id:m.id||'mix-'+(globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))}
    set(prev=>({...prev,saved:prev.saved.some(s=>s.id===item.id)?prev.saved.map(s=>s.id===item.id?item:s):[...prev.saved,item],selected:[...new Set([...prev.selected,item.id])]}))
    edit(null)
  }
  const paletteById=Object.fromEntries(series.map(s=>[s.spec.id,s.color]))
  const dates=series[0]?.points
  const total=dates?.length??0
  const domain=total?dates![0].date+'/'+dates![total-1].date:''
  const [selection,select]=useState<{key:string;start:number;end:number}|null>(null)
  const active=selection?.key===domain?selection:null
  const start=active?.start??0, end=active?.end??total-1
  const zoomed=start>0||end<total-1
  const reset=useCallback(()=>{select(null);setFocus(null)},[])
  useEffect(()=>{reset()},[domain,reset])
  const apply=useCallback((first:number,last:number)=>{
    if(first<0||last>=total||first>=last)return
    select(first===0&&last===total-1?null:{key:domain,start:first,end:last})
    setFocus(null)
  },[domain,total])
  const viewport=useMemo(()=>({key:domain,start,end,total,apply,reset}),[domain,start,end,total,apply,reset])
  const visible=useMemo(()=>zoomed?series.map(line=>({...line,points:line.points.slice(start,end+1)})):series,[series,start,end,zoomed])
  const [readingMonth,setReadingMonth]=useState('')
  const savedIndex=visible[0]?.points.findIndex(p=>p.date===readingMonth)??-1
  const chartFocus=savedIndex>=0?savedIndex:focus
  const monthIndex=Math.min(chartFocus??end-start,end-start)
  const workingPoints=visible.find(s=>s.spec.id===workingMixId)?.points
  function scale(factor:number){
    const length=end-start+1
    const count=Math.max(2,Math.min(total,Math.round(length*factor)))
    const first=Math.max(0,Math.min(total-count,Math.round(start+(length-count)/2)))
    apply(first,first+count-1)
  }
  return <div className="cmp">
    <Card className="cmp-card cmp-controls">
      <header><div className="cmp-heading"><Layers/><h2>对比对象</h2><span className="cmp-count">{selected.length}</span></div>
      <div className="cmp-actions"><Button className="cmp-secondary" variant="outline" onClick={()=>edit(defaultMix())}><SlidersHorizontal/>自定义策略</Button>
      <Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><Button className="cmp-primary"><Plus/>添加对比</Button></PopoverTrigger>
      <PopoverContent className="cmp-menu" align="end" collisionPadding={12}><Command label="选择策略或基准"><CommandInput placeholder="搜索策略、指数或资产…" aria-label="搜索对比对象"/><CommandList><CommandEmpty>没有匹配的策略或基准</CommandEmpty>
      {(['mix','plan','asset'] as const).map(kind=>specs.some(s=>s.kind===kind)&&<CommandGroup key={kind} heading={category[kind]}>{specs.filter(s=>s.kind===kind).map(s=><CommandItem key={s.id} value={s.name+' '+s.id+' '+(s.id==='asset-sp'?'SP500 S&P500 标普500':s.id==='asset-sse'?'上证50 510050':'')} onSelect={()=>toggle(s.id)}>{s.name}<span className={'cmp-check '+(v.selected.includes(s.id)?'is-on':'')}>{v.selected.includes(s.id)&&<><Check size={13}/><span className="sr-only">已加入对比</span></>}</span></CommandItem>)}</CommandGroup>)}
      </CommandList></Command></PopoverContent></Popover></div></header>
      <div className="cmp-chips">{selected.length===0&&<span className="cmp-muted">选择要放在一起比较的策略或市场基准。</span>}{selected.map(s=><Badge variant="outline" className="cmp-chip" key={s.id}><i style={{background:paletteById[s.id]}}/>{s.name}{s.kind==='mix'&&s.id!==workingMixId&&<button title={'编辑'+s.name} aria-label={'编辑'+s.name} onClick={()=>edit({...s,weights:{...s.weights}})}><Pencil/></button>}<button title={'移除'+s.name} aria-label={'移除'+s.name} onClick={()=>toggle(s.id)}><X/></button></Badge>)}</div>
      <div className="cmp-settings"><div><span className="cmp-muted">回测区间</span><Tabs value={String(years)} onValueChange={val=>set(prev=>({...prev,years:Number(val)}))}><TabsList aria-label="回测区间">{[1,3,5,10].map(n=><TabsTrigger key={n} value={String(n)} disabled={limited&&n===10}>{n} 年</TabsTrigger>)}</TabsList></Tabs></div>
      <label>统一投入方式<select value={v.regular?'monthly':'staged'} onChange={e=>set(prev=>({...prev,regular:e.target.value==='monthly'}))}><option value="monthly">每月等额定投</option><option value="staged">首期到账，分 12 月建仓</option></select></label></div>
      {limited&&<small>沪深 300 行情始于 2020 年，覆盖的最长可选区间为 5 年。</small>}
    </Card>
    {dates&&<div className="cmp-window" role="group" aria-label="两图共用时间窗口">
      <div className="cmp-window-label"><Link2 size={16}/><b>联动视窗</b></div>
      <div className="cmp-months"><select aria-label="视窗起始月份" value={start} onChange={e=>apply(Number(e.target.value),end)}>
        {dates.map((p,i)=><option key={p.date} value={i} disabled={i>=end}>{p.date.slice(0,7)}</option>)}
      </select><span>至</span><select aria-label="视窗结束月份" value={end} onChange={e=>apply(start,Number(e.target.value))}>
        {dates.map((p,i)=><option key={p.date} value={i} disabled={i<=start}>{p.date.slice(0,7)}</option>)}
      </select></div>
      <small className="cmp-gesture-hint">滚轮或双指缩放 · 拖动平移</small>
      <div className="cmp-zoom-actions"><Button variant="outline" className="cmp-secondary" aria-label="缩小两图" disabled={!zoomed} onClick={()=>scale(1.5)}><Minus size={15}/></Button><Button variant="outline" className="cmp-secondary" aria-label="放大两图" disabled={end-start<2} onClick={()=>scale(1/1.5)}><Plus size={15}/></Button><Button variant="outline" className="cmp-secondary" disabled={!zoomed} onClick={reset}><RotateCcw size={14}/>复位</Button></div>
    </div>}
    <div className="cmp-plots"><Plot series={visible} window={viewport} metric={v.metric} focus={chartFocus} setFocus={setFocus} changeMetric={metric=>set(prev=>({...prev,metric:metric==='annual'?'annual':'cum'}))}/><Plot series={visible} window={viewport} metric="dd" focus={chartFocus} setFocus={setFocus}/></div>
    <Card className="cmp-card allocation-live"><header><h2>当前配比</h2><Button variant="outline" className="cmp-secondary" onClick={()=>edit({...working,id:'',name:''})}>另存为策略</Button></header>
      {workingPoints?.length&&<div className="allocation-metrics"><span>时段收益 <b>{percent(100*(workingPoints.at(-1)!.value/(zoomed?workingPoints[0].value:1)-1))}</b></span><span>时段内最深回撤 <b>{percent(Math.min(...workingPoints.map(p=>p.dd)))}</b></span></div>}
      <div className="weight-grid">{Object.entries(markets).map(([id,name])=><label key={id}><span>{name}</span><output>{working.weights[id]||0}%</output><input aria-label={name+'实时配比'} type="range" min="0" max="100" step="0.1" value={working.weights[id]||0} onChange={e=>updateWorking({weights:adjustWeight(working.weights,id,Number(e.target.value))})}/></label>)}</div>
      <footer><small>调整一项，其余持仓按比例分配，合计 100%。</small><label>再平衡 <select aria-label="当前配比再平衡" value={working.frequency} onChange={e=>updateWorking({frequency:e.target.value as Mix['frequency']})}>{Object.entries(frequencies).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></footer>
    </Card>
    {dates?.[start+monthIndex]&&<Card className="cmp-card cmp-table month-readings"><header><h2>同月对照</h2><label>观察月份 <select aria-label="固定观察月份" value={savedIndex>=0?readingMonth:''} onChange={e=>{setReadingMonth(e.target.value);setFocus(null)}}><option value="">跟随光标</option>{visible[0].points.map(p=><option key={p.date} value={p.date}>{p.date.slice(0,7)}</option>)}</select></label><time>{dates[start+monthIndex].date.slice(0,7)}</time></header>
      <div className="cmp-table-scroll"><table><thead><tr><th>策略 / 基准</th><th>{v.metric==='annual'?'年化 IRR':'累计收益'}</th><th>当月末回撤</th></tr></thead>
      <tbody>{visible.map(({spec,points,color})=>{const p=points[monthIndex];return p&&<tr key={spec.id}><th><i style={{background:color}}/>{spec.name}</th><td>{percent(v.metric==='annual'?p.annual:(p.value-1)*100)}</td><td>{percent(p.dd)}</td></tr>})}</tbody></table></div></Card>}
    <Card className="cmp-card cmp-table"><header><h2>{zoomed?'所选时段表现':'区间表现'}</h2>{dates&&<small>{dates[start].date.slice(0,7)} — {dates[end].date.slice(0,7)} · 人民币</small>}</header>
    <label className="risk-budget">我能承受的最大回撤 <input aria-label="可承受回撤百分比" type="range" min="1" max="100" value={riskLimit} onChange={e=>setRiskLimit(Number(e.target.value))}/><b>{riskLimit}%</b></label>
    <small>按所选区间的月末净值评估，盘中跌幅可能更深。</small>
    <div className="cmp-table-scroll"><table><thead><tr><th>对比对象</th><th>{zoomed?'时段收益':'累计收益'}</th>{!zoomed&&<th>年化 IRR</th>}<th>{zoomed?'时段内最深回撤':'最大回撤'}</th><th>回撤低点</th><th>回撤承受范围</th></tr></thead>
      <tbody>{visible.map(({spec:s,points,color})=>{
        const last=points.at(-1)!,trough=points.reduce((p,n)=>n.dd<p.dd?n:p)
        const gain=(last.value/(zoomed?points[0].value:1)-1)*100
        return <tr key={s.id}><th><i style={{background:color}}/>{s.name}<small>{category[s.kind]}</small></th><td>{percent(gain)}</td>{!zoomed&&<td>{percent(last.annual)}</td>}<td className="cmp-loss">{percent(trough.dd)}</td><td>{trough.date.slice(0,7)}</td><td>{-trough.dd>riskLimit?'超出 '+(-trough.dd-riskLimit).toFixed(1)+' 个百分点':'历史回撤在范围内'}</td></tr>
      })}</tbody></table></div>
    {zoomed&&<p className="cmp-window-note">图中收益沿用回测起点，表中时段收益按所选首末月净值计算。回撤沿用回测以来的高点。</p>}
    <details><summary>数据来源与计算口径</summary><p>所有对象使用同一投入日程，以人民币计价。月末按公开行情复算，美元资产按月末汇率换算，买卖各计 0.1% 费用，闲置资金按年化 1.5% 计息。累计收益和回撤按剔除入金的单位净值计算，年化 IRR 计入每笔资金的实际投入日期。回撤低点取月末观测值。</p><p>报告策略沿用各档的仓位与择时规则，投入方式以本页选择为准。纳斯达克 100 使用美元价格指数并按月末汇率换算；标普使用全收益指数；上证 50、中证 500 和国债使用 ETF 复权价；沪深 300 使用价格指数。当前配比按所选周期再平衡。展开日线回测明细可查看本币口径的单独测算。</p></details></Card>
    {storageNotice&&<small role="status">当前浏览器无法保存本次设置。</small>}
    <Dialog open={!!draft} onOpenChange={o=>{if(!o)edit(null)}}>{draft&&<Editor draft={draft} change={edit} cancel={()=>edit(null)} commit={commit} specs={specs}/>}</Dialog>
  </div>
}
function Editor({draft:d,change,cancel,commit,specs}:{draft:Mix;change:(m:Mix)=>void;cancel:()=>void;commit:(m:Mix)=>void;specs:Spec[]}) {
  const sum=Object.values(d.weights).reduce((a,b)=>a+b,0), duplicate=specs.some(s=>s.id!==d.id&&s.name===d.name.trim())
  const valid=validWeights(d.weights)&&!!d.name.trim()&&!duplicate
  return <DialogContent className="cmp-editor"><DialogTitle>{d.id?'编辑策略':'新建自定义策略'}</DialogTitle><DialogDescription>设置目标权重，保存后即可与其他策略同图比较。</DialogDescription>
    <form onSubmit={e=>{e.preventDefault();if(valid)commit(d)}}>
    <label className="cmp-name">策略名称<input value={d.name} maxLength={36} placeholder="例如：股金均衡" required onChange={e=>change({...d,name:e.target.value})}/></label>
    {duplicate&&<small role="alert">已有同名策略，请换一个名称。</small>}
    <div className="cmp-weight-head"><b>资产权重</b><span style={{color:validWeights(d.weights)?'var(--teal)':'var(--down)'}}>合计 {+sum.toFixed(2)} / 100%</span></div>
    <div className="cmp-weights">{Object.entries(markets).map(([id,name])=><label key={id}>{name}<span><input aria-label={name+'权重'} type="number" min="0" max="100" step=".1" value={d.weights[id]||''} placeholder="0" onChange={e=>change({...d,weights:{...d.weights,[id]:Number(e.target.value)}})}/>%</span></label>)}</div>
    <label className="cmp-frequency">再平衡周期<select value={d.frequency} onChange={e=>change({...d,frequency:e.target.value as Mix['frequency']})}>{Object.entries(frequencies).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <footer><Button type="button" variant="outline" className="cmp-secondary" onClick={cancel}>取消</Button><Button type="submit" className="cmp-primary" disabled={!valid}>保存并加入对比</Button></footer></form>
  </DialogContent>
}
