'use strict';
const reportURL='data/report/定投资产配置建议_final_v2.pdf';
const plans={
 regular:{name:'普通定投',weights:[50,15,15,20,0],input:1000,irr:[-16.8,7.2,15.5,20.4],dd:13.2,end:'34.6 万'},
 a8:{name:'A8 千万级',weights:[45,10,10,15,20],input:10000000,irr:[-12.1,11.2,14.7,19.4],dd:8.4,end:'5,356 万'},
 a9:{name:'A9 亿级',weights:[30,10,5,15,40],input:100000000,irr:[-8.7,9.7,11.3,13.4],dd:5.8,end:'3,283 万'}
};
const planNames=['标普 500','中国指数','比特币','黄金','中国国债'];
const planColors=['#8d80ae','#5288b1','#e39048','#b39449','#468d79'];
const rp={bench:['sp','sse'],mode:'annual',profile:'regular',swing:false,period:3,amounts:Object.fromEntries(Object.entries(plans).map(([k,v])=>[k,v.input]))};
const money=n=>n.toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const reportImage=()=>rp.profile==='regular'?'data/report/dca.png':'data/report/lump.png';
function planLines(){
 const profile=plans[rp.profile],amount=rp.amounts[rp.profile],monthly=rp.profile==='regular'?amount:amount/12;
 // Allocate integer fen by largest remainder so each displayed month reconciles.
 const cents=Math.round(monthly*100),raw=profile.weights.map(w=>cents*w/100),parts=raw.map(Math.floor);
 const order=raw.map((n,i)=>[n-parts[i],i]).sort((a,b)=>b[0]-a[0]);const left=cents-parts.reduce((s,x)=>s+x,0);for(let j=0;j<left;j++)parts[order[j][1]]++;
 const actions=['按比例配置',rp.swing?'上证 50':'中证 500','暂存货币基金','按比例配置','国债 ETF'];
 return {monthly:cents/100,html:planNames.map((n,i)=>profile.weights[i]?'<div class="plan-line"><span><i class="dot" style="--asset:'+planColors[i]+'"></i>'+n+'</span><b>'+profile.weights[i]+'%</b><strong>¥'+money(parts[i]/100)+'</strong><small>'+actions[i]+'</small></div>':'').join('')};
}
function updatePlan(){
 const v=planLines();$('#plan-lines').innerHTML=v.html;$('#monthly-out').textContent='¥'+money(v.monthly);
}
function reportResults(){
 const p=plans[rp.profile],regular=rp.profile==='regular',years=[1,3,5,10],idx=rp.period;
 const base=regular?[-5.5,7.8,13.0,13.7]:[-5.5,10.7,14.5,13.7];
 const group=regular?'每月投入 1,000 元':'1,000 万元分 12 个月建仓';
 const irr=regular&&rp.swing?[-16.7,7.1,15.4,21.1]:p.irr;
 const showIrr=regular||!rp.swing,dd=showIrr&&(idx===3)?p.dd:null;
 const comparison=[[p.name+(rp.swing?' · 波段':''),showIrr?irr[idx]:null,dd],['单买标普 500',base[idx],idx===3?18.3:null]];
 if(regular)comparison.push(['单买上证 50',[-4.3,6.1,4.7,2.7][idx],idx===3?36.9:null]);
 const html=comparison.map(([n,r,d])=>'<tr><th>'+n+'</th><td class="'+(r==null?'':sign(r))+'">'+(r==null?'未披露':pct(r))+'</td><td>'+(d==null?'未披露':'−'+d.toFixed(1)+'%')+'</td></tr>').join('');
 const corpus=regular?'累计投入 12 万元':'同口径初始资金 1,000 万元';
 let resultLine='基础版 10 年期末资产 '+p.end+'元，'+corpus+'。';
 if(rp.swing)resultLine=regular?'波段版 10 年期末资产较基础版增加 13,782 元。':'报告披露的波段增益为 10 年期末资产约增加 '+(rp.profile==='a8'?'179':'108')+' 万元，未单列该档波段 IRR 和回撤。';
 return '<div class="study-heading"><h3>报告回测</h3><span class="subdued">人民币 · 截至 2026.11.30</span></div><p class="group-note">'+group+'，对照组采用相同资金投入方式。</p><div class="periods report-periods">'+btns(years.map((y,i)=>[String(i),y+' 年']),String(idx),'data-horizon')+'</div><table class="report-table"><thead><tr><th>'+years[idx]+' 年窗口</th><th>资金加权年化 IRR</th><th>最大回撤</th></tr></thead><tbody>'+html+'</tbody></table><p class="group-note">'+resultLine+'</p><button id="expand-report" class="figure-button"><img src="'+reportImage()+'" alt="'+(regular?'普通定投与基准的四个回测窗口':'A8、A9 与单买标普的历史账户市值')+'"><span>查看基础版报告原图 ↗</span></button>';
}
function renderReport(){
 const p=plans[rp.profile],regular=rp.profile==='regular';
 $('#report-view').innerHTML='<header class="report-banner"><div><h2>定投资产配置建议</h2><p>月末分配新增资金，每年 12 月恢复目标权重。<small>WUKONG LAB · 2026.12</small></p></div><button class="outline" id="import-plan">加入策略对比 ↗</button><a class="outline" href="'+reportURL+'" target="_blank" rel="noopener">'+icon('book')+'策略原文 ↗</a></header>'+
 '<div class="scheme-switch">'+btns(Object.entries(plans).map(([k,v])=>[k,v.name]),rp.profile,'data-profile')+'</div><div class="report-grid"><section class="panel planning"><div class="study-heading"><h3>月末投入计划</h3><span class="subdued">'+(regular?'按月定投':'12 个月分批')+'</span></div>'+
 '<label class="amount-label">'+(regular?'每月投入额':'计划总资金')+'（人民币）<input id="plan-amount" type="number" min="0.01" max="1000000000000" step="0.01" value="'+rp.amounts[rp.profile]+'"></label><div class="plan-total"><span>本月分配</span><b id="monthly-out"></b></div><div class="allocation-strip">'+p.weights.map((w,i)=>'<i style="width:'+w+'%;background:'+planColors[i]+'"></i>').join('')+'</div><div class="plan-line plan-labels"><span>目标资产</span><span>权重</span><span>新增金额</span><span>11 月去向</span></div><div id="plan-lines"></div><p class="group-note">按报告 2026 年 11 月末信号演示。'+(regular?'金额随每月投入调整。':'每月投入总资金的 1/12，尾期结清分币差额。未部署资金可暂存货币基金或国债。')+'</p>'+
 '<label class="swing-option"><div><strong>中国指数波段</strong><small>报告附加方案 · 单只指数独立触发</small></div><input id="swing" type="checkbox" '+(rp.swing?'checked':'')+'></label></section>'+
 
 '<section id="replay-panel" class="panel replay-panel"><div class="study-heading"><h3>策略独立回放</h3><div class="periods" id="replay-periods"></div></div><div id="replay-summary" class="metrics"></div><div class="replay-tools"><div class="replay-bench"><b>对比基准</b><label><input type="checkbox" value="sp">标普全收益</label><label><input type="checkbox" value="sse">上证 50 ETF</label></div><select id="replay-mode" aria-label="回放收益图类型"><option value="annual">资金加权年化 IRR</option><option value="cum">单位净值累计收益</option></select></div><section class="performance-plot"><div class="chart-heading"><h4>收益走势</h4></div><div id="replay-return" class="chart" tabindex="0" aria-label="月末收益曲线"></div></section><section class="performance-plot"><div class="chart-heading draw-head"><h4>回撤走势</h4></div><div id="replay-dd" class="chart draw" tabindex="0" aria-label="月度净值回撤"></div></section><div id="replay-legend" class="legend"></div><details><summary>独立回放的计算假设</summary><p>取 Yahoo Finance 七组日线的月末复权收盘值。美元资产按月末汇率折算，交易信号使用原币价格。每笔买卖计 0.1% 费用，闲置资金按年化 1.5% 计息；止盈余款在年度再平衡前留作现金。中国资产再平衡时按持仓比例减仓，增量买入符合条件且均价比最低者。BTC 趋势恢复时将该仓位暂存的资金转回 BTC。A8/A9 首月资金全部到账，12 个月分批，最后一批包含待部署现金利息。IRR 按实际日期计算，回撤按剔除外部入金的单位净值计算。报告的原始逐笔账本未附在 PDF 中，修订行情和成交细节可能使重算结果存在差异。</p></details></section></div><div class="report-evidence"><section class="panel report-performance">'+reportResults()+'</section><section class="panel rule-panel"><div class="study-heading"><h3>月末执行规则</h3><a class="source" href="'+reportURL+'#page=8" target="_blank" rel="noopener">对应原文 ↗</a></div>'+
 '<div class="rule-grid">'+[
 ['中国权益','比较中证 500 与上证 50 的月末价 ÷ 36 月均价，新钱投向比值较低者。'+(rp.swing?' 波段已开启：单只比值高于 1.30 时全部卖出，低于 0.85 时买回。空仓期间转投另一只，两只均空仓时转入货币基金。':' 基础版保留已有持仓，按规则选择新增资金去向。')],
 ['BTC 趋势与止盈','月末价低于 10 月均线时全部转入货币基金，重新站上后补齐。超过 48 月均价 3 倍时，卖出超出目标权重的部分。'],
 ['黄金与标普','黄金超过 12 月均价的 1.3 倍时卖回目标权重。标普按比例配置；标普、中国权益与黄金均未设置趋势止损。'],
 ['年度调仓与成本','每年 12 月恢复目标权重。A8、A9 分别配置 20%、40% 中国国债。报告按月末信号及当日收盘成交，手续费 0.1%，闲置资金按年化 1.5% 计息。']
 ].map(([n,t])=>'<div><h4>'+n+'</h4><p>'+t+'</p></div>').join('')+'</div><details><summary>报告数据与口径</summary><p>历史窗口为 2016 年 12 月至 2026 年 11 月。标普采用全收益指数，中国权益采用 510500、510050 复权价，国债采用 511010 复权价，美元资产以 USDCNY 换算。IRR 计入分笔投入的时间，回撤按剔除新增资金后的净值计算。报告回测表引用原文；独立回放按公开行情重算，更改金额影响投入及期末资产。历史参数在同一回测期间筛选。</p></details></section>';
 updatePlan();renderReplay();
}
$('#report-view').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 if(b.id==='import-plan')AtlasCompare.addPlan(rp.profile,rp.swing);
 else if(b.dataset.profile){rp.profile=b.dataset.profile;renderReport()}
 else if(b.dataset.horizon!==undefined){rp.period=Number(b.dataset.horizon);$('.report-performance').innerHTML=reportResults();renderReplay()}
 else if(b.id==='expand-report'){showDialog('报告原图 · 基础版','<img class="full-figure" src="'+reportImage()+'" alt="报告中的账户市值图"><a class="source" href="'+reportURL+'#page='+(rp.profile==='regular'?3:4)+'" target="_blank" rel="noopener">打开所在页 ↗</a>');$('#dialog').classList.add('wide-dialog')}
});
$('#dialog').addEventListener('close',()=>$('#dialog').classList.remove('wide-dialog'));
$('#report-view').addEventListener('input',e=>{
 if(e.target.id!=='plan-amount')return;
 if(!e.target.validity.valid||!Number.isFinite(e.target.valueAsNumber)){ $('#monthly-out').textContent='请输入有效金额';$('#plan-lines').replaceChildren();if($('#replay-balance'))$('#replay-balance').textContent='—';return}
 rp.amounts[rp.profile]=e.target.valueAsNumber;updatePlan();updateReplayStats()
});
$('#report-view').addEventListener('change',e=>{if(e.target.id==='swing'){rp.swing=e.target.checked;renderReport()}});
let replayResult;
function updateReplayStats(){
 const r=replayResult;
 $('#replay-summary').innerHTML=[['独立年化 IRR',pct(r.points.at(-1).annual.strategy)],['最大回撤',pct(r.worst)],['期末资产（元）',pretty(r.balance*rp.amounts[rp.profile])]].map(([k,v],i)=>'<div class="metric"><small>'+k+'</small><b '+(i===2?'id="replay-balance"':'class="'+sign(i===1?r.worst:r.points.at(-1).annual.strategy)+'"')+'>'+v+'</b></div>').join('');
}
function drawReplay(){
 if(!$('#replay-return')?.clientWidth||!replayResult)return;
 const keys=['strategy',...rp.bench];
 drawChart($('#replay-return'),rp.mode,replayResult.points,keys,'#replay-panel');drawChart($('#replay-dd'),'dd',replayResult.points,keys,'#replay-panel');
 $('#replay-legend').innerHTML=keys.map(id=>'<span><i class="swatch" style="border-color:'+colors(id)+';border-top-style:'+(id==='strategy'?'solid':'dashed')+'"></i>'+({strategy:plans[rp.profile].name,sp:'标普全收益',sse:'上证 50 ETF'}[id])+'</span>').join('');
}
const replayObserver=new ResizeObserver(drawReplay);
function renderReplay(){
 replayResult=MonthlyReplay.run(plans[rp.profile].weights,rp.profile==='regular',rp.swing,[1,3,5,10][rp.period]);
 $('#replay-periods').innerHTML=btns([1,3,5,10].map((y,i)=>[String(i),y+' 年']),String(rp.period),'data-horizon');
 $('#replay-mode').value=rp.mode;
 document.querySelectorAll('.replay-bench input').forEach(e=>e.checked=rp.bench.includes(e.value));
 updateReplayStats();drawReplay();replayObserver.disconnect();replayObserver.observe($('#replay-return'));
}
$('#report-view').addEventListener('change',e=>{
 if(e.target.id==='replay-mode'){rp.mode=e.target.value;drawReplay()}
 if(e.target.closest('.replay-bench')){rp.bench=[...document.querySelectorAll('.replay-bench input:checked')].map(el=>el.value);drawReplay()}
});
$('#theme').addEventListener('click',()=>{if($('#replay-panel'))drawReplay()});
$('#report-notes').ontoggle=()=>{if($('#report-notes').open)renderReport()};
$('#daily-lab').ontoggle=()=>{if($('#daily-lab').open)redraw()};
$('#import-mix').onclick=()=>AtlasCompare.importMix(Object.fromEntries(ids.map((id,i)=>[id,state.w[i]])),state.frequency);
function route(){
 const [page,sub]=location.hash.slice(1).split('/');
 const fund=page==='funds';
 const legacy=['allocation','performance'].includes(page);
 const portfolio=page==='portfolio'||legacy;
 if(portfolio&&(legacy||sub==='report'||sub==='custom'))history.replaceState(null,'','#portfolio/compare');
 if(page==='research'&&ids.includes(sub)&&sub!==study.id){study.id=sub;study.fundIndex=0;study.end=null;study.pin=null;study.window=null;study.brush=false}
 if((portfolio||fund)&&$('#chart-dialog').open)$('#chart-dialog').close();
 $('#fund-view').hidden=!fund;AtlasWorkbench.renderFund(fund?(sub||'SPY').toUpperCase():null);
 $('#research-view').hidden=portfolio||fund;$('#portfolio-view').hidden=!portfolio;
 $('#compare-view').hidden=!portfolio;
 const title='策略与回测';
 $('#portfolio-view h1').textContent=title;
 $('.crumb b').textContent=fund?'美股基金':portfolio?title:'资产基本面';
 $('#tooltip').hidden=true;
 if(portfolio)AtlasCompare.mount(plans,MonthlyReplay.compare);else if(!fund)renderStudy();
 if(!portfolio&&!fund){BtcFeed.refresh();MarketFeed.refresh()}
}
window.addEventListener('hashchange',route);route();

setInterval(()=>{BtcFeed.refresh();MarketFeed.refresh()},5000);
document.addEventListener('visibilitychange',()=>{BtcFeed.refresh();MarketFeed.refresh()});
