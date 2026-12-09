'use strict';
const MarketFeed=(()=>{
 const values=new Map(), attempts=new Map(),pending=new Set(),failed=new Set();
 function summary(id,rows){
  const q=values.get(id);
  if(!q){
   const last=rows.at(-1);
   return {price:last[1],change:(last[1]/rows.at(-2)[1]-1)*100,label:'较前收',status:'日线收盘 · '+last[0]+' · '+(location.protocol==='file:'?'使用启动行情工作台获取最新报价':failed.has(id)?'报价暂不可用':'正在获取最新报价')};
  }
  const stamp=new Date(q.asOf),time=stamp.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  const status=failed.has(id)||q.stale?'上次报价 · 接口暂不可用':q.off?'休市 · 最近报价':q.mode==='real'?(Date.now()-stamp.getTime()>90000?'报价尚未更新':'盘中实时快照'):q.mode==='delayed'?'延迟行情':q.mode==='old'?'报价尚未更新':'报价 · 实时性未验证';
  return {price:q.price,change:q.change,label:q.changeLabel||'较前收',status:[q.feedNotice,status,q.source].filter(Boolean).join(' · ')+' · 北京时间 '+time};
 }
 function bars(id,rows){
  const fresh=values.get(id)?.rows;
  if(!fresh?.length)return rows;
  const merged=new Map(rows.map(r=>[r[0],r]));
  for(const r of fresh)merged.set(r[0],r);
  return [...merged.values()].sort((a,b)=>a[0].localeCompare(b[0]));
 }
 async function update(id,force){
  if(pending.has(id)||(!force&&Date.now()-(attempts.get(id)||0)<14500))return;
  pending.add(id);attempts.set(id,Date.now());
  try{
   const r=await fetch('/api/quote/'+id,{cache:'no-store',signal:AbortSignal.timeout(18000)});
   if(!r.ok)throw Error();
   const q=await r.json();
   if(q.asset!==id||!(q.price>0)||!Number.isFinite(Date.parse(q.asOf)))throw Error();
   const changed=JSON.stringify(q.rows)!==JSON.stringify(values.get(id)?.rows);
   values.set(id,q);failed.delete(id);
   if(changed){delete quoteCache[id];if(study.id===id&&!$('#research-view').hidden){delete $('#pulse').dataset.observation;if(study.tab==='price'&&!study.brush)renderPlot()}}
  }catch{failed.add(id)}
  finally{pending.delete(id);if(!$('#research-view').hidden){showMarkets();DailyFeed.paint(study.id);updateQuoteHeader()}}
 }
 function refresh(force=false){if(location.protocol!=='file:'&&!document.hidden&&!$('#research-view').hidden)for(const id of (study.id==='sp'?['gold','csi','sp','sptr']:['gold','csi','sp']))update(id,force)}
 function barStatus(id){const q=values.get(id),row=q?.rows.at(-1);return row?'日 K · '+q.source+' · '+row[0]+(!q.off?' · 盘中可能修订':'')+(failed.has(id)||q.stale?' · 上次数据':''):''}
 return {summary,bars,refresh,barStatus,hasQuote:id=>values.has(id)};
})();
