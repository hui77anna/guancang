import React, { useEffect, useState, useSyncExternalStore } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { PanelsTopLeft, ChartCandlestick, SlidersHorizontal, PanelLeft, BookOpen, ChartColumn, Layers, TrendingUp, Check } from 'lucide-react'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './ui/dialog'

import { FundResearch } from './funds'

const links = [
  { href:'#research', label:'基本面研究', icon:ChartCandlestick },
  { href:'#portfolio/compare', label:'策略与回测', icon:PanelsTopLeft },
]
function subscribe(fn:()=>void){window.addEventListener('hashchange',fn);return ()=>window.removeEventListener('hashchange',fn)}
function Navigation({close}:{close?:()=>void}) {
  const hash=useSyncExternalStore(subscribe,()=>location.hash)
  const active=/^#(portfolio|performance|allocation)/.test(hash)?1:0
  return <>{links.map(({href,label,icon:Icon},i)=><Button key={href} asChild variant="ghost" className={'navitem'+(active===i?' active':'')}><a href={href} aria-current={active===i?'page':undefined} title={label} onClick={close}><Icon/><span>{label}</span></a></Button>)}</>
}
function Sidebar(){
  const [open,setOpen]=useState(false)
  const [collapsed,collapse]=useState(()=>{try{return localStorage.getItem('atlas.sidebar')==='compact'}catch{return false}})
  const size=window.matchMedia('(max-width:759px)')
  const small=useSyncExternalStore(cb=>{size.addEventListener('change',cb);return ()=>size.removeEventListener('change',cb)},()=>size.matches)
  useEffect(()=>{if(!small)setOpen(false)},[small])
  useEffect(()=>{document.body.toggleAttribute('data-sidebar-compact',collapsed);try{localStorage.setItem('atlas.sidebar',collapsed?'compact':'expanded')}catch{}},[collapsed])
  return <>{createPortal(<Navigation/>,document.querySelector('.rail nav')!)}
    <Button variant="ghost" size="icon" className="rail-trigger" aria-label={small?'打开导航':collapsed?'展开侧栏':'收起侧栏'} aria-expanded={small?open:!collapsed} onClick={()=>small?setOpen(true):collapse(!collapsed)}><PanelLeft/></Button>
    <Dialog open={open&&small} onOpenChange={setOpen}><DialogContent className="workbench-drawer"><DialogTitle>衡策</DialogTitle><DialogDescription>多资产研究工作台</DialogDescription><nav><Navigation close={()=>setOpen(false)}/></nav><Button variant="ghost" onClick={()=>{setOpen(false);requestAnimationFrame(()=>document.getElementById('method')?.click())}}><BookOpen size={16}/>数据与方法</Button></DialogContent></Dialog>
  </>
}
type Quote = {id:string;name:string;ticker:string;color:string;quote:string;status:string;change:string;up:boolean;closes:number[]}
function QuoteTile({item}:{item:Quote}){
  const {id,name,ticker,color,quote,status,change,up,closes}=item
  const min=Math.min(...closes),max=Math.max(...closes)
  const coords=closes.map((v,i)=>[i*72/Math.max(1,closes.length-1),28-(v-min)/(max-min||1)*24].join(',')).join(' ')
  const Icon=id==='gold'?Layers:id==='csi'?ChartColumn:TrendingUp
  return <Card className="quote-tile"><Button variant="ghost" className="asset" data-id={id} aria-label={'查看'+name+'基本面'} style={{'--asset':color} as React.CSSProperties}>
    <span className="tile-heading"><span className="tile-icon">{id==='btc'?'₿':<Icon/>}</span><span className="tile-name"><b>{name}</b><small>{ticker}</small></span><Check className="tile-check"/></span>
    <span className="tile-value"><strong>{quote}</strong><svg className="tile-spark" viewBox="0 0 72 32" preserveAspectRatio="none" aria-hidden="true"><polyline points={coords} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/></svg></span>
    <span className={'tile-change '+(up?'positive':'negative')}>{change}</span>
    <small className="tile-feed-status" title={status}>{status.split(' · ')[0]}</small>
  </Button></Card>
}
export function setupWorkbench(){
  const toggle=createRoot(document.getElementById('nav-trigger')!), markets=createRoot(document.getElementById('markets')!)
  flushSync(()=>toggle.render(<Sidebar/>))
  const fund=createRoot(document.getElementById('fund-view')!)
  return {renderFund(symbol?:string){fund.render(symbol ? <FundResearch key={symbol} symbol={symbol}/> : null)},renderMarkets(quotes:Quote[]){flushSync(()=>markets.render(quotes.map(item=><QuoteTile key={item.id} item={item}/>)))}}
}
