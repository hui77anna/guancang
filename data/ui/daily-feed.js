'use strict';
// Portfolio backtests keep their own dated snapshots. This feed belongs to asset research.
const DailyFeed = (() => {
 const records = new Map();
 function entry(id) {
  if (!records.has(id)) records.set(id, {data:null, status:'snapshot', attempted:0});
  return records.get(id);
 }
 function get(id) {return entry(id).data || MARKETS[id]}
 function paint(id) {
  if (study.id!==id) return;
  const item=entry(id), data=get(id), offline=location.protocol==='file:';
  const titles={snapshot:'本地快照',loading:'正在读取 API',ready:'行情 API',stale:'接口暂不可用 · 上次行情',error:'接口暂不可用 · 本地快照'};
  $('#feed-label').textContent=(id==='btc'?BtcFeed.barStatus():MarketFeed.barStatus(id))||titles[item.status]+' · '+data.source+' · '+data.rows.at(-1)[0];
  $('#feed-label').title=item.data?'接口核对时间 '+new Date(item.data.checkedAt).toLocaleString('zh-CN'):'打开随包的「启动行情工作台」可读取在线日线。';
  $('#feed-refresh').disabled=offline||item.status==='loading';
  $('#feed-refresh').title=offline?'运行「启动行情工作台」启用 API':'重新检查日线行情（服务端缓存 5 分钟）';
  $('#asof').textContent=id==='btc'?'比特币 · BTC/USD':assets[id].name+' · '+(MarketFeed.barStatus(id)?'最新报价':data.rows.at(-1)[0]);
 }
 async function ensure(id, force=false) {
  const item=entry(id);
  if (location.protocol==='file:' || item.status==='loading' || (!force && Date.now()-item.attempted<300000)) {paint(id);return}
  item.status='loading';item.attempted=Date.now();paint(id);
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),85000);
  try {
   const response=await fetch('/api/history/'+encodeURIComponent(id),{signal:controller.signal,cache:'no-store'});
   if(!response.ok)throw Error('HTTP '+response.status);
   const data=await response.json();
   if(data.asset!==id || !Array.isArray(data.rows) || data.rows.length<2 || data.rows.at(-1)[0]!==data.asOf || data.asOf<MARKETS[id].rows.at(-1)[0])throw Error('Incomplete history');
   item.data=data;item.status=data.stale?'stale':'ready';
   delete quoteCache[id];showMarkets();
   if(study.id===id && !$('#research-view').hidden){
    delete $('#pulse').dataset.observation;
    updateQuoteHeader();
    renderPlot();
   }
  } catch {item.status=item.data?'stale':'error'}
  finally {clearTimeout(timer);paint(study.id)}
 }
 return {get,ensure,paint};
})();
