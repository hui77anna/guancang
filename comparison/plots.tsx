import { useId, useLayoutEffect, useRef, type PointerEvent } from 'react'
import { TrendingUp, TrendingDown } from 'lucide-react'
import { Card } from './ui/card'
import { type Point, type Series } from './model'
const box={ w:500,h:200,l:50,r:10,t:14,b:26 }
type Metric='cum'|'annual'|'dd'
function read(p:Point,metric:Metric) { return metric==='cum'?(p.value-1)*100:p[metric] }
export type PlotWindow = {
  key:string; start:number; end:number; total:number;
  apply:(start:number,end:number)=>void; reset:()=>void
}
declare function createPlotGestures(el:HTMLElement, options:{minPoints:number}):{
  update:(v:PlotWindow & {enabled:boolean;left:number;right:number})=>void;
  destroy:()=>void
}
type PlotProps = {
  series:Series[]; metric:Metric; focus:number|null; setFocus:(i:number|null)=>void;
  window:PlotWindow; changeMetric?:(m:Metric)=>void
}
export function Plot({series,metric,focus,setFocus,window:viewport,changeMetric}:PlotProps) {
  const container=useRef<HTMLDivElement>(null)
  const current=useRef(viewport)
  const refresh=useRef<()=>void>(()=>{})
  const hasPoints=viewport.total>1
  useLayoutEffect(()=>{
    const el=container.current
    if(!el || !hasPoints)return
    const gestures=createPlotGestures(el,{minPoints:2})
    refresh.current=()=>{
      const width=el.getBoundingClientRect().width
      gestures.update({...current.current,enabled:width>0,left:width*box.l/box.w,right:width*(1-box.r/box.w)})
    }
    const observer=new ResizeObserver(refresh.current)
    observer.observe(el)
    return ()=>{observer.disconnect();gestures.destroy();refresh.current=()=>{}}
  },[hasPoints])
  useLayoutEffect(()=>{current.current=viewport;refresh.current()},[viewport])
  const risk=metric==='dd', uid=useId(), length=series[0]?.points.length||0
  const at=Math.min(focus??length-1,length-1)
  const values=series.flatMap(line=>line.points.map(p=>read(p,metric)).filter((v):v is number=>v!==null&&Number.isFinite(v)))
  const fitReturns=!risk&&length<viewport.total&&values.length>0
  const min=fitReturns?Math.min(...values):Math.min(0,...values)
  const max=fitReturns?Math.max(...values):Math.max(0,...values)
  const raw=(max-min||1)/4, magnitude=10**Math.floor(Math.log10(raw))
  const step=([1,2,2.5,5,10].find(v=>v*magnitude>=raw)??10)*magnitude
  const low=Math.floor(min/step)*step,high=Math.max(low+step,Math.ceil(max/step)*step)
  const x=(i:number)=>box.l+i*(box.w-box.l-box.r)/Math.max(1,length-1)
  const y=(v:number)=>box.t+(high-v)/(high-low)*(box.h-box.t-box.b)
  const ticks=Array.from({length:Math.round((high-low)/step)+1},(_,i)=>low+i*step)
  const linePath=(line:Series)=>line.points.map((p,i)=>{const v=read(p,metric);return v===null?'':(i===0||read(line.points[i-1],metric)===null?'M':'L')+x(i).toFixed(2)+' '+y(v).toFixed(2)}).join(' ')
  function inspect(e:PointerEvent<SVGSVGElement>){
    const rect=e.currentTarget.getBoundingClientRect()
    const localX=(e.clientX-rect.left)/rect.width*box.w
    const i=Math.round((localX-box.l)/(box.w-box.r-box.l)*(length-1))
    setFocus(Math.max(0,Math.min(length-1,i)))
  }
  const title=risk?'回撤走势':'收益走势'
  return <Card className={'cmp-card cmp-chart '+(risk?'cmp-risk':'')}>
    <header><div className="cmp-chart-title">{risk?<TrendingDown/>:<TrendingUp/>}<h2>{title}</h2></div>
    {changeMetric?<select aria-label="对比收益指标" value={metric} onChange={e=>changeMetric(e.target.value as Metric)}><option value="cum">累计收益率</option><option value="annual">资金加权年化 IRR</option></select>:<small>月末净值回撤</small>}</header>
    {length>0?<><div ref={container} className="cmp-plot" tabIndex={0} role="group" aria-label={title+'，滚轮缩放、拖动平移，左右方向键逐月查看，加减键缩放、0 复位'} onKeyDown={e=>{
      const i=({'ArrowLeft':at-1,'ArrowRight':at+1,Home:0,End:length-1} as Record<string,number>)[e.key]
      if(i!==undefined){e.preventDefault();setFocus(Math.max(0,Math.min(length-1,i)))}
    }}>
    <svg viewBox="0 0 500 200" aria-hidden="true" onPointerDown={inspect} onPointerMove={inspect} onPointerLeave={e=>{if(e.pointerType==='mouse')setFocus(null)}}>
    <defs><linearGradient id={uid} x1="0" y1="0" x2="0" y2="1"><stop stopColor={risk?'#be6666':'#328d7c'} stopOpacity=".10"/><stop offset="1" stopColor={risk?'#be6666':'#328d7c'} stopOpacity=".015"/></linearGradient></defs>
    {risk&&<rect x={box.l} y={y(0)} width={box.w-box.l-box.r} height={y(low)-y(0)} fill={'url(#'+uid+')'}/>}
    {ticks.map(v=><g key={v}><line x1={box.l} x2={box.w-box.r} y1={y(v)} y2={y(v)} stroke="var(--grid)" strokeDasharray={v===0?'':'3 4'}/><text x={box.l-7} y={y(v)+4} textAnchor="end">{+v.toFixed(2)}%</text></g>)}
    {Array.from(new Set([0,Math.round((length-1)/3),Math.round((length-1)*2/3),length-1])).map((i,j)=><text key={i} x={x(i)} y={box.h-4} textAnchor={j===0?'start':i===length-1?'end':'middle'}>{series[0].points[i].date.slice(0,7)}</text>)}
    {series.map(line=><path key={line.spec.id} d={linePath(line)} fill="none" stroke={line.color} strokeWidth={2.25} strokeDasharray={line.spec.kind==='asset'?'5 3':undefined} strokeLinejoin="round" strokeLinecap="round"/>)}
    {focus!==null&&<line x1={x(at)} x2={x(at)} y1={box.t} y2={box.h-box.b} stroke="var(--muted)" strokeDasharray="2 3"/>}
    {series.map(line=>{const v=read(line.points[at],metric);return v!==null&&<circle key={line.spec.id} cx={x(at)} cy={y(v)} r="3.5" fill={line.color} stroke="var(--surface)" strokeWidth="1.5"/>})}
    </svg></div></>:<div className="cmp-empty">添加策略或基准后查看{title}</div>}
  </Card>
}
