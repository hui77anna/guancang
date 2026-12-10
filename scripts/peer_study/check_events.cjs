// Exercise the same thresholds and date matching as the holdings chart.
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const read = file => fs.readFileSync(__dirname+'/'+file,'utf8');
const D = JSON.parse(read('frozen/study.json')).data;
D.holdingAudit=JSON.parse(read("frozen/holding-audit.json"));
D.issuerEvents = JSON.parse(read('frozen/issuer-events.json'));
const source = read('report.js'), api = {D};
vm.runInNewContext(source.slice(source.indexOf('function normalizePositions'),source.indexOf('let holdLW')),api);
const found = new Set();
for(const [key,original] of Object.entries(D.reports)){
 const matches=new Set();
 for(const revised of [true,false]){
  const reports=original.map(r=>({...r,p:api.normalizePositions(revised&&r.revised?r.revised:r.p)}));
  const limits=api.moveLimits(reports);
  reports.forEach((r,i)=>{
   if(limits[i]==null)return;
   const prev=reports[i-1], old=new Map(prev.p.map(p=>[p.id,p.w]));
   for(const x of r.p){
    if(!api.isMove(limits[i],old.get(x.id),x.w))continue;
    const id=[key,x.id,r.d].join('|'), news=api.matchedEvents(key,x.id,prev,r,x.s);
    assert(news.length>0,'missing '+id+' '+x.s);
    for(const [symbol,date,title,url,kind] of news){
     assert(symbol===x.s&&((kind!=="同期事件"&&kind!=="公司公告")||date>prev.d&&date<=r.d)&&title&&url.startsWith('https://'),id);
    }
    matches.add(id);found.add(id);
   }
  });
 }
 console.log(key,matches.size);
}
console.log('Distinct material changes covered:',found.size);

// Feed every matching report to the real crosshair handler with a minimal chart adapter.
let hover, reports;
const control={};const tip={classList:{add(){}},style:{}},menu={},noop=()=>{};
const chart={subscribeCrosshairMove(fn){hover=fn},subscribeClick:noop,applyOptions:noop,
 removeSeries:noop,addLineSeries:()=>({setData:noop,setMarkers:noop})};
const ui={D,holdingsFor:()=>reports,document:{createElement:()=>({addEventListener:noop})},
 lwChart:()=>chart,lwTip:()=>tip,lwTheme:()=>({}),PEER_LW:{zoomBar:noop},placeTip:noop,
 ymd:String,esc:String,wfmt:String,diff:String,colors:[],firmNames:{},$:id=>id==='moves'?menu:control,
 opt:(v,t)=>'<option>'+t+'</option>',snap:0,sec:''};
vm.runInNewContext(source.slice(source.indexOf('function normalizePositions'),source.indexOf('function renderPerf')),ui);
for(const [key,original] of Object.entries(D.reports)){
 for(const revised of [true,false]){
  control.value=revised?'revised':'original';
  reports=ui.holdingsFor(key);
  ui.eventMenu(reports,ui.moveLimits(reports),key);
  for(const id of found){
   const [manager,security,date]=id.split('|');
   if(manager!==key)continue;
   const at=reports.findIndex(r=>r.d===date);
   const x=reports[at].p.find(p=>p.id===security);
   const old=reports[at-1].p.find(p=>p.id===security);
   if(!ui.isMove(ui.moveLimits(reports)[at],old?.w,x?.w))continue;
   assert(menu.innerHTML.includes(date+' · '+x.s),id);
   ui.lwHold({style:{},after:noop,parentElement:{style:{}}},{},key,at,security);
   hover({time:date,point:{x:10,y:10},hoveredObjectId:security});
   const items=D.issuerEvents[id], context=items.filter(e=>e[3]);
   const label=ui.evidenceLabel(items);
   if(label){
    assert(menu.innerHTML.split('<option>').some(t=>t.includes(date+' · '+x.s+' ')&&t.includes(label)),id);
    assert.equal(tip.innerHTML.includes('reason-gap'),!['交易说明','申报口径'].includes(label),id);
   }
   if(label==='申报口径')assert(tip.innerHTML.includes('申报范围扩大')&&!tip.innerHTML.includes('披露股数增加'),id);
   for(const [,title] of context.length?context:items.slice(0,1))assert(tip.innerHTML.includes(title),id);
  }
 }
}
console.log('Menu and hover checks passed');
control.value='revised';
for(const [type,entries] of Object.entries({confirmed:D.holdingAudit.exits,reported:D.holdingAudit.reported})){
 for(const key of Object.keys(entries)){
  const [k,s,d]=key.split('|'),rr=ui.holdingsFor(k),i=rr.findIndex(r=>r.d===d);
  const x=rr[i-1]?.p.find(x=>type==='confirmed'?x.s===s:(x.originalId||x.id)===s);
  assert(x,key);
  control.checked=false;
  assert.equal(ui.holdingPoint(k,rr,i,x.id).w,type==='confirmed'?0:null,key);
  control.checked=true;
  const expected=entries[key][2]==='merger'?'merger':type;
  assert.equal(ui.holdingPoint(k,rr,i,x.id).exit,expected,key);
  if(type==='confirmed'){
   control.checked=false;
   ui.lwHold({style:{},after:noop,parentElement:{style:{}}},{},k,i,x.id);
   hover({time:d,point:{x:10,y:10}});
   assert(tip.innerHTML.includes(entries[key][0]),key);
  }
 }
 console.log(type,Object.keys(entries).length);
}
{
 const [ref,[symbol,,qty]]=Object.entries(D.holdingAudit.reported)[0];
 const [k,id,date]=ref.split('|'),rr=ui.holdingsFor(k),i=rr.findIndex(r=>r.d===date);
 control.checked=false;
 D.mooChecks={[ref]:[symbol,qty]};
 const p=ui.holdingPoint(k,rr,i,id);
 assert.equal(p.w,null);
 assert(p.reason.includes('moomoo'));
 D.mooChecks[ref][1]++;
 assert(!ui.holdingPoint(k,rr,i,id).reason.includes('moomoo'));
 delete D.mooChecks;
}
