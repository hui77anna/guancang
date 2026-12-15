function mountPeerReport(root,D,bars,options={}){
const $=id=>root.getElementById(id),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cfg={psh:['阿卡曼 · PSH','#007b75','基金美元净值'],brk:['伯克希尔 · BRK.B','#325ea0','B 股复权市价'],ark:['木头姐 · ARKK','#b34540','ETF 复权市价'],spy:['标普基准 · SPY','#68716e','ETF 复权市价'],duq:['Duquesne · 前三模拟','#895896','13F 披露后模拟'],gc:['观仓推荐配比','#e8820c','按观仓规则回测（含买卖信号）']};
if(!D.series.gc)delete cfg.gc;
const firmNames={duq:'Duquesne',psh:'Pershing Square',brk:'伯克希尔',ark:'ARKK'},colors=['#007b75','#325ea0','#b34540','#895896','#976324'];
if(options.dark){
 const palette={psh:'#58cdb2',brk:'#86b4ff',ark:'#ff958c',spy:'#c1c7cd',duq:'#d8a1e9',gc:'#f0a04b'};
 for(const k of Object.keys(cfg))cfg[k][1]=palette[k];
 colors.splice(0,colors.length,palette.psh,palette.brk,palette.ark,palette.duq,'#e8ba80');
}
const pct=(x,d=1)=>x==null?'—':(100*x).toFixed(d).replace('-','−')+'%',wfmt=x=>x==null?'—':x.toFixed(2)+'%',diff=(x,n=2)=>x==null?'—':(x>0?'+':'')+x.toLocaleString('en-US',{maximumFractionDigits:n,minimumFractionDigits:n}).replace('-','−');
const stamp=d=>Date.parse(d+'T00:00:00Z'),short=d=>d.slice(0,7),date0=D.series.spy.pts[0][0],date1=D.series.spy.pts.at(-1)[0];
const link=(url,txt)=>'<a target="_blank" rel="noreferrer" href="'+esc(url)+'">'+esc(txt)+' ↗</a>';
function selection(id){
 if(id==='events')return D.events[selectedEvent][0];
 return [firm,D.reports[firm][snap].d,$('mode').value].join('/');
}
function changed(id){options.onChange?.(id,selection(id))}
function reveal(id){if(options.onNavigate)options.onNavigate(id,selection(id));else $(id).scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
const sw=k=>'<span class="sw '+(k==='duq'?'sim':'')+'" style="border-color:'+cfg[k][1]+'"></span>';
const active=new Set(Object.keys(cfg));let firm='duq',snap=0,selectedEvent=1,sec='',cursorIndex=null;
function opt(v,t){return '<option value="'+esc(v)+'">'+esc(t)+'</option>'}
function svgText(x,y,t,anchor='middle',cls=''){return '<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" class="'+cls+'">'+esc(t)+'</text>'}
function axis(svg,begin,end,lo,hi,step,height,tallMarks=false){
 const width=Math.max(300,Math.floor(svg.getBoundingClientRect().width)),L=width<550?44:55,R=width<550?12:18,T=tallMarks?39:13,B=25;
 svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.style.height=height+'px';
 const x=d=>L+(stamp(d)-stamp(begin))/(stamp(end)-stamp(begin))*(width-L-R),y=v=>T+(hi-v)/(hi-lo)*(height-T-B);
 let html='';for(let v=lo;v<=hi+step*.001;v+=step){const yy=y(v);html+='<line class="'+(Math.abs(v)<1e-7?'axis':'grid')+'" x1="'+L+'" x2="'+(width-R)+'" y1="'+yy+'" y2="'+yy+'"/>'+svgText(L-7,yy+4,Math.round(v)+'%','end')}
 const a=Number(begin.slice(0,4)),b=Number(end.slice(0,4)),stride=width<480?2:1;
 for(let yy=a+1;yy<=b;yy+=stride){const xx=x(yy+'-01-01');if(xx>L-1&&xx<width-R+1)html+=svgText(xx,height-5,yy)}
 return {width,L,R,T,B,height,x,y,html,begin,end};
}
function eventMarks(g,labels){
 if(!$('marks').checked)return '';let prev=-100,html='';
 D.events.forEach((e,j)=>{if(e[0]<g.begin||e[0]>g.end)return;let xx=g.x(e[0]),tier=xx-prev<25?1:0;prev=xx;
 html+='<line class="emark" x1="'+xx+'" x2="'+xx+'" y1="'+g.T+'" y2="'+(g.height-g.B)+'"/>';
 if(labels){const yy=tier?18:1;html+='<g role="button" tabindex="0" aria-label="'+esc(e[0]+' '+e[1])+'" data-event="'+j+'" class="eventbtn '+(j===selectedEvent?'sel':'')+'"><title>'+esc(e[0]+' '+e[1])+'</title><rect x="'+(xx-8)+'" y="'+yy+'" rx="4" width="16" height="15"/>'+svgText(xx,yy+11,j+1,'middle','tag')+'</g>'}});
 return html;
}

/* ---- 交互图（有 Lightweight Charts 时用；独立 HTML 报告里没有它，退回 SVG） ---- */
const LWC=typeof window!=='undefined'?window.LightweightCharts:null;
const short2=k=>options.names?.[k]||cfg[k][0].split(' · ')[0].replace('标普基准','标普 500').replace('Duquesne','德鲁肯米勒');
const ymd=t=>typeof t==='string'?t:typeof t==='object'&&t?t.year+'-'+String(t.month).padStart(2,'0')+'-'+String(t.day).padStart(2,'0'):new Date(t*1000).toISOString().slice(0,10);
const signed=(x,d=1)=>x==null?'—':(x>0?'+':x<0?'−':'')+Math.abs(x).toFixed(d)+'%';
function lwTheme(){const cs=getComputedStyle(root.host||document.documentElement),v=(n,f)=>cs.getPropertyValue(n).trim()||f;return{ink:v('--ink','#222'),mut:v('--mut','#777'),line:v('--line','#e5e5e5'),paper:v('--paper','#fff'),green:v('--green','#0a7'),red:v('--red','#d44')}}
function lwChart(el){
 const T=lwTheme();
 const c=LWC.createChart(el,{autoSize:true,
  layout:{attributionLogo:false,background:{type:'solid',color:'transparent'},textColor:T.mut,fontSize:11,fontFamily:'-apple-system,"PingFang SC",sans-serif'},
  grid:{vertLines:{visible:false},horzLines:{color:T.line}},rightPriceScale:{borderVisible:false,scaleMargins:{top:.08,bottom:.06}},
  timeScale:{borderColor:T.line,fixLeftEdge:true,fixRightEdge:true,rightOffset:0,minBarSpacing:.5},
  crosshair:{mode:0,vertLine:{color:T.mut,style:3,width:1,labelBackgroundColor:T.mut},horzLine:{visible:false,labelVisible:false}},
  localization:{locale:'zh-CN',dateFormat:'yyyy-MM'},
  handleScroll:{mouseWheel:false,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},
  handleScale:{mouseWheel:false,pinch:true,axisPressedMouseMove:{time:true,price:false},axisDoubleClickReset:true}});
 // ⌘/Ctrl + 滚轮、触控板双指捏合：以鼠标处为中心缩放；不抢页面滚动
 el.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const ts=c.timeScale(),r=ts.getVisibleLogicalRange();if(!r)return;
  const mid=ts.coordinateToLogical(e.clientX-el.getBoundingClientRect().left)??(r.from+r.to)/2,f=Math.exp(Math.max(-1,Math.min(1,e.deltaY/120))*.18);
  ts.setVisibleLogicalRange({from:mid-(mid-r.from)*f,to:mid+(r.to-mid)*f})},{passive:false});
 el.addEventListener('dblclick',()=>c.timeScale().fitContent());
 return c;
}
const pctFmt={type:'custom',minMove:.01,formatter:v=>signed(v,Math.abs(v)<10?1:0)};
function lwTip(host){const t=document.createElement('div');t.className='lw-tip';t.hidden=true;host.append(t);return t}
function placeTip(tip,box,p){
 const bw=box.clientWidth;tip.hidden=false;
 const x=box.offsetLeft+p.point.x,w=tip.offsetWidth,left=p.point.x>bw/2?x-w-14:x+14;
 tip.style.left=Math.max(0,Math.min(bw-w,left))+'px';tip.style.top=(box.offsetTop+8)+'px';
}
let perfLW=null,perfFrom=date0;
const PERF_FROM=[[date0,'2019 年底'],['2021-12-31','2022 年初'],['2022-12-31','2023 年初'],['2023-12-31','2024 年初'],['2024-12-31','2025 年初']];
function rebased(k){
 const pts=D.series[k].pts,s=Math.max(0,pts.findIndex(p=>p[0]>=perfFrom)),b=1+pts[s][1];let peak=0;
 return pts.slice(s).map(p=>{const v=(1+p[1])/b;peak=Math.max(peak,v);return {t:p[0],r:(v-1)*100,d:(v/peak-1)*100}});
}
function lwPerf(){
 const fig=$('performance-figure');
 if(!perfLW){
  $('ret').style.display='none';$('dd').style.display='none';fig.style.position='relative';
  const mk=(cls,h)=>{const d=document.createElement('div');d.className='lw '+cls;d.style.height=h+'px';return d};
  const a=mk('lw-ret',320),b=mk('lw-dd',150);$('ret').after(a);$('dd').after(b);
  const ca=lwChart(a),cb=lwChart(b),tip=lwTip(fig),S={},Sd={};
  PEER_LW.zoomBar(a,[ca,cb]);
  const keys=Object.keys(options.names||cfg).filter(k=>cfg[k]);
  // 事件编号挂在一条看不见的“上沿”线上，永远在最高那条线上方
  const top=ca.addLineSeries({color:'rgba(0,0,0,0)',lineVisible:false,lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false,priceFormat:pctFmt});
  for(const k of keys){
   const o={color:cfg[k][1],lineWidth:k==='spy'?1.5:2,lineStyle:k==='duq'?2:0,priceLineVisible:false,priceFormat:pctFmt,crosshairMarkerRadius:3.5};
   S[k]=ca.addLineSeries({...o,title:innerWidth<600?'':short2(k)});Sd[k]=cb.addLineSeries({...o,lastValueVisible:false});
  }
  let lock=false;
  const sync=(x,y)=>x.timeScale().subscribeVisibleLogicalRangeChange(r=>{if(lock||!r)return;lock=true;y.timeScale().setVisibleLogicalRange(r);lock=false});
  sync(ca,cb);sync(cb,ca);
  const evMonth=new Map();D.events.forEach((e,j)=>{const m=short(e[0]);(evMonth.get(m)||evMonth.set(m,[]).get(m)).push(j)});
  function clearBoth(){
   tip.hidden=true;
   ca.clearCrosshairPosition();cb.clearCrosshairPosition();
  }
  function tipFor(p,box,tapped=false){
   if(!p.time||!p.point){tip.hidden=true;return}
   const t=ymd(p.time),i=perfLW.idx.get(t);if(i==null){tip.hidden=true;return}
   const rows=keys.filter(k=>active.has(k)).map(k=>({k,...perfLW.data[k][i]}));
   const evs=(evMonth.get(short(t))||[]).filter(()=>$('marks').checked);
   tip.innerHTML='<div class="tt-h">'+t.slice(0,4)+' 年 '+(+t.slice(5,7))+' 月末<small>从'+PERF_FROM.find(x=>x[0]===perfFrom)[1]+'算起</small></div>'
    +'<table><tr><th></th><th>累计</th><th>回撤</th></tr>'+rows.map(x=>'<tr><td><i style="background:'+cfg[x.k][1]+'"></i>'+esc(short2(x.k))+'</td><td class="'+(x.r>=0?'pos':'neg')+'">'+signed(x.r)+'</td><td>'+(x.d<-.05?signed(x.d):'新高')+'</td></tr>').join('')+'</table>'
    +(evs.length?'<div class="tt-ev">'+evs.map(j=>{
     const title='<b>'+(j+1)+'</b> '+esc(D.events[j][1]);
     return tapped?'<button type="button" data-event="'+j+'">'+title+' →</button>':title;
    }).join('<br>')+(tapped?'':'<small>点击图上编号看事件详情</small>')+'</div>':'');
   if(tapped){
    const k=rows[0].k;
    ca.setCrosshairPosition(rows[0].r,p.time,S[k]);
    cb.setCrosshairPosition(rows[0].d,p.time,Sd[k]);
    return PEER_LW.dockTip(tip,b,clearBoth);
   }
   tip.classList.remove('tap-readout');
   placeTip(tip,box,p);
  }
  const cross=(src,dst,box,dser,field)=>src.subscribeCrosshairMove(p=>{
   if(lock||PEER_LW.touchMode())return;tipFor(p,box);lock=true;
   const t=p.time?ymd(p.time):null,i=t?perfLW.idx.get(t):null,k=[...active][0];
   try{if(i!=null)dst.setCrosshairPosition(perfLW.data[k][i][field],p.time,dser[k]);else dst.clearCrosshairPosition()}finally{lock=false}});
  cross(ca,cb,a,Sd,'d');
  cross(cb,ca,b,S,'r');
  const openEvent=p=>{
   if(!p.time||!$('marks').checked)return;
   const js=evMonth.get(short(ymd(p.time)));
   if(!js)return;
   const marker=js.find(j=>p.hoveredObjectId==='event-'+j);
   if(marker!==undefined)setEvent(marker,true);
   else if(!p.sourceEvent)setEvent(js.includes(selectedEvent)?selectedEvent:js[0],true);
  };
  for(const [box,chart] of [[a,ca],[b,cb]]){
   PEER_LW.chartKeys(box,chart,box===a?'累计收益':'回撤',()=>[...perfLW.idx.keys()],p=>{
    const k=[...active][0],point=perfLW.data[k][perfLW.idx.get(p.time)];
    ca.setCrosshairPosition(point.r,p.time,S[k]);
    cb.setCrosshairPosition(point.d,p.time,Sd[k]);
    tipFor(p,box);
   },clearBoth,openEvent);
   box.addEventListener('mouseleave',()=>{if(!PEER_LW.touchMode())tip.hidden=true});
   chart.subscribeClick(p=>{
    if(PEER_LW.touchMode())return tipFor(p,box,true);
    if(chart===ca)openEvent(p);
   });
  }
  // 起点切换：从不同年份开始跟投，收益和回撤一起重算
  const seg=document.createElement('div');seg.className='seg perf-from';seg.setAttribute('aria-label','从哪一年开始算');
  seg.innerHTML='<span class="seg-l">从</span>'+PERF_FROM.map(([d,l])=>'<button data-from="'+d+'" aria-pressed="'+(d===perfFrom)+'">'+l.replace(' 年','年')+'</button>').join('')+'<span class="seg-l">开始算</span>';
  seg.onclick=e=>{const d=e.target.closest('button')?.dataset.from;if(!d||d===perfFrom)return;perfFrom=d;seg.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x.dataset.from===d));perfLW.fitted=false;lwPerf()};
  $('leg').after(seg);
  // 图例悬停：突出一条线，其他变淡
  let focused=null;
  const focus=k=>{
   if(k&&!active.has(k))k=null;
   if(focused===k)return;
   focused=k;
   for(const x of keys){
    const col=!k||x===k?cfg[x][1]:cfg[x][1]+'38';
    S[x].applyOptions({color:col,lineWidth:x===k?3:x==='spy'?1.5:2});Sd[x].applyOptions({color:col,lineWidth:x===k?3:2});
   }
  };
  const legend=$('leg');
  const highlight=e=>focus(e.target.closest('label')?.querySelector('input')?.dataset.series);
  legend.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')highlight(e)});
  legend.addEventListener('pointerleave',()=>focus(null));
  legend.addEventListener('focusin',e=>{if(e.target.matches(':focus-visible'))highlight(e)});
  legend.addEventListener('focusout',()=>focus(null));
  legend.addEventListener('change',()=>focus(null));
  perfLW={ca,cb,S,Sd,top,a,b,tip,idx:new Map(),data:{},fitted:false,clearBoth};
 }
 const L=perfLW,keys=Object.keys(cfg);
 if(!L.tip.hidden)L.clearBoth();
 for(const k of keys)L.data[k]=rebased(k);
 const times=L.data.spy.map(x=>x.t);L.idx=new Map(times.map((t,i)=>[t,i]));
 for(const k of keys){const vis=active.has(k);L.S[k].setData(L.data[k].map(x=>({time:x.t,value:x.r})));L.Sd[k].setData(L.data[k].map(x=>({time:x.t,value:x.d})));L.S[k].applyOptions({visible:vis,title:innerWidth<600?'':short2(k)});L.Sd[k].applyOptions({visible:vis})}
 L.top.setData(times.map((t,i)=>({time:t,value:Math.max(...[...active].map(k=>L.data[k][i].r))})));
 L.narrow=innerWidth<600;
 const T=lwTheme(),marks=[];
 if($('marks').checked)D.events.forEach((e,j)=>{const m=short(e[0]),t=times.find(x=>short(x)===m);if(t)marks.push({id:'event-'+j,time:t,position:'aboveBar',shape:'square',size:.6,color:j===selectedEvent?T.green:T.mut,text:String(j+1)})});
 L.top.setMarkers(marks);
 if(!L.fitted&&L.a.clientWidth){L.ca.timeScale().fitContent();L.cb.timeScale().fitContent();L.fitted=true}
 $('eventkey').hidden=!$('marks').checked;$('eventkey').style.display=$('marks').checked?'flex':'none';
 $('eventkey').innerHTML=D.events.map((e,i)=>e[0]<perfFrom||e[0]>date1?'':'<button data-event="'+i+'"'+(i===selectedEvent?' class="sel"':'')+'><b>'+(i+1)+'</b> '+e[0]+'　'+esc(e[1])+'</button>').join('');
 options.onPerformance?.({series:L.data,active,cfg,from:perfFrom,to:date1});
 $('cross').innerHTML=options.onPerformance?(PEER_LW.touchMode()?'轻点曲线查看当月数据，双指缩放。':'移到图上或用方向键查看各月数据，双击恢复全图。'):'鼠标移到图上看每个月的数字 · 拖动平移 · 左上角按钮、双指捏合或 ⌘/Ctrl + 滚轮缩放 · 双击复位'+($('marks').checked?' · 点图上的编号看事件前后':'');
}
// Compare with prior observations only, using the same filing perimeter.
// Preserve original filing identifiers in the source. Only verified corporate actions share a chart series.
function normalizePositions(ps){
 return ps.map(x=>{
  const alias=D.holdingAudit?.aliases[x.id];
  return alias?{...x,id:alias[0],originalId:x.id}:x;
 });
}
function holdingsFor(key){
 return D.reports[key].map(r=>({...r,p:normalizePositions(r.revised&&$('mode').value==='revised'?r.revised:r.p)}));
}
function scopeNote(key){
 return key==='ark'?'由 N-PORT 季报切换至发行方日表，跨口径不连线。':'申报主体变更为 Pershing Square Inc.，合并范围不同，跨期不连线。';
}
function holdingPoint(key,rr,i,id){
 const r=rr[i],prev=rr[i-1],x=r.p.find(v=>v.id===id),old=prev?.p.find(v=>v.id===id);
 const audit=D.holdingAudit,alias=audit?.aliases[x?.originalId];
 const point=(w,reason='',url='',exit='')=>({w,reason,url,exit});
 if(x){
  if(alias&&old&&(old.originalId||old.id)!==x.originalId)return point(x.w,alias[1],alias[2]);
  if(x.w===0&&x.q==null)return point(null,'来源仅给出舍入后的零权重，缺少股数，无法证明清仓。',r.url);
  return point(x.w);
 }
 const amended=r.revised?.find(v=>(audit?.aliases[v.id]?.[0]||v.id)===id);
 if(amended)return point(null,'首报未列，后续修订披露 '+wfmt(amended.w)+'。切换到「含后续修订」查看。',r.amend.at(-1)?.url);
 if(prev&&prev.scope!==r.scope)return point(null,'新口径未列该证券。',r.url);
 const tag=[key,old?.s,r.d].join('|'),note=audit?.notes[tag],proof=audit?.exits[tag];
 if(old&&note)return point(null,...note);
 if(old&&proof){
  const merger=proof[2]==='merger';
  return point(0,(merger?'现金收购 · ':'确认清仓 · ')+proof[0],proof[1],merger?'merger':'confirmed');
 }
 const ref=[key,old?.originalId||id,r.d].join('|'),reported=audit?.reported[ref];
 if(old&&reported&&reported[2]===old.q&&reported[0]===old.s){
  const show=$('reported-zero')?.checked;
  const moo=D.mooChecks?.[ref];
  const msg=moo&&moo[0]===old.s&&moo[1]===old.q?'13F 未列，moomoo 清仓标记与报告日、证券和股数一致。':'13F 未列，第三方据申报推算退出。';
  return point(show?0:null,msg+(show?'0% 仅指申报持仓。':'实际是否清仓未确认。'),reported[1],show?'reported':'');
 }
 if(!r.p.length)return point(null,'整期持仓数据缺失。',r.url);
 if(key==='ark')return point(null,r.scope==='N-PORT'?'历史镜像未匹配该证券，无法确认是否持有。':'发行方日表未列该证券。',r.url);
 return point(null,'本期 13F 非期权明细未列，无法确认清仓。',r.url);
}
function moveLimits(reports){
 let history=[];
 return reports.map((r,i)=>{
  const prev=reports[i-1];
  if(!prev||prev.scope!==r.scope){history=[];return null}
  const sample=history.flat().sort((a,b)=>a-b);
  const limit=sample.length<20?5:Math.min(5,Math.max(2,Math.ceil(sample[Math.ceil(.9*sample.length)-1]*100)/100));
  const old=new Map(prev.p.map(p=>[p.id,p.w]));
  history.push(r.p.filter(p=>old.has(p.id)&&Math.max(p.w,old.get(p.id))>=5).map(p=>Math.abs(p.w-old.get(p.id))));
  if(history.length>8)history.shift();
  return limit;
 });
}
function periodNews(key,prev,r){
 const catalog=[...(D.context||[])];
 for(const e of D.events){
  const scope={'2020-03-25':'psh','2026-01-01':'brk','2022-03-16':'market','2023-03-10':'market','2025-04-02':'market'}[e[0]];
  if(scope)catalog.push([e[0],e[1],scope,e[3]]);
 }
 return catalog.filter(e=>(e[2]===key||e[2]==='market')&&e[0]>(prev?.d??r.d)&&e[0]<=r.d).sort((a,b)=>a[0].localeCompare(b[0]));
}
// Issuer releases are context, not evidence of the manager's motivation.
function isMove(limit,old,w){
 return limit!=null&&old!=null&&w!=null&&Math.max(old,w)>=5&&Math.abs(w-old)>=limit-1e-8;
}
function evidenceLabel(entries){
 if(entries?.some(e=>e[3]==='申报口径'))return '申报口径';
 if(entries?.some(e=>['事后说明','机构说明'].includes(e[3])))return '交易说明';
 const note=entries?.find(e=>e[3]&&e[3]!=='同期事件');
 return note?.[3]||'';
}
function eventMenu(reports,limits,key){
 const menu=$('moves'),items=[];
 reports.forEach((r,i)=>{
  if(limits[i]==null)return;
  const old=new Map(reports[i-1].p.map(x=>[x.id,x.w]));
  for(const x of r.p)if(isMove(limits[i],old.get(x.id),x.w)){
   const label=evidenceLabel(D.issuerEvents?.[[key,x.id,r.d].join('|')]);
   items.push({i,id:x.id,label:r.d+' · '+x.s+' '+diff(x.w-old.get(x.id))+' 个百分点'+(label?' · '+label:'')});
  }
  const present=new Set(r.p.map(x=>x.id));
  for(const x of reports[i-1].p)if(!present.has(x.id)){
   const pt=holdingPoint(key,reports,i,x.id);
   if(pt.exit)items.push({i,id:x.id,label:r.d+' · '+x.s+(pt.exit==='confirmed'?' · 确认清仓':pt.exit==='merger'?' · 现金收购':' · 申报退出')+' 0%'});
  }
 });
 items.reverse();
 menu.innerHTML=opt('','全部变化（'+items.length+'）')+items.map((x,j)=>opt(j,x.label)).join('');
 const at=items.findIndex(x=>x.i===snap&&x.id===sec);
 menu.value=at<0?'':String(at);
 menu.onchange=()=>{
  if(menu.value===''){sec=''}else{
   const x=items[Number(menu.value)];snap=x.i;sec=x.id;$('period').value=snap;
  }
  $('security').value=sec;renderHold();changed('hold');
 };
}
function matchedEvents(key,id,prev,r,symbol){
 if(!prev)return [];
 const entries=D.issuerEvents?.[[key,id,r.d].join('|')]||[];
 return entries.filter(([date,,,kind])=>(kind&&kind!=='同期事件')||(date>prev.d&&date<=r.d))
  .map(([date,title,url,kind])=>[symbol,date,title,url,kind||'公司公告']);
}
function sourceRank(entry){
 const kind=entry[4];
 return kind==='公司公告'?2:kind==='同期事件'?1:0;
}
function moveSummary(x){
 const notes=x.news.filter(e=>e[4]&&e[4]!=='公司公告'&&e[4]!=='同期事件');
 const events=x.news.filter(e=>e[4]==='同期事件');
 const visible=[...notes,...events];
 if(!visible.length)visible.push(...x.news.slice(0,1));
 const status=x.shares==='披露股数不变'?'两期股数相同，权重变化不代表买卖':x.shares==='股数不可比'?'股数不可比，权重本身无法证明买卖':notes.length?'未核实本季具体买卖原因':'未查到针对这次变动的公开解释';
 const explained=notes.some(e=>['事后说明','机构说明','申报口径'].includes(e[4]));
 return (explained?'':'<small class="reason-gap">'+status+'</small>')+
  visible.map(([,day,title,,kind])=>'<small class="issuer-item"><strong>'+esc(kind||'机构披露')+'</strong> · '+esc(day)+' '+esc(title)+'</small>').join('');
}
function shareChange(a,b){
 if(!Number.isFinite(a)||!Number.isFinite(b))return '股数不可比';
 const n=a-b;
 return n===0?'披露股数不变':'披露股数'+(n>0?'增加':'减少')+Math.abs(n).toLocaleString('zh-CN')+' 股';
}
let holdLW=null;
function lwHold(svg,leg,key,at,pick){
 const reports=holdingsFor(key),ids=pick?[pick]:choices(key,at);
 const byId=new Map(reports.flatMap(r=>r.p.map(p=>[p.id,p])));
 const limits=moveLimits(reports);
 let number=0;
 const frames=reports.map((r,i)=>{
  const prev=reports[i-1];
  const rows=ids.map((id,h)=>{
   const current=r.p.find(p=>p.id===id),prior=prev?.p.find(p=>p.id===id);
   const point=holdingPoint(key,reports,i,id);
   const w=point.w,old=i?holdingPoint(key,reports,i-1,id).w:null,symbol=(current||prior||byId.get(id)).s;
   if(current&&prev?.scope===r.scope&&!prior){
    if(old===0)point.reason=point.reason||'上期退出后，本期重新披露持仓。';
    else if(reports.slice(0,i).some(v=>v.p.some(x=>x.id===id)))point.reason=point.reason||'恢复披露，上期仓位未知。';
   }
   const d=w!=null&&old!=null&&prev.scope===r.scope?w-old:null;
   const big=!!current&&!!prior&&isMove(limits[i],old,w);
   const news=matchedEvents(key,id,prev,r,symbol);
   const filingChange=news.some(e=>e[4]==='申报口径');
   if(key==='psh'&&symbol==='NFLX')for(const e of periodNews(key,prev,r))if(e[1].includes('Netflix'))news.push([symbol,...e.slice(0,2),e[3]]);
   return {...point,id,h,name:esc(symbol),w,old,d,big,no:big?++number:null,news,shares:filingChange?'申报范围扩大':shareChange(current?.q,prior?.q)};
  });
  const events=periodNews(key,prev,r).filter(e=>!e[1].includes('Netflix'));
  return {r,rows,events,limit:limits[i]};
 });
 if(!holdLW){
  svg.style.display='none';
  const box=document.createElement('div');box.className='lw lw-hold';svg.after(box);
  const fig=svg.parentElement;fig.style.position='relative';
  const c=lwChart(box),tip=lwTip(fig);tip.classList.add('weight-tip');
  PEER_LW.zoomBar(box,[c]);
  c.applyOptions({localization:{locale:'zh-CN',dateFormat:'yyyy-MM-dd'},timeScale:{minBarSpacing:2},
   crosshair:{horzLine:{visible:true,labelVisible:true,style:3,color:lwTheme().mut}}});
  holdLW={c,box,tip,series:[]};
  if(c.timeScale){
   const divider=document.createElement('div');divider.className='scope-divider';box.appendChild(divider);
   const scale=c.timeScale();
   holdLW.placeDivider=()=>{
    const frames=holdLW.frames||[],j=frames.findIndex((f,i)=>i&&f.r.scope!==frames[i-1].r.scope);
    divider.hidden=true;if(j<1)return;
    const a=scale.timeToCoordinate(frames[j-1].r.d),b=scale.timeToCoordinate(frames[j].r.d);
    if(a==null||b==null)return;
    const x=(a+b)/2;if(x<0||x>scale.width())return;
    divider.style.left=x+'px';divider.hidden=false;
   };
   scale.subscribeVisibleLogicalRangeChange(holdLW.placeDivider);
   scale.subscribeSizeChange?.(holdLW.placeDivider);
  }
  const hide=()=>{tip.hidden=true};
  const index=p=>p.time?holdLW.frames.findIndex(f=>f.r.d===ymd(p.time)):-1;
  const preview=(p,tapped=false)=>{
   const i=index(p),f=holdLW.frames[i];
   if(!f||!p.point||p.point.x<0||p.point.y<0)return hide();
   const {r,rows,events}=f;
   const changedRows=rows.filter(x=>x.big);
   const focus=changedRows.find(x=>x.id===p.hoveredObjectId);
   const visible=focus?[focus]:changedRows;
   const reasons=new Map();
   for(const x of rows)if(x.reason)reasons.set(x.reason,[...(reasons.get(x.reason)||[]),x.name]);
   const boundary=i&&holdLW.frames[i-1].r.scope!==r.scope;
   const gapText=[...(boundary?[scopeNote(holdLW.key)]:[]),...[...reasons].map(([reason,names])=>names.join('、')+' · '+esc(reason))];
   const date=r.d.split('-');
   const cash=r.p.find(x=>x.id==='X9USDGSFT');
   tip.innerHTML='<div class="tt-h">'+date[0]+' 年 '+Number(date[1])+' 月 '+Number(date[2])+' 日<small>'+esc(firmNames[holdLW.key])+'</small></div>'+
    '<table><tr><th>证券</th><th>占比</th><th>较上期 · 百分点</th></tr>'+
    [...rows].sort((a,b)=>(b.w??-1)-(a.w??-1)).map(x=>'<tr><td><i style="background:'+colors[x.h]+'"></i>'+x.name+'</td><td><strong>'+wfmt(x.w)+'</strong></td><td class="'+(x.d>0?'pos':x.d<0?'neg':'')+'">'+(x.big?'<i class="move-dot"></i>':'')+(x.d==null?'—':diff(x.d))+'</td></tr>').join('')+'</table>'+
    (gapText.length?'<div class="tt-ev">'+gapText.map(t=>'<small class="issuer-item">'+t+'</small>').join('')+'</div>':'')+
    (cash?'<div class="tt-ev">国债货币基金 '+wfmt(cash.w)+'</div>':'')+
    (visible.length?'<div class="tt-ev">'+visible.map(x=>'<div><b>'+x.no+'</b> '+x.name+' 权重'+(x.d>0?'上升':'下降')+' · '+x.shares+'</div>'+
      moveSummary(x)).join('')+'<small>点击橙点查原文 · 同期事件不代表调仓原因</small></div>':'')+
    (events.length?'<div class="tt-ev"><small>'+esc((events[0][2]==='market'?'市场背景 · ':'机构动态 · ')+events[0][1])+(events.length>1?' 等 '+events.length+' 项':'')+'</small></div>':'');
   if(tapped){
    // The evidence below already lists the disclosures and context. Keep this
    // readout compact so it doesn't replace the chart on a phone.
    for(const el of tip.querySelectorAll('.tt-ev'))el.remove();
    return PEER_LW.dockTip(tip,box,()=>c.clearCrosshairPosition());
   }
   tip.classList.remove?.('tap-readout');
   placeTip(tip,box,p);
   const w=tip.offsetWidth;
   tip.style.left=Math.max(0,Math.min(box.clientWidth-w,p.point.x>w+16?p.point.x-w-14:p.point.x+14))+'px';
   tip.style.top=(box.offsetTop+Math.max(0,Math.min(box.clientHeight-tip.offsetHeight,p.point.y-42)))+'px';
  };
  c.subscribeCrosshairMove(p=>{if(!PEER_LW.touchMode?.())preview(p)});
  box.addEventListener('pointerleave',()=>{if(!PEER_LW.touchMode?.())hide()});
  const pickPoint=p=>{
   const i=index(p);if(i<0)return;
   const hits=holdLW.frames[i].rows.filter(x=>x.big||x.exit);
   const hit=hits.find(x=>x.id===p.hoveredObjectId)??(hits.length===1?hits[0]:null);
   snap=i;$('period').value=i;renderHold();changed('hold');
   const panel=$('period-evidence');
   const item=[...panel.querySelectorAll('[data-security]')].find(el=>el.dataset.security===hit?.id);
   if(item)item.classList.add('selected-move');
   if(PEER_LW.touchMode?.())inspect(p,true);
   else if(item)item.scrollIntoView({block:'nearest'});
  };
  function inspect(p,tapped=false){
   const i=index(p),series=holdLW.series.find(x=>x.indices?.includes(i));
   if(series)c.setCrosshairPosition(holdLW.frames[i].rows[series.h].w,p.time,series.line);
   else c.clearCrosshairPosition();
   preview(p,tapped);
  }
  c.subscribeClick(pickPoint);
  PEER_LW.chartKeys?.(box,c,'持仓权重',()=>holdLW.frames.map(f=>f.r.d),inspect,()=>{hide();c.clearCrosshairPosition()},pickPoint);
 }
 const L=holdLW;L.frames=frames;L.key=key;L.tip.hidden=true;
 const sig=key+'|'+ids.join()+'|'+$('mode').value+'|'+!!$('reported-zero')?.checked;
 if(L.sig!==sig){
  L.series.forEach(({line})=>L.c.removeSeries(line));
  L.series=[];
  // Keep every report on the time axis, even when the selected security is absent.
  const axisLine=L.c.addLineSeries({priceFormat:{type:'custom',minMove:.01,formatter:v=>v.toFixed(2)+'%'},lastValueVisible:false,priceLineVisible:false,crosshairMarkerVisible:false});
  axisLine.setData(reports.map(r=>({time:r.d})));
  L.series.push({line:axisLine,h:-1});
  ids.forEach((id,h)=>{
   let run;
   frames.forEach(({r,rows},i)=>{
    if(rows[h].w==null){run=null;return}
    if(!run||reports[i-1]?.scope!==r.scope){
     const line=L.c.addLineSeries({color:colors[h],lineWidth:2,pointMarkersVisible:true,pointMarkersRadius:2.5,
      priceLineVisible:false,lastValueVisible:false,crosshairMarkerRadius:5,
      priceFormat:{type:'custom',minMove:.01,formatter:v=>v.toFixed(2)+'%'}});
     run={line,h,indices:[]};L.series.push(run);
    }
    run.indices.push(i);
   });
  });
  for(const {line,h,indices} of L.series)if(h>=0)line.setData(indices.map(i=>({time:reports[i].d,value:frames[i].rows[h].w})));
  L.sig=sig;L.fitted=false;
 }
 if(!L.fitted&&L.box.clientWidth){L.c.timeScale().fitContent();L.fitted=true}
 L.placeDivider?.();
 L.series.forEach(({line,h,indices})=>{if(h<0)return;line.setMarkers(indices.flatMap(i=>{
  const {r,rows,events}=frames[i];
  const x=rows[h],marks=[];
  if(x.w==null)return marks;
  if(x.exit)marks.push({id:x.id,time:r.d,position:'inBar',shape:'circle',color:colors[h],size:.75});

  if(x.big){
   const above=!rows.some(y=>y.big&&y.w>x.w);
   marks.push({id:x.id,time:r.d,position:'inBar',shape:'circle',color:'#ed810d',size:.62});
   marks.push({id:x.id,time:r.d,position:above?'aboveBar':'belowBar',shape:'circle',color:lwTheme().ink,size:0,text:String(x.no)});
  }
  return marks;
 }));});
 const multi=ids.length>1;
 leg.innerHTML=frames[at].rows.map(x=>{
  const tag=multi?'button':'span';
  return '<'+tag+' data-trace="'+x.h+'"><i style="background:'+colors[x.h]+'"></i>'+x.name+' <b>'+wfmt(x.w)+'</b></'+tag+'>';
 }).join('')+'<span class="chip-sel">选中 '+reports[at].d+'</span>';
 if(leg.querySelectorAll){
  const emphasize=n=>L.series.forEach(({line,h})=>{
   if(h>=0)line.applyOptions({color:colors[h]+(n!==null&&h!==n?'38':''),lineWidth:n===h?3:2});
  });
  if(L.highlighted){emphasize(null);L.highlighted=false}
  for(const el of leg.querySelectorAll('button[data-trace]')){
   const on=()=>{L.highlighted=true;emphasize(+el.dataset.trace)};
   const off=()=>{L.highlighted=false;emphasize(null)};
   el.onpointerenter=e=>{if(e.pointerType==='mouse')on()};
   el.onfocus=()=>{if(el.matches(':focus-visible'))on()};
   el.onpointerleave=el.onblur=off;
   el.onclick=()=>{off();$('security').value=ids[+el.dataset.trace];$('security').onchange({target:$('security')});$('security').focus({preventScroll:true})};
   el.setAttribute('aria-label','单独查看 '+el.textContent);
  }
 }
}

function renderPerf(){
 if(LWC)return lwPerf();
 options.onPerformance?.({series:Object.fromEntries(Object.keys(cfg).map(k=>[k,rebased(k)])),active,cfg,from:perfFrom,to:date1});
 for(const [id,index,base] of [['ret',1,238],['dd',2,165]]){
  const svg=$(id),data=[...active].flatMap(k=>D.series[k].pts.map(p=>p[index]*100));
  let max=Math.max(0,...data),min=Math.min(0,...data),span=max-min,step=[5,10,20,25,50,100,200,500].find(v=>span/v<=(index===1?8:6))||500;
  let lo=Math.floor(min/step)*step,hi=Math.ceil(max/step)*step;if(lo===hi){if(index===1)hi+=step;else lo-=step}
  const g=axis(svg,date0,date1,lo,hi,step,base,index===1);
  let html=g.html+eventMarks(g,index===1);
  for(const k of active){const path=D.series[k].pts.map((p,i)=>(i?'L':'M')+g.x(p[0]).toFixed(2)+' '+g.y(p[index]*100).toFixed(2)).join(' ');html+='<path d="'+path+'" fill="none" stroke="'+cfg[k][1]+'" stroke-width="'+(k==='spy'?1.8:2.3)+'" '+(k==='duq'?'stroke-dasharray="6 4"':'')+' stroke-linejoin="round"/>'}
  svg.innerHTML=html+'<line class="cursor" visibility="hidden" y1="'+g.T+'" y2="'+(g.height-g.B)+'"/>';
  svg._layout=g;
  svg.onpointermove=e=>{const pos=(e.clientX-svg.getBoundingClientRect().left-g.L)/(g.width-g.L-g.R);let t=stamp(date0)+pos*(stamp(date1)-stamp(date0));const obs=D.series.spy.pts;
   let idx=0;for(let i=1;i<obs.length;i++)if(Math.abs(stamp(obs[i][0])-t)<Math.abs(stamp(obs[idx][0])-t))idx=i;
   showCursor(idx)};
  svg.onpointerleave=e=>{if(e.pointerType==='mouse')showCursor(null)};
  svg.tabIndex=0;
  svg.onkeydown=e=>{
    if(e.target!==svg||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();const end=D.series.spy.pts.length-1;
    showCursor(e.key==='Home'?0:e.key==='End'?end:Math.max(0,Math.min(end,(cursorIndex??end)+(e.key==='ArrowLeft'?-1:1))));
  };
 }
 $('eventkey').hidden=!$('marks').checked;$('eventkey').style.display=$('marks').checked?'flex':'none';
 $('eventkey').innerHTML=D.events.map((e,i)=>e[0]<perfFrom||e[0]>date1?'':'<button data-event="'+i+'"><b>'+(i+1)+'</b> '+e[0]+'　'+esc(e[1])+'</button>').join('');
 showCursor(cursorIndex);
}
function showCursor(idx){cursorIndex=idx;if(perfLW)return;for(const id of ['ret','dd']){const svg=$(id),ln=svg.querySelector('.cursor');if(!ln)continue;ln.setAttribute('visibility',idx==null?'hidden':'visible');if(idx!=null){const xx=svg._layout.x(D.series.spy.pts[idx][0]);ln.setAttribute('x1',xx);ln.setAttribute('x2',xx)}}
 $('cross').textContent=idx==null?'在曲线上移动可查看同月读数。点击事件编号可查看事件前后的持仓。':D.series.spy.pts[idx][0]+'　累计收益 / 回撤　'+[...active].map(k=>cfg[k][0]+' '+pct(D.series[k].pts[idx][1])+' / '+pct(D.series[k].pts[idx][2])).join('　')}
function choices(key,at){
 const reports=holdingsFor(key), score=new Map();for(const r of reports){for(const p of r.p)score.set(p.id,(score.get(p.id)||0)+p.w)}
 const picked=[reports[at].p[0].id,...[...score.keys()].sort((a,b)=>score.get(b)-score.get(a))];
 return [...new Set(picked)].slice(0,4);
}
function holdingChart(svg,leg,key,at,pick='',small=false){
 if(!small&&LWC)return lwHold(svg,leg,key,at,pick);
 let highlights='';
 const reports=holdingsFor(key),ids=pick?[pick]:choices(key,at),byId=new Map(reports.flatMap(r=>r.p.map(p=>[p.id,p]))),seq=ids.map(id=>reports.map((r,i)=>holdingPoint(key,reports,i,id).w));
 let max=Math.max(1,...seq.flat().filter(v=>v!=null));const step=max>65?20:max>31?10:max>15?5:max>5?2:1;
 const showMarks=small&&$('marks').checked,limits=moveLimits(reports);
 const g=axis(svg,small?'2019-09-30':reports[0].d,small?'2026-12-04':reports.at(-1).d,0,Math.ceil(max/step)*step,step,small?189:239,showMarks);
 let html=g.html+(showMarks?eventMarks(g,true):'');const xx=g.x(reports[at].d);
 html+='<line x1="'+xx+'" x2="'+xx+'" y1="'+g.T+'" y2="'+(g.height-g.B)+'" stroke="#bc996e" stroke-dasharray="4 3"/>';
 ids.forEach((id,h)=>{let path='',on=false,dots='';
  reports.forEach((r,i)=>{const v=seq[h][i];if(v==null){on=false;return}
   const x=g.x(r.d),y=g.y(v);if(i>0&&reports[i-1].scope!==r.scope)on=false;
   const prev=seq[h][i-1];
   if(!small&&on&&prev!=null&&limits[i]!=null&&Math.max(v,prev)>=5&&Math.abs(v-prev)>=limits[i]-1e-8){
    const label=esc(r.d+' · '+byId.get(id).s+' 权重从 '+wfmt(prev)+' 变为 '+wfmt(v)+'（'+diff(v-prev)+' 个百分点）。');
    highlights+='<circle tabindex="0" role="button" data-report="'+i+'" data-move="'+label+'" aria-label="'+label+'" cx="'+x+'" cy="'+y+'" r="5" stroke="white" stroke-width="1.5" fill="#e77b12" style="cursor:pointer"/>';
   }
   path+=(on?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)+' ';on=true;
   dots+='<circle '+(small?'':'data-report="'+i+'" style="cursor:pointer"')+' cx="'+x+'" cy="'+y+'" r="'+(i===at?3.7:2.5)+'" fill="'+colors[h]+'"><title>'+esc(r.d+' · '+byId.get(id).s+' '+wfmt(v))+'</title></circle>'});
  html+='<path d="'+path+'" fill="none" stroke="'+colors[h]+'" stroke-width="1.6"/>'+dots});
 svg.innerHTML=html+highlights;leg.innerHTML=ids.map((id,h)=>'<span><i style="background:'+colors[h]+'"></i>'+esc(byId.get(id).s)+'</span>').join('');
}
function changeFirm(k){
 firm=k;const rr=holdingsFor(k);snap=rr.length-1;sec='';$('modebox').style.display=k==='ark'?'none':'inline-flex';
 $('firms').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.firm===k));
 $('period').innerHTML=rr.map((r,i)=>opt(i,r.d+(r.scope==='发行方日表'?' · 日持仓':''))).reverse().join('');$('period').value=snap;
 const all=new Map(rr.flatMap(r=>r.p.map(p=>[p.id,p])));
 $('security').innerHTML=opt('','主要持仓（四项）')+[...all.values()].sort((a,b)=>a.s.localeCompare(b.s)).map(p=>opt(p.id,p.s+(p.s!==p.n?' · '+p.n:''))).join('');renderHold();
}
function renderHold(){
 const rr=holdingsFor(firm),r=rr[snap],prior=rr[snap-1],ark=firm==='ark',scopeBreak=prior&&r.scope!==prior.scope;
 holdingChart($('hc'),$('holdleg'),firm,snap,sec);
 const cash=r.p.find(p=>p.id==='X9USDGSFT');
 $('reserve').textContent=cash?'现金类资产 · 美国国债货币基金 '+wfmt(cash.w)+'（仅此项，不含其他现金）':'现金储备占比 · '+(ark?'本期数据未单列现金':'13F 未披露现金，无法计算占比');
 const chart=$('hc'), tip=$('move-tip');
 const thresholds=moveLimits(rr),limit=thresholds[snap];
 eventMenu(rr,thresholds,firm);
 const hint=options.names?(LWC&&PEER_LW.touchMode()?'橙点标记大幅变化。轻点图表查看当期占比和下方披露。':'橙点标记大幅变化。悬停看占比，点选报告期核对下方披露。'):'从「重大变化」选择任一证券和日期，悬停橙点看机构说法和同期事件，点击查原文及财报。机构观点不等于交易理由。披露股数未调整拆股。';
 tip.textContent=hint;
 const news=periodNews(firm,prior,r).filter(e=>!e[1].includes('Netflix')||!sec||r.p.concat(prior?.p||[]).some(x=>x.id===sec&&x.s==='NFLX'));
 const sources=news.map(([date,title,scope,url])=>'<div><b>'+(scope==='market'?'外部事件':'机构披露')+'</b> '+date+'　'+link(url,esc(title))+'</div>');
 const filing=r.f?'首报 '+r.f:'持仓日 '+r.d;
 const evidence=$('period-evidence');
 const selected=holdLW?.frames[snap]?.rows||[];
 const details=selected.filter(x=>x.big||x.news.length||x.reason).map(x=>
  '<article data-security="'+esc(x.id)+'"><strong>'+(x.no?'<em>'+x.no+'</em> ':'')+x.name+'</strong>　'+wfmt(x.old)+' → '+wfmt(x.w)+
  (x.d==null?'':'（'+diff(x.d)+' 个百分点）'+(x.exit?'':' · '+x.shares))+
  (x.reason?'<div>'+esc(x.reason)+(x.url?'　'+link(x.url,'核对依据'):'')+'</div>':'')+
  (options.names?'':'<div>'+(prior?link(prior.url,'上期申报')+'　':'')+link(r.url,'本期披露')+'</div>')+
  x.news.slice().sort((a,b)=>sourceRank(a)-sourceRank(b)).map(([,date,title,url,kind])=>'<div><b>'+esc(kind||'机构披露')+'</b> '+esc(date)+'　'+link(url,title)+'</div>').join('')+'</article>').join('');
 const sourceLinks=options.names?'':'<div><b>机构披露</b> '+filing+'　'+link(r.url,esc(firmNames[firm])+' · '+r.d+' 持仓')+'</div>'+
  ($('mode').value==='revised'?r.amend.map(a=>'<div><b>修订披露</b> '+a.d+'　'+link(a.url,'查看修订申报')+'</div>').join(''):'');
 evidence.innerHTML=details+sourceLinks+sources.join('')+'<details><summary>重大变化标准 · '+(limit==null?'本期无可比基准':'本期门槛 '+limit.toFixed(2)+' 个百分点')+'</summary>仅比较同口径、连续两期均披露且至少一期占比达到 5% 的证券。取该机构此前最多 8 个可比区间内，符合条件的绝对权重变化的第 90 百分位，向上取至两位小数，最低 2、最高 5 个百分点。少于 20 条样本时用 5 个百分点。首次披露、缺失和口径切换不标点。外部事件按上期末之后至本期末归集，含美联储至少 50 基点的利率变动及选定市场事件，不代表调仓原因。</details>';
 chart.onpointerover=chart.onfocusin=e=>{if(e.target.dataset.move)tip.textContent=e.target.dataset.move};
 chart.onpointerleave=chart.onfocusout=()=>{tip.textContent=hint};
 chart.onkeydown=e=>{if(e.target.dataset.move&&['Enter',' '].includes(e.key)){e.preventDefault();e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}))}};
 $('holdscope').textContent='默认将确认清仓或现金收购后原证券消失的当期连至 0%。勾选后，另将 13F 未列且交易记录标记全部退出的当期显示为 0%，不代表实际持股必为零。虚线分隔不同口径，悬停查看断点原因。';
 const top=r.p[0];let desc=ark?(r.scope==='N-PORT'?'N-PORT 已匹配股票合计占净资产 '+wfmt(r.mapped):'ARK 官方日持仓'):(r.scope==='psi'?'Pershing Square Inc. 合并 13F':'机构 13F')+(r.amend.length&&$('mode').value==='revised'?'（含后续修订）':'（首报）');
 const reportScope=options.names
  ? esc(firmNames[firm])+' · '+esc(desc)+(r.f?' · 首报 '+r.f:'')+'　'+(prior?link(prior.url,'上期申报')+'　':'')+link(r.url,'本期披露')
  : '<b>'+r.d+'　'+esc(firmNames[firm])+'</b>　'+esc(desc)+'。首位 '+esc(top.s)+' 占 '+wfmt(top.w)+'。'+(r.f?' 首报披露于 '+r.f+'。':'')+' '+link(r.url,'原始来源');
 $('holdmeta').innerHTML=reportScope+(r.amend.length?'　后续修订：'+r.amend.map(a=>link(a.url,a.d)).join('、'):'')+(firm==='psh'&&r.d==='2026-09-30'?'　'+link('https://www.sec.gov/Archives/edgar/data/2026053/000117266126005426/0001172661-26-005426-index.htm','二季度补报')+'显示 PS 在二、三季度均为 184,289,699 股。':'')+(scopeBreak?'　<b>'+scopeNote(firm)+'</b>':'');
 const cur=new Map(r.p.map(p=>[p.id,p])),old=new Map((prior?.p||[]).map(p=>[p.id,p]));
 const data=[...new Set([...cur.keys(),...old.keys()])].map(id=>{
  const a=cur.get(id),b=old.get(id),now=holdingPoint(firm,rr,snap,id),before=prior?holdingPoint(firm,rr,snap-1,id):null;
  const w=now.w,prev=before?.w,delta=w!=null&&prev!=null&&!scopeBreak?w-prev:null;
  const q=a?.q??(['confirmed','merger'].includes(now.exit)?0:null),pq=b?.q??(['confirmed','merger'].includes(before?.exit)?0:null);
  return{id,a,b,w,prev,delta,q,reason:now.reason,dq:q!=null&&pq!=null&&!scopeBreak?q-pq:null}});
 data.sort((a,b)=>$('sort').value==='move'?(Math.abs(b.delta??0)-Math.abs(a.delta??0))||((b.w??-1)-(a.w??-1)):((b.w??-1)-(a.w??-1)));
 $('positions').innerHTML=data.map(v=>{const p=v.a||v.b;return '<tr><td><b>'+esc(p.s)+'</b> '+(p.n!==p.s?'<span class="scope">'+esc(p.n)+'</span>':'')+(v.reason?'<small class="gap-row">'+esc(v.reason)+'</small>':'')+'</td><td>'+wfmt(v.prev)+'</td><td>'+wfmt(v.w)+'</td><td>'+diff(v.delta)+'</td><td>'+(v.q==null?'—':v.q.toLocaleString('en-US'))+'</td><td>'+diff(v.dq,0)+'</td></tr>'}).join('');
 $('holdnote').textContent=(prior?'上期持仓截至 '+prior.d+'。':'本期是样本内首份报告。')+(ark?'历史 N-PORT 镜像仅提供已匹配股票权重。缺项和未提供的股数以 — 标示。':'未列且不能确认的仓位显示 —。数量未经拆股调整。');
}
function eventDetail(){
 const e=D.events[selectedEvent],day=e[0],month=short(day),obs=D.series.spy.pts,idx=obs.findIndex(p=>short(p[0])===month);
 const start=obs[idx-1][0],end=obs[idx+2][0];
 let s='<div class="overline">'+day+'</div><h3>'+esc(e[1])+'</h3><p>'+esc(e[2])+' '+link(e[3],'事件出处')+'</p><h4>同期投资表现</h4><p class="hint">三个月窗口从 '+start+' 至 '+end+'，包含事件发生前的当月交易日。</p><div class="tablewrap"><table><thead><tr><th>序列</th><th>'+month+' 当月收益</th><th>当月末回撤</th><th>含当月三个月累计</th></tr></thead><tbody>';
 for(const k of Object.keys(options.names||cfg).filter(k=>cfg[k])){const c=cfg[k],p=D.series[k].pts;const m=k==='psh'?D.series[k].officialMTD[p[idx][0]]:p[idx][3];if(p[idx+2]==null||p[idx-1]==null)continue;s+='<tr><td>'+esc(options.names?.[k]||c[0])+(options.names&&k==='duq'?'（模拟）':'')+'</td><td>'+pct(m)+'</td><td>'+pct(p[idx][2])+'</td><td>'+pct((1+p[idx+2][1])/(1+p[idx-1][1])-1)+'</td></tr>'}
 s+='</tbody></table></div><h4>按持仓日期对照第一大持仓</h4><p class="hint">后两列按持仓日选取，并含事后修订。首列只取事件日前已公开的最近一期首次申报。点击快照可查看完整持仓表。</p><div class="tablewrap"><table><thead><tr><th>机构</th><th>事前已披露 · 持仓日</th><th>事件前最近快照</th><th>事件后首份快照</th></tr></thead><tbody>';
 const cell=(k,r,mode)=>r?'<button class="snapshot" data-jump="'+k+'" data-day="'+r.d+'" data-mode="'+mode+'">'+esc(r.d+'　'+r.p[0].s+' '+wfmt(r.p[0].w))+'</button>':'样本尚无快照';
 for(const [k,n] of Object.entries(firmNames)){const rr=D.reports[k],known=rr.filter(r=>r.f&&r.f<day).at(-1),hist=rr.map(r=>r.revised?{...r,p:r.revised}:r),before=hist.filter(r=>r.d<day).at(-1),after=hist.find(r=>r.d>=day);s+='<tr><td>'+(options.names?esc(options.names[k])+' <small>'+esc(n)+'</small>':n)+'</td><td>'+cell(k,known,'original')+'</td><td>'+cell(k,before,'revised')+'</td><td>'+cell(k,after,'revised')+'</td></tr>'}
 $('edetail').innerHTML=s+'</tbody></table></div>';
 options.onEvent?.($('edetail'));
}
function setEvent(i,scroll){selectedEvent=Number(i);$('event').value=i;eventDetail();renderPerf();if(scroll)reveal('events')}
$('leg').innerHTML=Object.entries(cfg).map(([k,v])=>'<label><input type="checkbox" data-series="'+k+'" checked>'+sw(k)+esc(v[0])+'</label>').join('');
$('metrics').innerHTML=Object.entries(cfg).map(([k,v])=>{const r=D.series[k];return '<tr><td>'+sw(k)+'<b>'+esc(v[0])+'</b> <span class="scope">'+esc(v[2])+'</span></td><td>'+pct(r.total)+'</td><td>'+pct(r.dd)+'</td><td>'+short(r.peak)+' → '+short(r.trough)+'</td><td>'+(r.daily?pct(r.daily.dd):'仅月末观测')+'</td></tr>'}).join('');
$('leg').onchange=e=>{const k=e.target.dataset.series;if(e.target.checked)active.add(k);else if(active.size>1)active.delete(k);else e.target.checked=true;renderPerf()};$('marks').onchange=()=>{renderPerf();renderHold()};
$('firms').innerHTML=Object.entries(firmNames).map(([k,v])=>'<button data-firm="'+k+'">'+v+'</button>').join('');
$('firms').onclick=e=>{if(e.target.dataset.firm){changeFirm(e.target.dataset.firm);changed('hold')}};
$('reported-zero').onchange=()=>renderHold();
$('mode').onchange=()=>{const i=snap;changeFirm(firm);snap=i;$('period').value=i;renderHold();changed('hold')};
$('period').onchange=e=>{snap=+e.target.value;renderHold();changed('hold')};$('hc').onclick=e=>{if(e.target.dataset.report!=null){snap=+e.target.dataset.report;$('period').value=snap;renderHold();if(e.target.dataset.move)$('move-tip').textContent=e.target.dataset.move;changed('hold')}};
$('security').onchange=e=>{sec=e.target.value;renderHold()};$('sort').onchange=renderHold;
$('event').innerHTML=D.events.map((e,i)=>opt(i,e[0]+' · '+e[1])).join('');$('event').onchange=e=>{setEvent(e.target.value,false);changed('events')};
root.addEventListener('click',e=>{const b=e.target.closest('[data-event]');if(b)setEvent(b.dataset.event,true);const jump=e.target.closest('[data-jump]');if(jump){$('mode').value=jump.dataset.mode;changeFirm(jump.dataset.jump);snap=D.reports[firm].findIndex(r=>r.d===jump.dataset.day);$('period').value=snap;renderHold();reveal('hold')}});
root.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('g[data-event]')){e.preventDefault();setEvent(e.target.dataset.event,true)}});
function atlas(){$('atlasevents').innerHTML=$('eventkey').innerHTML;const grid=$('atlasgrid');grid.innerHTML='';for(const [k,n] of Object.entries(firmNames)){const box=document.createElement('div');box.className='frame';box.innerHTML='<h3>'+n+'</h3><div class="chips"></div><svg class="graph"></svg>';grid.append(box);holdingChart(box.querySelector('svg'),box.querySelector('.chips'),k,D.reports[k].length-1,'',true)}}
changeFirm(firm);setEvent(1,false);
function openAtlas(){if(location.hash==='#atlas'){$('atlas').style.display='block';atlas();$('atlas').scrollIntoView()}}
if(!options.onNavigate){openAtlas();window.addEventListener('hashchange',openAtlas)}
function resize(){
 if(perfLW){if((!perfLW.fitted||perfLW.narrow!==(innerWidth<600))&&perfLW.a.clientWidth)renderPerf()}else if($('ret').getBoundingClientRect().width)renderPerf();
 if(holdLW?holdLW.box.clientWidth:$('hc').getBoundingClientRect().width)renderHold();
 if($('atlas')?.style.display==='block')atlas();
}
window.addEventListener('resize',resize);
function restoreHold(key,day,mode){
 if(!Object.hasOwn(firmNames,key))return;
 const desiredMode=mode==='original'?'original':'revised';
 if(key!==firm || $('mode').value!==desiredMode){$('mode').value=desiredMode;changeFirm(key)}
 if(!day)return;
 const i=D.reports[key].findIndex(r=>r.d===day);
 if(i>=0 && i!==snap){snap=i;$('period').value=i;renderHold()}
}
return {resize,restoreHold,setEvent,holdingsFor,moveLimits,isMove};
}
