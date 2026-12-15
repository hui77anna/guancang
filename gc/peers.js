import {profilePanel} from './peer-profile.js';
import {mountCaseView} from './peer-cases.js';
import peerStyles from './peers.css';

const assetBase='竞品研究/';
const managers={duq:['德鲁肯米勒','Duquesne · 前三大持仓模拟'],psh:['阿卡曼','PSH · 基金净值'],brk:['巴菲特','伯克希尔 · B 股市价'],ark:['凯茜·伍德','ARKK · ETF 市价']};
const caseKeys={duq:'NVDA',psh:'NFLX',brk:'AAPL',ark:'COIN'};
const percent=n=>(n>0?'+':'')+(100*n).toFixed(1).replace('-','−')+'%';
const panelKeys=['perf','hold','cases','events','learn','sources'];
const styleTag={duq:'集中押注少数成长股',psh:'少数重仓 + 宏观对冲',brk:'长期持有、很少动',ark:'押注高成长主题，波动大'};
const darkColors={paper:'#272f3a',ink:'#edf2f3',muted:'#bdc9cf',grid:'#404b55',event:'#a8bbc8',up:'#ef827a',down:'#50ad9c',dd:'#e5ba74',wash:'#494136',period:'#344854',hold:'#99c3dc'};

const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const oursLabel=()=>{const o=window.GC_PEER_OURS;return o?'标普 '+o.w.sp+' / BTC '+o.w.btc+' / 黄金 '+o.w.gold+' · 按观仓规则回测，含买卖信号 · '+(o.ccy==='USD'?'美元':'人民币')+'计':''};
export function mountPeers(host,{mountPeerReport,data,bars,panels,cases}){
  const ours=window.GC_PEER_OURS;
  if(ours&&!data.series.gc){
    const sp=data.series.spy.pts,v=sp.map(q=>ours.m[q[0].slice(0,7)]);
    if(v.every(x=>x>0)){
      let pk=v[0],pkD=sp[0][0],dd=0,peak=pkD,trough=pkD;
      const pts=sp.map((q,i)=>{if(v[i]>pk){pk=v[i];pkD=q[0]}const d=v[i]/pk-1;if(d<dd){dd=d;peak=pkD;trough=q[0]}return [q[0],v[i]/v[0]-1,d,i?v[i]/v[i-1]-1:0]});
      data.series.gc={pts,total:pts.at(-1)[1],dd,peak,trough};
    }
  }
  const root=host.shadowRoot||host.attachShadow({mode:'open'});
  const style=document.createElement('style');
  style.textContent=peerStyles;
  const workspace=document.createElement('div');
  workspace.innerHTML=panels;
  root.replaceChildren(style,workspace);
  const byId=id=>root.getElementById(id);
  const sections=Object.fromEntries(panelKeys.filter(k=>k!=='cases'&&k!=='learn').map(k=>[k,byId(k)]));
  sections.cases=document.createElement('section');sections.cases.id='cases';sections.hold.after(sections.cases);
  sections.learn=document.createElement('section');sections.learn.id='learn';sections.learn.className='section card';workspace.append(sections.learn);
  for(const panel of Object.values(sections))panel.hidden=true;
  const footer=workspace.querySelector('.foot');
  byId('sources').append(footer);
  for(const a of footer.querySelectorAll('a[download]')){
    a.href=assetBase+a.getAttribute('href');
    if(location.protocol==='file:' && a.pathname.endsWith('.png')){
      a.removeAttribute('download');a.target='_blank';a.rel='noopener';
      a.textContent='查看'+a.textContent+' ↗';
    }
  }
  for(const a of workspace.querySelectorAll('a[href^="https:"]')){a.target='_blank';a.rel='noreferrer'}
  const reasons={duq:'看前三大持仓更替时，组合对单只股票的依赖如何变化。',psh:'跟踪少数核心持仓，比较增减仓前后的权重。',brk:'观察长期重仓股在不同市场阶段的占比变化。',ark:'用主题 ETF 的披露记录，观察成长股集中带来的波动。'};
  const perf=byId('perf');
  const title=perf.querySelector('.titlebar');
  const chart=document.createElement('article');chart.className='card performance';
  chart.append(title,byId('leg'),byId('performance-figure'));
  const compare=document.createElement('aside');compare.className='card peer-rank';
  const months=data.series.spy.pts;
  compare.innerHTML='<h2>为什么选这四家？</h2><p class="sub">'+months[0][0].slice(0,7)+' 至 '+months.at(-1)[0].slice(0,7)+'</p><div class="rank-head"><span>机构</span><span>区间收益</span><span>最大月末回撤</span></div>';
  for(const [k,[name,scope]] of Object.entries(managers)){
    const a=document.createElement('a');a.href='#peers/hold/'+k;
    const s=data.series[k];a.className='rank-row';
    a.setAttribute('aria-label','查看'+name+'的持仓变化');
    a.innerHTML='<span><b>'+name+'</b><small>'+styleTag[k]+' · '+scope+'</small><small>'+reasons[k]+'</small></span><b class="'+(s.total>=0?'pos':'neg')+'">'+percent(s.total)+'</b><span>'+percent(s.dd)+'　›</span>';
    compare.append(a);
  }
  if(data.series.gc){const g=data.series.gc,a=document.createElement('div');a.className='rank-row ours';
    a.innerHTML='<span><b>观仓推荐配比</b><small>'+esc(oursLabel())+'</small></span><b class="'+(g.total>=0?'pos':'neg')+'">'+percent(g.total)+'</b><span>'+percent(g.dd)+'</span>';compare.append(a)}
  compare.insertAdjacentHTML('beforeend','<p class="tag-note">四组样本分别观察集中度、核心持仓、长期持有和主题投资。收益口径各异，不能直接视作基金排名。</p>');
  const download=document.createElement('a');download.className='action';download.download='研究数据.zip';download.href=assetBase+'研究数据.zip';download.textContent='下载研究数据 ↓';compare.append(download);
  const top=document.createElement('div');top.className='overview';top.append(chart,compare);perf.prepend(top);
  // 一句话结论：先告诉人看什么，再给图
  const who={...Object.fromEntries(Object.entries(managers).map(([k,[n]])=>[k,n])),spy:'标普 500'};
  const S=Object.entries(data.series).filter(([k])=>who[k]).map(([k,s])=>({k,n:who[k],t:s.total,d:s.dd}));
  const pick=(f)=>S.reduce((a,b)=>f(b,a)?b:a);
  const hi=pick((a,b)=>a.t>b.t),calm=pick((a,b)=>Math.abs(a.d)<Math.abs(b.d)),deep=pick((a,b)=>Math.abs(a.d)>Math.abs(b.d)),spy=S.find(x=>x.k==='spy');
  const beat=S.filter(x=>x.k!=='spy'&&x.t>spy.t).map(x=>x.n);
  const take=document.createElement('div');take.className='takeaway';
  const tile=(lab,n,v,sub,c)=>'<div><small>'+lab+'</small><b>'+n+'</b><span class="'+c+'">'+v+'</span><em>'+sub+'</em></div>';
  take.innerHTML=tile('收益最高',hi.n,percent(hi.t),'但中途最多跌 '+percent(hi.d).replace('+',''),'pos')
    +tile('最抗跌',calm.n,percent(calm.d),'最大回撤最浅，收益 '+percent(calm.t),'')
    +tile('跌得最深',deep.n,percent(deep.d),'收益 '+percent(deep.t),'neg')
    +tile('跑赢标普 500',beat.length+' / '+(S.length-1)+' 家',percent(spy.t),beat.length?beat.join('、'):'没有一家','');
  const G=data.series.gc;
  if(G){
    const firms=S.filter(x=>x.k!=='spy'),beatUs=firms.filter(x=>G.total>x.t),calmer=firms.filter(x=>Math.abs(G.dd)<Math.abs(x.d));
    take.innerHTML+=tile('观仓推荐配比','跑赢 '+beatUs.length+' / '+firms.length+' 家',percent(G.total),'最大回撤 '+percent(G.dd).replace('+',''),'');
    take.classList.add('five');
    const top=firms.reduce((a,b)=>b.t>a.t?b:a);
    const say=document.createElement('p');say.className='peer-say';
    say.innerHTML='<b>'+top.n+'</b> 收益最高（'+percent(top.t)+'），观仓推荐配比 '+percent(G.total)+'，跑赢了 <b>'+beatUs.length+' / '+firms.length+'</b> 家；最大回撤 '+percent(G.dd).replace('+','')+(calmer.length===firms.length?'，<b>比任何一家都低</b>。':'，比 '+calmer.length+' 家低。')+'<small>'+esc(oursLabel())+'</small>';
    perf.prepend(say);
  }
  perf.prepend(take);
  if(G)perf.prepend(perf.querySelector('.peer-say'));
  const metrics=document.createElement('article');metrics.className='card';
  metrics.innerHTML='<h2>区间表现对照</h2>';metrics.append(perf.querySelector('.metrics'));top.after(metrics);
  {const firms=S.filter(x=>x.k!=='spy'),hi2=firms.reduce((a,b)=>b.t>a.t?b:a),deep2=firms.reduce((a,b)=>Math.abs(b.d)>Math.abs(a.d)?b:a),calm2=firms.reduce((a,b)=>Math.abs(b.d)<Math.abs(a.d)?b:a);
   const items=[
     ['集中押注，收益高，回撤也深',deep2.n+' 最大回撤 '+percent(deep2.d).replace('+','')+'，收益 '+percent(deep2.t)+'。普通人很难在跌掉大半时拿住不动。'],
     ['回撤浅的不一定收益低',calm2.n+' 最大回撤只有 '+percent(calm2.d).replace('+','')+'，收益 '+percent(calm2.t)+'。少犯大错，复利就能慢慢起作用。'],
     ['最高收益来自少数大赌注',hi2.n+' 收益 '+percent(hi2.t)+'，靠的是几只重仓股，这很难复制。'],
   ];
   if(data.series.gc)items.push(['所以观仓选择：分散 + 止损','分散到四类资产，BTC 跌破均线就卖。推荐配比同期收益 '+percent(data.series.gc.total)+'，最大回撤 '+percent(data.series.gc.dd).replace('+','')+'。']);
   sections.learn.innerHTML='<h2>对我们的启发</h2><p class="sub">草稿：由上面的数据自动生成，待同事改写和补充例子。</p><ol class="learn">'+items.map(([t,d])=>'<li><b>'+t+'</b><span>'+d+'</span></li>').join('')+'</ol>';}
  sections.hold.classList.add('card');sections.events.classList.add('card');sections.sources.classList.add('card');
  const nav=document.getElementById('peer-nav');
  if(!document.getElementById('portrait-shell')){
    const skin=document.createElement('style');skin.id='portrait-shell';
    skin.textContent=`
    #v-peers.portrait-view>.hero{display:none}
    .portrait-view #peer-nav{margin:0 0 18px;padding:6px 0;border-radius:0;background:var(--bg);top:var(--top-h,60px);box-shadow:none;border-bottom:1px solid var(--line);gap:clamp(12px,2vw,30px)}
    .portrait-view #peer-nav a{padding:10px 0;white-space:nowrap;border-radius:0}
    .portrait-view #peer-nav a.on{background:none;box-shadow:0 2px var(--green)}
    @media(max-width:600px){.portrait-view #peer-nav{gap:0;justify-content:space-between;margin-bottom:12px}.portrait-view #peer-nav .fill{display:none}.portrait-view #peer-nav a{font-size:clamp(11px,3.2vw,13px);padding-inline:0}}
    @media(max-width:900px){
      .bar:has([data-tab="peers"].on) .nav{order:9;width:100%;margin:0;padding-bottom:5px}
      .bar:has([data-tab="peers"].on) .nav a{flex:1;justify-content:center;min-height:40px;padding-inline:4px}
    }
    @media(max-width:475px){
      .bar:has([data-tab="peers"].on) #top-date{display:none}
      .bar:has([data-tab="peers"].on){gap:0;padding:2px 6px 0 10px}
      .bar:has([data-tab="peers"].on) .demo{padding:1px 4px}
    }
    @media(max-width:370px){
      .bar:has([data-tab="peers"].on) .brand img,.bar:has([data-tab="peers"].on) .nav svg{display:none}
      .bar:has([data-tab="peers"].on) .nav a{font-size:14px}
    }
    `;document.head.append(skin);
  }
  nav.querySelector('[data-panel=hold]')?.remove();
  nav.querySelector('[data-panel=perf]').textContent='收益与风险';
  if(!nav.querySelector('[data-panel=profile]'))nav.insertAdjacentHTML('afterbegin','<a href="#peers/profile" data-panel="profile">风格与持仓</a>');
  const nearTop=()=>host.scrollIntoView({block:'start',behavior:'instant'});
  const keyLink=(panel,detail='')=>panel==='perf'?'#peers':'#peers/'+panel+(detail?'/'+detail:'');
  function navigate(panel,selection){
    const key=panel==='cases'?(caseKeys[selection]||''):selection;
    const hash=keyLink(panel,key);
    if(location.hash===hash)nearTop();else location.hash=hash;
  }
  function remember(panel,hash){
    const l=nav.querySelector('[data-panel="'+panel+'"]');if(l)l.href=hash;
    document.querySelector('.nav [data-tab="peers"]').href=hash;
  }
  const holdHeading=sections.hold.querySelector('.titlebar h2');
  function updateSelection(panel,selection){
    if(panel==='hold' && !sections.profile.hidden){
      panel='profile';sections.profile.restore(...selection.split('/'));
    }
    if(panel==='profile')holdHeading.textContent=managers[selection.split('/')[0]][0]+' · 持仓变化';
    const hash=keyLink(panel,selection);
    history.replaceState(history.state,'',hash);remember(panel,hash);previousHash=hash;
  }
  const dark=document.documentElement.classList.contains('dark');
  const api=mountPeerReport(root,data,bars,{assetBase,dark,onNavigate:navigate,onChange:updateSelection,chartColors:dark?darkColors:undefined});
  sections.profile=profilePanel((k,d,id)=>{
    api.restoreHold(k,d,byId('mode').value);
    updateSelection('profile',[k,d,byId('mode').value].join('/'));
    if(id!==undefined){
      const security=byId('security');
      security.value=id;security.dispatchEvent(new Event('change'));
      sections.hold.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    }
  },data,esc,api);
  workspace.prepend(sections.profile);
  const caseView=mountCaseView(sections.cases,cases,assetBase);
  let last='',previousHash='';
  nav.addEventListener('click',e=>{
    const a=e.target.closest('a[data-panel]');
    if(a && a.hash===location.hash && !e.ctrlKey && !e.metaKey)nearTop();
  });
  function route(hash){
    const [,requested,detail,date,mode]=hash.slice(1).split('/');
    const panel=['hold','profile'].includes(requested)?'profile':panelKeys.includes(requested)?requested:'perf';
    document.getElementById('v-peers').classList.toggle('portrait-view',panel==='profile');
    const align=last && last!==panel && nav.getBoundingClientRect().top<=document.getElementById('top').offsetHeight+12;
    const shown=panel==='profile'?['profile','hold']:panel==='cases'?['hold','cases']:[panel];
    for(const [k,s] of Object.entries(sections))s.hidden=!shown.includes(k);
    const navKey=panel==='cases'?'profile':panel;
    for(const a of nav.querySelectorAll('[data-panel]')){
      const selected=a.dataset.panel===navKey;a.classList.toggle('on',selected);
      if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    }
    if(panel!=='cases')remember(panel,hash);
    if(panel==='profile'){
      const k=Object.hasOwn(managers,detail)?detail:'duq';
      api.restoreHold(k,date||data.reports[k].at(-1).d,mode);
      sections.profile.restore(k,date);
      holdHeading.textContent=managers[k][0]+' · 持仓变化';
      api.resize();
      if(requested==='hold')requestAnimationFrame(()=>sections.hold.scrollIntoView({block:'start'}));
    }
    if(panel==='hold'&&!detail)caseView.select('');
    if(panel==='events'&&detail){const index=data.events.findIndex(e=>e[0]===detail);if(index>=0)api.setEvent(index,false)}
    if(panel==='cases'){holdHeading.textContent='持仓如何变化';caseView.select(detail);api.restoreHold();requestAnimationFrame(()=>sections.cases.scrollIntoView({block:'start'}))}
    if(panel==='perf'||panel==='hold'||panel==='cases')api.resize();
    if(align && hash!==previousHash)nearTop();
    last=panel;previousHash=hash;
  }
  return {route};
}
