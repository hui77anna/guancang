import {reveal} from './peer-motion.js';
// Responsive views of the same bars, holdings and dated evidence as the print figures.
import {LWC,lwStack,month,tipHtml,touchMode} from './peer-lw.js';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=(n,d=2)=>n.toLocaleString('zh-CN',{maximumFractionDigits:d});
const day=s=>Date.parse(s+'T00:00:00Z');
const monthMiddle=d=>(day(d.slice(0,7)+'-01')+Date.UTC(+d.slice(0,4),+d.slice(5,7),1))/2;
const path=pts=>pts.map(([x,y],i)=>(i?'L':'M')+x.toFixed(2)+' '+y.toFixed(2)).join(' ');
const views={price:'月 K 线',dd:'月末回撤',pos:'持仓记录'};
function external(url,label){return '<a target="_blank" rel="noreferrer" href="'+esc(url)+'">'+esc(label)+' ↗</a>'}

export function mountCaseView(panel,figures,base) {
  panel.innerHTML='<div class="card"><div class="titlebar"><h2>调仓案例</h2><a class="action" href="'+base+'六个调仓案例图.zip" download>下载全部图表 ↓</a></div><nav class="case-list" aria-label="选择案例"></nav><h3 class="case-title"></h3><p class="case-sub"></p><div class="case-metrics"></div></div>'+
    '<div class="case-layout"><article class="card"><div class="titlebar"><h2 class="case-symbol"></h2><div class="seg choices" aria-label="图表指标"></div></div><p class="sub case-units"></p><svg class="case-plot" role="img" tabindex="0"></svg><div class="case-lw" hidden></div><div class="case-read readout" aria-live="polite"></div><p class="hint case-method"></p><a class="action case-download" download>下载此案例高清图 ↓</a></article>'+
    '<aside class="card"><h2>事件时间线</h2><ol class="timeline"></ol><p class="hint case-evidence"></p><div class="case-extra"></div></aside></div>';
  const q=s=>panel.querySelector(s), svg=q('svg'),timeline=q('.timeline');
  if(location.protocol==='file:'){
    const original=q('.case-download');
    original.removeAttribute('download');original.target='_blank';original.rel='noopener';
    original.textContent='查看此案例高清原图 ↗';
  }
  const menu=q('.case-list');
  for(const f of figures){
    const a=document.createElement('a');a.href='#peers/cases/'+f.key;a.dataset.key=f.key;
    a.textContent=f.key==='HEDGE'?'信用对冲':f.name+' · '+f.key;menu.append(a);
  }
  let current,metric='price',event=-1,cursor=null;
  for(const [key,label] of Object.entries(views)){
    const b=document.createElement('button');b.textContent=label;b.dataset.metric=key;
    b.onclick=()=>{metric=key;cursor=null;draw()};q('.choices').append(b);
  }
  function select(key){
    const f=figures.find(item=>item.key===key)||figures[0];
    if(f!==current){event=-1;cursor=null;metric='price'}
    current=f;
    for(const a of menu.children){a.classList.toggle('on',a.dataset.key===f.key);if(a.dataset.key===f.key)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')}
    q('.case-title').textContent=f.manager+' · '+f.title;q('.case-sub').textContent=f.sub;
    q('.case-metrics').innerHTML=f.metrics.map(([label,value,note])=>'<div><small>'+esc(label)+'</small><b>'+esc(value)+'</b><small>'+esc(note)+'</small></div>').join('');
    q('.case-method').textContent=f.method;q('.case-evidence').textContent=f.evidence;
    q('.case-download').href=base+'调仓案例图/'+f.key+'.png';
    q('.case-extra').innerHTML=(f.extra||[]).map(([label,url])=>external(url,label)).join(' ');
    timeline.innerHTML=f.events.map(([d,label,url],i)=>'<li><button type="button" data-e="'+i+'"><span>E'+(i+1)+'</span><span><small>'+esc(d)+'</small>'+esc(label)+'</span></button>'+external(url,'出处')+'</li>').join('');
    draw();
  }
  timeline.onclick=e=>{const b=e.target.closest('button[data-e]');if(b){
    event=+b.dataset.e;cursor=null;lw?.clear();draw();
    const pl=LWC?lwBox:svg;if(pl.getBoundingClientRect().bottom<document.querySelector('#top').offsetHeight+75){
      pl.scrollIntoView({block:'start',behavior:'instant'});if(!LWC)svg.focus({preventScroll:true});
    }
  }};
  svg.onclick=e=>{const g=e.target.closest('[data-e]');if(g){event=+g.dataset.e;cursor=null;draw();return}
    if(svg._pointIndex){cursor=svg._pointIndex(e.clientX);event=-1;draw()}};
  svg.onkeydown=e=>{if(!current || !['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    e.preventDefault();const n=metric==='pos'?positions().length:current.bars.length;
    cursor=e.key==='Home'?0:e.key==='End'?n-1:Math.max(0,Math.min(n-1,(cursor??n-1)+(e.key==='ArrowLeft'?-1:1)));event=-1;draw()};
  function positions(){
    const rows=current.holdings.map(([d,v])=>[d,v,false]);
    if(current.lower_bound)rows.push([current.lower_bound[0],current.lower_bound[1],true]);
    return rows.sort((a,b)=>a[0].localeCompare(b[0]));
  }
  const lwBox=q('.case-lw');let lw=null,lwKey='';
  let previewMonth='';
  function highlightMonth(t=''){
    const m=t?month(t):'';
    if(m===previewMonth)return;
    previewMonth=m;
    [...timeline.children].forEach((row,j)=>row.classList.toggle('in-month',month(current.events[j][0])===m));
  }
  // Point from a source back to the chart without changing the selected event.
  function previewEvent(e){
    const btn=e.target.closest('li')?.querySelector('button[data-e]');
    if(!lw||!btn)return;
    lw.preview(+btn.dataset.e);
  }
  timeline.onpointerover=e=>{if(e.pointerType==='mouse')previewEvent(e)};
  timeline.onfocusin=e=>{if(e.target.matches(':focus-visible'))previewEvent(e)};
  timeline.onpointerleave=timeline.onfocusout=()=>lw?.preview(-1);
  if(LWC){svg.setAttribute('hidden','');lwBox.hidden=false;q('.choices').hidden=true}
  function drawLW(){
    const f=current,b=f.bars,p=positions(),status=f.mode==='status',weight=f.mode==='weight';
    const posUnit=weight?'%':(p.some(r=>r[1]>=1e8)?'亿股':'万股'),divisor=posUnit==='亿股'?1e8:posUnit==='万股'?1e4:1;
    const symbol=f.key==='HEDGE'?'SPY（市场背景）':f.symbol;
    q('.case-symbol').textContent=symbol+' · 价格、回撤和持仓';
    q('.case-units').textContent='月 K 线采用美元复权价和对数轴，红涨绿跌。浅色区域为观察期。'+(status?'圆点标示已披露的对冲状态。':'');
    for(const btn of timeline.querySelectorAll('button'))btn.setAttribute('aria-pressed',+btn.dataset.e===event);
    const byMonth=new Map(b.map(r=>[month(r[0]),r[0]]));
    const at=d=>byMonth.get(month(d))||d;   // 把事件、持仓日期对到当月那根 K 线
    const holdAt=new Map();p.forEach(r=>holdAt.set(at(r[0]),r));
    const evAt=new Map();f.events.forEach((e,i)=>{const t=at(e[0]);(evAt.get(t)||evAt.set(t,[]).get(t)).push(i)});
    const key=f.key+'|'+panel.clientWidth;
    if(!lw||lwKey!==key){
      previewMonth='';
      lw?.charts.forEach(chart=>chart.remove());
      const mobile=lwBox.clientWidth<530;
      const panes=[{h:mobile?200:250},{h:mobile?70:90,label:'回撤',hint:'比之前的最高点跌了多少'}];
      if(!status)panes.push({h:mobile?80:100,label:'持仓',hint:weight?'占组合权重':'申报股数 · '+posUnit});
      lw=lwStack(lwBox,panes,{
        onMove:(t)=>{
          highlightMonth(t);
          const i=b.findIndex(r=>r[0]===t),r=b[i],prev=b[i-1],h=[...holdAt.entries()].filter(([d])=>d<=t).at(-1)?.[1],rows=[];
          if(r){rows.push(['收盘',fmt(r[4]),''],['当月',(prev?((r[4]/prev[4]-1)*100):((r[4]/r[1]-1)*100)).toFixed(1)+'%',(prev?r[4]>=prev[4]:r[4]>=r[1])?'up':'down'],['回撤',r[5]>-0.05?'新高':fmt(r[5],1)+'%','']);
            rows.push(['开 / 高 / 低','<small>'+fmt(r[1])+' / '+fmt(r[2])+' / '+fmt(r[3])+'</small>',''])}
          if(h)rows.push(['持仓 · '+h[0],status?esc(h[1]):(h[2]?'≥ ':'')+fmt(h[1]/divisor)+posUnit,'']);
          const inWin=t>=f.window[0]&&t<=f.window[1];
          const evs=(evAt.get(t)||[]).map(j=>'<span><b>E'+(j+1)+'</b> '+esc(f.events[j][1])+'</span>').join('');
          return tipHtml(t.slice(0,4)+' 年 '+(+t.slice(5,7))+' 月',inWin?'观察期内':'',rows,evs?evs+'<small>点时间线看出处</small>':'');
        },
        onLeave:()=>highlightMonth(),
        onClick:(t,i,marker)=>{
          const js=evAt.get(t);
          if(!js)return;
          event=js.find(j=>marker==='case-'+j)??(js.includes(event)?event:js[0]);
          drawLW();
        }
      });
      lwKey=key;
      const [cp,cd,ch]=lw.charts,T=lw.theme;
      lw.times=[...new Set([...b.map(r=>r[0]),...p.map(r=>at(r[0])),...f.events.map(e=>at(e[0]))])].sort();
      lw.setTimes(lw.times);
      const cursors=lw.boxes.map(box=>{
        const line=document.createElement('i');
        line.className='case-guide';line.setAttribute('aria-hidden','true');line.hidden=true;
        box.append(line);return line;
      });
      let look=-1;
      // Only the bottom pane has a visible time axis with a measurable width.
      const scale=lw.charts.at(-1).timeScale();
      const guide=()=>{
        const chosen=look>=0?look:event;
        const x=chosen>=0?scale.timeToCoordinate(at(f.events[chosen][0])):null;
        for(const line of cursors){
          line.hidden=x==null||x<0||x>scale.width();
          if(!line.hidden)line.style.transform='translateX('+x+'px)';
        }
      };
      scale.subscribeVisibleLogicalRangeChange(guide);
      lw.preview=j=>{look=j;guide()};
      cp.priceScale('right').applyOptions({mode:1});
      // 观察期浅色底：叠一层看不见刻度的柱子
      const band=cp.addHistogramSeries({priceScaleId:'band',priceLineVisible:false,lastValueVisible:false,color:T.green+'1c'});
      cp.priceScale('band').applyOptions({visible:false,scaleMargins:{top:0,bottom:0}});
      band.setData(lw.times.map(t=>t>=f.window[0]&&t<=f.window[1]?{time:t,value:1}:{time:t}));
      lw.price=cp.addCandlestickSeries({upColor:'#d0645b',downColor:'#2d8f80',borderVisible:false,wickUpColor:'#d0645b',wickDownColor:'#2d8f80',priceLineVisible:false,priceFormat:{type:'price',precision:2,minMove:.01}});
      lw.price.setData(b.map(r=>({time:r[0],open:r[1],high:r[2],low:r[3],close:r[4]})));
      const dd=cd.addBaselineSeries({baseValue:{type:'price',price:0},topLineColor:'transparent',topFillColor1:'transparent',topFillColor2:'transparent',bottomLineColor:T.warn,bottomFillColor1:T.warn+'55',bottomFillColor2:T.warn+'10',lineWidth:2,priceLineVisible:false,lastValueVisible:false,priceFormat:{type:'custom',minMove:.1,formatter:v=>v.toFixed(0)+'%'}});
      dd.setData(b.map(r=>({time:r[0],value:r[5]})));
      if(ch){
        lw.hold=ch.addLineSeries({color:T.green,lineWidth:2,lineStyle:2,pointMarkersVisible:true,pointMarkersRadius:3.5,priceLineVisible:false,lastValueVisible:false,priceFormat:{type:'custom',minMove:.01,formatter:v=>fmt(v,1)+(weight?'%':'')}});
        const pts=[];p.forEach(r=>{if(r[2])pts.push({time:at(r[0])});else pts.push({time:at(r[0]),value:r[1]/divisor})});
        lw.hold.setData([...new Map(pts.map(x=>[x.time,x])).values()].sort((a,b)=>a.time<b.time?-1:1));
        lw.hold.setMarkers(p.filter(r=>r[2]).map(r=>({time:at(r[0]),position:'aboveBar',shape:'arrowDown',color:T.green,text:'≥'+fmt(r[1]/divisor)+posUnit})));
      }
      lw.fit();
    }
    const T=lw.theme,marks=[];
    f.events.forEach((e,i)=>marks.push({id:'case-'+i,time:at(e[0]),position:'aboveBar',shape:'square',size:.6,color:i===event?T.green:T.mut,text:'E'+(i+1)}));
    if(status)p.forEach(r=>marks.push({time:at(r[0]),position:'belowBar',shape:'circle',size:.8,color:T.green,text:r[1]}));
    lw.price.setMarkers(marks.sort((a,b)=>a.time<b.time?-1:1));
    lw.preview(-1);
    const read=q('.case-read');
    const previous=read.textContent;
    read.innerHTML=event>=0?'<b>E'+(event+1)+'</b>　'+esc(f.events[event][0])+'　'+esc(f.events[event][1]):(touchMode()?'轻点图表查看当月数据。':'悬停或用方向键查看当月数据。')+'点选时间线中的事件可在图上定位。';
    if(event>=0&&previous!==read.textContent)reveal(read,3);
  }
  function draw(){
    if(LWC){if(current&&!panel.hidden&&lwBox.clientWidth)drawLW();return}
    if(!current||panel.hidden || !svg.clientWidth)return;
    const f=current, w=svg.clientWidth, mobile=w<530, h=mobile?241:290, left=49,right=w-12,top=39,bottom=h-33;
    const t0=day(f.first+'-01'),t1=Date.UTC(+f.last.slice(0,4),+f.last.slice(5),1);
    const x=t=>left+(t-t0)/(t1-t0)*(right-left), xd=d=>x(day(d));
    const b=f.bars,price=metric==='price',dd=metric==='dd',p=positions(),status=metric==='pos'&&f.mode==='status';
    const dates=metric==='pos'?p.map(r=>r[0]):b.map(r=>r[0]);
    const coords=metric==='pos'||dd?dates.map(xd):dates.map(d=>x(monthMiddle(d)));
    svg._pointIndex=clientX=>{const px=clientX-svg.getBoundingClientRect().left;return coords.reduce((best,xx,i)=>Math.abs(xx-px)<Math.abs(coords[best]-px)?i:best,0)};
    const posUnit=f.mode==='weight'?'%':(p.some(r=>r[1]>=1e8)?'亿股':'万股');
    const divisor=posUnit==='亿股'?1e8:posUnit==='万股'?1e4:1;
    const low=price?Math.log(Math.min(...b.map(r=>r[3]))):dd?Math.min(-1,...b.map(r=>r[5])):0;
    const high=price?Math.log(Math.max(...b.map(r=>r[2]))):dd?0:status?1:Math.max(1,...p.map(r=>r[1]/divisor));
    const pad=(high-low)*.075,y=v=>bottom-(v-low+(price?pad:0))/(high-low+(price?2*pad:0))*(bottom-top);
    const line=(x1,y1,x2,y2,cls)=>'<line class="'+cls+'" x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'"/>';
    const label=(xx,yy,s,anchor='start')=>'<text x="'+xx+'" y="'+yy+'" text-anchor="'+anchor+'">'+esc(s)+'</text>';
    const symbol=f.key==='HEDGE'?'SPY · 市场背景':f.symbol;
    q('.case-symbol').textContent=metric==='pos'?(status?'信用对冲状态':'机构持仓'):symbol+' · '+views[metric];
    q('.case-units').textContent=price?'美元复权价 · 对数轴 · 红涨绿跌':dd?'距历史月末收盘高点的跌幅':status?'管理人公开确认的状态':(posUnit==='%'?'占 ETF 净资产的权重':'申报时的持股数量 · '+posUnit)+'，每个点为一次持仓记录';
    for(const btn of q('.choices').children)btn.setAttribute('aria-pressed',btn.dataset.metric===metric);
    for(const btn of timeline.querySelectorAll('button'))btn.setAttribute('aria-pressed',+btn.dataset.e===event);
    svg.setAttribute('viewBox','0 0 '+w+' '+h);svg.setAttribute('aria-label',f.name+' '+views[metric]+'，可用左右键逐期查看');
    let html='<rect class="window" x="'+xd(f.window[0])+'" y="'+top+'" width="'+(xd(f.window[1])-xd(f.window[0]))+'" height="'+(bottom-top)+'"/>';
    if(status){html+=line(left,y(.5),right,y(.5),'gridline')}
    else for(let i=0;i<=4;i++){const v=low+(high-low)*i/4, yy=y(v);html+=line(left,yy,right,yy,'gridline')+label(left-6,yy+4,price?fmt(Math.exp(v),1):fmt(v,1)+(dd||posUnit==='%'?'%':''),'end')}
    if(price){
      const width=Math.min(22,(right-left)/b.length*.52);
      b.forEach((r,i)=>{const xx=coords[i],a=y(Math.log(r[1])),c=y(Math.log(r[4])),cls=r[4]>=r[1]?'c-up':'c-down';
        html+=line(xx,y(Math.log(r[2])),xx,y(Math.log(r[3])),cls)+'<rect class="'+cls+'" x="'+(xx-width/2)+'" y="'+Math.min(a,c)+'" width="'+width+'" height="'+Math.max(1.5,Math.abs(a-c))+'"/>'});
    }else if(dd){
      const pts=b.map((r,i)=>[coords[i],y(r[5])]),d=path(pts);
      html+='<path class="dd-fill" d="'+d+' L'+pts.at(-1)[0]+' '+y(0)+' L'+pts[0][0]+' '+y(0)+' Z"/><path class="dd-line" d="'+d+'"/>';
    }else{
      const pts=p.map((r,i)=>[coords[i],y(status ? .5 : r[1]/divisor)]);
      // A manager letter giving a lower bound cannot anchor an exact-quantity segment.
      for(let i=1;i<p.length;i++)if(!p[i-1][2]&&!p[i][2])html+=line(...pts[i-1],...pts[i],'holding-line');
      pts.forEach(([xx,yy],i)=>{html+=p[i][2]?'<path class="holding-dot" d="M'+xx+' '+(yy-5)+' l-5 9 h10 Z"/>':'<circle class="holding-dot" cx="'+xx+'" cy="'+yy+'" r="4"/>';
        if(status)html+=label(xx+(i?5:-5),yy-10,p[i][1],i?'start':'end')});
    }
    const lanes=[-Infinity,-Infinity,-Infinity];
    f.events.forEach(([d,name],i)=>{const xx=xd(d),j=Math.max(0,lanes.findIndex(prior=>xx-prior>22));lanes[j]=xx;
      html+='<g class="marker '+(event===i?'sel':'')+'" data-e="'+i+'"><title>'+esc(d+' '+name)+'</title>'+line(xx,top,xx,bottom,'event-line')+label(xx,11+j*12,'E'+(i+1),'middle')+'</g>'});
    const count=mobile?3:5;
    for(let i=0;i<count;i++){const j=Math.round(i*(b.length-1)/(count-1)),xx=x(monthMiddle(b[j][0]));html+=label(xx,h-8,b[j][0].slice(0,7),i===0?'start':i===count-1?'end':'middle')}
    if(cursor!==null){const xx=coords[cursor];html+=line(xx,top,xx,bottom,'crosshair')}
    svg.innerHTML=html;
    const read=q('.case-read');
    if(event>=0){read.textContent=f.events[event][0]+'　'+f.events[event][1];return}
    const i=cursor??(dates.length-1);
    read.textContent=dates[i]+'　'+(price?'开 '+fmt(b[i][1])+'　高 '+fmt(b[i][2])+'　低 '+fmt(b[i][3])+'　收 '+fmt(b[i][4]):dd?'月末回撤 '+fmt(b[i][5])+'%':status?p[i][1]:'持仓 '+(p[i][2]?'>':'')+fmt(p[i][1]/divisor)+posUnit);
  }
  let lastWidth=0;
  new ResizeObserver(()=>{const width=LWC?panel.clientWidth:svg.clientWidth;if(width&&width!==lastWidth){lastWidth=width;draw()}}).observe(LWC?panel:svg);
  return {select};
}
