/* Bind the same explicit shot intent on touch screens, mouse and keyboard.
   The simulation still decides whether a ball can be reached or smashed. */
(function(){
'use strict';
const ids=['drive','loop','chop','smash','drop','flick','lob','push'];
const tips=['抢上升期，向前快打','上旋弧线，压向底线','下旋减速，压低回球','高球提前引拍，低球转快攻','卸力控制，落点靠网','上步挑起台内短球','拉高弧线，争取回位','借力挡回，防守快球'];
const list=document.getElementById('shots');
let index=0,drag=null,px=0,walkAt=0,walkDir=0,keyTime=0;
const held=new Set(),limit=Spin.clamp;
const items=ids.map((k,i)=>{
 const button=document.createElement('button');
 button.type='button';button.dataset.tech=k;
 button.innerHTML='<kbd>'+(i+1)+'</kbd>'+Spin.TECH[k].name;
 button.title=tips[i];button.onclick=()=>select(i);
 list.appendChild(button);return button
});
function select(i){
 index=i;items.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 document.getElementById('arena').focus({preventScroll:true})
}
function release(){drag=null;held.clear();walkDir=0;keyTime=0}
function selected(){
 if(held.has('KeyW')||held.has('ArrowUp'))return 'loop';
 if(held.has('KeyS')||held.has('ArrowDown'))return 'chop';
 return ids[index]
}
function setup(canvas,game){
 const active=()=>game.canPlay()&&!document.querySelector('dialog[open]');
 function move(v){
   px=limit(v,-1.1,1.1);game.move(px)
 }
 // Integrate the whole key interval, including taps shorter than a frame.
 // The first 80 ms position the bat precisely, then the player side-steps.
 function walk(now=performance.now()){
   const dir=Number(held.has('KeyD')||held.has('ArrowRight'))-Number(held.has('KeyA')||held.has('ArrowLeft'));
   if(dir!==walkDir){walkAt=keyTime=now;walkDir=dir}
   if(!dir)return;
   const distance=t=>1.48*t+2.22*Math.max(0,t-.08);
   const t=Math.max(0,now-walkAt)/1000;
   if(now>keyTime)move(px+dir*(distance(t)-distance((keyTime-walkAt)/1000)));
   keyTime=now
 }
 function swing(spin=0,slice=0,power=.69){
   if(!active())return;
   walk();
   const s=game.state(),me=game.side();
   if(!s||!(s.phase==='ready'&&s.server===me||s.phase==='live'&&s.hitter!==me))return;
   const key=Number(held.has('KeyE'))-Number(held.has('KeyQ'));
   if(key)slice=key*.74;
   const tech=spin>.38?'loop':spin<-.38?'chop':selected();
   if(tech==='loop')spin=.95;if(tech==='chop')spin=-.92;
   game.strike(spin,slice,power,tech)
 }
 function sample(e){
   const d=drag,t=e.timeStamp;
   d.points.push({x:e.clientX,y:e.clientY,t});
   while(d.points.length>2&&d.points[1].t<t-105)d.points.shift();
   if(d.touch&&!d.bat){
     const scale=Math.min(innerWidth*.344,innerHeight*.36);
     const dx=e.clientX-d.x;
     if(Math.abs(dx)>5||d.moving){
       d.moving=true;
       const aim=d.pos+dx/scale;
       move(aim);
       if(aim!==px){d.pos=px;d.x=e.clientX}
     }
   }
 }
 function begin(e,bat=false){
   if(!active()||(e.button!==0&&e.button!==2))return;
   // A second thumb can hit while the first finger continues tracking.
   if(drag){if(e.pointerId!==drag.id&&(bat||e.pointerType==='touch'))swing();return}
   const touch=e.pointerType!=='mouse';
   // Ordinary mouse strokes fire on press. The secondary button or
   // Shift+drag explicitly arms a brush so its direction can be sampled.
   if(!touch&&e.button===0&&!e.shiftKey&&!bat){
     // Keep the latest keyboard or pointer aim when the mouse clicks in place.
     swing();return
   }
   e.currentTarget.setPointerCapture(e.pointerId);
   drag={x:e.clientX,y:e.clientY,id:e.pointerId,pos:px,touch,bat,points:[]};
   sample(e)
 }
 function track(e){
   if(!active())return;
   if(drag){if(drag.id===e.pointerId)sample(e);return}
   if(e.pointerType==='mouse'&&e.currentTarget===canvas&&(e.buttons===0||e.buttons===1))move(Court.xAt(e.clientX))
 }
 function finish(e){
   if(!drag||drag.id!==e.pointerId)return;
   sample(e);
   const d=drag;drag=null;
   const point=d.points[0],dt=Math.max(32,e.timeStamp-point.t)/1000;
   const scale=limit(Math.min(innerWidth,innerHeight)/680,.68,1.45);
   const dx=(e.clientX-point.x)/scale,dy=(point.y-e.clientY)/scale;
   const flick=(delta)=>Math.abs(delta)<10?0:limit(delta/(dt*670),-1,1);
   // Ordinary horizontal finger drags only reposition the bat. Swiping
   // the strike button (or holding the mouse) brushes without re-aiming.
   const sy=flick(dy),sx=d.touch&&!d.bat?0:flick(dx);
   if(d.touch&&!d.bat&&d.moving&&Math.abs(sy)<.38)return;
   swing(sy,sx,limit(.69+Math.hypot(sx,sy)*.31,0,1))
 }
 const strike=document.getElementById('strike');
 for(const target of [canvas,strike]){
   target.onpointerdown=e=>begin(e,target===strike);
   target.onpointermove=track;target.onpointerup=finish;
   target.onpointercancel=target.onlostpointercapture=e=>{if(drag?.id===e.pointerId)drag=null};
   target.oncontextmenu=e=>e.preventDefault()
 }
 strike.onclick=e=>{if(!e.detail&&e.pointerType!=='touch')swing()};
 window.addEventListener('keydown',e=>{
   if(!active()||e.ctrlKey||e.altKey||e.metaKey)return;
   const n=e.code.match(/^(?:Digit|Numpad)([1-8])$/);
   if(n){e.preventDefault();select(+n[1]-1);return}
   if(!['Space','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyA','KeyD','KeyW','KeyS','KeyQ','KeyE','Escape','KeyP','KeyC'].includes(e.code))return;
   e.preventDefault();if(e.repeat)return;
   walk();held.add(e.code);walk();
   if(e.code==='Space'){game.audio();swing()}
   if(e.code==='KeyC')game.camera();
   if(e.code==='Escape'||e.code==='KeyP')game.pause()
 });
 window.addEventListener('keyup',e=>{
   if(!held.has(e.code))return;
   if(active())walk();held.delete(e.code);if(active())walk()
 });
 window.addEventListener('blur',release);
 return {
   reset(){release();px=0;select(0)},
   release,selected,
   update(dt,s,me){
     walk();
     const ready=s.phase==='live'&&s.hitter!==me&&s.rise&&s.rise[1]>=Spin.SMASH;
     items[3].classList.toggle('hot',!!ready);
     items[5].classList.toggle('hot',!!(s.phase==='live'&&s.hitter!==me&&s.rise&&s.rise[1]===0));
   }
 }
}
window.SpinControls={setup};
})();
