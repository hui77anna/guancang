const profiles=[
 ['duq','德鲁肯米勒','韩信','周期猎手','#8961b0','宏观周期、趋势获利','顺势重仓、择机出击','灵活转向、动态对冲','高确信度集中、灵活持有','宏观判断、趋势捕捉','宏观误判、趋势反转','利率转向时，不同行业的走势可能拉开差距。','政策信号反复，重仓方向可能快速逆转。',[5,4,2,3,2,5]],
 ['psh','阿卡曼','商鞅','价值改革者','#098571','优质低估、价值释放','集中建仓、主动治理','基本面约束、风险对冲','高度集中、中长期持有','企业研究、价值释放','个股集中、治理风险','管理层调整或业务拆分，可能让被低估的业务得到重新定价。','股东分歧或监管阻力可能拖慢改革。',[3,5,4,5,2,3]],
 ['brk','巴菲特','范蠡','复利宗师','#396fb6','优质企业、长期复利','估值驱动、价值布局','安全边际、现金储备','核心重仓、长期持有','商业判断、资本配置','价值误判、规模约束','市场流动性紧张时，现金储备可用于收购优质企业。','行业格局改变可能削弱核心企业的竞争优势。',[1,4,5,5,1,1]],
 ['ark','凯茜·伍德','郑和','未来开拓者','#c3584b','颠覆创新、产业成长','前瞻布局、主题投资','逻辑复核、动态再平衡','主题集中、主动调整','技术洞察、产业研究','高估值、技术不确定性','新技术成本下降可能加快产品普及。','融资成本上升或商业化推迟可能压低估值。',[2,3,3,1,5,4]]
];
const axes=['宏观择时','集中持仓','长期持有','价值导向','创新主题','调仓灵活性'];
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
export function profilePanel(onPick,data,esc){
 const el=document.createElement('section');
 el.id='profile';
 const point=(i,r)=>[180+Math.sin(i*Math.PI/3)*r,137-Math.cos(i*Math.PI/3)*r];
 const points=values=>values.map((v,i)=>point(i,18*v).join(',')).join(' ');
 el.innerHTML=`<div class="pf-panel">
 <div class="pf-tabs" role="group" aria-label="投资人">${profiles.map((p,i)=>`<button><small aria-hidden="true">0${i+1}</small>${p[1]}</button>`).join('')}</div>

 <div class="pf-intro" aria-live="polite"></div>
 <div class="pf-layout"><div class="pf-bio"><h3>投资策略</h3><dl></dl><div class="pf-swot"></div></div>
 <article class="pf-hold"><div class="pf-head"><h3></h3><select aria-label="持仓报告期"></select></div>
 <p></p><div class="pf-stocks"></div><small></small><a></a></article>
 <div class="pf-chart"><div class="pf-head"><h3>投资风格</h3><select aria-label="对比对象"></select></div>
 <svg viewBox="0 0 360 274" aria-label="投资风格雷达图，点击维度查看评分" role="group">
 ${[5,4,3,2,1].map(r=>`<polygon points="${points(axes.map(()=>r))}" fill="var(--green)" fill-opacity=".018" stroke="var(--line)"/>`).join('')}
 ${axes.map((_,i)=>`<path d="M180 137 L${point(i,90)}" stroke="var(--line)"/>`).join('')}
 <g class="pf-lines"></g>
 ${axes.map((a,i)=>{const [x,y]=point(i,120);return `<g class="pf-axis" transform="translate(${x} ${y})" tabindex="0" role="button"><rect x="-39" y="-17" width="78" height="34" rx="8" fill="transparent"/><text y="4" text-anchor="middle">${a}</text></g>`}).join('')}</svg>
 <div class="pf-read"></div><small>定性评分 1–5，越高表示该特征越突出，与收益无关。</small></div></div></div>`;
 const one=q=>el.querySelector(q), all=q=>[...el.querySelectorAll(q)];
 const menu=one('.pf-chart select'),svg=one('svg'),tabs=all('.pf-tabs button');
 let who=0,fixed=0,compare=-1,axis=0;
 function details(){
  const p=profiles[who];
  one('dl').innerHTML=['投资逻辑','进攻策略','防守策略','持仓策略'].map((label,i)=>`<div><dt>${label}</dt><dd>${p[5+i]}</dd></div>`).join('');
  one('.pf-swot').innerHTML=['优势','弱点','机会','威胁'].map((label,i)=>`<section><b>${'SWOT'[i]} · ${label}</b>${p[9+i]}</section>`).join('');
 }
 const period=one('.pf-hold select'), periods=new Map();
 function holdings(){
  const [key,name]=profiles[who],rr=data.reports[key],i=Number(period.value),r=rr[i],prev=rr[i-1];
  const rows=[...(r.revised||r.p)].sort((a,b)=>b.w-a.w).slice(0,5);
  const canon=x=>data.holdingAudit?.aliases[x.id]?.[0]||x.id;
  const old=new Map((prev?.revised||prev?.p||[]).map(x=>[canon(x),x]));
  const comparable=prev&&prev.scope===r.scope;
  const scope=key==='ark'?'ARKK · '+r.scope:r.scope==='psi'?'Pershing Square Inc. 合并 13F':'13F 非期权持仓';
  one('.pf-hold h3').textContent=name+' · 主要持仓';
  one('.pf-hold p').innerHTML=`${scope}　前 ${rows.length} 项合计 <b>${rows.reduce((a,x)=>a+x.w,0).toFixed(2)}%</b>`;
  one('.pf-stocks').innerHTML='<div><span>证券</span><span>权重</span><span>较上期</span></div>'+rows.map(x=>{
   const prior=old.get(canon(x)),delta=comparable&&prior?x.w-prior.w:null;
   const diff=delta==null?'—':(delta>0?'+':'')+delta.toFixed(2);
   return `<details><summary><strong>${esc(x.s)}</strong><span>${x.w.toFixed(2)}%</span><span class="${delta>0?'gain':delta<0?'loss':''}">${diff}</span><i><u style="width:${x.w}%"></u></i></summary><div>${esc(x.n)} · ${x.q==null?'股数未提供':x.q.toLocaleString('zh-CN')+' 股'}<br>${!prev?'样本首期':!comparable?'披露口径变化，无法直接比较':prior?'上期 '+prior.w.toFixed(2)+'% → 本期 '+x.w.toFixed(2)+'%':'上期未匹配，无法判断是否新建仓'}</div></details>`;
  }).join('');
  all('.pf-stocks details').forEach(row=>{
   row.querySelector('summary').dataset.info=Array.from(row.querySelector('div').childNodes,n=>n.textContent).filter(Boolean).join(' · ');
  });
  one('.pf-hold small').textContent=prev&&!comparable?'两期披露口径不同，暂不比较权重变化。':'变化单位为百分点，含后续修订。权重变化也受价格影响。';
  one('.pf-hold a').href='#peers/hold/'+key+'/'+r.d+'/revised';
  one('.pf-hold a').textContent='查看全部持仓与调仓事件 →';
 }
 period.onchange=()=>{periods.set(who,period.value);holdings()};
 const visible=()=>compare===-2?[who,...profiles.map((_,i)=>i).filter(i=>i!==who)]:compare<0?[who]:[who,compare];
 function read(a){
  all('.pf-axis').forEach((g,i)=>g.classList.toggle('hot',i===a));
  if(compare===-1){
   one('.pf-read').innerHTML='<b>'+axes[a]+'</b><span>'+['多大程度依据经济周期调整方向','资金是否集中于少数标的','是否倾向跨周期持有','选股时对估值与安全边际的重视程度','是否围绕新技术与产业变革布局','当判断改变时调整仓位的灵活程度'][a]+'</span>';
   return;
  }
  one('.pf-read').innerHTML='<b>'+axes[a]+'</b>'+visible().map(i=>`<span style="--dot:${profiles[i][4]}">${profiles[i][1]} <strong>${profiles[i].at(-1)[a]}</strong></span>`).join('');
 }
 function draw(){
  one('.pf-lines').innerHTML=visible().reverse().map(i=>{
   const p=profiles[i],v=p.at(-1),main=i===who;
   return `<polygon points="${points(v)}" stroke="${p[4]}" stroke-width="${main?2.6:1.7}" fill="${p[4]}" fill-opacity="${main?.14:.025}" stroke-dasharray="${main?'none':'5 3'}"/>`+(main?v.map((n,j)=>{const [x,y]=point(j,n*18);return `<circle cx="${x}" cy="${y}" r="4" fill="${p[4]}" stroke="var(--paper)" stroke-width="1.5"/>`}).join(''):'');
  }).join('');
  all('.pf-axis').forEach((g,i)=>{const n=profiles[who].at(-1)[i];g.setAttribute('aria-label',axes[i]+' '+n+' 分');g.querySelector('text').textContent=axes[i]+'  '+n});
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
  menu.value=String(compare);details();draw();
 }
 let savedCompare=-1,peekTimer,hovered=-1;

 tabs.forEach((b,i)=>{
  b.onpointermove=e=>{
   if(hovered===i)return;
   hovered=i;
   clearTimeout(peekTimer);
   if(e.pointerType==='mouse'&&i!==who)peekTimer=setTimeout(()=>{
    compare=savedCompare===i?fixed:savedCompare;select(i);
   },120);
  };
  b.onclick=()=>{clearTimeout(peekTimer);if(i!==who)select(i);fixed=i;savedCompare=compare;onPick(profiles[i][0])};
  b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const t=tabs[(i+(e.key==='ArrowLeft'?3:1))%4];t.focus();t.click()}};
 });
 one('.pf-tabs').onpointerleave=()=>{hovered=-1;clearTimeout(peekTimer);if(who!==fixed){compare=savedCompare;select(fixed)}};
 menu.onchange=()=>{savedCompare=compare=Number(menu.value);draw()};
 function inspect(e,persist){
  const m=svg.getScreenCTM();if(!m)return;
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
  const x=pt.x-180,y=pt.y-137;if(Math.hypot(x,y)<12)return;
  const a=(Math.round(Math.atan2(x,-y)*3/Math.PI)+6)%6;
  if(persist)axis=a;
  if(!all('.pf-axis')[a].classList.contains('hot'))read(a);
 }
 svg.onpointermove=e=>{if(e.pointerType==='mouse')inspect(e,false)};
 svg.onclick=e=>inspect(e,true);svg.onpointerleave=()=>read(axis);
 all('.pf-axis').forEach((g,i)=>g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();read(axis=i)}});
 el.restore=k=>{clearTimeout(peekTimer);fixed=Math.max(0,profiles.findIndex(p=>p[0]===k));select(fixed);savedCompare=compare};
 select(0);return el;
}
