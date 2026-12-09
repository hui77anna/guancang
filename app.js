'use strict';
const $ = selector => document.querySelector(selector);
const paths = {
 expand:'<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>',
 collapse:'<path d="M9 4v5H4m11-5v5h5M9 20v-5H4m11 5v-5h5"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 sliders:'<path d="M4 6h9m4 0h3M4 12h3m4 0h9M4 18h10m4 0h2"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
 trend:'<path d="M3 4v16h18M6 15l5-5 3 3 6-7m-5 0h5v5"/>',
 book:'<path d="M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2zM12 6v15"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
 moon:'<path d="M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15z"/>',panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',reset:'<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>',
 link:'<path d="m10 13 4-4m-6 5-2 2a3 3 0 0 0 4 4l4-4a3 3 0 0 0 0-4m2-2 2-2a3 3 0 0 0-4-4l-4 4a3 3 0 0 0 0 4"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
 unlock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',arrow:'<path d="M6 18 18 6M8 6h10v10"/>',
 gold:'<path fill="currentColor" stroke="none" d="M8 5h8l3 6H5zm-4 8h7l2 6H2zm9 0h7l3 6h-8z"/>',
 csi:'<path d="M3 19h18M5 16V9m5 7V4m5 12v-5m5 5V7" stroke-width="2.8"/>',
 sp:'<path d="m3 17 6-7 4 3 7-8m-6 0h6v6" stroke-width="2.6"/>'
};
function icon(name){return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>'}
document.querySelectorAll('[data-icon]').forEach(e=>e.outerHTML=icon(e.dataset.icon));

const assets = {
 btc:{name:'比特币',ticker:'BTC-USD',unit:'USD',color:'#e39048',mark:'₿',fact:'已发行量 · 12/03',value:'2,012.09 万 BTC',info:[['链上数据日期','2026-12-03 UTC'],['协议供应上限','2,100 万 BTC'],['发行机制','工作量证明挖矿'],['减半周期','每 210,000 个区块']],url:'https://bitcoin.org/en/halving',source:'Bitcoin.org'},
 gold:{name:'黄金',ticker:'GC=F',unit:'USD/oz',color:'#b39449',fact:'央行净购金 · 2025',value:'863.3 吨',info:[['合约市场','COMEX 黄金期货'],['合约单位','100 金衡盎司'],['价格序列','近月期货连续报价']],url:'https://www.gold.org/goldhub/research/gold-demand-trends/gold-demand-trends-full-year-2025/central-banks',source:'世界黄金协会'},
 csi:{name:'沪深 300',ticker:'CSI 300',unit:'点',color:'#5288b1',fact:'滚动市盈率 · 11/30',value:'13.37 倍',info:[['估值日期','2026-11-30'],['市净率','1.31 倍'],['股息率','2.61%'],['样本数量','300 只'],['市场覆盖','沪深 A 股'],['样本特征','规模大、流动性好'],['指数代码','000300']],url:'https://oss-ch.csindex.com.cn/static/html/csindex/public/uploads/indices/detail/files/zh_CN/000300factsheet.pdf',source:'中证指数'},
 sp:{name:'标普 500',ticker:'S&P 500',unit:'点',color:'#8d80ae',fact:'指数市盈率 · 12/02',value:'22.59 倍',info:[['估值日期','2026-12-02'],['预期市盈率（FY1）','19.29 倍'],['指数股息率','1.15%'],['覆盖企业','500 家美国大型企业'],['加权方法','自由流通市值加权'],['指数类型','美元价格指数']],url:'https://www.spglobal.com/spdji/en/indices/equity/sp-500/',source:'标普道琼斯指数'},
 sse:{name:'上证 50',ticker:'SSE 50',color:'#b86f68'},reference:{name:'参照组合',color:'#b37936'},strategy:{name:'当前组合',color:'#138477'}
};
const {ids}=Research;
const presets=[{name:'均衡',w:[25,25,25,25]},{name:'黄金偏重',w:[10,50,20,20]},{name:'权益偏重',w:[10,15,35,40]}];
const state={w:[25,25,25,25],locks:[false,false,false,false],period:'3',frequency:'month',mode:'annual',bench:['sp']};
const historyRows=Research.align(window.MARKETS);
const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=n=>(n>0?'+':'')+fmt(n)+'%';
const sign=n=>n<0?'negative':'positive';
const dated=s=>s.replaceAll('-','.');
const latest=historyRows.at(-1).date;
let result;
function showMarkets(){
 $('#asof').textContent='日线快照 · '+dated(latest);
 AtlasWorkbench.renderMarkets(ids.map(id=>{
  const a=assets[id],rows=DailyFeed.get(id).rows,spot=id==='btc'?BtcFeed.summary(rows):MarketFeed.summary(id,rows);
  const price=spot?spot.price:rows.at(-1)[1],move=spot?spot.change:(price/rows.at(-2)[1]-1)*100;
  return {id,name:a.name,ticker:a.ticker,color:a.color,quote:fmt(price),status:spot?.status||'日线收盘',change:move===null?'—':pct(move),up:move>=0,closes:rows.slice(-60).map(row=>row[1])};
 }));
}
function showDialog(title,body){$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=body;$('#dialog').showModal()}
function facts(pairs){return '<dl class="facts">'+pairs.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl>'}
function assetDialog(id){
 const a=assets[id],d=DailyFeed.get(id),rows=d.rows,end=rows.at(-1);
 const year=rows.filter(r=>Date.parse(end[0])-Date.parse(r[0])<=364*86400000).map(r=>r[1]);
 const quoteURL=d.source==='腾讯证券'?'https://gu.qq.com/sh'+d.symbol.split('.')[0]+'/zs':'https://finance.yahoo.com/quote/'+encodeURIComponent(d.symbol)+'/history/';
 const extraSources={btc:['Blockchain.com 链上数据','https://www.blockchain.com/explorer/charts/total-bitcoins'],sp:['State Street 指数估值','https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-sp-500-etf-trust-spy']};
 const extra=extraSources[id];
 const more=extra?'<a class="source" href="'+extra[1]+'" target="_blank" rel="noopener">'+extra[0]+' ↗</a>':id==='gold'?'<a class="source" href="https://www.cmegroup.com/markets/metals/precious/gold/specs.html" target="_blank" rel="noopener">CME 合约规格 ↗</a>':'';
 showDialog(a.name+' · 基本面',facts([[a.fact,a.value],...a.info,['最近收盘',fmt(end[1])+' '+a.unit],['近 52 周收盘区间',fmt(Math.min(...year))+' – '+fmt(Math.max(...year))],['行情日期',end[0]]])+'<p class="dialog-copy">卡片曲线展示最近 60 个有报价日的收盘走势。基本面指标按各自注明的日期统计。</p><a class="source" href="'+a.url+'" target="_blank" rel="noopener">'+a.source+' ↗</a>'+more+'<a class="source" href="'+quoteURL+'" target="_blank" rel="noopener">'+d.source+' 行情 ↗</a>');
}
function setupWeights(){
 $('#weights').innerHTML=ids.map((id,i)=>'<div class="weight" style="--asset:'+assets[id].color+'"><div class="weight-head"><label for="range-'+i+'"><i class="dot"></i>'+assets[id].name+'</label><div class="weight-actions"><button class="lock" data-i="'+i+'"></button><div class="number-box"><input type="number" min="0" max="100" step="1" id="num-'+i+'" aria-label="'+assets[id].name+'权重百分比">%</div></div></div><input id="range-'+i+'" type="range" min="0" max="100" step="1"></div>').join('');
 ids.forEach((id,i)=>{
  const change=val=>{if(!Number.isFinite(val))return syncWeights();state.w=Research.distribute(state.w,i,Math.round(Math.max(0,Math.min(100,val))),state.locks);syncWeights();recalculate()};
  $('#range-'+i).oninput=e=>change(e.target.valueAsNumber);
  $('#num-'+i).onchange=e=>change(e.target.valueAsNumber);
 });
 $('#presets').innerHTML=presets.map((p,i)=>'<button data-i="'+i+'">'+p.name+'</button>').join('');
}
function syncWeights(){
 let stop=0;const segments=[];
 ids.forEach((id,i)=>{
  const w=state.w[i],max=100-state.w.reduce((s,v,j)=>s+(state.locks[j]&&j!==i?v:0),0);
  const disabled=state.locks[i]||state.locks.filter((v,j)=>j!==i&&!v).length===0;
  for(const field of [$('#num-'+i),$('#range-'+i)]){field.max=max;field.value=w;field.disabled=disabled}
  $('#range-'+i).style.setProperty('--pct',(max?w/max*100:0)+'%');
  const lock=$('.lock[data-i="'+i+'"]');lock.innerHTML=icon(state.locks[i]?'lock':'unlock');lock.title=(state.locks[i]?'解锁':'锁定')+assets[id].name+'权重';lock.setAttribute('aria-label',lock.title);lock.setAttribute('aria-pressed',state.locks[i]);
  if(w){segments.push(assets[id].color+' '+stop+'% '+(stop+w-.5)+'%', 'var(--surface) '+(stop+w-.5)+'% '+(stop+w)+'%');stop+=w}
 });
 $('#donut').style.background='conic-gradient('+segments.join(',')+')';
 document.querySelectorAll('#presets button').forEach((b,i)=>{const on=presets[i].w.every((w,j)=>w===state.w[j]);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
}
let reference=null;
function recalculate(){
 result=Research.run(historyRows,state.w,state.frequency,state.period);
 if(reference){
  if(reference.period!==state.period){
   reference.test=Research.run(historyRows,reference.weights,reference.frequency,state.period);
   reference.period=state.period;
  }
  result.points.forEach((p,i)=>{
   const previous=reference.test.points[i];
   p.value.reference=previous.value.strategy;p.dd.reference=previous.dd.strategy;p.annual.reference=previous.annual.strategy;
  });
 }
 $('#metrics').innerHTML=[['累计收益','cumulative'],['年化收益','cagr'],['最大回撤','mdd']].map(([label,key])=>{
  const value=result[key],delta=reference?value-reference.test[key]:0;
  return '<div class="metric"><small>'+label+'</small><b class="'+sign(value)+'">'+pct(value)+'</b>'+(reference?'<span class="diff '+sign(delta)+'">较参照 '+(delta>0?'+':'')+delta.toFixed(2)+' 个百分点</span>':'')+'</div>';
 }).join('');
 $('#save-reference').textContent=reference?'更新参照':'固定当前配比为参照';
 $('#clear-reference').hidden=!reference;
 $('#reference-desc').textContent=reference?ids.map((id,i)=>assets[id].name+' '+reference.weights[i]+'%').join(' · ')+' / '+({month:'每月',quarter:'每季度',hold:'买入持有'}[reference.frequency]):'';
 if(typeof window.syncMobileResults==='function')window.syncMobileResults();
 $('#interval').textContent='回测区间　'+dated(result.points[0].date)+' — '+dated(result.points.at(-1).date)+'　·　'+$('#rebalance').selectedOptions[0].text+'　·　不含费用及汇率变动';
 redraw();
}
const series=()=>['strategy',...(reference?['reference']:[]),...state.bench];
$('#save-reference').onclick=()=>{reference={weights:[...state.w],frequency:state.frequency};recalculate()};
$('#clear-reference').onclick=()=>{reference=null;recalculate()};
const colors=id=>id==='strategy'?(document.documentElement.dataset.theme==='dark'?'#68ccb2':'#087f72'):assets[id].color;
const valueFor=(p,id,mode)=>mode==='cum'?(p.value[id]-1)*100:mode==='dd'?p.dd[id]:p.annual[id];
function redraw(){
 if (!$('#return-chart').clientWidth) return;
 $('#tooltip').hidden=true;
 $('#legend').innerHTML=series().map(id=>'<span><i class="swatch" style="border-color:'+colors(id)+';border-top-style:'+(id==='strategy'?'solid':'dashed')+'"></i>'+assets[id].name+'</span>').join('');
 drawChart($('#return-chart'),state.mode); drawChart($('#draw-chart'),'dd');
}
function drawChart(el,mode,points=result.points,keys=series(),group='#performance'){
 const w=el.clientWidth,h=el.clientHeight;
 const left=49,right=w-9,top=9,bottom=h-22;
 const values=keys.flatMap(id=>points.map(p=>valueFor(p,id,mode)).filter(Number.isFinite));
 const lo=Math.min(0,...values),hi=Math.max(0,...values);
 const rough=(hi-lo||1)/(mode==='dd'?2:4),power=10**Math.floor(Math.log10(rough));
 const unit=[1,2,2.5,5,10].find(x=>x*power>=rough)*power;
 const min=Math.floor(lo/unit)*unit,max=hi===lo?min+unit:Math.ceil(hi/unit)*unit;
 const start=Date.parse(points[0].date),duration=Date.parse(points.at(-1).date)-start;
 const x=i=>left+(right-left)*(Date.parse(points[i].date)-start)/duration;
 const y=v=>top+(max-v)/(max-min)*(bottom-top);
 let markup='';
 for(let v=min;v<=max+unit/10;v+=unit){
  const text=(Math.abs(v)>=1000?(v/1000).toFixed(1)+'k':Number(v.toFixed(2)))+'%';
  markup+='<line class="gridline" x1="'+left+'" x2="'+right+'" y1="'+y(v)+'" y2="'+y(v)+'"/><text class="axis" x="'+(left-7)+'" y="'+(y(v)+3)+'" text-anchor="end">'+text+'</text>';
 }
 const ticks=w<370?3:5;
 for(let t=0;t<ticks;t++){const i=Math.round(t*(points.length-1)/(ticks-1));markup+='<text class="axis" x="'+x(i)+'" y="'+(h-3)+'" text-anchor="'+(t===0?'start':t===ticks-1?'end':'middle')+'">'+points[i].date.slice(0,7).replace('-','.')+'</text>'}
 const gradient='fill-'+el.id;
 markup+='<defs><linearGradient id="'+gradient+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="'+colors('strategy')+'" stop-opacity="'+(mode==='dd'?'.04':'.17')+'"/><stop offset="1" stop-color="'+colors('strategy')+'" stop-opacity="'+(mode==='dd'?'.18':'.015')+'"/></linearGradient></defs>';
 for(const id of keys.toReversed()){
  let line='',first=-1,last=-1;
  points.forEach((p,i)=>{const v=valueFor(p,id,mode);if(!Number.isFinite(v))return;if(first<0) first=i;line+=(last<0?'M':'L')+x(i).toFixed(1)+','+y(v).toFixed(1);last=i});
  if(first<0)continue;
  if(id==='strategy')markup+='<path fill="url(#'+gradient+')" d="'+line+'L'+x(last)+','+y(0)+'H'+x(first)+'Z"/>';
  markup+='<path data-series="'+id+'" fill="none" stroke="'+colors(id)+'" stroke-width="'+(id==='strategy'?2:1.6)+'" '+(id==='strategy'?'':'stroke-dasharray="5 3"')+' stroke-linejoin="round" d="'+line+'"/>';
 }
 el.innerHTML='<svg aria-hidden="true" viewBox="0 0 '+w+' '+h+'">'+markup+'<g class="cursor"></g></svg>';
 let index=points.length-1;
 function inspect(i,clientY){
  index=i;for(const chart of document.querySelectorAll(group+' .chart'))chart.querySelector('.cursor').innerHTML='<line class="cross" x1="'+x(i)+'" x2="'+x(i)+'" y1="9" y2="'+(chart.clientHeight-22)+'"/>';
  const p=points[i],tip=$('#tooltip');tip.innerHTML='<strong>'+p.date+' · '+({cum:'累计收益',annual:'年化收益',dd:'回撤'}[mode])+'</strong>'+keys.map(id=>'<div><span>'+assets[id].name+'</span><b>'+(Number.isFinite(valueFor(p,id,mode))?pct(valueFor(p,id,mode)):'未满 30 天')+'</b></div>').join('');
  tip.hidden=false;tip.style.left=Math.max(4,Math.min(innerWidth-tip.offsetWidth-6,el.getBoundingClientRect().left+x(i)+12))+'px';tip.style.top=Math.max(4,Math.min(innerHeight-tip.offsetHeight-6,clientY+14))+'px';
 }
 function clear(){document.querySelectorAll('.cursor').forEach(g=>g.replaceChildren());$('#tooltip').hidden=true}
 el.onpointermove=e=>{
  const target=start+duration*(e.clientX-el.getBoundingClientRect().left-left)/(right-left);
  let l=0,r=points.length-1;while(l<r){const m=(l+r)>>1;if(Date.parse(points[m].date)<target)l=m+1;else r=m}
  if(l>0&&target-Date.parse(points[l-1].date)<Date.parse(points[l].date)-target)l--;inspect(l,e.clientY);
 };
 el.onpointerleave=clear;el.onblur=clear;el.onkeydown=e=>{if(e.key==='Escape')clear();if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();inspect(Math.max(0,Math.min(points.length-1,index+(e.key==='ArrowRight'?1:-1))),el.getBoundingClientRect().top+15)}};
}
function setPreset(i){state.w=[...presets[i].w];state.locks.fill(false);syncWeights();recalculate()}
$('#presets').onclick=e=>{const b=e.target.closest('button');if(b)setPreset(+b.dataset.i)};
$('#reset').onclick=()=>setPreset(0);
$('#weights').onclick=e=>{const b=e.target.closest('.lock');if(b){const i=+b.dataset.i;state.locks[i]=!state.locks[i];syncWeights()}};

$('#rebalance').onchange=e=>{state.frequency=e.target.value;recalculate()};
$('#return-mode').onchange=e=>{state.mode=e.target.value;redraw()};
$('#periods').innerHTML=[['1','1年'],['3','3年'],['5','5年'],['all','全部']].map(([val,label])=>'<button data-val="'+val+'" aria-pressed="'+(val===state.period)+'" class="'+(val===state.period?'on':'')+'">'+label+'</button>').join('');
$('#periods').onclick=e=>{const b=e.target.closest('button');if(!b)return;state.period=b.dataset.val;for(const btn of $('#periods').children){btn.classList.toggle('on',btn===b);btn.setAttribute('aria-pressed',btn===b)}recalculate()};
$('#compare').onclick=()=>{
 const options=['sp','sse','csi','gold','btc'];
 showDialog('选择对比标的','<p class="dialog-copy">选中的标的将同时叠加在收益图与回撤图上。</p>'+options.map(id=>'<label class="option"><span><i class="dot" style="--asset:'+assets[id].color+'"></i>　'+assets[id].name+'</span><input type="checkbox" value="'+id+'" '+(state.bench.includes(id)?'checked':'')+'></label>').join('')+'<button class="primary" id="apply">应用对比</button>');
 $('#apply').onclick=()=>{state.bench=[...document.querySelectorAll('.option input:checked')].map(c=>c.value);$('#dialog').close();redraw()};
};
$('#method').onclick=()=>showDialog('数据与回测方法',
 '<p class="dialog-copy"><b>我们的策略</b><br>报告表格采用 WUKONG LAB 公布的人民币定投 IRR。独立回放按报告标的、月末信号与外部入金重建，详细假设见回放图下方。以下再平衡与计价说明适用于自由配比回测。</p>'+
 '<p class="dialog-copy"><b>行情来源</b><br>BTC、COMEX 黄金期货和标普 500 取自 Yahoo Finance，A 股指数取自 '+MARKETS.csi.source+'。使用各市场已结束交易日的日线收盘价，剔除当日暂定报价。各资产的详情中可查来源与日期。</p>'+
 '<p class="dialog-copy"><b>资产与计价</b><br>中国股票以沪深 300 代表。组合混合各标的本币价格收益，不计汇率、分红、费用或税收。黄金采用连续期货报价，包含换月价差，未模拟保证金、合约展期交易及抵押品利息。</p>'+
 '<p class="dialog-copy"><b>估值与再平衡</b><br>从区间首个共同交易日收盘建仓。日历按各市场本地交易日期合并，休市沿用此前收盘价。月度或季度策略在新周期首个共同交易日收盘恢复目标权重，期间权重随价格漂移。</p>'+
 '<p class="dialog-copy"><b>收益与风险</b><br>累计收益为净值相对起点的涨跌。年化收益按实际持有天数复合折算，公式为 净值比 ^（365.2425 ÷ 天数）− 1。年化走势从持有满 30 天起绘制。回撤衡量净值较区间内历次高点的跌幅。绿色代表上涨，红色代表下跌。</p>');
$('#dialog').onclick=e=>{if(e.target===$('#dialog')){const box=e.target.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)e.target.close()}};
$('#close').onclick=()=>$('#dialog').close();
$('#export').onclick=()=>{
 const lines=[['回测配比',...ids.map((id,i)=>assets[id].name+' '+state.w[i]+'%')],['再平衡',$('#rebalance').selectedOptions[0].text],['计价','本币价格收益，不含分红、费用、税收及汇率变动'],['日期',...series().flatMap(id=>['净值','累计收益(%)','年化收益(%)','回撤(%)'].map(t=>assets[id].name+' '+t))]];
 if(reference)lines.splice(2,0,['参照组合',...ids.map((id,i)=>assets[id].name+' '+reference.weights[i]+'%'),({month:'每月',quarter:'每季度',hold:'买入持有'}[reference.frequency])]);
 for(const p of result.points)lines.push([p.date,...series().flatMap(id=>[p.value[id],valueFor(p,id,'cum'),p.annual[id],p.dd[id]].map(v=>Number.isFinite(v)?v.toFixed(6):''))]);
 const url=URL.createObjectURL(new Blob(['\uFEFF'+lines.map(row=>row.join(',')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));const a=document.createElement('a');a.href=url;a.download='衡策-组合回测-'+result.points[0].date+'_'+result.points.at(-1).date+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
};
function setTheme(theme){document.documentElement.dataset.theme=theme;$('#theme').innerHTML=icon(theme==='dark'?'moon':'sun')}
let initialTheme;try{initialTheme=localStorage.getItem('atlas-theme')}catch{}
setTheme(initialTheme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
$('#theme').onclick=()=>{const theme=document.documentElement.dataset.theme==='dark'?'light':'dark';setTheme(theme);try{localStorage.setItem('atlas-theme',theme)}catch{}redraw()};
showMarkets();setupWeights();syncWeights();recalculate();
let renderFrame;
new ResizeObserver(()=>{cancelAnimationFrame(renderFrame);renderFrame=requestAnimationFrame(redraw)}).observe($('#return-chart'));
