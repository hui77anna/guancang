import {reveal} from './peer-motion.js';

const pct=x=>(x<-.05?'−':x>=.05?'+':'')+Math.abs(x).toFixed(1)+'%';
const month=d=>d.slice(0,7);
const labels={
 duq:'前三大持仓模拟',psh:'PSH 基金净值',brk:'伯克希尔 B 股',ark:'ARKK 基金市价',spy:'SPY 基准',gc:'规则回测'
};
function card(type,cls,html){
 const n=document.createElement(type);n.className=cls;n.innerHTML=html;return n;
}
// Use the plotted, rebased points for all interval summaries, including the peak dates.
export function periodStats(rows){
 const low=rows.reduce((a,b)=>b.d<a.d?b:a);
 const peak=rows.filter(x=>x.t<=low.t).reduce((a,b)=>b.r>a.r?b:a);
 return {gain:rows.at(-1).r,loss:low.d,peak:peak.t,trough:low.t};
}
export function performanceView({perf,byId,names,oursLabel,managers,esc}){
 const fig=byId('performance-figure'),leg=byId('leg'),metrics=perf.querySelector('.metrics');
 const events=byId('eventkey'),toggle=byId('marks').parentElement;
 const header=card('header','perf-header','<div><h2>收益与风险</h2><p class="sub"></p></div><div class="start-choice"><span>起点</span></div>');
 const summary=card('p','perf-summary','');
 summary.setAttribute('aria-live','polite');
 const chart=card('article','card performance','');
 const compare=card('aside','card comparison','<div class="compare-heading"><h3>对比组合</h3><button type="button">全部显示</button></div><p class="hint">勾选对比对象，悬停在名称上可突出对应曲线。</p><div class="compare-cols"><span>观察对象</span><span>累计收益</span><span>最大回撤</span></div>');
 const reset=compare.querySelector('button');
 compare.append(leg);
 const scope=card('div','comparison-note','<p>最大回撤按月末计算。模拟组合、基金和股票的收益口径不同。</p><a href="#peers/sources">了解计算口径 →</a>');
 compare.append(scope);
 const guide=card('details','peer-fold','<summary>为什么选这四位？</summary><div class="peer-reasons"></div>');
 const reasons=['看前三大持仓的变化会怎样影响模拟组合。','看集中投资和对冲在市场下跌时的表现。','观察长期持有的核心股票在不同阶段的占比。','观察创新主题基金的波动和回撤。'];
 guide.lastElementChild.innerHTML=Object.entries(managers).map(([k,n],i)=>`<a href="#peers/profile/${k}"><b>${n} ↗</b><span>${reasons[i]}</span></a>`).join('');
 compare.append(guide);
 const main=card('div','perf-grid','');
 chart.append(fig);
 main.append(chart,compare);
 const eventPanel=card('div','perf-events','<div><h3>历史事件</h3></div>');
 eventPanel.firstChild.append(toggle);eventPanel.append(events);
 chart.append(eventPanel);
 const detail=card('details','card peer-fold perf-detail','<summary>回撤发生在哪几个月？</summary><div class="period-list"></div>');
 const archive=card('details','card peer-fold perf-detail','<summary>全样本明细与日收盘回撤</summary><div><p class="sub"></p></div>');
 archive.lastChild.append(metrics);
 const head=perf.querySelector('.titlebar');
 head.remove();
 perf.replaceChildren(header,summary,main,detail,archive);
 const inputs=new Map();
 let lastFrom,signature;
 function update({series,active,cfg,from,to}){
  const keys=['duq','psh','brk','ark','spy','gc'].filter(k=>series[k]);
  if(!inputs.size){
   for(const k of keys){
    const input=leg.querySelector('[data-series="'+k+'"]'),label=input.parentElement;
    inputs.set(k,input);
    input.setAttribute('aria-label','显示'+names[k]+'曲线');
    input.style.accentColor=cfg[k][1];
    label.style.setProperty('--key',cfg[k][1]);
    label.innerHTML=`<span class="series-person"><b>${names[k]}</b><small>${labels[k]}</small></span><b class="series-gain"></b><span class="series-loss"></span>`;
    label.prepend(input);leg.append(label);
   }
   const seg=perf.querySelector('.perf-from');
   if(seg){
    seg.querySelectorAll('.seg-l').forEach(n=>n.remove());
    header.lastElementChild.append(seg);
   }else header.lastElementChild.hidden=true;
   reset.onclick=()=>{
    for(const [k,input] of inputs){input.checked=true;active.add(k)}
    inputs.values().next().value.dispatchEvent(new Event('change',{bubbles:true}));
   };
   archive.querySelector('p').textContent=month(from)+' 至 '+month(to)+'，这里固定展示完整区间。部分序列仅提供月末数据。';
   if(series.gc)scope.prepend(card('p','',esc(oursLabel())));
   const more=card('details','peer-fold compare-method','<summary>数据口径与回测配比</summary>');
   compare.insertBefore(more,scope);more.append(scope);
  }
  const current=from+'|'+keys.filter(k=>active.has(k)).join(',');
  if(signature===current)return;
  const previous=lastFrom;
  signature=current;lastFrom=from;
  const stats=Object.fromEntries(keys.map(k=>[k,periodStats(series[k])]));
  const shown=keys.filter(k=>active.has(k));
  reset.disabled=shown.length===keys.length;
  for(const [k,el] of inputs){
   const line=el.parentElement;
   el.checked=active.has(k);
   el.disabled=shown.length===1&&el.checked;
   line.classList.toggle('muted',!el.checked);
   const gain=line.querySelector('.series-gain');
   gain.textContent=pct(stats[k].gain);gain.classList.toggle('neg',stats[k].gain<0);
   line.querySelector('.series-loss').textContent=pct(stats[k].loss);
  }
  const top=shown.reduce((a,b)=>stats[b].gain>stats[a].gain?b:a);
  const calm=shown.reduce((a,b)=>stats[b].loss>stats[a].loss?b:a);
  const chosen=k=>`<b>${names[k]}${k==='duq'?'（模拟）':''}</b>`;
  header.querySelector('p').textContent=month(from)+' 至 '+month(to)+' · 月末数据';
  summary.innerHTML=shown.length===1
   ?`${chosen(top)} 累计收益 <b>${pct(stats[top].gain)}</b>，最大回撤 <b>${pct(stats[top].loss)}</b>。`
   :`已选对象中，${chosen(top)} 累计收益最高 <b>${pct(stats[top].gain)}</b>，${calm===top?'同时':chosen(calm)} 最大回撤最浅 <b>${pct(stats[calm].loss)}</b>。`;
  detail.querySelector('.period-list').innerHTML=shown.map(k=>{
   const v=stats[k];
   return `<div><b>${names[k]}</b><span>${v.loss<0?month(v.peak)+' → '+month(v.trough):'无回撤'}</span><strong>${pct(v.loss)}</strong></div>`;
  }).join('');
  if(previous&&from!==previous)reveal(summary,3);
 }
 return {update};
}

// These examples use the dated observations, independent of the user's chart window.
export function learningView(panel,{cases,data,esc,oursLabel}){
 const range=data.series.spy.pts;
 const position=(k,s,d)=>data.reports[k].find(r=>r.d===d)?.p.find(x=>x.s===s);
 const seriesAt=(k,d)=>data.series[k].pts.find(p=>p[0]===d);
 const n1=position('duq','NTRA','2026-06-30'),n2=position('duq','NTRA','2026-09-30');
 const a1=position('brk','AAPL','2024-03-31'),a2=position('brk','AAPL','2024-06-30');
 const psh=data.series.psh.officialMTD?.['2020-03-31'],spy=seriesAt('spy','2020-03-31');
 const ark=data.series.ark.pts.filter(x=>x[0]>='2021-01-31'&&x[0]<='2022-02-28');
 const items=[];
 if(n1&&n2&&n1.q>n2.q&&n1.w<n2.w){
  items.push(['德鲁肯米勒','Natera · 2026 年二至三季度','占比升了，说明买入了吗？',
   `<div class="change-pair"><span>占比 <b>${n1.w.toFixed(2)}% → ${n2.w.toFixed(2)}%</b></span><span>股数 <b>减少 ${(n1.q-n2.q).toLocaleString('zh-CN')} 股</b></span></div>`,
   '同一只股票，占比上升，披露股数却减少。股价和组合里其他资产的变化都会影响占比。','查看 Natera 案例','cases/NTRA']);
 }
 if(ark.length>1){
  const points=ark.map((x,i)=>[i*190/(ark.length-1),3-x[2]*72].join(',')).join(' ');
  items.push(['凯茜·伍德','ARKK · 2021 年 1 月至 2022 年 2 月','加息之前，回撤已经开始了吗？',
   `<div class="lesson-spark"><span>加息前一个月末<b>${pct(ark.at(-1)[2]*100)}</b></span><svg aria-hidden="true" viewBox="0 0 190 48" preserveAspectRatio="none"><path d="M0 3H190" stroke="var(--line)" stroke-dasharray="4 3"/><polyline stroke="currentColor" fill="none" stroke-width="2" stroke-linejoin="round" points="${points}"/></svg></div>`,
   '美联储在 2022 年 3 月启动这一轮加息。到 2 月底，ARKK 已从此前月末高点回落，不能把整段跌幅都归因于加息。','对照加息前后的表现','events/2022-03-16']);
 }
 if(a1?.q&&a2?.q&&a1.q>a2.q){
  const bar=(label,n)=>`<div><span>${label}</span><i style="--length:${100*n/a1.q}%"></i><b>${(n/1e8).toFixed(2)} 亿股</b></div>`;
  items.push(['巴菲特','伯克希尔 · 苹果持股数量','长期持有，是否意味着从不减仓？',
   `<div class="lesson-bars">${bar('2024 年 3 月',a1.q)}${bar('2024 年 6 月',a2.q)}</div>`,
   '伯克希尔在 2024 年二季度减持了苹果，季末仍持有相当数量的股票。持有多久和持有多少，是两个问题。','查看苹果减仓案例','cases/AAPL']);
 }
 if(psh!=null&&spy?.[3]!=null){
  const relative=(name,r)=>`<div><span>${name}</span><i class="${r<0?'negative':''}" style="--length:${Math.abs(r)*50/Math.max(Math.abs(psh),Math.abs(spy[3]))}%"></i><b>${pct(r*100)}</b></div>`;
  items.push(['阿卡曼','2020 年 3 月 · 当月收益','市场下跌时，持仓之外还有什么？',
   `<div class="lesson-bars relative">${relative('PSH 基金',psh)}${relative('标普 500',spy[3])}</div>`,
   '同一个月，PSH 和大盘走势相反。阿卡曼在投资者信里披露了信用对冲，这部分操作无法只靠股票持仓表看出来。','查看对冲时间线','cases/HEDGE']);
 }
 panel.className='section study';
 panel.innerHTML=`<article class="card lessons"><h2>对我们的启发</h2><p class="sub">用当时的持仓和收益，回答几个常见问题。</p><div class="lesson-grid">${items.map(([person,when,question,graphic,copy,text,href],i)=>`<a href="#peers/${href}" style="--example:${['#8961b0','#c3584b','#396fb6','#098571'][i]}"><small><b>${person}</b>　${when}</small><h3>${question}</h3><div class="lesson-figure">${graphic}</div><p>${esc(copy)}</p><span>${text} →</span></a>`).join('')}</div></article>`;
 if(data.series.gc){
  const g=data.series.gc;
  const ours=card('article','card study-ours',`<div><h3>观仓的全区间回测</h3><p class="sub">${month(range[0][0])} 至 ${month(range.at(-1)[0])} · ${esc(oursLabel())}</p></div><div><small>累计收益</small><b>${pct(g.total*100)}</b></div><div><small>最大月末回撤</small><b>${pct(g.dd*100)}</b></div><a href="#peers">对比走势 →</a>`);
  panel.append(ours);
 }
 const list=card('article','card case-library','<h2>调仓案例</h2><p class="sub">选择一笔操作，沿时间线查看当时的价格、持仓与出处。</p><div></div>');
 const people={NVDA:'德鲁肯米勒',NTRA:'德鲁肯米勒',AAPL:'巴菲特',COIN:'凯茜·伍德',NFLX:'阿卡曼',HEDGE:'阿卡曼'};
 list.lastElementChild.innerHTML=cases.map(f=>`<a href="#peers/cases/${esc(f.key)}"><b>${people[f.key]||esc(f.manager)}</b><span>${esc(f.title)}</span><small>${f.key==='HEDGE'?'信用对冲':esc(f.key)}　→</small></a>`).join('');
 panel.append(list);
}

export function sourceGuide(panel,data,oursLabel){
 const guides=[
  ['returns','收益从哪里来？','基金净值、复权市价和持仓模拟各有不同的范围。'],
  ['duq','德鲁肯米勒的收益怎么算？','只模拟披露后的前三大非期权持仓，实际收益未知。'],
  ['risk','最大回撤怎样计算？','从此前高点到随后低点，按月末和日收盘分别计算。'],
  ['holdings','13F 持仓包括什么？','占比按披露范围计算，不能还原全部资产。'],
  ['psh','为什么阿卡曼的持仓出现断点？','2026 年二季度起改为合并申报，前后范围不同。'],
  ['ark','为什么 ARKK 有些持仓没有连线？','季报与发行方每日持仓的覆盖范围不同。']
 ];
 const original=[...panel.querySelectorAll(':scope > p')],footer=panel.querySelector('.foot');
 panel.querySelector('h2').after(card('p','sub','先看每项数据能说明什么。展开后可查计算方法和原始来源。'));
 guides.forEach(([key,title,brief],i)=>{
  const row=card('details','source-row',`<summary><b>${title}</b><span>${brief}</span></summary>`);
  row.dataset.method=key;
  const body=original[i];body.querySelector('b')?.remove();body.before(row);row.append(body);
 });
 if(data.series.gc){
  const row=card('details','source-row','<summary><b>观仓曲线代表什么？</b><span>历史规则回测，结果受配比和计价币种影响。</span></summary><p></p>');
  row.lastChild.textContent=oursLabel()+'。按月末净值计算累计变化，仅用于比较历史表现。';
  footer.before(row);
 }
 footer.querySelector('a[download][href$=".zip"]').textContent='研究数据（ZIP）';
 return key=>{
  const row=[...panel.querySelectorAll('details')].find(d=>d.dataset.method===key);
  if(key&&row)row.open=true;
 };
}
