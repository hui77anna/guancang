const profiles=[
 ['duq','德鲁肯米勒','韩信','周期猎手','#8961b0','宏观周期、趋势获利','顺势重仓、择机出击','灵活转向、动态对冲','高确信度集中、灵活持有','宏观判断、趋势捕捉','宏观误判、趋势反转','利率转向时，不同行业的走势可能拉开差距。','政策信号反复，重仓方向可能快速逆转。',[5,4,2,3,2,5]],
 ['psh','阿卡曼','商鞅','价值改革者','#098571','优质低估、价值释放','集中建仓、主动治理','基本面约束、风险对冲','高度集中、中长期持有','企业研究、价值释放','个股集中、治理风险','管理层调整或业务拆分，可能让被低估的业务得到重新定价。','股东分歧或监管阻力可能拖慢改革。',[3,5,4,5,2,3]],
 ['brk','巴菲特','范蠡','复利宗师','#396fb6','优质企业、长期复利','估值驱动、价值布局','安全边际、现金储备','核心重仓、长期持有','商业判断、资本配置','价值误判、规模约束','市场流动性紧张时，现金储备可用于收购优质企业。','行业格局改变可能削弱核心企业的竞争优势。',[1,4,5,5,1,1]],
 ['ark','凯茜·伍德','郑和','未来开拓者','#c3584b','颠覆创新、产业成长','前瞻布局、主题投资','逻辑复核、动态再平衡','主题集中、主动调整','技术洞察、产业研究','高估值、技术不确定性','新技术成本下降可能加快产品普及。','融资成本上升或商业化推迟可能压低估值。',[2,3,3,1,5,4]]
];
const axes=['宏观择时','集中持仓','连续披露','价值导向','创新主题','调仓灵活性'];
const firms=['Duquesne','Pershing Square','Berkshire Hathaway','ARK Invest'];
const descriptions=['根据经济周期调整方向，在趋势明确时集中下注。','寻找价格低于企业价值的公司，推动经营和治理改善。','以合理价格买入优质企业，让利润长期再投资。','在技术普及前布局，检验创新能否带来增长。'];
// Four contour studies, each built from its own set of ridgelines.
function landscape(i){
 const peaks=[[.43,.75,.91],[.35,.64,.86],[.48,.7,.97],[.3,.58,.82]][i];
 const lines=Array.from({length:52},(_,j)=>{
  const t=j/51;
  const coords=Array.from({length:101},(_,k)=>{
   const x=k/100;
   const ridge=peaks.reduce((sum,m,h)=>sum+[66,126,76][h]*Math.exp(-Math.pow((x-m+.19*t)/(.105+.03*h),2)),0);
   const y=179+96*t-ridge*(1-.68*t)+8*Math.sin(24*x+5*t+i)+3*Math.sin(58*x+8*t);
   return (k*6)+','+y.toFixed(1);
  });
  return '<polyline points="'+coords.join(' ')+'"/>';
 }).join('');
 return `<svg aria-hidden="true" viewBox="0 0 600 222" preserveAspectRatio="none"><defs><linearGradient id="ridge"><stop stop-color="#d4efbc" stop-opacity="0"/><stop offset=".56" stop-color="#c4edb8"/><stop offset="1" stop-color="#80baa2"/></linearGradient></defs><g stroke="url(#ridge)" fill="none" stroke-width=".85">${lines}</g></svg>`;
}
const artwork=profiles.map((_,i)=>landscape(i));
export function profilePanel(onPick,data,esc,api){
 const el=document.createElement('section');
 el.id='profile';
 const point=(i,r)=>[180+Math.sin(i*Math.PI/3)*r,137-Math.cos(i*Math.PI/3)*r];
 const points=values=>values.map((v,i)=>point(i,18*v).join(',')).join(' ');
 el.innerHTML=`<div class="pf-panel">
 <div class="pf-tabs" role="group" aria-label="投资人">${profiles.map((p,i)=>`<button><small aria-hidden="true">0${i+1}</small>${p[1]}</button>`).join('')}</div>

 <div class="pf-intro" aria-live="polite"></div>
 <div class="pf-layout"><div class="pf-bio"><h3>投资策略与 SWOT</h3><dl></dl><div class="pf-swot"></div></div>
 <article class="pf-hold"><div class="pf-head"><h3></h3><select aria-label="持仓报告期"></select></div>
 <p></p><div class="pf-stocks"></div><small></small><a href="#"></a></article>
 <div class="pf-chart"><div class="pf-head"><h3>投资风格</h3><select aria-label="对比对象"></select></div>
 <div class="pf-legend"></div>
 <svg viewBox="0 0 360 274" aria-label="投资风格雷达图，点击维度查看评分" role="group">
 ${[5,4,3,2,1].map(r=>`<polygon points="${points(axes.map(()=>r))}" fill="var(--green)" fill-opacity=".018" stroke="var(--line)"/>`).join('')}
 ${axes.map((_,i)=>`<path d="M180 137 L${point(i,90)}" stroke="var(--line)"/>`).join('')}
 <g class="pf-lines"></g>
 ${axes.map((a,i)=>{const [x,y]=point(i,120);return `<g class="pf-axis" transform="translate(${x} ${y})" tabindex="0" role="button"><rect x="-39" y="-17" width="78" height="34" rx="8" fill="transparent"/><text y="4" text-anchor="middle">${a}</text></g>`}).join('')}</svg>
 <div class="pf-read"></div><small>集中度按前五占比折算，连续披露按前五平均期数折算，8 期满分。其余为定性判断。</small></div><div class="pf-facts"></div></div></div>`;
 const one=q=>el.querySelector(q), all=q=>[...el.querySelectorAll(q)];
 const menu=one('.pf-chart select'),svg=one('svg'),tabs=all('.pf-tabs button');
 let who=0,fixed=0,compare=-2,axis=0;
 const bio=one('.pf-bio'); function details(){
  const p=profiles[who];
  bio.querySelector('dl').innerHTML=['投资逻辑','进攻策略','防守策略','持仓策略'].map((label,i)=>`<div><dt>${label}</dt><dd>${p[5+i]}</dd></div>`).join('');
  bio.querySelector('.pf-swot').innerHTML=['优势','弱点','机会','威胁'].map((label,i)=>`<section><b>${'SWOT'[i]} · ${label}</b>${p[9+i]}</section>`).join('');
 }
 const oneMode=()=>el.getRootNode().getElementById?.('mode')?.value==='original'?' · 首报':' · 含修订';
 const period=one('.pf-hold select'), periods=new Map();
 let views=[];
 function snapshot(j,day){
  const k=profiles[j][0],rr=api.holdingsFor(k);
  const i=rr.findLastIndex(r=>r.d<=day);
  if(i<0)return null;
  const r=rr[i],prev=rr[i-1],rows=[...r.p].sort((a,b)=>b.w-a.w).slice(0,5);
  const old=new Map((prev?.p||[]).map(x=>[x.id,x])),comparable=prev&&prev.scope===r.scope;
  const streak=rows.map((x,j)=>{
   let n=0;
   for(let t=i;t>=0&&rr[t].scope===r.scope&&rr[t].p.some(y=>y.id===x.id&&y.w>0);t--)n++;
   return n;
  });
  const avg=streak.reduce((a,b)=>a+b,0)/rows.length,total=rows.reduce((a,x)=>a+x.w,0);
  const v=[...profiles[j].at(-1)];v[1]=+(total/20).toFixed(1);v[2]=+Math.min(5,avg*5/8).toFixed(1);
  const limit=api.moveLimits(rr)[i],moves=r.p.filter(x=>api.isMove(limit,old.get(x.id)?.w,x.w)).length;
  return {r,prev,rows,old,comparable,streak,avg,total,v,limit,moves};
 }
 function holdings(){
  const [key,name]=profiles[who],day=data.reports[key][Number(period.value)].d;
  views=profiles.map((_,j)=>snapshot(j,day));
  const {r,prev,rows,old,comparable,streak,avg,total,limit,moves}=views[who];
  const scope=key==='ark'?'ARKK · '+r.scope:r.scope==='psi'?'Pershing Square Inc. 合并 13F':'13F 非期权持仓';
  one('.pf-hold h3').textContent='前五大持仓';
  one('.pf-hold p').textContent=name+' · '+scope+(key==='ark'?'':oneMode());
  const cash=r.p.find(x=>x.id==='X9USDGSFT');
  const metrics=[['前五集中度',total.toFixed(2)+'%','占本期披露组合'],['平均连续披露',avg.toFixed(1)+' 期','前五项 · 同一口径'],['重大权重变化',limit==null?'—':moves+' 项',limit==null?'缺少可比上期':'相邻两期 · 阈值 '+limit.toFixed(2)+' 个百分点'],[cash?'货币基金占比':'现金储备',cash?cash.w.toFixed(2)+'%':'未披露',cash?'不含其他现金':key==='ark'?'未单列现金':'13F 未列现金']];
  one('.pf-facts').innerHTML=metrics.map(([t,n,d])=>`<div><small>${t}</small><b>${n}</b><small>${d}</small></div>`).join('');
  one('.pf-stocks').innerHTML='<div><span>证券</span><span>权重</span><span>较上期</span></div>'+rows.map((x,j)=>{
   const prior=old.get(x.id),delta=comparable&&prior?x.w-prior.w:null;
   const diff=delta==null?'—':(delta>0?'+':'')+delta.toFixed(2);
   return `<details><summary><strong>${esc(x.s)}</strong><span>${x.w.toFixed(2)}%</span><span class="${delta>0?'gain':delta<0?'loss':''}">${diff}</span><i><u style="width:${x.w}%"></u></i></summary><div>${esc(x.n)} · ${x.q==null?'股数未提供':x.q.toLocaleString('zh-CN')+' 股'} · 连续披露 ${streak[j]} 期<br>${!prev?'样本首期':!comparable?'披露口径变化，无法直接比较':prior?'上期 '+prior.w.toFixed(2)+'% → 本期 '+x.w.toFixed(2)+'%':'上期未匹配，无法判断是否新建仓'}<button>查看历史权重与事件 →</button></div></details>`;
  }).join('');
  all('.pf-stocks details').forEach((row,j)=>{
   row.querySelector('button').onclick=()=>onPick(key,r.d,rows[j].id);
   row.querySelector('summary').dataset.info=Array.from(row.querySelector('div').childNodes,n=>n.nodeType===3?n.textContent:null).filter(Boolean).join(' · ');
  });
  one('.pf-hold small').textContent=prev&&!comparable?'两期披露口径不同，暂不比较权重变化。':'变化单位为百分点，权重变化也受价格影响。';
  one('.pf-hold a').onclick=e=>{e.preventDefault();onPick(key,r.d,'')};
  one('.pf-hold a').textContent='查看全部持仓与调仓事件 →';
 }
 period.onchange=()=>{periods.set(who,period.value);holdings();if(compare>=0&&!views[compare])compare=-1;menu.value=String(compare);draw();onPick(profiles[who][0],views[who].r.d)};
 const visible=()=>(compare===-2?[who,...profiles.map((_,i)=>i).filter(i=>i!==who)]:compare<0?[who]:[who,compare]).filter(j=>views[j]);
 function read(a){
  all('.pf-axis').forEach((g,i)=>g.classList.toggle('hot',i===a));
  el.dataset.axis=a;
  if([1,2,5].includes(a)){
   one('.pf-read').innerHTML='<b>'+axes[a]+'</b>'+visible().map(i=>{
    const v=views[i],value=a===1?v.total.toFixed(2)+'%':a===2?v.avg.toFixed(1)+' 期':v.limit==null?'无可比上期':v.moves+' 项重大变化';
    return `<span style="--dot:${profiles[i][4]}">${profiles[i][1]} · ${v.r.d} <strong>${value}</strong></span>`;
   }).join('');return;
  }
  if(compare===-1){
   one('.pf-read').innerHTML='<b>'+axes[a]+'</b><span>'+['多大程度依据经济周期调整方向','资金是否集中于少数标的','是否倾向跨周期持有','选股时对估值与安全边际的重视程度','是否围绕新技术与产业变革布局','当判断改变时调整仓位的灵活程度'][a]+'</span>';
   return;
  }
  one('.pf-read').innerHTML='<b>'+axes[a]+'</b>'+visible().map(i=>`<span style="--dot:${profiles[i][4]}">${profiles[i][1]} <strong>${views[i].v[a]}</strong></span>`).join('');
 }
 function draw(){
  closeTip();
  const shown=visible();
  one('.pf-legend').innerHTML=profiles.map((p,i)=>shown.includes(i)?`<span style="--swatch:${p[4]}" class="${i===who?'current':''}">${p[1]}</span>`:compare===-2?`<span>${p[1]}（暂无数据）</span>`:'').join('');
  one('.pf-lines').innerHTML=visible().reverse().map(i=>{
   const p=profiles[i],v=views[i].v,main=i===who;
   return `<polygon points="${points(v)}" stroke="${p[4]}" stroke-width="${main?3.2:1.5}" fill="${p[4]}" fill-opacity="${main?.16:0}" stroke-opacity="${main?1:.32}" stroke-linejoin="round"/>`+(main?v.map((n,j)=>{const [x,y]=point(j,n*18);return `<circle cx="${x}" cy="${y}" r="4" fill="${p[4]}" stroke="var(--paper)" stroke-width="1.5"/>`}).join(''):'');
  }).join('');
  all('.pf-axis').forEach((g,i)=>{const n=views[who].v[i];g.setAttribute('aria-label',axes[i]+' '+n+' 分');g.querySelector('text').textContent=compare===-1?axes[i]+'  '+n:axes[i]});
  read(axis);
 }
 function select(i){
  if(compare===i)compare=who===i?-1:who;
  who=i;
  const p=profiles[i];
  axis=p.at(-1).indexOf(5);if(axis<0)axis=0;
  tabs.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  el.style.setProperty('--accent',p[4]);
  one('.pf-intro').innerHTML=`<i aria-hidden="true" style="left:${[76,71,79,66][i]}%"></i>${artwork[i]}<div><small>${firms[i]}</small><h2>${p[3]}<span>类比人物 · ${p[2]}</span></h2><p>${descriptions[i]}</p></div>`;
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
   one('.pf-intro svg').animate([{opacity:.45,transform:'translateX(10px)'},{opacity:1,transform:'none'}],{duration:340,easing:'ease-out'});
  }
  const rr=data.reports[p[0]];
  period.innerHTML=rr.map((r,j)=>`<option value="${j}">${r.d}</option>`).reverse().join('');
  period.value=periods.get(i)??String(rr.length-1);holdings();
  menu.innerHTML='<option value="-1">单人视图</option><option value="-2">四人对比</option>'+profiles.map((q,j)=>i===j?'':`<option value="${j}">对比${q[1]}</option>`).join('');
  [...menu.options].forEach(o=>{if(+o.value>=0&&!views[+o.value])o.disabled=true});
  if(compare>=0&&!views[compare])compare=-1;
  menu.value=String(compare);details();draw();
 }
 let savedCompare=-2,peekTimer,hovered=-1;

 tabs.forEach((b,i)=>{
  b.onpointermove=e=>{
   if(hovered===i)return;
   hovered=i;
   clearTimeout(peekTimer);
   if(e.pointerType==='mouse'&&i!==who)peekTimer=setTimeout(()=>{
    compare=savedCompare===i?fixed:savedCompare;select(i);
   },120);
  };
  b.onclick=()=>{clearTimeout(peekTimer);if(i!==who)select(i);fixed=i;savedCompare=compare;onPick(profiles[i][0],views[i].r.d)};
  b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const t=tabs[(i+(e.key==='ArrowLeft'?3:1))%4];t.focus();t.click()}};
 });
 one('.pf-tabs').onpointerleave=()=>{hovered=-1;clearTimeout(peekTimer);if(who!==fixed){compare=savedCompare;select(fixed)}};
 menu.onchange=()=>{savedCompare=compare=Number(menu.value);draw()};
 const plot=document.createElement('div'),tip=document.createElement('div');
 plot.className='pf-plot';tip.className='pf-float';tip.hidden=true;
 tip.setAttribute('role','tooltip');tip.id='pf-compare-tip';
 svg.before(plot);plot.append(svg,tip);
 let active=-1,touch=false;
 function closeTip(){
  tip.hidden=true;active=-1;touch=false;
  all('.pf-axis').forEach((g,i)=>{g.classList.toggle('hot',i===axis);g.removeAttribute('aria-describedby')});
 }
 function preview(a){
  if(active===a)return;
  active=a;
  all('.pf-axis').forEach((g,i)=>{
   g.classList.toggle('hot',i===a);
   if(i===a)g.setAttribute('aria-describedby',tip.id);else g.removeAttribute('aria-describedby');
  });
  const measured=a===1||a===2;
  tip.innerHTML=`<header><b>${axes[a]}</b><small>满分 5</small></header>`+profiles.map((p,i)=>{
   const v=views[i],score=v?.v[a];
   const raw=!v?'无数据':a===1?v.total.toFixed(2)+'%':a===2?v.avg.toFixed(1)+' 期':'';
   return `<div class="${i===who?'selected':''}" style="--dot:${p[4]}"><span>${p[1]}</span><small>${raw}</small><strong>${score??'—'}</strong></div>`;
  }).join('')+(measured?'<footer>截至 '+views[who].r.d+'，各取最近一期披露</footer>':'');
  tip.dataset.side=a>0&&a<4?'left':'right';
  tip.hidden=false;
 }
 function inspect(e,persist){
  const m=svg.getScreenCTM();if(!m)return;
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
  const x=pt.x-180,y=pt.y-137;
  if(Math.hypot(x,y)<10){closeTip();return}
  const a=(Math.round(Math.atan2(x,-y)*3/Math.PI)+6)%6;
  if(persist){axis=a;read(a)}
  preview(a);
 }
 svg.onpointermove=e=>{if(e.pointerType==='mouse'){touch=false;inspect(e,false)}};
 svg.onclick=e=>{touch=e.pointerType==='touch'||!!e.sourceCapabilities?.firesTouchEvents;inspect(e,true)};
 svg.onpointerleave=e=>{if(e.pointerType==='mouse'&&!touch)closeTip()};
 el.addEventListener('pointerdown',e=>{if(!plot.contains(e.target))closeTip()});
 all('.pf-axis').forEach((g,i)=>{
  g.onfocus=()=>{if(g.matches(':focus-visible'))preview(i)};
  g.onblur=closeTip;
  g.onkeydown=e=>{
   if(e.key==='Escape')closeTip();
   if(e.key==='Enter'||e.key===' '){e.preventDefault();read(axis=i);preview(i)}
  };
 });
 el.restore=(k,day)=>{clearTimeout(peekTimer);fixed=Math.max(0,profiles.findIndex(p=>p[0]===k));const idx=data.reports[profiles[fixed][0]].findIndex(r=>r.d===day);periods.set(fixed,idx<0?data.reports[profiles[fixed][0]].length-1:idx);select(fixed);savedCompare=compare};
 select(0);return el;
}
