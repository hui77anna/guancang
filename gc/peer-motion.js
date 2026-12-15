// d3motion-pro interactive spring presets. Each driver owns its velocity.
// Selection and numbers are always committed immediately; only decoration moves.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const presets={lead:[620,36],trail:[190,19],soft:[260,24],fade:[420,32]};
function spring(initial=0){
 let x=initial,v=0;
 return {
  get value(){return x},
  snap(goal){x=goal;v=0},
  step(goal,preset,dt){
   const [k,d]=presets[preset],n=Math.max(1,Math.ceil(dt*120)),h=dt/n;
   for(let i=0;i<n;i++){v+=((goal-x)*k-v*d)*h;x+=v*h}
   if(Math.abs(x-goal)<.01&&Math.abs(v)<.1){this.snap(goal);return true}
   return false;
  }
 };
}
const arrivals=new WeakMap();
const opacityFrames=Array.from({length:19},(_,i)=>{
 const t=i/18;
 const p=(1-Math.exp(-7*t)*(1+7*t))/(1-8*Math.exp(-7));
 return {opacity:p};
});
export function fadeIn(node){
 if(reduced.matches||!node?.animate||node.hidden)return;
 arrivals.get(node)?.cancel();
 arrivals.set(node,node.animate(opacityFrames,{duration:220}));
}
export function reveal(node,travel=5){
 if(!node||!node.animate)return;
 arrivals.get(node)?.cancel();
 if(reduced.matches||node.hidden)return;
 const driver=spring(),frames=[];
 for(let i=0;i<=20;i++){
  const p=i===20?1:driver.value;
  frames.push({opacity:.64+.36*Math.min(1,p),transform:'translateY('+(1-p)*travel+'px)'});
  driver.step(1,travel>5?'soft':'fade',1/60);
 }
 arrivals.set(node,node.animate(frames,{duration:330}));
}

// Track both edges instead of stretching the text. Resize and first paint are instant.
export function glide(group,selector,kind='pill'){
 if(!group)return;
 const bar=document.createElement('i');
 bar.className='peer-glide '+kind;bar.setAttribute('aria-hidden','true');
 group.prepend(bar);group.classList.add('peer-track');
 const left=spring(),right=spring();
 let target,frame=0,stamp=0,start=0,end=0,forward=true,base=1;
 const paint=()=>{
  const x=Math.min(left.value,right.value);
  bar.style.transform='translate3d('+x+'px,0,0) scaleX('+Math.max(1,right.value-x)/base+')';
 };
 function stop(){cancelAnimationFrame(frame);frame=0;left.snap(start);right.snap(end);paint()}
 function step(now){
  const dt=Math.min(.045,Math.max(.001,(now-stamp)/1000));stamp=now;
  const l=left.step(start,forward?'trail':'lead',dt),r=right.step(end,forward?'lead':'trail',dt);
  if(reduced.matches||l&&r||!group.isConnected){stop();return}
  paint();frame=requestAnimationFrame(step);
 }
 function measure(instant=false){
  const next=group.querySelector(selector);
  if(!next||!next.offsetWidth){bar.hidden=true;cancelAnimationFrame(frame);frame=0;target=null;return}
  const first=!target,changed=next!==target;
  const inset=kind==='line'?Math.round(next.offsetWidth*.16):0;
  const x=next.offsetLeft+inset,to=x+next.offsetWidth-2*inset;
  if(!changed&&x===start&&to===end&&!instant)return;
  bar.hidden=false;target=next;start=x;end=to;
  base=kind==='pill'?end-start:1;
  bar.style.width=base+'px';
  bar.style.background=kind==='line'?getComputedStyle(target).getPropertyValue('--person'):'';
  if(first||instant||reduced.matches){stop();return}
  paint();
  forward=(start+end)>(left.value+right.value);
  if(!frame){stamp=performance.now();frame=requestAnimationFrame(step)}
 }
 const observer=new ResizeObserver(()=>measure(true));
 observer.observe(group);
 for(const child of group.querySelectorAll('button,a'))observer.observe(child);
 new MutationObserver(()=>measure()).observe(group,{subtree:true,attributes:true,attributeFilter:['aria-pressed','aria-current']});
 measure(true);
}
export function initMotion(root,nav){
 glide(nav,'a[aria-current="page"]','nav-line');
 glide(root.querySelector('.pf-tabs'),'button[aria-pressed="true"]','line');
 glide(root.querySelector('.perf-from'),'button[aria-pressed="true"]');
 root.addEventListener('toggle',e=>{
  if(e.target.localName==='details'&&e.target.open){
   for(const child of e.target.children)if(child.localName!=='summary')reveal(child,4);
  }
 },true);
}
