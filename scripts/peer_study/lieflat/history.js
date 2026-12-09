// Lieflat Charts, 4b4e75bde11cbef44263de769f3705db54bbb277.
// F17 Candlestick (wick/body), F3 Hairline Area and F2 Hairline Line, adapted
// from templates/basics-gallery.html. https://polyformproject.org/licenses/noncommercial/1.0.0/
function mountHoldingHistory(root, markets, reports, events, performance, embedded, options={}) {
  const {el,txt,tip}=MONO;
  const colors={paper:'#ffffff',ink:'#203f51',muted:'#536f7d',grid:'#e4eaeb',event:'#849aa7',up:'#c45247',down:'#298579',dd:'#b68942',wash:'#efe5d4',period:'#dce9ee',hold:'#315e77'};
  Object.assign(colors,options.chartColors);
  const names={duq:'Duquesne',psh:'Pershing Square',brk:'伯克希尔',ark:'ARKK'};
  const defaults={duq:'NTRA',psh:'UBER',brk:'AAPL',ark:'TSLA'};
  const representative={brk:'BRK-B',ark:'ARKK'};
  const namespace='http://www.w3.org/2000/svg',ms=86400000,time=d=>Date.parse(d+'T00:00:00Z');
  const first=time('2019-12-01'),last=time('2026-12-07');
  const fmt=(n,places=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:places,maximumFractionDigits:places});
  const signed=(n,places=2)=>n==null?'—':(n>0?'+':'')+fmt(n,places);
  const dayfmt=t=>new Date(t).toISOString().slice(0,10);
  const middle=d=>(time(d.slice(0,7)+'-01')+Date.UTC(+d.slice(0,4),+d.slice(5,7),1))/2;
  const products={duq:'前三大持仓模拟',psh:'PSH 费后净值',brk:'BRK.B 复权股价',ark:'ARKK 复权市价'};
  const actionCases=/*__CASES__*/;
  let firm='duq',selectedDay='',version='revised',security='',measure='weight',quoteMode='stock',cursor=null;
  root.classList.add('lf-history');
  root.innerHTML='<div class="lf-controls"><label data-for="firm">机构 <select data-id="firm"></select></label><label>持仓证券 <select data-id="stock"></select></label><label>上图 <select data-id="quote"><option value="stock">所选股票行情</option><option value="fund">机构表现</option></select></label><label>持仓指标 <select data-id="measure"><option value="weight">权重</option><option value="quantity">申报数量</option></select></label><label data-for="version">持仓口径 <select data-id="version"><option value="revised">含后续修订</option><option value="original">仅看首报</option></select></label><button class="lf-save" type="button">导出当前图 PNG</button></div><svg class="lf-figure" role="img" tabindex="0"></svg><div class="lf-foot"><div class="lf-readout" aria-live="polite"></div><div class="lf-source"></div><div class="lf-status" role="status"></div></div>';
  const field=id=>root.querySelector('[data-id="'+id+'"]');
  const evidenceLink=document.createElement('a');
  const base=options.assetBase||'';
  evidenceLink.href=base+'调仓与后续收益.html';evidenceLink.textContent='调仓与收益归因 ↗';
  if(base){evidenceLink.target='_blank';evidenceLink.rel='noreferrer';}
  evidenceLink.style.cssText='font-size:13px;color:#315e77';
  root.querySelector('.lf-controls').insertBefore(evidenceLink,root.querySelector('.lf-save'));
  const casesLink=evidenceLink.cloneNode(false);
  casesLink.href=options.onNavigate?'#peers/cases':base+'调仓案例图集.html';casesLink.textContent='六张调仓案例图 ↗';
  if(options.onNavigate)casesLink.onclick=e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();options.onNavigate('cases',firm)}};
  root.querySelector('.lf-controls').insertBefore(casesLink,evidenceLink);
  const svg=root.querySelector('svg'),readout=root.querySelector('.lf-readout'),source=root.querySelector('.lf-source');
  // ---- 交互版（嵌在观仓里、有 LightweightCharts 时）：价格 / 回撤 / 持仓三层联动 ----
  const PLW=typeof PEER_LW!=='undefined'&&PEER_LW.LWC?PEER_LW:null;
  let lwWrap=null,lw=null,lwKey='',lwInfo=null;
  if(PLW){
    svg.style.display='none';
    lwWrap=document.createElement('div');lwWrap.className='lf-lw';
    lwWrap.innerHTML='<div class="lf-head"><h3></h3><p></p></div><div class="lf-stack"></div><div class="lf-study"></div><div class="lf-events"></div>';
    svg.after(lwWrap);
  }
  function renderLW(ctx){
    const {symbol,isCandle,isWeight,unit,unitLabel,scaleUnit,study,list,actualDate}=ctx,P=PLW,esc=P.esc;
    const byMonth=new Map(plotted.map(r=>[r[0].slice(0,7),r[0]])),at=d=>byMonth.get(d.slice(0,7))||d;
    lwWrap.querySelector('.lf-head h3').textContent=names[firm]+' · '+symbol+' 持仓变化';
    lwWrap.querySelector('.lf-head p').textContent=quoteName+(isCandle?' 月 K 线（美元复权，对数轴，红涨绿跌）':' 月末财富指数（起点 100）')+' · 行情至 2026-11 · 持仓至 '+actualDate;
    const holdTimes=[],holdPts=[];let prev=null;
    holds.forEach(p=>{const t=at(p.date),v=p[unit];
      if(prev&&prev.scope!==p.scope){const d=new Date(time(t)-ms).toISOString().slice(0,10);if(d>at(prev.date)){holdTimes.push(d);holdPts.push({time:d})}}
      holdTimes.push(t);holdPts.push(v==null?{time:t}:{time:t,value:v/scaleUnit});prev=p});
    const evAt=new Map();events.forEach((e,i)=>{const t=at(e[0]);(evAt.get(t)||evAt.set(t,[]).get(t)).push(i)});
    const times=[...new Set([...plotted.map(r=>r[0]),...holdTimes,...events.map(e=>at(e[0]))])].sort();
    const key=[firm,security,version,measure,currentIsStock,root.clientWidth].join('|');
    if(!lw||lwKey!==key){
      const mobile=root.clientWidth<680,stack=lwWrap.querySelector('.lf-stack');
      lw=P.lwStack(stack,[{h:mobile?210:300},{h:mobile?64:86,label:(currentIsStock?symbol:quoteName)+' 回撤',hint:'比之前的最高点跌了多少'},{h:mobile?90:120,label:names[firm]+' 持有的 '+symbol,hint:isWeight?'占组合权重 %':'申报数量（万）'}],{
        onMove:t=>{
          const i=plotted.findIndex(r=>r[0]===t),r=plotted[i],pr=plotted[i-1],rows=[];
          if(r){const chg=pr?(r[4]/pr[4]-1)*100:null;
            rows.push([isCandle?'收盘':'净值',fmt(r[4]),'',colors.ink]);
            if(chg!=null)rows.push(['当月',(chg>0?'+':'')+fmt(chg,1)+'%',chg>=0?'up':'down']);
            rows.push(['回撤',r[5]>-0.05?'新高':fmt(r[5],1)+'%','']);}
          const h=holds.filter(v=>at(v.date)<=t).at(-1),hp=h?holds[holds.indexOf(h)-1]:null;
          if(h){const v=h[unit],pv=hp&&hp.scope===h.scope?hp[unit]:null,d=v!=null&&pv!=null?v-pv:null;
            rows.push(['持仓 · '+h.date,v==null?'未匹配':isWeight?fmt(v)+'%':fmt(v,0),'',colors.hold]);
            if(d!=null)rows.push(['比上期',isWeight?signed(d)+' 个百分点':signed(d,0),d>0?'up':d<0?'down':'']);
            if(isWeight&&h.q!=null&&hp&&hp.q!=null&&hp.scope===h.scope)rows.push(['股数变化',signed(h.q-hp.q,0),'']);}
          const ev=(evAt.get(t)||[]).map(j=>'<span><b>E'+(j+1)+'</b> '+esc(events[j][1])+'</span>').join('');
          return P.tipHtml(t.slice(0,4)+' 年 '+(+t.slice(5,7))+' 月',h&&h.file?'首报 '+h.file:'',rows,ev+(ev?'':'')+'<small>点持仓层的圆点可切换到那一期</small>');
        },
        onClick:(t,pane)=>{const js=evAt.get(t);if(pane===0&&js){window.open(events[js[0]][3],'_blank','noreferrer');return}
          const h=holds.filter(v=>at(v.date)<=t).at(-1);if(h&&api.onPick)api.onPick(h.date)}
      });
      lwKey=key;const [cp,cd,ch]=lw.charts,T=lw.theme;lw.setTimes(times);
      cp.priceScale('right').applyOptions({mode:1});
      if(isCandle){lw.price=cp.addCandlestickSeries({upColor:colors.up,downColor:colors.down,wickUpColor:colors.up,wickDownColor:colors.down,borderVisible:false,priceLineVisible:false});
        lw.price.setData(plotted.filter(r=>r[1]!=null).map(r=>({time:r[0],open:r[1],high:r[2],low:r[3],close:r[4]})))}
      else{lw.price=cp.addLineSeries({color:colors.hold,lineWidth:2,priceLineVisible:false});lw.price.setData(plotted.map(r=>({time:r[0],value:r[4]})))}
      const dd=cd.addBaselineSeries({baseValue:{type:'price',price:0},topLineColor:'transparent',topFillColor1:'transparent',topFillColor2:'transparent',bottomLineColor:colors.dd,bottomFillColor1:colors.dd+'55',bottomFillColor2:colors.dd+'10',lineWidth:2,priceLineVisible:false,lastValueVisible:false,priceFormat:{type:'custom',minMove:.1,formatter:v=>v.toFixed(0)+'%'}});
      dd.setData(plotted.map(r=>({time:r[0],value:r[5]})));
      if(study){
        const a=at(firm==='ark'&&symbol==='COIN'?'2021-04-14':study.prior),b=at(study.asof),c=at(study.end);
        const band=ch.addHistogramSeries({priceScaleId:'band',priceLineVisible:false,lastValueVisible:false});
        ch.priceScale('band').applyOptions({visible:false,scaleMargins:{top:0,bottom:0}});
        band.setData(times.map(t=>t>=a&&t<b?{time:t,value:1,color:colors.period}:t>=b&&t<=c?{time:t,value:1,color:colors.wash}:{time:t}));
      }
      lw.hold=ch.addLineSeries({color:colors.hold,lineWidth:2,pointMarkersVisible:true,pointMarkersRadius:3,priceLineVisible:false,lastValueVisible:false,priceFormat:{type:'custom',minMove:.01,formatter:v=>fmt(v,isWeight?1:0)+(isWeight?'%':'')}});
      lw.hold.setData(holdPts);
      lw.fit();
    }
    const T=lw.theme;
    lw.price.setMarkers(events.map((e,i)=>({time:at(e[0]),position:'aboveBar',shape:'square',size:.5,color:T.mut,text:'E'+(i+1)})).filter(m=>times.includes(m.time)).sort((a,b)=>a.time<b.time?-1:1));
    const sel=holds.find(p=>p.date===selectedDay);
    lw.hold.setMarkers(sel&&sel[unit]!=null?[{time:at(sel.date),position:'inBar',shape:'circle',size:1.5,color:colors.hold}]:[]);
    const ix=holds.findIndex(p=>p.date===selectedDay),cur=holds[ix],pre=holds[ix-1];
    let sum='';
    if(cur&&pre&&cur.scope===pre.scope&&cur[unit]!=null&&pre[unit]!=null){const d=cur[unit]-pre[unit];sum='<b>'+pre.date+' → '+cur.date+'</b>　'+(isWeight?fmt(pre.w)+'% → '+fmt(cur.w)+'%（'+signed(d)+' 个百分点）':fmt(pre.q,0)+' → '+fmt(cur.q,0))+(isWeight&&cur.q!=null&&pre.q!=null?'　股数 '+signed(cur.q-pre.q,0):'')}
    lwWrap.querySelector('.lf-study').innerHTML=(sum?'<span class="lf-sum">'+sum+'</span>':'')+(study?'<span><i style="background:'+colors.period+'"></i>'+(firm==='ark'?'上市至持仓确认':'调仓确认区间')+'</span><span><i style="background:'+colors.wash+'"></i>后续观察期</span><span>披露日 '+study.filed+'</span>':'');
    lwWrap.querySelector('.lf-events').innerHTML=events.map(([d,n,desc,url],i)=>'<a href="'+esc(url)+'" target="_blank" rel="noreferrer" title="'+esc(desc)+'"><small>E'+(i+1)+'　'+d+'</small>'+esc(n)+'</a>').join('');
    readout.textContent='鼠标移到图上看每个月的价格、回撤和当时的持仓 · 拖动平移 · 双指捏合或 ⌘/Ctrl + 滚轮缩放 · 双击复位 · 点持仓圆点切换报告期';
  }
  function option(parent,value,label){const o=document.createElement('option');o.value=value;o.textContent=label;parent.append(o);return o}
  Object.entries(names).forEach(([k,n])=>option(field('firm'),k,n));
  root.querySelector('[data-for=firm]').hidden=embedded;
  let plotted=[],holds=[],xAt,projection,drawCursor,cursorLimits,quoteName,currentIsStock;
  function getReports(){return reports[firm].map(r=>version==='revised'&&r.revised?{...r,p:r.revised}:r)}
  function populate() {
    const all=new Map();getReports().forEach(r=>r.p.forEach(p=>all.set(p.id,p)));
    const selector=field('stock');selector.replaceChildren();
    const groups=[true,false].map(has=>{const g=document.createElement('optgroup');g.label=has?'可对照股票月 K 线':'可对照机构表现';selector.append(g);return g});
    const positions=[...all.values()].sort((a,b)=>a.s.localeCompare(b.s));
    for(const p of positions)option(groups[markets[p.s]?0:1],p.id,p.s+(p.s===p.n?'':' · '+p.n));
    if(!all.has(security))security=(positions.find(p=>p.s===defaults[firm])||positions[0]).id;
    selector.value=security;field('firm').value=firm;field('version').value=version;
    root.querySelector('[data-for=version]').hidden=embedded||firm==='ark';
  }
  function makeLink(url,label){const a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noreferrer';a.textContent=label+' ↗';return a}
  function render() {
    const list=getReports();
    const securityRow=list.flatMap(r=>r.p).find(p=>p.id===security);
    if(!securityRow)return;
    const symbol=securityRow.s,hasPrice=Boolean(markets[symbol]);
    field('quote').options[0].disabled=!hasPrice;
    field('quote').value=hasPrice?quoteMode:'fund';
    currentIsStock=field('quote').value==='stock';
    const quoteSymbol=currentIsStock?symbol:representative[firm];
    const isCandle=Boolean(quoteSymbol);
    quoteName=currentIsStock?symbol:products[firm];
    plotted=isCandle?markets[quoteSymbol]:performance[firm].pts.map(p=>[p[0],null,null,null,100*(1+p[1]),100*p[2]]);
    holds=list.filter(r=>time(r.d)>=first&&time(r.d)<=last).map(r=>{
      const p=r.p.find(s=>s.id===security);
      return {date:r.d,scope:r.scope,w:p?p.w:(firm==='ark'?null:0),q:p?p.q:(firm==='ark'?null:0),file:r.f,url:r.url,amend:version==='revised'?r.amend:[],present:Boolean(p)};
    });
    const unit=measure==='weight'?'w':'q',isWeight=unit==='w',unitLabel=isWeight?'权重':'申报数量';
    const scaleUnit=isWeight?1:10000;
    const actualDate=holds.at(-1).date;
    if(PLW){renderLW({symbol,isCandle,isWeight,unit,unitLabel,scaleUnit,study:actionCases.find(c=>c.firm===firm&&c.symbol===symbol),list,actualDate});sourceLinks(list,isCandle,quoteSymbol,hasPrice,isWeight);return}
    const W=Math.max(320,Math.round(root.clientWidth)),mobile=W<680,L=mobile?47:82,R=mobile?16:32,inner=W-L-R;
    const priceTop=mobile?144:147,priceBottom=mobile?319:394,ddTop=priceBottom+37,ddBottom=ddTop+(mobile?58:80);
    const stackedSummary=W<1010;
    const study=actionCases.find(c=>c.firm===firm&&c.symbol===symbol);
    const hTop=ddBottom+(stackedSummary?56:42),hBottom=hTop+(mobile?82:103),keyTop=hBottom+(study?85:59);
    const H=keyTop+(mobile?Math.ceil(events.length/2)*34+88:Math.ceil(events.length/(W<1000?3:4))*40+80);
    svg.replaceChildren();svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.style.height=H+'px';
    svg.setAttribute('font-family','Inter, PingFang SC, Microsoft YaHei, sans-serif');
    svg.setAttribute('aria-label',names[firm]+' · '+symbol+' 持仓变化，以及'+quoteName+'历史表现、月末回撤与历史事件');
    const text=(x,y,label,attr={})=>txt(svg,{x,y,fill:colors.ink,'font-size':mobile?10:12,'font-family':'Inter, PingFang SC, Microsoft YaHei, sans-serif',...attr},label);
    const line=(x1,y1,x2,y2,color,width=1,attrs={})=>el(svg,'line',{x1,y1,x2,y2,stroke:color,'stroke-width':width,...attrs});
    const x=t=>L+(t-first)/(last-first)*inner;
    xAt=x;projection=px=>first+(px-L)/inner*(last-first);
    el(svg,'rect',{width:W,height:H,fill:colors.paper});
    const title=names[firm]+' · '+symbol+' 持仓变化';
    const heading=text(L,35,title,{'font-size':mobile?23:33,'font-weight':600});
    if(heading.getComputedTextLength()>inner){
      let visible=title;
      while(visible.length>1&&heading.getComputedTextLength()>inner){visible=visible.slice(0,-1);heading.textContent=visible+'…'}
      tip(heading,title);
    }
    text(L,60,quoteName+(isCandle?'　历史月 K 线 · 美元复权 · 对数轴':'　月末财富指数 · 起点 100 · 对数轴'),{'font-size':mobile?11:15,fill:colors.muted});
    text(L,82,'行情至 2026-11　／　持仓至 '+actualDate+(mobile?'':'　／　事件编号见图下'),{'font-size':mobile?10:13,fill:colors.muted});
    const leftTitle=(y,t)=>text(L,y,t,{fill:colors.muted,'font-weight':600,'font-size':mobile?10:12});
    leftTitle(priceTop-9,isCandle?'复权价格（美元） · 红涨绿跌':'财富指数 · 月末观测');
    const positive=plotted.flatMap(row=>[row[2]??row[4],row[3]??row[4]]);
    const lo=Math.min(...positive),hi=Math.max(...positive),span=Math.max(.12,Math.log(hi/lo));
    const floor=Math.log(lo)-.08*span,ceil=Math.log(hi)+.08*span;
    const priceY=v=>priceBottom-(Math.log(v)-floor)/(ceil-floor)*(priceBottom-priceTop);
    let ticks=[];for(let e=Math.floor(floor/Math.LN10);e<=Math.ceil(ceil/Math.LN10);e++)for(const a of [1,2,5]){const v=a*Math.pow(10,e);if(Math.log(v)>=floor&&Math.log(v)<=ceil)ticks.push(v)}
    if(ticks.length<2)ticks=[lo,Math.sqrt(lo*hi),hi];if(ticks.length>7)ticks=ticks.filter((_,i)=>i%2===0);
    const grid=(y,label)=>{line(L,y,W-R,y,colors.grid);text(L-7,y+4,label,{'text-anchor':'end',fill:colors.muted})};
    ticks.forEach(v=>grid(priceY(v),v<1?fmt(v,2):fmt(v,v<10?1:0)));
    [priceBottom,ddBottom,hBottom].forEach(y=>line(L,y,W-R,y,colors.ink,.85));
    const tiers=[-Infinity,-Infinity,-Infinity];
    events.forEach(([date,name,desc,url],i)=>{
      const xx=x(time(date));let tier=tiers.findIndex(v=>xx-v>(mobile?22:38));if(tier<0)tier=2;tiers[tier]=xx;
      [[priceTop,priceBottom],[ddTop,ddBottom],[hTop,hBottom]].forEach(([a,b])=>line(xx,a,xx,b,colors.event,.8,{'stroke-dasharray':'2 3'}));
      const anchor=el(svg,'a',{href:url,target:'_blank','aria-label':date+' '+name});
      el(anchor,'rect',{x:xx-10,y:priceTop-46-tier*13,width:20,height:17,fill:'transparent'});
      txt(anchor,{x:xx,y:priceTop-32-tier*13,'text-anchor':'middle','font-size':mobile?10:13,fill:colors.ink},'E'+(i+1));
      tip(anchor,date+' '+name+' · '+desc);
    });
    // F17: each month contributes one true high/low wick and one open/close body.
    const candleWidth=Math.max(1.3,inner/85*.62);
    if(isCandle)plotted.forEach(([day,o,h,l,c],i)=>{
      if(o==null)return;
      const cx=x(middle(day)),rising=c>=o,ink=rising?colors.up:colors.down;
      line(cx,priceY(h),cx,priceY(l),ink,mobile?.65:1,{'class':'lf-enter',style:'--delay:'+Math.min(i*7,400)+'ms'});
      const yT=priceY(Math.max(o,c)),yB=priceY(Math.min(o,c));
      const body=el(svg,'rect',{x:cx-candleWidth/2,y:yT,width:candleWidth,height:Math.max(.9,yB-yT),rx:.5,fill:ink,'class':'lf-enter',style:'--delay:'+Math.min(i*7,400)+'ms','data-month':day});
      tip(body,day.slice(0,7)+' 开 '+fmt(o)+'　高 '+fmt(h)+'　低 '+fmt(l)+'　收 '+fmt(c));
    });else{
      const points=plotted.map(r=>[x(time(r[0])),priceY(r[4])]);
      el(svg,'path',{d:'M'+points.map(p=>p.join(' ')).join(' L'),fill:'none',stroke:colors.hold,'stroke-width':1.9});
    }
    leftTitle(ddTop-8,(currentIsStock?symbol:quoteName)+' 月末回撤（%）');
    const maxDD=Math.max(10,Math.ceil(-Math.min(...plotted.map(r=>r[5]))/10)*10);
    const ddY=v=>ddTop-v/maxDD*(ddBottom-ddTop);
    grid(ddTop,'0');grid(ddY(-maxDD/2),'−'+maxDD/2);text(L-7,ddBottom+3,'−'+maxDD,{'text-anchor':'end',fill:colors.muted});
    const ds=plotted.map(r=>[x(time(r[0])),ddY(r[5])]),path='M'+ds.map(p=>p.join(' ')).join(' L');
    el(svg,'path',{d:path+' L'+ds.at(-1)[0]+' '+ddTop+' L'+ds[0][0]+' '+ddTop+' Z',fill:colors.wash});
    ds.forEach(([px,py])=>line(px,ddTop,px,py,colors.dd,.4,{opacity:.16}));
    el(svg,'path',{d:path,fill:'none',stroke:colors.dd,'stroke-width':1.65});
    leftTitle(hTop-(stackedSummary?23:9),names[firm]+' 披露的 '+symbol+' '+unitLabel+(isWeight?'（%）':'（万单位，按申报原值）'));
    if(study){
      for(const [a,b,color] of [[firm==='ark'&&symbol==='COIN'?'2021-04-14':study.prior,study.asof,colors.period],[study.asof,study.end,colors.wash]]){
        el(svg,'rect',{x:x(time(a)),y:hTop,width:x(time(b))-x(time(a)),height:hBottom-hTop,fill:color,opacity:.85});
      }
      const disclose=x(time(study.filed));
      line(disclose,hTop,disclose,hBottom,colors.ink,1.25,{'stroke-dasharray':'3 2'});
      const ky=hBottom+43;
      el(svg,'rect',{x:L,y:ky-9,width:10,height:10,fill:colors.period});
      text(L+14,ky,firm==='ark'?'上市至持仓确认':'调仓确认区间',{'font-size':mobile?9:12});
      const key2=L+(mobile?82:112);
      el(svg,'rect',{x:key2,y:ky-9,width:10,height:10,fill:colors.wash});
      text(key2+14,ky,'后续观察期',{'font-size':mobile?9:12});
      text(key2+(mobile?79:111),ky,'┆ 披露 '+study.filed,{'font-size':mobile?9:12});
    }
    const ix=holds.findIndex(p=>p.date===selectedDay),current=holds[ix],previous=holds[ix-1];
    if(current&&previous&&current.scope===previous.scope&&current[unit]!=null&&previous[unit]!=null){
      const delta=current[unit]-previous[unit];
      const summary=isWeight?fmt(previous.w)+'% → '+fmt(current.w)+'%  ('+signed(delta)+' 个百分点)':fmt(previous.q,0)+' → '+fmt(current.q,0);
      const extra=isWeight&&current.q!=null&&previous.q!=null?'  ·  数量变化 '+signed(current.q-previous.q,0):'';
      text(stackedSummary?L:W-R,hTop-8,(mobile?'':previous.date+' → '+current.date+'　')+summary+(mobile?'':extra),
        {'text-anchor':stackedSummary?'start':'end',fill:colors.hold,'font-size':mobile?9:11,'font-weight':600});
    }
    const observed=holds.filter(p=>p[unit]!=null),vmax=Math.max(0,...observed.map(p=>p[unit]/scaleUnit));
    const pow=10**Math.floor(Math.log10(vmax||1)),hh=([1,2,4,5,8,10].find(a=>a*pow>=vmax)||10)*pow;
    const hy=v=>hBottom-v/scaleUnit/hh*(hBottom-hTop);
    [0,hh/2,hh].forEach(v=>grid(hBottom-v/hh*(hBottom-hTop),fmt(v,v>0&&v<1?2:v%1?1:0)));
    let prev=null;
    holds.forEach(p=>{const val=p[unit];if(val==null){prev=null;return}const cx=x(time(p.date)),cy=hy(val);
      if(prev&&prev.scope===p.scope)line(x(time(prev.date)),hy(prev[unit]),cx,cy,colors.hold,1.35);
      const a=el(svg,'a',{href:p.url,target:'_blank','aria-label':p.date+' '+symbol+' 持仓申报'});
      el(a,'circle',{cx,cy,r:7,fill:'transparent'});
      el(a,'circle',{cx,cy,r:p.date===selectedDay?4.5:3,fill:p.present?colors.hold:colors.paper,stroke:colors.hold,'stroke-width':1.15});
      tip(a,p.date+'　'+symbol+'　'+unitLabel+' '+(isWeight?fmt(val)+'%':fmt(val,0))+(p.file?'　首报 '+p.file:''));
      prev=p;
    });
    if(!observed.length)text((W+L-R)/2,hTop+36,'该证券的历史申报数量缺失',{'text-anchor':'middle',fill:colors.muted});
    const yearlyStep=W<500?2:1;
    for(let y=2020;y<=2026;y+=yearlyStep){const xx=x(time(y+'-01-01'));line(xx,hBottom,xx,hBottom+5,colors.ink);text(xx,hBottom+19,String(y),{'text-anchor':'middle',fill:colors.ink})}
    const cols=mobile?2:W<1000?3:4,cellWidth=inner/cols;
    events.forEach(([date,n,desc,url],i)=>{
      const xx=L+(i%cols)*cellWidth,yy=keyTop+Math.floor(i/cols)*(mobile?34:40);
      const a=el(svg,'a',{href:url,target:'_blank','aria-label':date+' '+n});
      txt(a,{x:xx,y:yy,fill:colors.muted,'font-size':mobile?9:11},'E'+(i+1)+'　'+date);
      txt(a,{x:xx,y:yy+15,fill:colors.ink,'font-weight':600,'font-size':mobile?10:13},n);tip(a,desc);
    });
    const foot=keyTop+Math.ceil(events.length/cols)*(mobile?34:40)+5;
    text(L,foot,'回撤以样本内月末收盘高点为基准。持仓圆点按报告期末排列。',{fill:colors.muted,'font-size':mobile?9:11});
    text(L,foot+17,(firm==='ark'?'ARKK 季报仅含成功匹配的股票，缺项留空。':'机构持仓按 13F 非期权披露范围计算。')+(mobile?'':'　连接线用于对照相邻快照。'),{fill:colors.muted,'font-size':mobile?9:11});
    text(L,foot+34,(mobile?'来源　SEC · ARK / PSH · Yahoo Finance':'来源　SEC 13F / N-PORT · 13F.info · TickerInside · ARK / PSH · Yahoo Finance'),{fill:colors.muted,'font-size':mobile?9:11});
    const cross=line(0,priceTop,0,hBottom,colors.ink,.85,{'stroke-dasharray':'4 4',visibility:'hidden','pointer-events':'none','data-cursor':'1'});
    cursorLimits=[L,W-R];
    drawCursor=t=>{const xx=x(t);cross.setAttribute('x1',xx);cross.setAttribute('x2',xx);cross.setAttribute('visibility','visible')};
    source.replaceChildren();
    const marketUrl=isCandle?'https://finance.yahoo.com/quote/'+encodeURIComponent(quoteSymbol)+'/history/':firm==='psh'?'https://pershingsquareholdings.com/performance/nav/':list.at(-1).url;
    source.append(makeLink(marketUrl,isCandle?'历史行情':quoteName),makeLink((list.find(r=>r.d===selectedDay)||list.at(-1)).url,'持仓原文'));
    if(embedded){const a=makeLink(base+'持仓变化图.html','打开独立图表');source.append(a)}
    if(!isCandle){source.append(document.createTextNode(firm==='duq'?'模拟按首次披露后前三大非期权持仓构建。':'PSH 采用官方费后月末收益。'))}
    if(!hasPrice)source.append(document.createTextNode('该证券本版仅收录持仓。上方同步展示机构表现。'));
    if(firm==='ark')source.append(document.createTextNode('季度股数缺失，最新日表可查申报数量。'));
    if(!isWeight)source.append(document.createTextNode('数量按申报原值列示，跨期比较须考虑拆股。'));
    readout.textContent='移动指针或使用左右方向键核对月行情和最近报告期的持仓。点击持仓圆点或事件编号可查原文。';
    if(cursor!=null)inspect(cursor);
  }
  function sourceLinks(list,isCandle,quoteSymbol,hasPrice,isWeight){
    source.replaceChildren();
    const marketUrl=isCandle?'https://finance.yahoo.com/quote/'+encodeURIComponent(quoteSymbol)+'/history/':firm==='psh'?'https://pershingsquareholdings.com/performance/nav/':list.at(-1).url;
    source.append(makeLink(marketUrl,isCandle?'历史行情':quoteName),makeLink((list.find(r=>r.d===selectedDay)||list.at(-1)).url,'持仓原文'));
    if(embedded){source.append(makeLink(base+'持仓变化图.html','打开独立图表'))}
    if(!isCandle){source.append(document.createTextNode(firm==='duq'?'模拟按首次披露后前三大非期权持仓构建。':'PSH 采用官方费后月末收益。'))}
    if(!hasPrice)source.append(document.createTextNode('该证券本版仅收录持仓。上方同步展示机构表现。'));
    if(firm==='ark')source.append(document.createTextNode('季度股数缺失，最新日表可查申报数量。'));
    if(!isWeight)source.append(document.createTextNode('数量按申报原值列示，跨期比较须考虑拆股。'));
  }
  function inspect(t) {
    cursor=t;drawCursor(t);
    const row=plotted.find(r=>r[0].slice(0,7)===dayfmt(t).slice(0,7));
    const p=holds.filter(v=>time(v.date)<=t).at(-1);
    const prev=p?holds[holds.indexOf(p)-1]:null;
    let h='尚无持仓快照';
    if(p){
      const dw=prev?.scope===p.scope&&p.w!=null&&prev.w!=null?p.w-prev.w:null;
      const dq=prev?.scope===p.scope&&p.q!=null&&prev.q!=null?p.q-prev.q:null;
      h=p.date+' 持仓 '+(p.w==null?'未匹配':fmt(p.w)+'%')+'（变化 '+signed(dw)+' 个百分点） · 数量 '+fmt(p.q,0)+'（变化 '+signed(dq,0)+'）';
      if(p.file)h+=' · 首报 '+p.file;
      if(p.amend.length)h+=' · 修订 '+p.amend.map(a=>a.d).sort().at(-1);
    }
    const price=row?(row[1]==null?'月末 '+fmt(row[4]):'开 '+fmt(row[1])+'　高 '+fmt(row[2])+'　低 '+fmt(row[3])+'　收 '+fmt(row[4]))+'　回撤 '+fmt(row[5])+'%':'无当月行情';
    readout.textContent=dayfmt(t)+'　'+quoteName+'　'+price+'　｜　'+h;
  }
  svg.addEventListener('pointermove',e=>{if(!projection)return;const px=e.clientX-svg.getBoundingClientRect().left;if(px>=cursorLimits[0]&&px<=cursorLimits[1])inspect(projection(px))});
  svg.addEventListener('pointerleave',()=>{cursor=null;svg.querySelector('[data-cursor]')?.setAttribute('visibility','hidden')});
  svg.addEventListener('keydown',e=>{if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;e.preventDefault();
    let i=cursor==null?plotted.length-1:plotted.findIndex(r=>time(r[0])>=cursor);if(i<0)i=plotted.length-1;
    i=Math.max(0,Math.min(plotted.length-1,i+(e.key==='ArrowRight'?1:-1)));inspect(time(plotted[i][0]))});
  function select(key,day,mode){
    if(firm===key&&selectedDay===day&&version===mode)return;
    if(firm!==key){security='';quoteMode='stock'}
    firm=key;version=mode;selectedDay=day;cursor=null;populate();render();
  }
  field('firm').onchange=e=>select(e.target.value,reports[e.target.value].at(-1).d,version);
  field('stock').onchange=e=>{security=e.target.value;cursor=null;render()};
  field('measure').onchange=e=>{measure=e.target.value;render()};
  field('quote').onchange=e=>{quoteMode=e.target.value;render()};
  field('version').onchange=e=>select(firm,selectedDay,e.target.value);
  root.querySelector('.lf-save').onclick=async()=>{
    const status=root.querySelector('.lf-status');
    if(PLW&&lw){try{const blob=await lw.screenshot(lwWrap.querySelector('.lf-head h3').textContent,lwWrap.querySelector('.lf-head p').textContent),path=URL.createObjectURL(blob),a=document.createElement('a');a.href=path;a.download=names[firm]+'-'+field('stock').selectedOptions[0].text.split(' · ')[0]+'-月K回撤与持仓.png';a.click();setTimeout(()=>URL.revokeObjectURL(path),1500);status.textContent='已生成当前视图的 PNG。'}catch(err){status.textContent='当前浏览器未能导出 PNG。'}return}
    try{
      const clone=svg.cloneNode(true);clone.setAttribute('xmlns',namespace);clone.querySelector('[data-cursor]')?.remove();
      const vb=svg.viewBox.baseVal;clone.setAttribute('width',vb.width);clone.setAttribute('height',vb.height);clone.removeAttribute('style');
      const blob=new Blob([new XMLSerializer().serializeToString(clone)],{type:'image/svg+xml;charset=utf-8'}),url=URL.createObjectURL(blob);
      const canvas=document.createElement('canvas');canvas.width=2*vb.width;canvas.height=2*vb.height;
      try{const img=new Image();img.src=url;await img.decode();canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)}finally{URL.revokeObjectURL(url)}
      const output=await new Promise((ok,fail)=>canvas.toBlob(b=>b?ok(b):fail(new Error('png'))));
      const path=URL.createObjectURL(output),a=document.createElement('a');a.href=path;a.download=names[firm]+'-'+field('stock').selectedOptions[0].text.split(' · ')[0]+'-月K回撤与持仓.png';a.click();setTimeout(()=>URL.revokeObjectURL(path),1500);status.textContent='已生成当前视图的 PNG。';
    }catch(err){status.textContent='当前浏览器未能导出 PNG。可打开独立图表重试。'}
  };
  if(!embedded){
    const params=new URLSearchParams(location.search),requested=params.get('firm');
    if(Object.hasOwn(names,requested)){
      firm=requested;
      const position=getReports().flatMap(r=>r.p).find(p=>p.s===params.get('symbol'));
      if(position)security=position.id;
    }
  }
  const openedCase=!embedded&&security?actionCases.find(c=>c.firm===firm&&c.symbol===new URLSearchParams(location.search).get('symbol')):null;
  selectedDay=openedCase&&reports[firm].some(r=>r.d===openedCase.asof)?openedCase.asof:reports[firm].at(-1).d;populate();render();
  const api={select};
  let oldWidth=Math.round(root.clientWidth);new ResizeObserver(()=>{const width=Math.round(root.clientWidth);if(width!==oldWidth&&width>0){oldWidth=width;render()}}).observe(root);
  return api;
}
