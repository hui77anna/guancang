'use strict';
const study = {id:'btc',tab:'price',range:'3M',style:'candle',ma20:true,ma60:false,sub:'volume',fundIndex:0,end:null,pin:null,window:null,brush:false};
const labels={fund:'基本面趋势',mood:'市场情绪',price:'行情与技术'};
const dataSet=window.RESEARCH_DATA;
const qdates=['2025-09-30','2025-12-31','2026-03-31','2026-06-30','2026-09-30'];
const wgc='https://www.gold.org/sites/default/files/downloads/2026-11/Gold-Demand-Trends-Q3-2026.pdf';
const cboe='https://www.cboe.com/tradable_products/vix/vix_historical_data/';
function indicator(name,unit,rows,source,url,note){return {name,unit,rows,source,url,note}}
const fundamentalSeries={
 btc:[indicator('已发行比特币','万 BTC',dataSet.supply,'Blockchain.com','https://www.blockchain.com/explorer/charts/total-bitcoins','观测链上累计发行量。采样日可能早于最近一个交易日。')],
 gold:[['央行净购金',[226.3,209.9,57.7,296.3,321.2]],['黄金 ETF 净需求',[225.7,175.7,62.4,-47.3,211.2]],['全球矿产金供应',[1040.7,999.8,907.7,951.3,1070.9]]].map(([n,v])=>indicator(n,'吨',qdates.map((d,i)=>[d,v[i]]),'世界黄金协会',wgc,'按自然季度统计。数据采用 2026 年第三季度报告的修订口径。')),
 ...Object.fromEntries(['csi','sp'].map(id=>[id,[indicator('指数市盈率','倍',dataSet[id+'pe'],'蛋卷基金','https://danjuanfunds.com/djapi/index_eva/pe_history/'+(id==='sp'?'SP500':'SH000300')+'?day=all','同一来源的历史估值观测。发布机构、估值方法和日期会影响与标的资料中读数的差异。')]]))
};
const industryChecks=new Map();
function externalMetric(key,name,unit,source,url,note){
 return {...indicator(name,unit,window.INDUSTRY[key].rows,source,url,note),key};
}
fundamentalSeries.btc.unshift(externalMetric('activity','链上日均交易笔数','万笔','Blockchain.com','https://www.blockchain.com/explorer/charts/n-transactions','取近 30 个完整 UTC 日的确认交易笔数均值，观察链上结算活动。交易笔数也受批量打包方式影响。'));
fundamentalSeries.gold.pop();
fundamentalSeries.gold.unshift(externalMetric('real','美国 10 年期实际利率','%','美国财政部','https://home.treasury.gov/resource-center/data-chart-center/interest-rates','实际利率衡量持有无息黄金的机会成本。结合央行购金与 ETF 需求，可区分利率环境和实物、投资需求的变化。'));
for(const id of ['sp','csi']){
 const symbol=id==='sp'?'SP500':'SH000300',base='https://danjuanfunds.com/djapi/index_eva/';
 fundamentalSeries[id]=[
  externalMetric(id+'pe','指数市盈率','倍','蛋卷基金',base+'pe_history/'+symbol+'?day=all','衡量为指数成份企业每单位盈利支付的价格。结合自身历史位置和净资产收益率阅读，盈利下滑也会推高市盈率。'),
  externalMetric(id+'roe','净资产收益率','%','蛋卷基金',base+'roe_history/'+symbol+'?day=all','观察指数成份企业运用股东资本创造利润的能力。与估值一起看，可以区分盈利改善和估值扩张。')
 ];
}
async function checkIndustry(id){
 if(location.protocol==='file:')return;
 for(const metric of fundamentalSeries[id]){
  if(!metric.key||Date.now()-(industryChecks.get(metric.key)||0)<3600000)continue;
  industryChecks.set(metric.key,Date.now());
  fetch('/api/industry/'+metric.key,{cache:'no-store'}).then(async r=>{
   if(!r.ok)throw Error();
   const d=await r.json();
   if(d.key!==metric.key||!d.rows?.length||d.rows.at(-1)[0]<metric.rows.at(-1)[0])throw Error();
   metric.rows=d.rows;metric.feed=d.stale?'上次数据':'来源已核对';
  }).catch(()=>{metric.feed='接口暂不可用 · 已保存快照';industryChecks.set(metric.key,Date.now()-3540000)}).finally(()=>{
   if(study.id===id&&!$('#research-view').hidden){renderObservations(id);if(study.tab==='fund'&&!study.brush)renderPlot()}
  });
 }
}
const sentimentSeries={
 btc:indicator('恐惧与贪婪指数','/ 100',dataSet.fng,'Alternative.me','https://alternative.me/crypto/fear-and-greed-index/','分数越低表示市场越恐惧，越高表示越贪婪。'),
 sp:indicator('VIX 波动率指数','点',dataSet.vix,'Cboe',cboe,'标普 500 期权隐含的未来约 30 天波动预期。'),
 gold:indicator('GVZ 黄金波动率','点',dataSet.gvz,'Cboe',cboe,'反映 GLD 黄金 ETF 期权的波动预期，可作为黄金风险情绪的参考。'),
 csi:indicator('300ETF 期权波动率','点',dataSet.qvix,'期权论坛 · QVIX','https://1.optbbs.com/s/vix.shtml','反映沪深 300 ETF 期权的波动预期。')
};
const plotColors={price:'#178b81',ma20:'#bb8936',ma60:'#9777ab',up:'#218a77',down:'#bc6061',momentum:'#588cb4'};
function btns(entries,chosen,attr){return entries.map(([v,n])=>'<button '+attr+'="'+v+'" aria-pressed="'+(chosen===v)+'" class="'+(chosen===v?'on':'')+'">'+n+'</button>').join('')}
function linkTo(s){return '<a target="_blank" rel="noopener" href="'+s.url+'">'+s.source+' ↗</a>'}
function pretty(n){if(!Number.isFinite(n))return '—';return Math.abs(n)>=1e8?fmt(n/1e8)+'亿':Math.abs(n)>=1e4?fmt(n/1e4)+'万':fmt(n)}
const quoteCache={};
function quoteData(id){
 if(quoteCache[id])return quoteCache[id];
 const daily=DailyFeed.get(id).rows,rows=id==='btc'?BtcFeed.bars(daily):MarketFeed.bars(id,daily);let gain=0,loss=0,fast=rows[0][1],slow=fast,dea=0;
 return quoteCache[id]=rows.map(([d,c,o,h,l,v,btcVolume],i)=>{
  const diff=i?c-rows[i-1][1]:0;
  if(i<=14){gain+=Math.max(diff,0)/14;loss+=Math.max(-diff,0)/14}
  else{gain=(gain*13+Math.max(diff,0))/14;loss=(loss*13+Math.max(-diff,0))/14}
  fast+=2/13*(c-fast);slow+=2/27*(c-slow);const dif=fast-slow;dea+=(dif-dea)/5;
  const ma=days=>i+1<days?null:rows.slice(i-days+1,i+1).reduce((s,r)=>s+r[1],0)/days;
  return {d,c,o,h,l,v,btcVolume,ma20:ma(20),ma60:ma(60),rsi:i<14?null:loss===0?(gain===0?50:100):100-100/(1+gain/loss),dif,dea,hist:2*(dif-dea)};
 });
}
const cutoff=(last,range)=>{
 const t=new Date(last+'T00:00:00Z');const months={'1M':1,'3M':3,'6M':6,'1Y':12,'3Y':36}[range];if(!months)return '';
 const day=t.getUTCDate();t.setUTCDate(1);t.setUTCMonth(t.getUTCMonth()-months);
 const end=new Date(t);end.setUTCMonth(end.getUTCMonth()+1,0);t.setUTCDate(Math.min(day,end.getUTCDate()));return t.toISOString().slice(0,10)
};
function lastObserved(rows,date,day){
 let low=0,high=rows.length;
 while(low<high){const mid=(low+high)>>1;if(day(rows[mid])<=date)low=mid+1;else high=mid}
 return low-1;
}
function renderInspector(date,active){
 const id=study.id,s=sentimentSeries[id],quotes=quoteData(id),q=quotes[lastObserved(quotes,date,r=>r.d)];
 const idx=lastObserved(s.rows,date,r=>r[0]),m=s.rows[idx],pulse=$('#pulse');
 const cache=id+':'+date+':'+active+':'+!!study.pin;
 if(pulse.dataset.observation===cache)return;
 pulse.dataset.observation=cache;
 const status=study.pin?'日期已固定':active?'跟随光标':study.end||study.window?'区间末值':'最近观测';
 let body='<p>该日期尚无情绪观测。</p>';
 if(m){
  const history=s.rows.slice(Math.max(0,lastObserved(s.rows,cutoff(m[0],'1Y'),r=>r[0])+1),idx+1);
  const rank=Math.round(100*history.filter(r=>r[1]<=m[1]).length/history.length);
  const level=id==='btc'?(m[1]<25?'极度恐惧':m[1]<45?'恐惧':m[1]<=55?'中性':m[1]<75?'贪婪':'极度贪婪'):(rank>=80?'波动预期偏高':rank<=20?'波动预期偏低':'波动预期居中');
  const recent=s.rows.slice(Math.max(0,idx-59),idx+1),values=recent.map(r=>r[1]),lo=Math.min(...values),hi=Math.max(...values);
  const coords=values.map((n,i)=>(i*240/Math.max(1,values.length-1)).toFixed(1)+','+(35-32*(n-lo)/(hi-lo||1)).toFixed(1));
  body='<div class="pulse-name">'+s.name+'</div><div class="pulse-value"><strong>'+fmt(m[1])+'</strong><small>'+s.unit+'</small><b>'+level+'</b></div><svg class="mood-trace" viewBox="0 0 240 40" preserveAspectRatio="none" role="img" aria-label="最近 '+recent.length+' 个情绪观测"><path d="M'+coords.join(' L')+' L240 40H0Z" fill="var(--tint)"/><polyline points="'+coords.join(' ')+'" fill="none" stroke="var(--teal)" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg><div class="mood-stats"><span>观测日 <b>'+m[0]+'</b></span><span>近一年分位 <b>'+rank+'%</b></span></div>';
 }
 pulse.innerHTML='<div class="study-heading"><h3>市场情绪</h3><span class="sync-status">'+status+'</span></div>'+body+'<p>'+s.note+'</p><div class="side-link">'+linkTo(s)+'<button data-jump="mood">情绪走势 →</button></div>';
 $('#asset-fact').innerHTML='<span>'+assets[id].fact+'</span><strong>'+assets[id].value+'</strong>';
 const week=q?quotes.filter(r=>r.d<=q.d&&r.d>=cutoff(q.d,'1Y')):[];
 const low=Math.min(...week.map(r=>r.l)),high=Math.max(...week.map(r=>r.h));
 const number=n=>Number.isFinite(n)?fmt(n):'—';
 $('#quick-facts').innerHTML='<div class="study-heading"><h3>行情读数</h3><time>'+(q?q.d:'暂无观测')+'</time></div>'+facts([['收盘价',number(q?.c)],['MA20 / MA60',number(q?.ma20)+' / '+number(q?.ma60)],['RSI（14）',number(q?.rsi)]])+(q?'<div class="year-range"><span>近一年价格区间</span><div class="gauge"><i style="left:'+Math.max(0,Math.min(100,(q.c-low)/(high-low||1)*100))+'%"></i></div><div class="gauge-label"><span>'+fmt(low)+'</span><span>'+fmt(high)+'</span></div></div>':'');
}
const assetGestures=createPlotGestures($('#asset-plot'),{blocked:()=>study.brush});
$('#plot-plus').onclick=()=>assetGestures.zoomBy(1/1.4);
$('#plot-minus').onclick=()=>assetGestures.zoomBy(1.4);
function setPlotView(view){
 assetGestures.update(view);
 $('#zoom-tools').hidden=!view.enabled;
 $('#plot-plus').disabled=view.end-view.start+1<=5;
 $('#plot-minus').disabled=view.end-view.start+1>=view.total;
 $('#plot-reset').disabled=!(study.window||study.end||study.pin||study.brush);
 $('#plot-reset').onclick=view.reset;
}
$('#feed-refresh').onclick=()=>{if(study.id==='btc')BtcFeed.refresh(true);else MarketFeed.refresh(true);DailyFeed.ensure(study.id,true)};
function updateQuoteHeader(){
 const {id}=study,a=assets[id],quotes=quoteData(id),q=quotes.at(-1),change=(q.c/quotes.at(-2).c-1)*100;
 document.querySelectorAll('.asset').forEach(el=>{const active=el.dataset.id===id;el.setAttribute('aria-pressed',active);el.classList.toggle('selected',active)});
 $('#active-mark').style.background=a.color;$('#active-mark').innerHTML=a.mark||icon(id);$('#active-name').textContent=a.name;$('#active-symbol').textContent=a.ticker;
 const spot=id==='btc'?BtcFeed.summary(DailyFeed.get(id).rows):MarketFeed.summary(id,DailyFeed.get(id).rows);
 const displayChange=spot?spot.change:change;
 $('#quote-headline').innerHTML='<strong>'+fmt(spot?spot.price:q.c)+'</strong><small>'+a.unit+'</small>'+(displayChange===null?'':'<span class="'+sign(displayChange)+'">'+pct(displayChange)+' <em>'+(spot?spot.label:'较前收')+'</em></span>');
 $('#spot-time').hidden=!spot;
 $('#spot-time').textContent=spot?.status||'';
 renderPriceBands(id,spot);
}
function metricCard(metric,title,color,asOf){
 const idx=asOf?lastObserved(metric.rows,asOf,r=>r[0]):metric.rows.length-1;
 if(idx<0)return '<article class="csi-metric"><h3>'+title+'</h3><p>此日期前暂无观测</p></article>';
 const [date,value]=metric.rows[idx];
 const firstDay=cutoff(date,'1Y'), rows=metric.rows.slice(0,idx+1).filter(r=>r[0]>=firstDay);
 const values=rows.map(r=>r[1]),low=Math.min(...values),high=Math.max(...values);
 const rank=Math.round(values.filter(x=>x<=value).length/values.length*100);
 const start=Date.parse(firstDay),span=Date.parse(date)-start;
 const xy=rows.map(([d,v])=>[3+214*(Date.parse(d)-start)/(span||1),high===low?23:43-38*(v-low)/(high-low)]);
 const path=xy.map(([x,y],i)=>(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1)).join(' ');
 const last=xy.at(-1);
 const quarterly=metric.source==='世界黄金协会';
 const floor=Math.min(0,...values),ceil=Math.max(0,...values),y=v=>43-38*(v-floor)/(ceil-floor||1);
 const chart=quarterly?rows.map((r,i)=>`<rect x="${8+200*i/Math.max(1,rows.length-1)}" y="${Math.min(y(0),y(r[1]))}" width="8" height="${Math.max(1,Math.abs(y(r[1])-y(0)))}" fill="currentColor"><title>${r[0]} · ${fmt(r[1])} ${metric.unit}</title></rect>`).join(''):
 `<path d="${path}" stroke="currentColor" stroke-width="1.8" vector-effect="non-scaling-stroke" fill="none"/><circle cx="${last[0]}" cy="${last[1]}" r="2.5" fill="currentColor"/>`;
 return `<article class="csi-metric" style="--series:${color}"><header><h3>${title}</h3><small>${date}</small></header>
 <div class="obs-reading"><div class="csi-value"><b>${fmt(value)}</b> ${metric.unit}</div><svg viewBox="0 0 220 48" preserveAspectRatio="none" role="img" aria-label="${title}近一年观测">${chart}</svg></div>
 <div class="obs-position"><span>近一年分位</span><meter min="0" max="100" value="${rank}" aria-label="近一年分位"></meter><strong>${rank}%</strong></div>
 <small>${quarterly?'季度':'历史'}观测 · ${values.length} 个样本 · ${linkTo(metric)}</small><small class="obs-source">${quarterly?'季度末为统计期，采用报告修订值':metric.feed||'已保存观测'}</small></article>`;

}
function priceBand(title, price, thresholds, names, labels, zone, marker='报价'){
 const points=[price,...thresholds],low=Math.min(...points),high=Math.max(...points);
 const pad=Math.max((high-low)*.18,high*.012);
 const btc=study.id==='btc';
 const ceiling=Math.max(thresholds.at(-1)*1.25,price*1.05);
 const position=value=>btc?100*value/ceiling:(value-low+pad)/(high-low+2*pad)*100;
 const ticks=thresholds.map(position);
 const colors=btc?['#bad6eb','#7096d1','#334eac']:['#9dbfea','#77bca8','#e2b06b'];
 const edges=[0,...ticks,100];
 const segments=labels.map((label,i)=>`<span style="width:${edges[i+1]-edges[i]}%;background:${colors[i]}" title="${label}"></span>`).join('');
 const rules=thresholds.map((v,i)=>`<tr><th scope="row">${names[i]}</th><td>${fmt(v)}</td><td>${pct(100*(price/v-1))}</td></tr>`).join('');
 const key=labels.map((label,i)=>`<span><i style="background:${colors[i]}"></i>${label}</span>`).join('');
 const titleText=names.map((name,i)=>name+' '+fmt(thresholds[i])).join('，');
 return `<section class="threshold-plot"><header><h3>${title}</h3><b>${zone}</b></header>
 <div class="threshold-axis" role="img" aria-label="${title}，${marker} ${fmt(price)}，${zone}，${titleText}" style="--pin:${position(price)}%">
 <div class="threshold-segments">${segments}</div>
 ${ticks.map(x=>'<i class="threshold-notch" style="left:'+x+'%"></i>').join('')}
 <i class="threshold-pin"></i><span class="threshold-value">${btc?marker+' ':''}${fmt(price)}</span></div>
 ${btc?'<div class="btc-axis-labels"><span>0 USD</span><span>'+fmt(ceiling)+' USD</span></div>':''}
 <div class="threshold-key">${key}</div>
 <table><caption>门槛对照</caption><thead><tr><th scope="col">门槛</th><th scope="col">点位 / 价格</th><th scope="col">${marker}偏离</th></tr></thead><tbody>${rules}</tbody></table></section>`;
}
let btcBandPeriod='quote';
function renderPriceBands(id,quote){
 const panel=$('#rule-comparison');
 let price=quote.price,status=quote.status,title=assets[id].name+'价格区间',unit=assets[id].unit;
 let bands='',method='',signal='',signalTitle='月末策略信号';
 if(id==='csi'){
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date());
  const completed=quoteData(id).filter(r=>r.d<today);
  const end=completed.at(-1)?.d;
  if(!end){panel.hidden=true;return}
  const rows=completed.filter(r=>r.d>=cutoff(end,'1Y'));
  const values=rows.map(r=>r.c).sort((a,b)=>a-b);
  const percentile=q=>{const i=(values.length-1)*q;return values[Math.floor(i)]+(values[Math.ceil(i)]-values[Math.floor(i)])*(i%1)};
  const lo=percentile(.25),hi=percentile(.75);
  const zones=['历史低位','中间区间','历史高位'];
  bands=priceBand('近一年收盘价分布',price,[lo,hi],['25% 分位','75% 分位'],zones,zones[price<lo?0:price>hi?2:1]);
  method='取 '+rows[0].d+' 至 '+end+' 的 '+values.length+' 个收盘点位，按四分位数划分区间。';
  signal='PDF 的中国指数规则适用于上证 50 和中证 500，沪深 300 仅展示历史价格位置。';
 }else{
  const history=Object.entries(window.REPORT_PRICES[id]).sort(([a],[b])=>a.localeCompare(b));
  const [month,close]=history.at(-1);
  const mean=n=>history.slice(-n).reduce((sum,row)=>sum+row[1],0)/n;
  signalTitle+=' · '+month;
  if(id==='sp'){
   title='标普 500 全收益指数区间';unit='全收益指数点';
   if(MarketFeed.hasQuote('sptr')){
    const tr=MarketFeed.summary('sptr',[]);price=tr.price;status=tr.status;
   }else{price=close;status='月末收盘 · '+month+' · 暂无更新的全收益指数报价'}
   const avg=mean(48),lo=1.15*avg,hi=1.25*avg;
   const zones=['低于示例档','报告示例档','高于示例档'];
   bands=priceBand('48 个月均价参照',price,[lo,hi],['1.15 倍','1.25 倍'],zones,zones[price<lo?0:price>hi?2:1]);
   method='主图展示价格指数。本栏的报价和均价均采用含分红再投资的全收益指数（^SP500TR）。PDF 用 1.15 至 1.25 倍作为历史分档示例。';
   signal='全收益指数收于 '+fmt(close)+' 点。报告按目标比例定投，示例档位没有买卖触发条件。';
  }else if(id==='btc'){
   title='策略价格区间';
   const marker=btcBandPeriod==='close'?'月末收盘':'报价';
   if(btcBandPeriod==='close'){price=close;status='月末收盘 · '+month}
   const trend=mean(10),cycle=mean(48);
   const trendZone=p=>p<trend?'低于趋势线':p>trend?'高于趋势线':'位于趋势线';
   const cycleZones=['低于周期均价','常规区间','止盈区'];
   bands=priceBand('趋势 · 10 个月均价',price,[trend],['趋势门槛'],['低于均线','高于均线'],trendZone(price),marker)+
    priceBand('周期 · 48 个月均价',price,[cycle,3*cycle],['周期均价','3 倍止盈门槛'],cycleZones,cycleZones[price<cycle?0:price>3*cycle?2:1],marker);
   method='趋势门槛决定 BTC 配额是否转入现金。周期均价用于识别价格位置，超过其 3 倍时按报告调回目标比例。';
   signal='收盘 '+fmt(close)+' 美元，'+trendZone(close)+'。'+(close<trend?'BTC 配额转入现金。':close>trend?'按目标配置持有 BTC。':'处于门槛边界。')+(close>3*cycle?'已触发周期止盈。':'未触发周期止盈。');
  }else{
   const avg=mean(12),lo=.95*avg,hi=1.30*avg,zones=['弱势区','常规配置区','止盈区'];
   const zone=p=>zones[p<lo?0:p>hi?2:1];
   bands=priceBand('12 个月均价参照',price,[lo,hi],['0.95 倍弱势边界','1.30 倍止盈门槛'],zones,zone(price));
   method='弱势边界为 12 个月均价的 0.95 倍。月末超过 1.30 倍时，将超出目标比例的黄金仓位调回。';
   signal='收盘 '+fmt(close)+' 美元/盎司，处于'+zone(close)+'。'+(close>hi?'触发止盈，调回目标比例。':'按目标配比投入。');
  }
  method+=' 均价截至 '+month+'，使用已记录的月末收盘值。';
 }
 panel.hidden=false;
 if(panel.dataset.asset!==id){
  panel.dataset.asset=id;
  panel.innerHTML='<header><h2></h2><small></small></header><p class="range-price"></p><section class="range-stack"></section><p class="gold-confirmed"></p><details><summary>查看计算口径与报价时间</summary><p></p></details>';
 }
 if(id==='btc'&&!panel.querySelector('.band-period')){
  const label=document.createElement('label');
  label.className='band-period';
  label.innerHTML='区间标记<select aria-label="区间标记"><option value="quote">最近报价</option><option value="close">策略月末收盘</option></select>';
  const select=label.querySelector('select');select.value=btcBandPeriod;
  select.onchange=()=>{btcBandPeriod=select.value;updateQuoteHeader()};
  panel.querySelector('header').after(label);
 }
 panel.querySelector('h2').textContent=title;
 panel.querySelector('header small').textContent=unit;
 panel.querySelector('.range-price').textContent=status.split(' · ')[0]+'　'+fmt(price);
 if(panel._bands!==bands||!panel.querySelector('.threshold-plot')){panel.querySelector('.range-stack').innerHTML=bands;panel._bands=bands}
 panel.querySelector('.gold-confirmed').innerHTML='<strong>'+signalTitle+'</strong>　'+signal;
 panel.querySelector('details p').textContent=method+'　'+status;
}
let followObservation=true, observationDate=null;
function renderObservations(id){
 const research=$('#research-view'),panel=$('#fund-observations');
 research.classList.add('csi-layout');research.dataset.reading='false';
 $('#metric-brief').hidden=true;
 const titles={btc:'网络活动与供给',gold:'实际利率与黄金需求',sp:'估值与盈利',csi:'估值与盈利'};
 if(panel.dataset.asset!==id){
  panel.dataset.asset=id;observationDate=null;
  panel.innerHTML='<section class="obs-head"><h2>'+ (id==='btc'?'核心指标':'指标观察窗') +'</h2><label><input type="checkbox">跟随行情日期</label><time></time></section><section class="obs-body"></section>';
  const input=panel.querySelector('input');input.checked=followObservation;
  input.onchange=()=>{followObservation=input.checked;renderObservations(study.id)};
 }
 const asOf=followObservation?observationDate:null;
 panel.querySelector('time').textContent=asOf?'截至观测日 '+asOf:'各指标最近观测';
 const card=(m,t,c)=>metricCard(m,t,c,asOf);
 panel.querySelector('.obs-body').innerHTML='<h2>'+titles[id]+'</h2>'+fundamentalSeries[id].map(m=>card(m,m.name,'#43849a')).join('')+'<h2>市场风险</h2>'+card(sentimentSeries[id],sentimentSeries[id].name,'#ae8050');
}
function renderStudy(){
 $('#research-view').dataset.asset=study.id;
 study.tab='price';
 $('#date-form').hidden=true;
 const {id,tab}=study,s=sentimentSeries[id],f=fundamentalSeries[id][study.fundIndex];
 renderObservations(id);checkIndustry(id);
 updateQuoteHeader();
 $('#daily-feed').hidden=tab!=='price';
 if(tab==='price')DailyFeed.ensure(id);else DailyFeed.paint(id);
 $('#detail-tabs').innerHTML='<h2>行情与技术</h2>';
 const isPrice=tab==='price',isGoldFund=id==='gold'&&tab==='fund'&&!fundamentalSeries.gold[study.fundIndex].key;
 $('#chart-options').innerHTML=isPrice?'<div class="periods">'+btns([['candle','日 K'],['line','收盘线']],study.style,'data-style')+'</div><div class="ma-options">'+[20,60].map(n=>'<button aria-pressed="'+study['ma'+n]+'" data-ma="'+n+'" class="'+(study['ma'+n]?'on':'')+'"><i style="background:'+plotColors['ma'+n]+'"></i> MA'+n+'</button>').join('')+'</div>':tab==='fund'&&fundamentalSeries[id].length>1?'<label>指标 <select id="fund-select">'+fundamentalSeries[id].map((entry,i)=>'<option value="'+i+'" '+(i===study.fundIndex?'selected':'')+'>'+entry.name+'</option>').join('')+'</select></label>':'';
 $('#sub-label').hidden=!isPrice;$('#subindicator').value=study.sub;
 const ranges=isGoldFund?[['all','全部季度']]:[['1M','1月'],['3M','3月'],['6M','6月'],['1Y','1年'],['3Y','3年'],['all','全部']];
 $('#asset-ranges').innerHTML=btns(ranges,isGoldFund?'all':study.range,'data-range');
 const indicatorInfo=tab==='mood'?s:f;
 $('#plot-foot').innerHTML=isPrice?'日线 · 滚轮或双指缩放，拖动平移，双击复位。':linkTo(indicatorInfo)+'　'+indicatorInfo.note+(tab==='mood'&&id!=='btc'?'　较高读数表示预期波动较大，方向需结合价格判断。':'');
 renderPlot();
}
function renderPlot(){
 const el=$('#asset-plot');if(!el.clientWidth)return;
 const {id,tab,range,style,sub}=study,price=tab==='price',a=assets[id],s=tab==='mood'?sentimentSeries[id]:fundamentalSeries[id][study.fundIndex];
 const all=price?quoteData(id):s.rows.map(([d,c])=>({d,c}));const bars=!price&&id==='gold'&&tab==='fund'&&!fundamentalSeries.gold[study.fundIndex].key;
 const latestDay=all.at(-1).d,end=study.end&&study.end<latestDay?study.end:latestDay;
 let finish=bars?all.length-1:Math.max(0,lastObserved(all,end,r=>r.d));
 const from=bars?'':cutoff(all[finish].d,range);
  let start=from?all.findIndex(r=>r.d>=from):0;
 if(study.window&&!bars){
  start=Math.max(0,all.findIndex(r=>r.d>=study.window[0]));
  finish=Math.max(start,lastObserved(all,study.window[1],r=>r.d));
 }
 const rows=all.slice(start,finish+1),last=rows.at(-1);
 if(price&&id==='btc'&&rows.some(r=>Number.isFinite(r.btcVolume))){
  $('#plot-foot').textContent='Coinbase 日 K 按 UTC 划日，成交量单位为 BTC。'+(rows.some(r=>!Number.isFinite(r.btcVolume))?'更早的日线来自 Yahoo；跨来源时成交量副图仅绘制 Yahoo 数据，Coinbase 成交量见逐日读数。':'');
 }
 const zoom=$('#brush-zoom');zoom.hidden=bars||rows.length<3;zoom.setAttribute('aria-pressed',study.brush);el.classList.toggle('brushing',study.brush);
 zoom.textContent=study.brush?'拖选区间 · 取消':'框选放大';
 $('#asset-ranges').querySelectorAll('button').forEach(b=>{const selected=!study.window&&(bars?b.dataset.range==='all':b.dataset.range===range);b.classList.toggle('on',selected);b.setAttribute('aria-pressed',selected)});
 const applyWindow=(a,b)=>{study.window=[all[a].d,all[b].d];study.pin=null;study.brush=false;study.end=null;$('#date-form').hidden=true;renderPlot()};
 zoom.onclick=()=>{study.brush=!study.brush;renderPlot()};
 $('#window-label').onclick=()=>{
  const form=$('#date-form');form.hidden=!form.hidden;if(form.hidden)return;
  for(const field of [$('#date-start'),$('#date-end')]){field.min=all[0].d;field.max=latestDay}
  $('#date-start').value=rows[0].d;$('#date-end').value=last.d;$('#date-error').textContent='';$('#date-start').focus()
 };
 $('#cancel-dates').onclick=()=>{$('#date-form').hidden=true;$('#window-label').focus()};
 $('#date-form').onsubmit=e=>{
  e.preventDefault();const a=$('#date-start').value,b=$('#date-end').value;
  const first=all.findIndex(r=>r.d>=a),end=lastObserved(all,b,r=>r.d);
  if(a>b||end-first<1||first<0){$('#date-error').textContent='区间内需要至少两个观测日。';return}
  applyWindow(first,end);$('#window-label').focus()
 };
 const tools=$('.history-tools');tools.hidden=bars;
 $('#window-label').textContent=rows[0].d+' — '+last.d;
 $('#prev-window').disabled=start===0;$('#next-window').disabled=finish===all.length-1;$('#recent-window').hidden=!study.window&&finish===all.length-1;$('#recent-window').textContent=study.window?'重置区间':'回到最近';
 function setEnd(i){study.window=null;study.brush=false;study.end=i>=all.length-1?null:all[Math.max(0,i)].d;study.pin=null;renderPlot()}
 $('#prev-window').onclick=()=>{if(study.window){const left=Math.max(0,start-rows.length);applyWindow(left,left+rows.length-1)}else setEnd(Math.max(start-1,0))};
 $('#next-window').onclick=()=>{const end=Math.min(all.length-1,finish+rows.length);if(study.window)applyWindow(end-rows.length+1,end);else setEnd(end)};
 $('#recent-window').onclick=()=>setEnd(all.length-1);
 const w=el.clientWidth,h=el.clientHeight,left=w<460?42:57,right=w-10,top=12,bottom=price?h-90:h-24;
 setPlotView({key:id+'/'+tab,enabled:!bars&&all.length>=5,start,end:finish,total:all.length,left,right,apply:applyWindow,reset:()=>{
  study.window=null;study.end=null;study.pin=null;study.brush=false;renderPlot();
 }});
 const sz=(right-left)/Math.max(1,rows.length),x=i=>left+sz*(i+.5);
 const candles=price&&style==='candle';
 const vals=rows.flatMap(r=>[r.c,...(candles?[r.h,r.l]:[]),...(price&&study.ma20?[r.ma20]:[]),...(price&&study.ma60?[r.ma60]:[])]).filter(Number.isFinite);
 let min=Math.min(...vals),max=Math.max(...vals);
 if(bars){min=Math.min(0,min);max=Math.max(0,max)}
 const pad=(max-min)*.07||1;min-=pad;max+=pad;
 const y=n=>bottom-(n-min)/(max-min)*(bottom-top);
 const ln=(x1,y1,x2,y2,cls='gridline')=>'<line class="'+cls+'" x1="'+x1+'" x2="'+x2+'" y1="'+y1+'" y2="'+y2+'"/>';
 const txt=(x,y,t,anchor='end')=>'<text class="axis" text-anchor="'+anchor+'" x="'+x+'" y="'+y+'">'+t+'</text>';
 function line(key,yFn,color){
  let d='',started=false;rows.forEach((p,i)=>{if(!Number.isFinite(p[key])){started=false;return}d+=(started?'L':'M')+x(i).toFixed(2)+','+yFn(p[key]).toFixed(2);started=true});
  return '<path data-line="'+key+'" d="'+d+'" stroke="'+color+'" fill="none" stroke-width="1.65" stroke-linejoin="round"/>';
 }
 const axis=n=>Number(n.toFixed(max-min<1?3:Math.abs(n)>=1000?0:2)).toLocaleString('en-US',{maximumFractionDigits:3});
 let svg='';
 for(let i=0;i<5;i++){const v=min+(max-min)*i/4;svg+=ln(left,y(v),right,y(v))+txt(left-5,y(v)+3,axis(v))}
 if(candles){
  rows.forEach((r,i)=>{
   if(![r.o,r.h,r.l,r.c].every(Number.isFinite))return;
   const color=r.c>=r.o?plotColors.up:plotColors.down,bw=Math.max(.55,sz*.65);
   svg+='<path data-candle="" stroke="'+color+'" d="M'+x(i)+' '+y(r.h)+'V'+y(r.l)+'"/><rect fill="'+color+'" x="'+(x(i)-bw/2)+'" y="'+Math.min(y(r.o),y(r.c))+'" width="'+bw+'" height="'+Math.max(1,Math.abs(y(r.o)-y(r.c)))+'"/>';
  });
 }else if(bars){
  rows.forEach((r,i)=>{svg+='<rect x="'+(x(i)-sz*.24)+'" width="'+(sz*.48)+'" y="'+Math.min(y(0),y(r.c))+'" height="'+Math.max(.8,Math.abs(y(r.c)-y(0)))+'" fill="'+(r.c>=0?plotColors.price:plotColors.down)+'"/>'});
 }else svg+=line('c',y,plotColors.price);
 if(price){
  if(study.ma20)svg+=line('ma20',y,plotColors.ma20);if(study.ma60)svg+=line('ma60',y,plotColors.ma60);
  const sTop=bottom+19,sEnd=h-22;
  svg+=ln(left,sTop-6,right,sTop-6);
  if(sub==='rsi'){const ry=v=>sEnd-v/100*(sEnd-sTop);[30,70].forEach(v=>svg+=ln(left,ry(v),right,ry(v))+txt(left-5,ry(v)+3,v));svg+=line('rsi',ry,plotColors.momentum)}
  else if(sub==='macd'){
   const bound=Math.max(1,...rows.flatMap(r=>[Math.abs(r.dif),Math.abs(r.dea),Math.abs(r.hist)])),my=n=>(sTop+sEnd)/2-n/bound*(sEnd-sTop)/2;
   svg+=ln(left,my(0),right,my(0))+txt(left-5,my(0)+3,0);
   rows.forEach((r,i)=>svg+='<rect x="'+(x(i)-sz*.3)+'" y="'+Math.min(my(0),my(r.hist))+'" width="'+Math.max(.5,sz*.6)+'" height="'+Math.max(.5,Math.abs(my(r.hist)-my(0)))+'" fill="'+(r.hist>=0?plotColors.up:plotColors.down)+'" opacity=".55"/>');
   svg+=line('dif',my,plotColors.ma20)+line('dea',my,plotColors.ma60);
  }else{
   const singleVenue=rows.every(r=>Number.isFinite(r.btcVolume));
   const volume=r=>singleVenue?r.btcVolume:r.v;
   const vol=Math.max(1,...rows.map(r=>volume(r)||0));svg+=txt(left-4,sTop+7,pretty(vol))+txt(left-4,sEnd,0);
   rows.forEach((r,i)=>{if(!Number.isFinite(volume(r)))return;const v=volume(r)/vol*(sEnd-sTop);svg+='<rect x="'+(x(i)-sz*.33)+'" y="'+(sEnd-v)+'" width="'+Math.max(.45,sz*.66)+'" height="'+v+'" fill="'+(r.c>=r.o?plotColors.up:plotColors.down)+'" opacity=".55"/>'});
  }
 }
 const ticks=Math.min(rows.length,w<430?3:5);for(let i=0;i<ticks;i++){const j=ticks===1?0:Math.round(i*(rows.length-1)/(ticks-1));svg+=txt(x(j),h-3,rows[j].d.slice(rows[0].d.slice(0,4)===last.d.slice(0,4)&&!bars?5:0,bars?7:10),i===0?'start':i===ticks-1?'end':'middle')}
 el.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" aria-hidden="true">'+svg+'<rect id="brush-band" fill="var(--teal)" opacity=".16" width="0" y="0" height="'+(h-20)+'"/><g id="study-cross"></g></svg>';
 const move=(last.c/rows[0].c-1)*100;
 $('#plot-caption').innerHTML='<b>'+(price?'区间涨跌 '+pct(move):s.name+'　'+fmt(last.c)+' '+s.unit)+'</b><span>'+rows[0].d+' — '+last.d+'</span>';
 let index=rows.length-1,pinned=!!study.pin;
 function inspect(i,active){
  index=i;const r=rows[i],g=$('#study-cross');
  if(pinned)study.pin=r.d;renderInspector(r.d,active);
  const observation=active||study.window||study.end?r.d:null;
  if(observationDate!==observation){observationDate=observation;if(followObservation)renderObservations(id)}
  g.innerHTML=active?ln(x(i),top,x(i),h-22,'cross')+ln(left,y(r.c),right,y(r.c),'cross')+'<circle cx="'+x(i)+'" cy="'+y(r.c)+'" r="3.5" fill="'+plotColors.price+'"/>':'';
  const fields=price?[['开',r.o],['高',r.h],['低',r.l],[(Number.isFinite(r.btcVolume)&&r.d===new Date().toISOString().slice(0,10))?'现':'收',r.c],...(sub==='volume'?[['量',Number.isFinite(r.btcVolume)?pretty(r.btcVolume)+' BTC':pretty(r.v)]]:sub==='rsi'?[['RSI',r.rsi]]:[['DIF',r.dif],['DEA',r.dea]])]:[[s.name,fmt(r.c)+' '+s.unit]];
  $('#plot-readout').innerHTML='<b>'+r.d+(pinned?' · 已固定':'')+'</b>'+fields.map(([k,v])=>'<span>'+k+' <strong>'+(typeof v==='string'?v:Number.isFinite(v)?fmt(v):'—')+'</strong></span>').join('')+(pinned?'<button id="unpin-readout">解除固定</button>':'<small class="pin-hint">点击固定日期</small>');
 }
 const at=e=>Math.max(0,Math.min(rows.length-1,Math.floor((e.clientX-el.getBoundingClientRect().left-left)/sz)));
 let drag=null;
 el.onpointerdown=e=>{if(!study.brush||e.button!==0)return;drag=at(e);el.setPointerCapture(e.pointerId);e.preventDefault()};
 el.onpointermove=e=>{if(drag!==null){const a=x(drag),b=x(at(e));const band=$('#brush-band');band.setAttribute('x',Math.min(a,b));band.setAttribute('width',Math.abs(a-b))}else if(!pinned)inspect(at(e),true)};
 el.onpointerup=e=>{if(drag===null)return;const target=at(e),first=Math.min(drag,target),last=Math.max(drag,target);drag=null;if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);if(last>first){el.dataset.ignoreClick='1';applyWindow(start+first,start+last)}else $('#brush-band').setAttribute('width',0)};
 el.onpointercancel=()=>{drag=null;$('#brush-band').setAttribute('width',0)};el.onpointerleave=()=>{if(!pinned)inspect(rows.length-1,false)};
 el.onclick=e=>{if(el.dataset.ignoreClick){delete el.dataset.ignoreClick;return}if(study.brush)return;pinned=!pinned;study.pin=pinned?rows[at(e)].d:null;inspect(at(e),true)};
 el.onkeydown=e=>{if(['ArrowLeft','ArrowRight','Enter','Escape'].includes(e.key)){e.preventDefault();if(e.key==='Escape'){if(study.brush){study.brush=false;renderPlot();return}if(!pinned&&$('#chart-dialog').open){$('#chart-dialog').close();return}pinned=false;study.pin=null;inspect(rows.length-1,false)}else if(e.key==='Enter'){pinned=!pinned;study.pin=pinned?rows[index].d:null;inspect(index,true)}else inspect(Math.max(0,Math.min(rows.length-1,index+(e.key==='ArrowLeft'?-1:1))),true)}};
 if(pinned){const pos=rows.findIndex(r=>r.d===study.pin);if(pos>=0)index=pos;else{pinned=false;study.pin=null}}
 inspect(index,pinned)
}
$('#research-view').onclick=e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.hasAttribute('data-profile')){assetDialog(study.id);return}
 if(b.dataset.indicator!==undefined){study.fundIndex=Number(b.dataset.indicator);b.dataset.jump='fund'}
 if(b.dataset.id){location.hash='research/'+b.dataset.id;return}
 if(b.id==='unpin-readout'){study.pin=null;renderPlot();$('#asset-plot').focus();return}
 if(b.id==='focus-plot'){toggleChartFocus();return}
 if(b.id==='show-facts'){assetDialog(study.id);return}
 if(b.dataset.jump||b.dataset.tab){study.tab=b.dataset.jump||b.dataset.tab;study.pin=null;study.end=null;study.window=null;study.brush=false}
 else if(b.dataset.ma){const key='ma'+b.dataset.ma;study[key]=!study[key]}
 else if(b.dataset.style)study.style=b.dataset.style;
 else if(b.dataset.range){study.range=b.dataset.range;study.end=null;study.pin=null;study.window=null;study.brush=false}
 else return;
 const active=b.getAttributeNames().find(n=>['data-range','data-style','data-tab','data-ma'].includes(n));
 renderStudy();if(active)$('#research-view ['+active+'="'+b.getAttribute(active)+'"]').focus({preventScroll:true});
};
$('#chart-options').onchange=e=>{if(e.target.id==='fund-select'){study.fundIndex=Number(e.target.value);study.pin=null;study.window=null;renderStudy()}};
$('#subindicator').onchange=e=>{study.sub=e.target.value;renderPlot()};
new ResizeObserver(()=>{if(!$('#research-view').hidden)renderPlot()}).observe($('#asset-plot'));

function toggleChartFocus(){
 const shell=$('#chart-dialog'),panel=$('.quote-panel');
 if(shell.open){shell.close();return}
 shell.append(panel);shell.showModal();$('#focus-plot').innerHTML=icon('collapse');$('#focus-plot').setAttribute('aria-label','收起图表');$('#focus-plot').title='收起图表';$('#asset-plot').focus();renderPlot();
}
$('#chart-dialog').addEventListener('close',()=>{
 const panel=$('.quote-panel');$('.detail-grid').prepend(panel);
 $('#focus-plot').innerHTML=icon('expand');$('#focus-plot').setAttribute('aria-label','展开图表');$('#focus-plot').title='展开图表';$('#focus-plot').focus({preventScroll:true});renderPlot();
});
