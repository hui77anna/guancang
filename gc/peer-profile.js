const profiles=[
 ['duq','德鲁肯米勒','韩信','周期猎手','#8961b0','宏观周期、趋势获利','顺势重仓、择机出击','灵活转向、动态对冲','高确信度集中、灵活持有','宏观判断、趋势捕捉','宏观误判、趋势反转','利率转向时，不同行业的走势可能拉开差距。','政策信号反复，重仓方向可能快速逆转。',[5,4,2,3,2,5]],
 ['psh','阿卡曼','商鞅','价值改革者','#098571','优质低估、价值释放','集中建仓、主动治理','基本面约束、风险对冲','高度集中、中长期持有','企业研究、价值释放','个股集中、治理风险','管理层调整或业务拆分，可能让被低估的业务得到重新定价。','股东分歧或监管阻力可能拖慢改革。',[3,5,4,5,2,3]],
 ['brk','巴菲特','范蠡','复利宗师','#396fb6','优质企业、长期复利','估值驱动、价值布局','安全边际、现金储备','核心重仓、长期持有','商业判断、资本配置','价值误判、规模约束','市场流动性紧张时，现金储备可用于收购优质企业。','行业格局改变可能削弱核心企业的竞争优势。',[1,4,5,5,1,1]],
 ['ark','凯茜·伍德','郑和','未来开拓者','#c3584b','颠覆创新、产业成长','前瞻布局、主题投资','逻辑复核、动态再平衡','主题集中、主动调整','技术洞察、产业研究','高估值、技术不确定性','新技术成本下降可能加快产品普及。','融资成本上升或商业化推迟可能压低估值。',[2,3,3,1,5,4]]
];
const axes=['宏观择时','集中持仓','长期持有','价值导向','创新主题','调仓灵活性'];
export function profilePanel(){
 const el=document.createElement('section');
 el.id='profile';
 const pos=(i,r)=>[180+Math.sin(i*Math.PI/3)*r,135-Math.cos(i*Math.PI/3)*r];
 const poly=values=>values.map((v,i)=>pos(i,v*20).join(',')).join(' ');
 el.innerHTML=`<h2>战略画像</h2><p class="sub">选择投资人，查看风格差异与 SWOT 分析。历史人物仅作风格类比。</p>
 <div class="portraits">${profiles.map(([k,name,alias,title,color,...details])=>`<button style="--accent:${color}"><strong><i>${alias[0]}</i>${name}</strong><span>${alias} · ${title}</span>${details.slice(0,4).map((v,i)=>'<small>'+['投资逻辑','进攻策略','防守策略','持仓策略'][i]+'</small>'+v).join('')}</button>`).join('')}</div>
 <div class="profile-grid"><article class="card"><h3>投资风格对比</h3>
 <svg viewBox="0 0 360 270" role="img" aria-label="四位投资人六维风格对比，详细分值见下方">${[1,2,3,4,5].map(r=>`<polygon points="${poly(axes.map(()=>r))}" fill="none" stroke="var(--line)"/>`).join('')}
 ${axes.map((s,i)=>{const [x,y]=pos(i,122);return `<path d="M180 135 L${pos(i,100).join(' ')}" stroke="var(--line)"/><text x="${x}" y="${y+4}" text-anchor="middle" font-size="12" fill="var(--mut)">${s}</text>`}).join('')}
 ${profiles.map(p=>`<polygon class="shape" points="${poly(p.at(-1))}" fill="${p[4]}" stroke="${p[4]}" fill-opacity=".04"/>`).join('')}</svg>
 <div class="keys">${profiles.map(p=>`<button style="--accent:${p[4]}">${p[1]}</button>`).join('')}</div>
 <details><summary>定性评分说明与明细</summary><p>按策略特征估计，1 表示较弱，5 表示突出。分值用于比较风格，不能衡量收益或能力。</p>${profiles.map(p=>'<p><b>'+p[1]+'</b>　'+axes.map((a,i)=>a+' '+p.at(-1)[i]).join(' · ')+'</p>').join('')}</details></article>
 <article class="card" aria-live="polite"><h3></h3><div class="quad"></div><a></a></article></div>`;
 function select(i){
  const p=profiles[i];
  el.querySelectorAll('button').forEach((b,j)=>b.setAttribute('aria-pressed',j%4===i));
  el.querySelectorAll('.shape').forEach((s,j)=>{s.style.strokeWidth=i===j?3:1.6;s.style.opacity=i===j?1:.58;s.style.fillOpacity=i===j?.13:.025});
  el.querySelector('[aria-live] h3').textContent=p[1]+' · SWOT 战略分析';
  el.querySelector('.quad').innerHTML=['S · 优势','W · 弱点','O · 机会','T · 威胁'].map((s,j)=>`<div style="--accent:${['#098571','#ab711d','#396fb6','#c3584b'][j]}"><b>${s}</b>${p[9+j]}</div>`).join('');
  const link=el.querySelector('a');link.href='#peers/hold/'+p[0];link.textContent='查看'+p[1]+'的持仓变化 →';
 }
 el.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>select(i%4));
 select(0);return el;
}
