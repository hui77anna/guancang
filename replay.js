'use strict';
// A unit of funding is one monthly deposit for DCA, or the whole initial sum for staged plans.
const MonthlyReplay = (() => {
 const csi=Object.fromEntries((window.MARKETS?.csi?.rows || []).map(([date,price])=>[date.slice(0,7),price]));
 const source={...window.REPORT_PRICES,csi},fee=.001;
 const tradable=['sp','mid','sse','btc','gold','bond','csi','ndx'];
 const timeline=Object.keys(source.sp).sort();
 const unitCash=['reserve','btcCash','cnCash','free'];
 const total=h=>Object.values(h).reduce((s,v)=>s+v,0);
 const reportAssets=['sp','mid','sse','btc','gold','bond'];
 const commonStart=timeline.find(m=>reportAssets.every(id=>source[id][m])&&source.fx[m]);
 function meanRatio(asset,month,n){
  const index=timeline.indexOf(month),months=timeline.slice(Math.max(0,index-n+1),index+1);
  if(months.length<n||months[0]<commonStart)return null;
  const prices=months.map(m=>source[asset][m]*(['sp','btc','gold'].includes(asset)?source.fx[m]:1));
  return prices.at(-1)*n/prices.reduce((a,b)=>a+b,0);
 }
 function signals(swing){
  const blocked={mid:false,sse:false};return timeline.map(month=>{
   const cn={mid:meanRatio('mid',month,36),sse:meanRatio('sse',month,36)};
   for(const id of ['mid','sse']){if(cn[id]!==null&&swing){if(cn[id]>1.3)blocked[id]=true;if(cn[id]<.85)blocked[id]=false}}
   const eligible=['mid','sse'].filter(id=>!blocked[id]&&cn[id]!==null).sort((a,b)=>cn[a]-cn[b]);
   const btc10=meanRatio('btc',month,10);
   return {month,ratios:cn,cn:eligible[0]||'cnCash',blocked:{...blocked},btcOn:btc10!==null&&btc10>=1,btcTrim:meanRatio('btc',month,48)>3,goldTrim:meanRatio('gold',month,12)>1.3};
  })
 }
 const signalSets=[signals(false),signals(true)];
 function buy(h,id,budget){if(budget>0)h[id]+=unitCash.includes(id)?budget:budget/(1+fee)}
 function sell(h,id,gross){const size=Math.min(h[id],Math.max(0,gross));h[id]-=size;return size*(unitCash.includes(id)?1:1-fee)}
 function compound(month,previous,h){
  const factor=(id,m)=>source[id][m]*(['sp','btc','gold','ndx'].includes(id)?source.fx[m]:1);
  for(const id of tradable)if(h[id])h[id]*=factor(id,month)/factor(id,previous);
  for(const id of unitCash)if(h[id])h[id]*=Math.pow(1.015,1/12);
 }
 // Report engines run3/run4 use CNY prices, a single interest-bearing cash
 // account, and contributions on the actual schedule (12 instalments for A8/A9).
 function reportAccount(months, weights, regular, swing, benchmark) {
  const ids=reportAssets;
  const holdings=Object.fromEntries(ids.map(id=>[id,0]));
  const flows=[],blocked={mid:false,sse:false,btc:false};
  let cash=0,units=0,peak=0;
  return months.map(({month},i)=>{
   const [year,mon]=month.split('-').map(Number), t=Date.UTC(year,mon,0);
   const previous=months[i-1]?.month;
   if(previous)compound(month,previous,holdings);
   cash*=Math.pow(1.015,1/12);
   const capital=()=>total(holdings)+cash;
   const openingNav=units?capital()/units:1;
   const reenter=[];
   const cnRatio={mid:meanRatio('mid',month,36)??NaN,sse:meanRatio('sse',month,36)??NaN};
   for(const id of ['mid','sse']) {
    if(!swing)continue;
    if(cnRatio[id]>1.30)blocked[id]=true;
    if(blocked[id]&&cnRatio[id]<.85){blocked[id]=false;reenter.push('cn')}
   }
   const cheap=cnRatio.mid<=cnRatio.sse?'mid':'sse';
   const cn=blocked.mid!==blocked.sse?(blocked.mid?'sse':'mid'):cheap;
   const target={sp:weights[0]/100,mid:0,sse:0,btc:weights[2]/100,gold:weights[3]/100,bond:weights[4]/100};
   target[cn]=weights[1]/100;
   if(benchmark){for(const id of ids)target[id]=Number(id===benchmark)}
   const trend=meanRatio('btc',month,10)??NaN;
   if(!benchmark){
    if(blocked.btc&&trend>=1){blocked.btc=false;reenter.push('btc')}
    if(trend<1)blocked.btc=true;
   }
   for(const id of ids)if(blocked[id]){
    cash+=holdings[id]*(1-fee);holdings[id]=0;
   }
   for(const asset of reenter){
    const id=asset==='cn'?cn:asset;
    if(!blocked[id]){
     const spend=Math.min(cash,target[id]*capital());
     holdings[id]+=spend*(1-fee);cash-=spend;
    }
   }
   const deposit=regular?1:i<12?1/12:0;
   if(deposit){
    units+=deposit/openingNav;flows.push([t,deposit]);
    for(const id of ids){
     if(blocked[id])cash+=deposit*target[id];
     else holdings[id]+=deposit*target[id]*(1-fee);
    }
   }
   const beforeTrim=capital();
   for(const [id,n,limit] of [['btc',48,3],['gold',12,1.3]]){
    if(benchmark||blocked[id]||!target[id]||!(meanRatio(id,month,n)>limit))continue;
    const excess=holdings[id]-beforeTrim*target[id];
    if(excess<=0)continue;
    const others=ids.filter(k=>k!==id&&target[k]>0&&!blocked[k]);
    const sum=others.reduce((v,k)=>v+target[k],0);
    holdings[id]-=excess;
    for(const k of others)holdings[k]+=excess*target[k]/sum*(1-fee)**2;
   }
   if(!benchmark&&i>0&&i%12===0){
    const before=capital();
    const effective=id=>blocked[id]?0:target[id];
    const turnover=ids.reduce((v,id)=>v+Math.abs(effective(id)*before-holdings[id]),0)/2;
    const net=before-turnover*fee;
    for(const id of ids)holdings[id]=effective(id)*net;
    cash=net-total(holdings);
   }
   const balance=capital(),value=balance/units;
   peak=Math.max(peak,value);
   return {date:new Date(t).toISOString().slice(0,10),balance,value,dd:(value/peak-1)*100,annual:irr(flows,t,balance)};
  });
 }
 function irr(flows,current,terminal){
  if(current===flows[0][0])return null;
  const periods=flows.map(([date,money])=>[(current-date)/31557600000,money]);
  let lo=-16,hi=16;
  for(let i=0;i<48;i++){
   const mid=(lo+hi)/2,ending=periods.reduce((s,[t,money])=>s+money*Math.exp(mid*t),0);
   if(ending<terminal)lo=mid;else hi=mid;
  }
  return Math.expm1((lo+hi)/2)*100;
 }
 function fixedMix(h,weights,budget,rebalance){
  if(!rebalance){
   for(const [id,weight] of Object.entries(weights))buy(h,id,budget*weight/100);
   return;
  }
  const invested=tradable.reduce((sum,id)=>sum+h[id],budget);
  const needs=[];
  for(const id of tradable){
   const difference=invested*(weights[id]||0)/100-h[id];
   if(difference<0)budget+=sell(h,id,-difference);
   if(difference>0)needs.push([id,difference]);
  }
  const required=needs.reduce((sum,[,value])=>sum+value,0);
  for(const [id,value] of needs)buy(h,id,budget*value/required);
 }
 function account(months,w,regular,benchmark,mix){
  const h=Object.fromEntries([...tradable,...unitCash].map(id=>[id,0]));
  let units=0,peak=1;const flows=[];
  return months.map((s,i)=>{
   const [y,m]=s.month.split('-').map(Number),t=Date.UTC(y,m,0),date=new Date(t).toISOString().slice(0,10);
   if(i)compound(s.month,months[i-1].month,h);
   const before=total(h),contribution=regular||i===0?1:0;
   if(contribution){units+=i?contribution/(before/units):contribution;flows.push([t,contribution]);h.reserve+=contribution}
   const budget=regular?h.reserve:i===11?h.reserve:i<11?Math.min(h.reserve,1/12):0;
   h.reserve-=budget;
   if(benchmark)buy(h,benchmark,budget);
   else if(mix)fixedMix(h,mix.weights,budget,i>0&&(mix.frequency==='month'||(mix.frequency==='quarter'&&m%3===0)||(mix.frequency==='year'&&m===12)));
   
   const balance=total(h),value=balance/units;peak=Math.max(peak,value);
   return {date,value,dd:(value/peak-1)*100,annual:irr(flows,t,balance),balance};
  })
 }
 function run(w,regular,swing,years){
  const months=signalSets[Number(swing)].slice(-12*years);
  const accounts={strategy:reportAccount(months,w,regular,swing),sp:reportAccount(months,w,regular,false,'sp'),sse:reportAccount(months,w,regular,false,'sse')};
  const points=months.map((_,i)=>{
   const p={date:accounts.strategy[i].date,value:{},dd:{},annual:{}};
   for(const id in accounts){const r=accounts[id][i];p.value[id]=r.value;p.dd[id]=r.dd;if(Number.isFinite(r.annual))p.annual[id]=r.annual}
   return p;
  });
  return {points,balance:accounts.strategy.at(-1).balance,worst:Math.min(...points.map(p=>p.dd.strategy))};
 }
 function compare(spec,regular,years){
  const months=signalSets[Number(!!spec.swing)].slice(-12*years);
  if(spec.kind==='plan')return reportAccount(months,spec.weights,regular,!!spec.swing);
  if(spec.kind==='asset'&&['sp','sse'].includes(spec.asset))return reportAccount(months,[0,0,0,0,0],regular,false,spec.asset);
  return account(months,spec.weights,regular,spec.asset,spec.kind==='mix'?spec:null);
 }
 return {run,compare,chinaSignals:swing=>signalSets[Number(!!swing)]};
})();
