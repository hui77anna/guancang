// F17 monthly candlestick and F3 hairline area, adapted from Lieflat Charts Basics.
// Pinned source and license accompany mono-tokens.js. User reference palette.
const {el,txt}=MONO;
const svg=document.getElementById('plot'), nav=document.getElementById('cases');
const ink='#1d3e51', muted='#556e7d', grid='#e1e6e7', red='#c65348',green='#2e887b';
const gold='#bd9048', blue='#345e77', light='#afbec4';
const L=116,R=1386,priceTop=245,priceBottom=482,ddTop=526,ddBottom=600,holdTop=651,holdBottom=739;
const time=d=>Date.parse(d+'T00:00:00Z'), monthEnd=ym=>Date.UTC(+ym.slice(0,4),+ym.slice(5),1);
const dateLabel=d=>d.replaceAll('-','.');
const number=(n,d)=>n.toLocaleString('en-US',{maximumFractionDigits:d});
const text=(x,y,s,size=15,attrs={})=>txt(svg,{x,y,fill:ink,'font-size':size,...attrs},s);
const line=(x1,y1,x2,y2,color,w=1,attrs={})=>el(svg,'line',{x1,y1,x2,y2,stroke:color,'stroke-width':w,...attrs});
const rect=(x,y,width,height,fill,attrs={})=>el(svg,'rect',{x,y,width,height,fill,...attrs});
const path=points=>'M'+points.map(p=>p.join(' ')).join(' L');
const titleFor=(node,value)=>{const t=el(node,'title',{});t.textContent=value};
const endAnchor={'text-anchor':'end',fill:muted};
function niceStep(range, count) {
  const rough=range/count, power=10**Math.floor(Math.log10(rough));
  return ([1,2,2.5,5,10].find(k=>k*power>=rough)||10)*power;
}
const buttons=new Map();
for(const fig of figures){
  const b=document.createElement('button');b.type='button';b.textContent=fig.key==='HEDGE'?'信用对冲':fig.name+' · '+fig.key;
  b.addEventListener('click',()=>{history.replaceState(null,'','#'+fig.key);render(fig)});
  nav.append(b);buttons.set(fig.key,b);
}
const save=document.createElement('a');save.className='save';save.textContent='下载本图 PNG ↓';nav.append(save);
function render(f){
  for(const [k,b] of buttons)b.setAttribute('aria-pressed',String(k===f.key));
  save.href='调仓案例图/'+f.key+'.png';save.download=f.key+'-调仓案例.png';
  svg.replaceChildren();svg.setAttribute('aria-label',f.manager+' · '+f.title+'。'+f.sub);
  const bars=f.bars,start=time(f.first+'-01'),stop=monthEnd(f.last);
  const x=t=>L+(t-start)/(stop-start)*(R-L);
  const xd=d=>x(time(d));
  const center=d=>(time(d.slice(0,7)+'-01')+monthEnd(d.slice(0,7)))/2;
  const range=[xd(f.window[0]),xd(f.window[1])];
  rect(0,0,1440,916,'white');
  text(61,44,f.manager+'  /  '+f.title,32,{'font-weight':600});
  text(62,75,f.sub,19,{fill:muted});
  line(61,96,1386,96,grid);
  f.metrics.forEach(([label,value,caption],i)=>{
    const xx=[62,512,962][i];text(xx,122,label,16,{fill:muted});
    text(xx,159,value,33,{'font-weight':600});
    text(xx,184,caption,15,{fill:muted});
  });
  line(61,198,1386,198,grid);
  const section=(y,s)=>text(L,y,s,16,{'font-weight':600});
  section(228,(f.key==='HEDGE'?'SPY 市场背景':f.symbol)+' 月 K 线');
  text(R,228,'美元复权价  /  对数轴  /  红涨绿跌',15,endAnchor);
  const hi=Math.log(Math.max(...bars.map(r=>r[2]))), lo=Math.log(Math.min(...bars.map(r=>r[3])));
  const margin=Math.max(.035,(hi-lo)*.1);
  const yp=p=>priceBottom-(Math.log(p)-lo+margin)/(hi-lo+2*margin)*(priceBottom-priceTop);
  rect(range[0],priceTop,range[1]-range[0],priceBottom-priceTop,'#f1f5f6');
  const tickBottom=Math.exp(lo-margin),tickTop=Math.exp(hi+margin);
  let ticks=[];
  for(let p=Math.floor(Math.log10(tickBottom))-1;p<=Math.ceil(Math.log10(tickTop));p++){
    for(const m of [1,1.2,1.5,2,2.5,3,4,5,6,8]){const v=m*10**p;if(v>=tickBottom&&v<=tickTop)ticks.push(v)}
  }
  ticks=ticks.filter((v,i)=>i%Math.max(1,Math.ceil(ticks.length/5))===0);
  for(const v of ticks){const yy=yp(v);line(L,yy,R,yy,grid);text(L-12,yy+5,number(v,v<1?2:1),14,endAnchor)}
  line(L,priceTop,L,priceBottom,muted);line(L,priceBottom,R,priceBottom,muted);
  const lanes=[-Infinity,-Infinity,-Infinity];
  f.events.forEach(([d,label],i)=>{
    const xx=xd(d);let j=lanes.findIndex(last=>xx-last>38);if(j<0)j=2;lanes[j]=xx;
    const yy=priceTop+15+18*j;
    line(xx,yy+4,xx,priceBottom,'#859ba8',1,{'stroke-dasharray':'2.5 3.5'});
    rect(xx-11.5,yy-11,23,15,'#fff',{'fill-opacity':.92});
    const t=text(xx,yy,'E'+(i+1),13,{'text-anchor':'middle',fill:blue,'font-weight':600});
    titleFor(t,d+'　'+label);
  });
  const width=Math.min(27,(R-L)/bars.length*.43);
  for(const [d,o,h,l,c] of bars){
    const xx=x(center(d)),color=c>=o?red:green;
    line(xx,yp(h),xx,yp(l),color,1.45);
    const b=rect(xx-width/2,Math.min(yp(o),yp(c)),width,Math.max(1.5,Math.abs(yp(o)-yp(c))),color,{'data-month':d});
    titleFor(b,d+'　开 '+number(o,2)+'　高 '+number(h,2)+'　低 '+number(l,2)+'　收 '+number(c,2));
  }
  section(514,f.symbol+' 月末回撤');text(R,514,'相对历史月末收盘高点',15,endAnchor);
  const worst=Math.max(1,...bars.map(r=>-r[5]));
  const step=niceStep(worst,2.65),depth=Math.ceil(worst/step)*step;
  const yd=n=>ddTop+(-n/depth)*(ddBottom-ddTop);
  const dd=bars.map(r=>[xd(r[0]),yd(r[5])]);
  el(svg,'path',{d:path(dd)+' L'+dd.at(-1)[0]+' '+ddTop+' L'+dd[0][0]+' '+ddTop+' Z',fill:'#eee3d0'});
  for(let n=0;n<=depth+.0001;n+=step){const yy=yd(-n);line(L,yy,R,yy,grid);text(L-12,yy+4,(n?'−':'')+number(n,1)+'%',14,endAnchor)}
  el(svg,'path',{d:path(dd),fill:'none',stroke:gold,'stroke-width':1.8});
  const isStatus=f.mode==='status', isWeight=f.mode==='weight';
  const div=isWeight?1:(Math.max(...f.holdings.map(h=>Number(h[1])||0))>=1e8?1e8:1e4);
  const unit=isWeight?'%':(div===1e8?'亿股':'万股');
  section(634,isStatus?'信用对冲的披露状态':(isWeight?'持仓权重（占 ETF 净资产，%）':'申报持股数（'+unit+'）'));
  text(R,634,isStatus?'仅标示投资者信确认的日期':'圆点为可核对的持仓记录，虚线连接相邻观测',15,endAnchor);
  if(isStatus){
    const [a,b]=f.holdings;line(L,holdBottom-27,R,holdBottom-27,grid);
    line(xd(a[0]),holdBottom-27,xd(b[0]),holdBottom-27,blue,2.5);
    for(const [i,h] of f.holdings.entries()){const xx=xd(h[0]);el(svg,'circle',{cx:xx,cy:holdBottom-27,r:5,fill:blue});text(xx+(i?8:-8),holdBottom-43,h[1],15,{'text-anchor':i?'start':'end',fill:blue})}
  } else {
    const points=f.holdings.map(h=>[xd(h[0]),h[1]/div]);
    const peak=Math.max(...points.map(p=>p[1])), ys=niceStep(peak,3);
    const top=Math.ceil(peak/ys)*ys;
    const yv=v=>holdBottom-(holdBottom-holdTop-9)*v/top;
    for(let v=0;v<=top+.000001;v+=ys){const yy=yv(v);line(L,yy,R,yy,grid);text(L-12,yy+4,number(v,2),14,endAnchor)}
    const trace=points.map(p=>[p[0],yv(p[1])]);
    if(f.lower_bound){
      const [day,value]=f.lower_bound, xx=xd(day), yy=yv(value/div);
      // The letter gives a lower bound. Break the trace instead of interpolating through it.
      for(const segment of [trace.filter(p=>p[0]<xx),trace.filter(p=>p[0]>xx)]){
        if(segment.length)el(svg,'path',{d:path(segment),fill:'none',stroke:blue,'stroke-width':1.8,'stroke-dasharray':'4 4'});
      }
      el(svg,'path',{d:path([[xx,yy-6],[xx-5.5,yy+4],[xx+5.5,yy+4]])+' Z',fill:blue});
      text(xx,yy-11,'>310',14,{'text-anchor':'middle',fill:blue,'font-weight':600});
    }else{
      el(svg,'path',{d:path(trace),fill:'none',stroke:blue,'stroke-width':1.8,'stroke-dasharray':'4 4'});
    }
    f.holdings.forEach(([d,q,url],i)=>{
      const xx=points[i][0],val=points[i][1],yy=yv(val),strong=f.singled.includes(d);
      const dot=el(svg,'circle',{cx:xx,cy:yy,r:strong?5.5:3.8,fill:strong?blue:'white',stroke:blue,'stroke-width':1.6,'data-holding':d});
      titleFor(dot,d+'　'+number(q,isWeight?4:0)+(isWeight?'%':' 股'));
      if(strong)text(xx,yy-10,number(val,2)+(isWeight?'%':''),14,{'text-anchor':'middle',fill:blue,'font-weight':600});
    });
  }
  line(L,holdBottom+4,R,holdBottom+4,muted);
  const tickEvery=bars.length>18?3:(bars.length>9?2:1);
  bars.forEach((r,i)=>{if(i%tickEvery===0){const xx=x(center(r[0]));line(xx,holdBottom+4,xx,holdBottom+10,muted);text(xx,holdBottom+29,r[0].slice(0,7),15,{'text-anchor':'middle',fill:ink})}});
  line(61,786,R,786,grid);
  f.events.forEach(([day,label],i)=>{
    const col=i%3,row=Math.floor(i/3),xx=62+col*455, yy=814+row*26;
    const a=el(svg,'a',{href:f.events[i][2],target:'_blank','rel':'noreferrer'});
    txt(a,{x:xx,y:yy,fill:blue,'font-size':15,'font-weight':600},'E'+(i+1));
    txt(a,{x:xx+32,y:yy,fill:muted,'font-size':15},dateLabel(day)+'　'+label);
  });
  text(62,870,'淡蓝区为'+(f.key==='HEDGE'||f.key==='NFLX'?'公开持有至退出期间。':'随后收益观察期。')+'　'+f.method.replace('；','。'),15,{fill:ink});
  text(62,896,'持仓与事件据'+f.source+'等披露。行情据 Yahoo Finance。回撤自 '+(f.key==='COIN'?'2021-04 上市月':'2019-12')+' 起算。',13,{fill:muted});
  document.getElementById('evidence').textContent=f.evidence;
  const sources=document.getElementById('sources');sources.replaceChildren();
  function link(href,label){const a=document.createElement('a');a.href=href;a.textContent=label;a.target='_blank';a.rel='noreferrer';sources.append(a)}
  f.events.forEach(([d,label,url],i)=>link(url,'E'+(i+1)+' '+label));
  (f.extra||[]).forEach(([label,url])=>link(url,label));
  link('https://finance.yahoo.com/quote/'+f.symbol+'/history/','复权行情');
  if(f.key==='COIN')link('https://tickerinside.com/etf/arkk/','权重整理 · TickerInside（CC BY 4.0）');
}
function showHash(){render(figures.find(f=>f.key===location.hash.slice(1))||figures[0])}
addEventListener('hashchange',showHash);showHash();
