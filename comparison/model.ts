export const markets = {
  sp: '标普 500', ndx:'纳斯达克 100', sse: '上证 50', mid: '中证 500', csi: '沪深 300',
  btc: '比特币', gold: '黄金', bond: '中国国债',
}
export const frequencies = { month: '每月', quarter: '每季度', year: '每年', hold: '仅投入时按比例买入' }
export type Mix = { id: string; kind: 'mix'; name: string; weights: Record<string, number>; frequency: keyof typeof frequencies }
export type Spec = Mix | { id: string; name: string; kind: 'plan'; weights: number[]; swing: boolean } | { id: string; name: string; kind: 'asset'; asset: string }
export type Point = { date: string; value: number; dd: number; annual: number | null }
export type Series = { spec: Spec; points: Point[]; color: string }
export type View = { saved: Mix[]; selected: string[]; years: number; regular: boolean; metric: 'cum' | 'annual' }
const storageKey = 'atlas.strategy-comparison.v1'
export const defaults: View = { saved: [], selected: ['regular','a8','asset-sp'], years: 5, regular: true, metric: 'cum' }
export function load(): View {
  try {
    const v = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (!v || !Array.isArray(v.selected) || !Array.isArray(v.saved)) return defaults
    const saved = v.saved.filter((m: Mix) => m?.kind === 'mix' && typeof m.name === 'string' && typeof m.id === 'string' && m.frequency in frequencies && m.weights && validWeights(m.weights))
    return { saved, selected: [...new Set<string>(v.selected.filter((id: unknown) => typeof id === 'string'))], years: [1,3,5,10].includes(v.years) ? v.years : 5, regular: v.regular !== false, metric: v.metric === 'annual' ? 'annual' : 'cum' }
  } catch { return defaults }
}
export function save(v: View) { try { localStorage.setItem(storageKey,JSON.stringify(v)); return true } catch { return false } }
export function validWeights(weights: Mix['weights']) {
  return Object.entries(weights).every(([k,v]) => k in markets && Number.isFinite(v) && v >= 0 && v <= 100)
    && Math.abs(Object.values(weights).reduce((sum,v) => sum+v,0)-100) < 0.00001
}
export function library(plans: Record<string,{name:string;weights:number[]}>, saved: Mix[]): Spec[] {
  const strategies = [false,true].flatMap(swing => Object.entries(plans).map(([id,p]) => ({
    id: id+(swing?'-swing':''), name:p.name+(swing?' · 波段':''), weights:p.weights, kind:'plan' as const, swing,
  })))
  return [...strategies,...Object.entries(markets).map(([asset,name])=>({ id:'asset-'+asset, kind:'asset' as const, name, asset })),...saved]
}
export const defaultMix = (): Mix => ({ id:'', name:'', kind:'mix', weights:{sp:50,gold:30,btc:20}, frequency:'month' })
export const percent = (v: number | null) => v == null || !Number.isFinite(v) ? '—' : (v>0?'+':'')+v.toFixed(2)+'%'
export const category = {plan:'报告策略',asset:'市场基准',mix:'我的策略'}
export const colors = ['light-dark(#008876,#65d3b7)','light-dark(#7758bd,#bb9af3)','light-dark(#c06a21,#efaa70)','light-dark(#bb4d86,#ed91c1)','light-dark(#78822d,#b9c96f)','light-dark(#377b90,#79c8df)','light-dark(#347abb,#81b5f0)','light-dark(#ac4b46,#ed9893)','light-dark(#656aaa,#abb0ec)','light-dark(#9a732f,#d1b36e)','light-dark(#588a60,#9bcba4)','light-dark(#9c639b,#d39ad2)','light-dark(#4e677c,#9db7ca)']

export const workingMixId = 'working-allocation'
export function loadWorkspace(): View {
  const view=load()
  if(view.saved.some(m=>m.id===workingMixId))return view
  const mix={...defaultMix(),id:workingMixId,name:'当前配比'}
  return {...view,saved:[...view.saved,mix],selected:[mix.id,...view.selected]}
}

// Allocate tenths of a percent by largest remainder, so every slider move totals 100%.
export function adjustWeight(weights:Mix['weights'],asset:string,value:number):Mix['weights'] {
  const others=Object.keys(markets).filter(id=>id!==asset)
  const budget=1000-Math.round(value*10)
  const total=others.reduce((n,id)=>n+(weights[id]||0),0)
  const parts=others.map(id=>{
    const raw=budget*(total?(weights[id]||0)/total:1/others.length)
    return {id,units:Math.floor(raw),remainder:raw%1}
  })
  const extra=budget-parts.reduce((n,p)=>n+p.units,0)
  parts.sort((a,b)=>b.remainder-a.remainder)
  return {...Object.fromEntries(parts.map((p,i)=>[p.id,(p.units+Number(i<extra))/10])),[asset]:value}
}
