'use strict';
function createPlotGestures(el, {blocked=()=>false, minPoints=5}={}) {
 const events=new AbortController();
 function listen(type, handler, options={}) {
  const settings=typeof options==='boolean'?{capture:options}:options;
  el.addEventListener(type,handler,{...settings,signal:events.signal});
 }
 let view=null, gesture=null, trackpadPinch=null, frame=0, next=null, suppressClick=false;
 const pointers=new Map(), clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 const length=v=>v.end-v.start+1;
 function fraction(clientX,v=view){
  return clamp((clientX-el.getBoundingClientRect().left-v.left)/(v.right-v.left),0,1);
 }
 function change(v, count, first, defer=false){
  count=clamp(Math.round(count),Math.min(minPoints,v.total),v.total);
  const start=clamp(Math.round(first),0,v.total-count),end=start+count-1;
  function apply(){
   if(view?.key===v.key && (view.start!==start||view.end!==end))view.apply(start,end);
  }
  if(!defer){apply();return}
  next=apply;
  if(!frame)frame=requestAnimationFrame(()=>{frame=0;const fn=next;next=null;fn?.()});
 }
 function zoomBy(factor,anchor=.5){
  if(!view?.enabled)return;
  const n=length(view), count=clamp(Math.round(n*factor),Math.min(minPoints,view.total),view.total);
  change(view,count,view.start+(n-count)*anchor);
 }
 function begin(){
  const xs=[...pointers.values()], mid=xs.reduce((a,x)=>a+x,0)/xs.length;
  gesture={v:{...view},mid,span:xs.length===2?Math.max(1,Math.abs(xs[1]-xs[0])):0,dragged:false};
 }
 function stop(e){e.stopImmediatePropagation();if(e.cancelable)e.preventDefault()}
 listen('wheel',e=>{
  if(!view?.enabled||blocked()||(!e.deltaX&&!e.deltaY))return;
  stop(e);
  if(trackpadPinch)return;
  const unit=e.deltaMode===1?16:e.deltaMode===2?el.clientHeight:1;
  if(!e.ctrlKey && Math.abs(e.deltaX)>Math.abs(e.deltaY)){
   const n=length(view);
   change(view,n,view.start+e.deltaX*unit*n/(view.right-view.left));
  }else zoomBy(Math.exp(clamp(e.deltaY*unit,-400,400)*.003),fraction(e.clientX));
 },{passive:false});
 // WebKit reports trackpad magnification as gesture events in addition to touch pointers.
 listen('gesturestart',e=>{
  if(!view?.enabled||blocked())return;
  stop(e);
  if(pointers.size<2)trackpadPinch={v:{...view},anchor:e.clientX?fraction(e.clientX):.5};
 },{passive:false});
 listen('gesturechange',e=>{
  if(!view?.enabled||blocked())return;
  stop(e);
  if(!trackpadPinch||pointers.size>=2||!(e.scale>0))return;
  const {v,anchor}=trackpadPinch,n=length(v);
  const count=clamp(Math.round(n/e.scale),Math.min(minPoints,v.total),v.total);
  change(v,count,v.start+(n-count)*anchor,true);
 },{passive:false});
 listen('gestureend',e=>{if(trackpadPinch){stop(e);trackpadPinch=null}},{passive:false});
 listen('pointerdown',e=>{
  if(!view?.enabled||blocked()||e.button!==0||pointers.size>=2)return;
  if(!pointers.size)suppressClick=false;
  pointers.set(e.pointerId,e.clientX);el.setPointerCapture(e.pointerId);begin();
  if(pointers.size===2){suppressClick=true;stop(e)}
 },true);
 listen('pointermove',e=>{
  if(!pointers.has(e.pointerId)||!gesture)return;
  pointers.set(e.pointerId,e.clientX);
  const xs=[...pointers.values()],mid=xs.reduce((a,x)=>a+x,0)/xs.length;
  const {v}=gesture, n=length(v);
  if(!gesture.span && !gesture.dragged && Math.abs(mid-gesture.mid)<4)return;
  gesture.dragged=true;suppressClick=true;el.classList.add('panning');stop(e);
  const count=gesture.span?clamp(Math.round(n*gesture.span/Math.max(1,Math.abs(xs[1]-xs[0]))),Math.min(minPoints,v.total),v.total):n;
  const first=v.start+fraction(gesture.mid,v)*n-fraction(mid,v)*count;
  change(v,count,first,true);
 },true);
 function release(e){
  if(!pointers.delete(e.pointerId))return;
  if(frame){cancelAnimationFrame(frame);frame=0;const fn=next;next=null;fn?.()}
  if(el.hasPointerCapture(e.pointerId))el.releasePointerCapture(e.pointerId);
  if(pointers.size && view)begin();else {gesture=null;el.classList.remove('panning')}
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])listen(name,release,true);
 listen('click',e=>{if(suppressClick){suppressClick=false;stop(e)}},true);
 listen('dblclick',e=>{if(view?.enabled){stop(e);view.reset()}});
 listen('keydown',e=>{
  if(!view?.enabled)return;
  if(['+','=','-','0'].includes(e.key)){stop(e);if(e.key==='0')view.reset();else zoomBy(e.key==='-'?1.4:1/1.4)}
 },true);
 function update(v){
  if(view?.key!==v.key){pointers.clear();gesture=null;trackpadPinch=null;el.classList.remove('panning')}
  view=v;el.classList.toggle('gesture-enabled',v.enabled);
 }
 function destroy(){
  events.abort();cancelAnimationFrame(frame);
  for(const pointer of pointers.keys())if(el.hasPointerCapture(pointer))el.releasePointerCapture(pointer);
  pointers.clear();el.classList.remove('panning','gesture-enabled');
 }
 return {update,zoomBy,destroy};
}
