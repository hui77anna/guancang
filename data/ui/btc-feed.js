'use strict';
const BtcFeed = (() => {
 let ticker=null, candles=[], tickerFailed=false, candlesFailed=false, checkedBars=0;
 const pending=new Set();
 const latestDay=()=>new Date().toISOString().slice(0,10);
 function summary(daily){
  if(!ticker){
   const closed=candles.filter(r=>r[0]<latestDay());
   const useExchange=closed.length>=2&&closed.at(-1)[0]>=daily.at(-1)[0];
   const history=useExchange?closed:daily,end=history.at(-1);
   return {price:end[1],change:100*(end[1]/history.at(-2)[1]-1),label:'较前收',
    status:'日线收盘 · '+(useExchange?'Coinbase · ':'')+end[0]+' · '+(location.protocol==='file:'?'请用「启动行情工作台」启用现价':tickerFailed?'暂未取得现价':'正在获取现价')};
  }
  const tick=new Date(ticker.tradedAt),day=tick.toISOString().slice(0,10);
  const yesterday=new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10);
  const prior=candles.find(r=>r[0]===yesterday);
  const delayed=tickerFailed||ticker.stale||Date.now()-tick.getTime()>30000;
  const at=tick.toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false});
  return {price:ticker.price,change:prior?100*(ticker.price/prior[1]-1):null,label:'较 UTC 前收',
   status:(delayed?'上次成交 · 报价可能延迟':'最新成交 · 每 5 秒查询')+' · Coinbase · 北京时间 '+at};
 }
 function bars(daily){
  if(!candles.length)return daily;
  const merged=new Map(daily.map(r=>[r[0],r]));
  // The sixth field in the historic Yahoo feed uses its own volume convention.
  // Store single-venue BTC volume separately so it cannot enter the same scale.
  for(const [day,c,o,h,l,volume] of candles)merged.set(day,[day,c,o,h,l,null,volume]);
  return [...merged.values()].sort((a,b)=>a[0].localeCompare(b[0]));
 }
 function active(){return !document.hidden&&!document.getElementById('research-view').hidden}
 async function update(kind){
  if(!active()||location.protocol==='file:'||pending.has(kind))return;
  pending.add(kind);
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),9000);
  try{
   const res=await fetch('/api/btc/'+kind,{signal:ctrl.signal,cache:'no-store'});
   if(!res.ok)throw Error();
   const data=await res.json();
   if(data.symbol!=='BTC-USD')throw Error();
   if(kind==='ticker'){
    if(!Number.isFinite(data.price)||data.price<=0||!Number.isFinite(Date.parse(data.tradedAt)))throw Error();
    ticker=data;tickerFailed=false;
   }else{
    if(!data.rows?.length)throw Error();
    candles=data.rows;checkedBars=Date.parse(data.checkedAt);candlesFailed=!!data.stale;
    delete quoteCache.btc;
    if(study.id==='btc')delete document.getElementById('pulse').dataset.observation;
    if(active()&&study.id==='btc'&&study.tab==='price'&&!study.brush)renderPlot();
   }
  }catch{if(kind==='ticker')tickerFailed=true;else candlesFailed=true}
  finally{
   clearTimeout(timer);pending.delete(kind);
   if(active()){showMarkets();DailyFeed.paint(study.id);if(study.id==='btc')updateQuoteHeader()}
  }
 }
 function refresh(force=false){
  if(!active())return;
  update('ticker');
  if(force||Date.now()-checkedBars>=30000)update('candles');
 }
 function barStatus(){
  if(!candles.length)return '';
  return '日 K · Coinbase · '+candles.at(-1)[0]+(candles.at(-1)[0]===latestDay()?'（UTC，未收盘）':'（UTC）')+
    (candlesFailed||Date.now()-checkedBars>90000?' · 上次日线':' · 约 30 秒刷新');
 }
 return {bars,summary,refresh,barStatus};
})();
