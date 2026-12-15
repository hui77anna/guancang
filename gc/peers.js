import {performanceView,learningView,sourceGuide} from './peer-analysis.js';
import {initMotion,reveal} from './peer-motion.js';
import {profilePanel,shortName} from './peer-profile.js';
import {mountCaseView} from './peer-cases.js';
import peerStyles from './peers.css';

const assetBase='竞品研究/';
const managers={duq:'德鲁肯米勒',psh:'阿卡曼',brk:'巴菲特',ark:'凯茜·伍德'};
const caseKeys={duq:'NVDA',psh:'NFLX',brk:'AAPL',ark:'COIN'};
const names={...managers,spy:'标普 500',gc:'观仓推荐配比'};
const panelKeys=['perf','hold','cases','events','learn','sources'];
const darkColors={paper:'#141417',ink:'#f4f4f5',muted:'#b8b8be',grid:'#343438',event:'#a8bbc8',up:'#ef827a',down:'#50ad9c',dd:'#e5ba74',wash:'#494136',period:'#344854',hold:'#99c3dc'};

const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const oursLabel=()=>{
 const o=window.GC_PEER_OURS;
 if(!o)return '';
 return '标普 '+o.w.sp+'%'+(o.w.csi500?' / 中证 500 '+o.w.csi500+'%':'')+' / BTC '+o.w.btc+'% / 黄金 '+o.w.gold+'% · 含买卖信号 · '+(o.ccy==='USD'?'美元':'人民币')+'计';
};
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
  const dark=document.documentElement.classList.contains('dark');
  host.classList.toggle('study-dark',dark);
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
  const perf=performanceView({perf:sections.perf,byId,names,oursLabel,managers,esc});
  learningView(sections.learn,{cases,data,esc,oursLabel});
  const showMethod=sourceGuide(sections.sources,data,oursLabel);
  sections.events.insertAdjacentHTML('afterbegin','<a class="study-back" href="#peers">← 收益与风险</a>');
  const hold=sections.hold,period=hold.querySelector('.period');
  hold.querySelector('.titlebar').append(period);
  // Show the selected disclosure once, next to the period controls.
  hold.querySelector('.titlebar').after(byId('holdmeta'));
  const settings=document.createElement('details');
  settings.className='peer-fold hold-rules';
  settings.innerHTML='<summary>断线和零仓位怎么读？</summary><div></div>';
  settings.lastChild.append(byId('holdscope'),byId('reported-zero').closest('label'));
  byId('move-tip').after(settings);
  const clear=document.createElement('button');
  clear.className='trace-reset';clear.textContent='恢复主要持仓';clear.hidden=true;
  clear.onclick=()=>{byId('security').value='';byId('security').dispatchEvent(new Event('change'));byId('security').focus({preventScroll:true})};
  byId('holdleg').after(clear);
  const syncReset=()=>{clear.hidden=!byId('security').value};
  new MutationObserver(syncReset).observe(byId('holdleg'),{childList:true});
  const aliases=new Map(Object.values(data.reports).flatMap(rr=>rr.flatMap(r=>r.p.map(x=>[x.s,shortName(x)]))));
  const search=document.createElement('input');
  search.type='search';search.placeholder='搜索持仓名称或代码';search.setAttribute('aria-label','筛选持仓对照表');
  search.className='position-search';
  byId('sort').closest('label').before(search);
  const count=document.createElement('p');count.className='filter-count';count.hidden=true;
  hold.querySelector('.detail').before(count);
  const filter=()=>{
   const query=search.value.trim().toLowerCase();
   let found=0;
   for(const row of byId('positions').rows){
    const cell=row.cells[0];
    const text=([cell.querySelector('b')?.textContent,cell.querySelector('.scope')?.textContent,aliases.get(cell.querySelector('b')?.textContent)]).join(' ').toLowerCase();
    row.hidden=!!query&&!text.includes(query);if(!row.hidden)found++;
   }
   count.hidden=!query;count.textContent=found?'匹配到 '+found+' 项':'没有匹配项，请尝试股票代码。';
   hold.querySelector('.detail').scrollTop=0;
  };
  search.oninput=filter;
  let searchFirm;
  const changeSearchFirm=k=>{
   if(searchFirm!==k){search.value='';count.hidden=true;searchFirm=k}
  };
  new MutationObserver(()=>{if(search.value)filter()}).observe(byId('positions'),{childList:true});
  sections.hold.classList.add('card');sections.events.classList.add('card');sections.sources.classList.add('card');
  const nav=document.getElementById('peer-nav');
  if(!document.getElementById('portrait-shell')){
    const skin=document.createElement('style');skin.id='portrait-shell';
    skin.textContent=`
    html.dark:has(#v-peers:not([hidden])){--bg:#101012;--paper:#161618;--line:#353538;--soft:#222225}
    #v-peers>.hero{display:none}
    #peer-nav.peer-track{position:sticky;isolation:isolate;overflow:visible}
    #peer-nav .peer-glide{pointer-events:none;position:absolute;left:0;bottom:-1px;height:2px;width:1px;background:var(--green);transform-origin:left}
    #peer-nav.peer-track a.on{box-shadow:none}
    #peer-nav a:focus-visible{outline:2px solid var(--green);outline-offset:-1px}
    #peer-nav a:active{background:var(--tint)}
    #peer-nav a:hover{color:var(--green)}
    #peer-nav a{transition:color .14s cubic-bezier(.2,.72,.22,1)}
    @media(prefers-reduced-motion:reduce){#peer-nav a{transition:none}}
    #v-peers #peer-nav{margin:0 0 18px;padding:6px 0;border-radius:0;background:var(--bg);top:var(--top-h,60px);box-shadow:none;border-bottom:1px solid var(--line);gap:clamp(12px,2vw,30px)}
    #v-peers #peer-nav a{padding:10px 0;white-space:nowrap;border-radius:0}
    #v-peers #peer-nav a.on{background:none;box-shadow:none}
    @media(max-width:600px){#v-peers #peer-nav{gap:0;justify-content:space-between;margin-bottom:12px}#v-peers #peer-nav .fill{display:none}#v-peers #peer-nav a{font-size:clamp(11px,3.2vw,13px);padding-inline:0}}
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
    if(panel==='profile')holdHeading.textContent=managers[selection.split('/')[0]]+' · 持仓变化';
    const hash=keyLink(panel,selection);
    history.replaceState(history.state,'',hash);remember(panel,hash);
  }
  const eventView=node=>{
    const tables=node.querySelectorAll('table');
    tables.forEach(table=>{
     const headers=Array.from(table.querySelectorAll('thead th'),th=>th.textContent);
     for(const tr of table.tBodies[0].rows){
      for(const td of tr.cells)td.dataset.label=headers[td.cellIndex];
     }
    });
    if(!sections.events.hidden)reveal(node);
  };
  const api=mountPeerReport(root,data,bars,{assetBase,dark,names,onPerformance:perf.update,onEvent:eventView,onNavigate:navigate,onChange:updateSelection,chartColors:dark?darkColors:undefined});
  sections.profile=profilePanel((k,d,id)=>{
    changeSearchFirm(k);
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
  sections.cases.insertAdjacentHTML('afterbegin','<a class="study-back" href="#peers/learn">← 对我们的启发</a>');
  initMotion(root,nav);
  let last='';
  nav.addEventListener('click',e=>{
    const a=e.target.closest('a[data-panel]');
    if(a && a.hash===location.hash && !e.ctrlKey && !e.metaKey)nearTop();
  });
  function route(hash){
    const [,requested,detail,date,mode]=hash.slice(1).split('/');
    const panel=['hold','profile'].includes(requested)?'profile':panelKeys.includes(requested)?requested:'perf';
    document.getElementById('v-peers').classList.toggle('portrait-view',panel==='profile');
    const align=last!==panel||panel==='cases';
    const shown=panel==='profile'?['profile','hold']:[panel];
    for(const [k,s] of Object.entries(sections))s.hidden=!shown.includes(k);
    const navKey=panel==='cases'?'learn':panel==='events'?'perf':panel;
    for(const a of nav.querySelectorAll('[data-panel]')){
      const selected=a.dataset.panel===navKey;a.classList.toggle('on',selected);
      if(selected)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    }
    if(!['events','cases'].includes(panel))remember(panel,panel==='sources'?'#peers/sources':hash.replace('#peers/hold','#peers/profile'));
    else document.querySelector('.nav [data-tab="peers"]').href=hash;
    if(panel==='profile'){
      const k=Object.hasOwn(managers,detail)?detail:'duq';
      changeSearchFirm(k);
      api.restoreHold(k,date||data.reports[k].at(-1).d,mode);
      sections.profile.restore(k,date);
      holdHeading.textContent=managers[k]+' · 持仓变化';
      api.resize();
      if(requested==='hold')requestAnimationFrame(()=>sections.hold.scrollIntoView({block:'start'}));
    }
    if(panel==='sources')showMethod(detail);
    if(panel==='events'&&detail){const index=data.events.findIndex(e=>e[0]===detail);if(index>=0)api.setEvent(index,false)}
    if(panel==='cases')caseView.select(detail);
    if(panel==='perf')api.resize();
    if(align){
      nearTop();
      if(last)reveal(sections[panel],6);
    }
    last=panel;
  }
  return {route};
}
