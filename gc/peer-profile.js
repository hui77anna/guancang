import {fadeIn} from './peer-motion.js';
import portraits from './peer-portraits.webp';
const profiles=[
 ['duq','德鲁肯米勒','韩信','周期猎手','#8961b0','宏观周期、趋势获利','顺势重仓、择机出击','灵活转向、动态对冲','高确信度集中、灵活持有','宏观判断、趋势捕捉','宏观误判、趋势反转','利率转向时，不同行业的走势可能拉开差距。','政策信号反复，重仓方向可能快速逆转。',[5,4,2,3,2,5]],
 ['psh','阿卡曼','商鞅','价值改革者','#098571','优质低估、价值释放','集中建仓、主动治理','基本面约束、风险对冲','高度集中、中长期持有','企业研究、价值释放','个股集中、治理风险','管理层调整或业务拆分，可能让被低估的业务得到重新定价。','股东分歧或监管阻力可能拖慢改革。',[3,5,4,5,2,3]],
 ['brk','巴菲特','范蠡','复利宗师','#396fb6','优质企业、长期复利','估值驱动、价值布局','安全边际、现金储备','核心重仓、长期持有','商业判断、资本配置','价值误判、规模约束','市场流动性紧张时，现金储备可用于收购优质企业。','行业格局改变可能削弱核心企业的竞争优势。',[1,4,5,5,1,1]],
 ['ark','凯茜·伍德','郑和','未来开拓者','#c3584b','颠覆创新、产业成长','前瞻布局、主题投资','逻辑复核、动态再平衡','主题集中、主动调整','技术洞察、产业研究','高估值、技术不确定性','新技术成本下降可能加快产品普及。','融资成本上升或商业化推迟可能压低估值。',[2,3,3,1,5,4]]
];
const axes=['宏观择时','集中持仓','连续披露','价值导向','创新主题','调仓灵活性'];
const firms=['Duquesne','Pershing Square','Berkshire Hathaway','ARK Invest'];
const approaches=['把握周期','推动改革','长期持有','技术创新'];
const analogies=[
 ['像韩信用兵，先看形势再出手','德鲁肯米勒看利率和经济周期。看准趋势就重仓，形势变了就调整。'],
 ['像商鞅变法，主动推动改革','阿卡曼买入他认为被低估的公司，再以股东身份推动管理层改善经营。'],
 ['像范蠡经商，看重长期积累','巴菲特长期持有能持续赚钱的企业，让企业把利润再投入，赚取更多利润。'],
 ['像郑和远航，探索新方向','凯茜·伍德寻找能改变行业的新技术，在产品普及前就投资。']
];
const meanings=[
 '多大程度根据经济周期调整投资方向？',
 '前五大持仓合计占披露组合的多少？',
 '目前前五大持仓平均连续出现了多少期？',
 '选股时有多看重价格相对企业价值是否便宜？',
 '投资有多集中在新技术和新产业？',
 '投资判断改变时，会多快调整仓位？'
];
// Short display names only. Keep the original security and filing identifiers for comparisons.
const names={
 A:'安捷伦',AAPL:'苹果',AMD:'AMD',AMZN:'亚马逊',AXP:'美国运通',
 BABA:'阿里巴巴',BAC:'美国银行',BN:'布鲁克菲尔德','BRK-B':'伯克希尔 B',CMG:'Chipotle',
 COHR:'Coherent',COIN:'Coinbase',CP:'加拿大太平洋铁路',CPNG:'Coupang',CRSP:'CRISPR Therapeutics',
 CVX:'雪佛龙',EWZ:'巴西 ETF',EXAS:'Exact Sciences',FCX:'自由港麦克莫兰',FOXA:'福克斯',
 GE:'通用电气',GOOG:'谷歌母公司 C',GOOGL:'谷歌母公司 A',HHC:'霍华德休斯',HHH:'霍华德休斯控股',
 HLT:'希尔顿',ILMN:'Illumina',INSM:'Insmed',IWM:'罗素 2000 ETF',JPM:'摩根大通',
 KHC:'卡夫亨氏',KO:'可口可乐',LLY:'礼来',LOW:'劳氏',LW:'Lamb Weston',
 META:'Meta',MSFT:'微软',NFLX:'奈飞',NOW:'ServiceNow',NTRA:'Natera',
 NVDA:'英伟达',NVTA:'Invitae',PATH:'UiPath',PLTR:'Palantir',PM:'菲利普莫里斯',
 PS:'Pershing Square Inc.',QSR:'餐饮品牌国际',RBLX:'Roblox',ROKU:'Roku',RSP:'标普等权 ETF',
 SBUX:'星巴克',SE:'Sea',SHOP:'Shopify',SPCX:'SpaceX',STM:'意法半导体',
 STX:'希捷科技',TDOC:'Teladoc',TECK:'泰克资源',TEM:'Tempus AI',TEVA:'梯瓦制药',
 TMUS:'T-Mobile',TSLA:'特斯拉',TSM:'台积电',U:'Unity',UBER:'优步',
 VST:'Vistra',WDAY:'Workday',WFC:'富国银行',WWD:'伍德沃德',XLF:'金融板块 ETF',
 XYZ:'Block',YPF:'YPF',ZM:'Zoom',
 'OPENAI GROUP PBC SERIES C':'OpenAI C 系列','ANTHROPIC PBC-CL A':'Anthropic A 类'
};
export const shortName=x=>Object.hasOwn(names,x.s)?names[x.s]:x.n||x.s;
export function profilePanel(onPick,data,esc,api){
 const el=document.createElement('section');
 el.id='profile';
 el.style.setProperty('--pf-art',`url(${portraits})`);
 el.classList.toggle('pf-dark',document.documentElement.classList.contains('dark'));
 const point=(i,r)=>[180+Math.sin(i*Math.PI/3)*r,137-Math.cos(i*Math.PI/3)*r];
 const points=values=>values.map((v,i)=>point(i,18*v).join(',')).join(' ');
 el.innerHTML=`<div class="pf-panel">
 <div class="pf-tabs" role="group" aria-label="选择投资人">${profiles.map((p,i)=>`<button type="button" style="--person:${p[4]}"><strong>${p[1]}</strong><span>${approaches[i]}</span></button>`).join('')}</div>
 <div class="pf-intro">
  <div class="pf-story" aria-live="polite"></div>
  <div class="pf-snapshot"><label>持仓截至<select aria-label="持仓报告期"></select></label><div class="pf-numbers" aria-live="polite"></div></div>
 </div>
 <div class="pf-layout">
 <article class="pf-hold"><div class="pf-head"><h3>前五大持仓</h3><span class="pf-firm"></span></div>
 <p></p><div class="pf-change"></div><div class="pf-stocks"></div><small></small><a href="#"></a></article>
 <div class="pf-chart"><div class="pf-head"><h3>投资风格</h3><select aria-label="对比对象"></select></div>
 <p class="pf-guide">越靠外，特征越明显。分数不代表收益高低。</p>
 <div class="pf-legend"></div>
 <svg viewBox="0 0 360 274" aria-label="投资风格雷达图，悬停或轻点维度对比四人评分" role="group">
 ${[5,4,3,2,1].map(r=>`<polygon points="${points(axes.map(()=>r))}" fill="var(--green)" fill-opacity=".018" stroke="var(--line)"/>`).join('')}
 ${axes.map((_,i)=>`<path d="M180 137 L${point(i,90)}" stroke="var(--line)"/>`).join('')}
 <g class="pf-lines"></g>
 ${axes.map((a,i)=>{const [x,y]=point(i,120);return `<g class="pf-axis" transform="translate(${x} ${y})" tabindex="0" role="button"><rect x="-39" y="-17" width="78" height="34" rx="8" fill="transparent"/><text y="4" text-anchor="middle">${a}</text></g>`}).join('')}</svg>
 <div class="pf-guide pf-instruction">悬停或轻点一个维度，比较四人的分数。</div></div></div>
 <details class="pf-bio"><summary></summary><dl></dl><div class="pf-swot"></div></details></div>`;
 const one=q=>el.querySelector(q), all=q=>[...el.querySelectorAll(q)];
 const menu=one('.pf-chart select'),svg=one('svg'),tabs=all('.pf-tabs button');
 let who=0,compare=-2;
 const bio=one('.pf-bio');
 function details(){
  const p=profiles[who];
  bio.querySelector('summary').textContent=p[1]+'的投资策略、优势与风险';
  bio.querySelector('dl').innerHTML=['投资逻辑','进攻策略','防守策略','持仓策略'].map((label,i)=>`<div><dt>${label}</dt><dd>${p[5+i]}</dd></div>`).join('');
  bio.querySelector('.pf-swot').innerHTML=['擅长什么','潜在弱点','有利环境','外部风险'].map((label,i)=>`<section><b>${label}</b>${p[9+i]}</section>`).join('');
 }
 const oneMode=r=>!r.revised?'':el.getRootNode().getElementById?.('mode')?.value==='revised'?' · 含修订':' · 首报';
 const period=one('.pf-snapshot select'), periods=new Map();
 let views=[];
 function snapshot(j,day){
  const k=profiles[j][0],rr=api.holdingsFor(k);
  const i=rr.findLastIndex(r=>r.d<=day);
  if(i<0)return null;
  const r=rr[i],prev=rr[i-1],rows=[...r.p].sort((a,b)=>b.w-a.w).slice(0,5);
  const old=new Map((prev?.p||[]).map(x=>[x.id,x])),comparable=prev&&prev.scope===r.scope;
  const streak=rows.map(x=>{
   let n=0;
   for(let t=i;t>=0&&rr[t].scope===r.scope&&rr[t].p.some(y=>y.id===x.id&&y.w>0);t--)n++;
   return n;
  });
  const avg=streak.reduce((a,b)=>a+b,0)/rows.length,total=rows.reduce((a,x)=>a+x.w,0);
  const v=[...profiles[j].at(-1)];v[1]=+(total/20).toFixed(1);v[2]=+Math.min(5,avg*5/8).toFixed(1);
  const limit=j===who?api.moveLimits(rr)[i]:null;
  const moves=limit==null?0:r.p.filter(x=>api.isMove(limit,old.get(x.id)?.w,x.w)).length;
  return {r,prev,rows,old,comparable,streak,avg,total,v,moves};
 }
 function holdings(){
  const [key]=profiles[who],day=data.reports[key][Number(period.value)].d;
  views=profiles.map((_,j)=>snapshot(j,day));
  const {r,prev,rows,old,comparable,streak,total,moves}=views[who];
  const scope=key==='ark'?(r.scope==='N-PORT'?'ARKK 季报 · 已匹配持仓':'ARKK 每日持仓'):r.scope==='psi'?'合并申报 13F':'13F 披露持仓（不含期权）';
  one('.pf-firm').textContent=r.scope==='psi'?'Pershing Square Inc.':firms[who];
  one('.pf-numbers').innerHTML=`<div><span>第一大持仓 · ${esc(shortName(rows[0]))}</span><b>${rows[0].w.toFixed(2)}%</b></div><div><span>前五合计</span><b>${total.toFixed(2)}%</b></div>`;
  one('.pf-hold p').textContent=scope+(key==='ark'?'':oneMode(r));
  const paired=comparable?rows.filter(x=>old.has(x.id)):[];
  const magnitude=x=>Math.abs(x.w-old.get(x.id).w);
  const biggest=paired.slice().sort((a,b)=>magnitude(b)-magnitude(a))[0];
  const change=one('.pf-change');
  if(!prev)change.textContent='这是样本中的首份报告，暂无上期可比。';
  else if(!comparable)change.textContent=key==='ark'?'本期改用每日持仓，和上期季报的统计范围不同，暂不比较。':'本期改为合并申报，统计范围不同，暂不与上期比较。';
  else if(!biggest)change.textContent='这五项在上期都未匹配到记录，无法比较占比。';
  else if(magnitude(biggest)<.005)change.textContent='可比持仓的占比变化均小于 0.01 个百分点。';
  else{
   const before=old.get(biggest.id).w;
   const lead=paired.length===5?'前五中':paired.length===1?'仅有一项可比':'可比的 '+paired.length+' 项中';
   const focus=paired.length===1?'占比':'占比变化最大';
   change.innerHTML=`${lead}，<b>${esc(shortName(biggest))}</b> ${focus}，从 <b>${before.toFixed(2)}%</b> ${biggest.w>before?'升至':'降至'} <b>${biggest.w.toFixed(2)}%</b>。`;
  }
  one('.pf-stocks').innerHTML='<div><span>证券</span><span>占比</span><span>较上期</span></div>'+rows.map((x,j)=>{
   const prior=old.get(x.id),delta=comparable&&prior?x.w-prior.w:null;
   const diff=delta==null?'—':Math.abs(delta)<.005?'0.00':(delta>0?'+':'')+delta.toFixed(2);
   return `<details><summary><strong>${esc(shortName(x))}${x.s.length<=8&&x.s!==shortName(x)?`<em>${esc(x.s)}</em>`:''}</strong><span>${x.w.toFixed(2)}%</span><span class="${delta>0?'gain':delta<0?'loss':''}">${diff}</span><i><u style="width:${x.w}%"></u></i></summary><div>${esc(x.n)} · ${x.q==null?'股数未提供':x.q.toLocaleString('zh-CN')+' 股'} · 连续披露 ${streak[j]} 期<br>${!prev?'样本首期':!comparable?'披露口径变化，无法直接比较':prior?'上期 '+prior.w.toFixed(2)+'% → 本期 '+x.w.toFixed(2)+'%':'上期未匹配，无法判断是否新建仓'}<button>查看历史权重与事件 →</button></div></details>`;
  }).join('');
  all('.pf-stocks details').forEach((row,j)=>{
   row.querySelector('button').onclick=()=>onPick(key,r.d,rows[j].id);
  });
  const foot=one('.pf-hold small');
  foot.hidden=!paired.length;
  const rounding=paired.some(x=>{
   const before=old.get(x.id).w;
   return Math.abs(+x.w.toFixed(2)-before.toFixed(2)-(x.w-before).toFixed(2))>.005;
  });
  foot.textContent='变化以百分点计，股价涨跌也会影响占比。'+(rounding?'先算差值再四舍五入。':'')+(paired.length<rows.length?'「—」表示上期未匹配。':'');
  one('.pf-hold a').onclick=e=>{e.preventDefault();onPick(key,r.d,'')};
  one('.pf-hold a').textContent='查看全部持仓'+(moves?'及 '+moves+' 项重大变化':'与调仓事件')+' →';
 }
 period.onchange=()=>{
  periods.set(who,period.value);holdings();draw();onPick(profiles[who][0],views[who].r.d);
 };
 const visible=()=>(compare===-2?[who,...profiles.map((_,i)=>i).filter(i=>i!==who)]:compare<0?[who]:[who,compare]).filter(j=>views[j]);
 function draw(){
  closeTip();
  [...menu.options].forEach(o=>{if(+o.value>=0)o.disabled=!views[+o.value]});
  if(compare>=0&&!views[compare])compare=-2;
  menu.value=String(compare);
  const shown=visible();
  one('.pf-legend').hidden=compare===-1;
  one('.pf-legend').innerHTML=profiles.map((p,i)=>shown.includes(i)?`<span style="--swatch:${p[4]}" class="${i===who?'current':''}">${p[1]}</span>`:compare===-2?`<span>${p[1]}（暂无数据）</span>`:'').join('');
  one('.pf-lines').innerHTML=visible().reverse().map(i=>{
   const p=profiles[i],v=views[i].v,main=i===who;
   return `<polygon points="${points(v)}" stroke="${p[4]}" stroke-width="${main?3.2:1.5}" fill="${p[4]}" fill-opacity="${main?.16:0}" stroke-opacity="${main?1:.32}" stroke-linejoin="round"/>`+(main?v.map((n,j)=>{const [x,y]=point(j,n*18);return `<circle cx="${x}" cy="${y}" r="4" fill="${p[4]}" stroke="var(--paper)" stroke-width="1.5"/>`}).join(''):'');
  }).join('');
  all('.pf-axis').forEach((g,i)=>{const n=views[who].v[i];g.setAttribute('aria-label',axes[i]+' '+n+' 分');g.querySelector('text').textContent=compare===-1?axes[i]+'  '+n:axes[i]});
 }
 function select(i){
  const changed=who!==i;
  if(compare===i)compare=who;
  who=i;
  const p=profiles[i];
  tabs.forEach((b,j)=>b.setAttribute('aria-pressed',i===j));
  el.style.setProperty('--accent',p[4]);
  one('.pf-story').innerHTML=`<div class="pf-portrait" role="img" aria-label="${p[2]}的想象画像" style="background-position:${i%2*100}% ${i>1?100:0}%"></div><div><h2>${p[3]}</h2><div class="pf-analogy">${analogies[i][0]}</div><p>${analogies[i][1]}</p></div>`;
  if(changed)fadeIn(one('.pf-portrait'));
  const rr=data.reports[p[0]];
  period.innerHTML=rr.map((r,j)=>`<option value="${j}">${r.d}</option>`).reverse().join('');
  period.value=periods.get(i)??String(rr.length-1);holdings();
  menu.innerHTML='<option value="-1">单人视图</option><option value="-2">四人对比</option>'+profiles.map((q,j)=>i===j?'':`<option value="${j}">对比${q[1]}</option>`).join('');
  details();draw();
  if(changed)fadeIn(one('.pf-lines'));
 }
 tabs.forEach((b,i)=>{
  b.onclick=()=>{if(i===who)return;select(i);onPick(profiles[i][0],views[i].r.d)};
  b.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();const t=tabs[(i+(e.key==='ArrowLeft'?3:1))%4];t.focus();t.click()}};
 });
 menu.onchange=()=>{compare=Number(menu.value);draw()};
 const plot=document.createElement('div'),tip=document.createElement('div');
 plot.className='pf-plot';tip.className='pf-float';tip.hidden=true;
 tip.setAttribute('role','tooltip');tip.id='pf-compare-tip';
 svg.before(plot);plot.append(svg,tip);
 let active=-1,touch=false;
 function closeTip(){
  tip.hidden=true;active=-1;touch=false;
  all('.pf-axis').forEach((g,i)=>{g.classList.remove('hot');g.removeAttribute('aria-describedby')});
 }
 function preview(a){
  if(active===a)return;
  active=a;
  all('.pf-axis').forEach((g,i)=>{
   g.classList.toggle('hot',i===a);
   if(i===a)g.setAttribute('aria-describedby',tip.id);else g.removeAttribute('aria-describedby');
  });
  const measured=a===1||a===2;
  const asOf=views[who].r.d;
  tip.innerHTML=`<header><b>${axes[a]}</b><small>${measured?"披露数据":"风格判断"} · 5 分制</small></header><p>${meanings[a]}</p>`+profiles.map((p,i)=>{
   const v=views[i],score=v?.v[a];
   const raw=!v?'无数据':a===1?v.total.toFixed(2)+'%':a===2?v.avg.toFixed(1)+' 期':'';
   return `<div class="${i===who?'selected':''}" style="--dot:${p[4]}"><span>${p[1]}${measured&&v&&v.r.d!==asOf?`<small>${v.r.d}</small>`:""}</span><small>${raw}</small><strong>${score??'—'}</strong></div>`;
  }).join('')+(measured?'<footer>'+(a===1?'占比每 20% 计 1 分。':'连续 8 期为满分，披露频率可能不同。')+'截至 '+views[who].r.d+' 各取最近一期。</footer>':'');
  tip.dataset.side=a>0&&a<4?'left':'right';
  const entering=tip.hidden;tip.hidden=false;
  if(entering)fadeIn(tip);
 }
 function inspect(e,toggle){
  const m=svg.getScreenCTM();if(!m)return;
  const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
  const x=pt.x-180,y=pt.y-137;
  if(Math.hypot(x,y)<10){closeTip();return}
  const a=(Math.round(Math.atan2(x,-y)*3/Math.PI)+6)%6;
  if(toggle&&touch&&active===a){closeTip();return}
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
   if(e.key==='Enter'||e.key===' '){e.preventDefault();preview(i)}
  };
 });
 el.restore=(k,day)=>{
  const fixed=Math.max(0,profiles.findIndex(p=>p[0]===k));
  const reports=data.reports[profiles[fixed][0]],idx=reports.findIndex(r=>r.d===day);
  periods.set(fixed,idx<0?reports.length-1:idx);
  select(fixed);
 };
 select(0);return el;
}
