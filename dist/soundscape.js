/* SPIN 3.2 • shared live audio and preview mixer. All assets are local.
   The original SPIN Sunset Rally tap() synthesis is indexed by simulation events. */
(function(){
'use strict';
const {sin,PI}=Math,tau=PI*2,limit=(n,a,b)=>Math.min(b,Math.max(a,n));
const defaults={music:.53,court:.93,fans:.77,voice:.96};
const gains={...defaults};
let A,master,limitNode,buses={},bank={},enabled=true,bed=null,offset=0;
const active=new Map(),cache=new Map();
function init(context){
 if(A)return;
 A=context;master=A.createGain();master.gain.value=enabled?.92:0;
 limitNode=A.createDynamicsCompressor();
 Object.assign(limitNode.threshold,{value:-8});limitNode.knee.value=7;limitNode.ratio.value=7;limitNode.attack.value=.002;limitNode.release.value=.16;
 master.connect(limitNode);limitNode.connect(A.destination);
 for(const bus in gains){
  const g=A.createGain();buses[bus]=g;g.gain.value=gains[bus];g.connect(master)
 }
 for(const [key,[rate,encoded]] of Object.entries(window.SpinSamples)){
  const bytes=atob(encoded),n=bytes.length/2;
  const clip=A.createBuffer(1,n,rate),data=clip.getChannelData(0);
  for(let i=0;i<n;i++)data[i]=((bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8))<<16>>16)/32768;
  bank[key]=clip;
 }
}
function enable(flag){
 enabled=flag;
 if(!enabled)stop();
 if(A)master.gain.setTargetAtTime(flag?.92:0,A.currentTime,.009);
}
function level(bus,v){
 gains[bus]=limit(v,0,1);
 if(A)buses[bus].gain.setTargetAtTime(gains[bus],A.currentTime,.01)
}
function endMusic(reset=false){
 if(bed){
  const {src,g,start}=bed,t=A.currentTime;
  offset=(offset+t-start)%bank.music.duration;
  g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(0,t,.026);src.stop(t+.14);bed=null
 }
 if(reset)offset=0
}
function music(){
 if(!A||!enabled||bed)return;
 const src=A.createBufferSource(),g=A.createGain(),start=A.currentTime;
 src.buffer=bank.music;src.loop=true;src.connect(g);g.connect(buses.music);
 g.gain.setValueAtTime(0,start);g.gain.linearRampToValueAtTime(.89,start+.16);
 bed={src,g,start};src.onended=()=>{src.disconnect();g.disconnect()};src.start(start,offset)
}
function stop(reset=false){
 endMusic(reset);

 for(const [s,g] of active){
  try{g.gain.cancelScheduledValues(A.currentTime);g.gain.setTargetAtTime(0,A.currentTime,.005);s.stop(A.currentTime+.023)}catch{}
 }
 active.clear()
}
function play(buf,bus,amp,pan=0,delay=0,offset=0,len=0,rate=1,fade=.012){
 if(!enabled||!A||!buf||!gains[bus]||amp<=0)return;
 const src=A.createBufferSource(),g=A.createGain(),t=A.currentTime+delay;
 const duration=Math.min(buf.duration-offset,len||buf.duration)/rate;
 if(duration<=0)return;
 src.buffer=buf;src.playbackRate.value=rate;
 const attack=bus==='court'?.00035:.012;
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(amp,t+attack);
 g.gain.setValueAtTime(amp,t+Math.max(attack,duration-fade));g.gain.linearRampToValueAtTime(0,t+duration);
 src.connect(g);
 let pos;
 if(A.createStereoPanner){pos=A.createStereoPanner();pos.pan.value=limit(pan,-1,1);g.connect(pos);pos.connect(buses[bus])}else g.connect(buses[bus]);
 active.set(src,g);
 src.onended=()=>{active.delete(src);src.disconnect();g.disconnect();pos?.disconnect()};
 src.start(t,offset);src.stop(t+duration+.002)
}
function buffer(key,dur,fn){
 if(cache.has(key))return cache.get(key);
 const n=Math.round(A.sampleRate*dur),b=A.createBuffer(1,n,A.sampleRate),a=b.getChannelData(0);
 for(let i=0;i<n;i++)a[i]=fn(i/A.sampleRate);
 cache.set(key,b);return b
}
function tap(e,me){
 const hit=e.type==='hit',tape=e.type==='net',boom=hit&&e.kind==='smash';
 const tones={flick:1062,punch:863,chop:593,lob:654,loop:758,drive:689,block:1183,push:1183,drop:863};
 const f=boom?398:tape?197:hit?(tones[e.kind]||764)+e.i*69:532;
 const level=boom?.29:hit?.365:tape?.43:.216;
 const b=buffer('tap'+f,boom?.29:hit?.126:.084,t=>{
  const strike=(Math.random()*2-1)*Math.exp(-t*301);
  const shell=sin(tau*t*f*(1-.12*t))*.55+sin(tau*t*f*2.15)*.28+sin(tau*t*2597)*.21;
  return (.29*strike+shell*Math.exp(-t*(hit?58:88)))*level+(boom?.211*sin(tau*t*(117-102*t))*Math.exp(-t*17):0)
 });
 const pan=(me?-1:1)*e.x*.61;
 const gain=(hit&&e.i!==me?.86:1)*(e.feel==='edge'?.8:e.feel==='clean'?1.13:1);
 play(b,'court',1.55*gain,pan,0,0,0,1+(hit&&!boom?sin(e.at*17)*.045:0));

}
// Each mascot has its own non-musical hit texture. A heavy double thump for
// the kangaroo, a pair of upward water pops for the frog.
function signature(i,amp,pan,delay=0){
 if(!A||!enabled)return;
 const pop=buffer(i?'bubble':'boot',.26,t=>i?
  sin(tau*(418*t+1340*t*t))*Math.exp(-t*28)*.66:
  (.83*sin(tau*(148*t-236*t*t))+.17*(Math.random()*2-1)*Math.exp(-t*55))*Math.exp(-t*23));
 play(pop,'voice',amp,pan,delay);
 play(pop,'voice',amp*.69,pan*.74,delay+(i?.076:.108),0,0,i?1.56:.71)
}
function whoosh(i,pan,power){
 let h=0;
 const b=buffer('air'+i,.17,t=>{
   h=h*.91+.09*(Math.random()*2-1);
   return (h+.022*sin(tau*(i?780:420)*t))*sin(PI*t/.17)**2
 });
 play(b,'court',power,pan,0,0,0,i?1.22:1)
}
function fans(win){
 const side=win?.41:-.41;
 play(bank.fans,'fans',.91,side,.038,.015,5.46,1,.38);
 play(bank.fans,'fans',.57,-side,.12,.085,5.46,1.083,.29);
 play(bank.fans,'fans',.39,.02,.198,2.12,3.26,.92,.29)
}
function victory(i){
 signature(i,.65,i?.3:-.3,.07);
 if(i)play(bank.frog,'voice',.92,.03,.48,0,4.59,1,.25);
 else play(bank.roo,'voice',.93,-.03,.64)
}
function event(e,s,me){
 if(!enabled||!A)return;
 if(e.type==='swing')whoosh(e.i,(s.p[e.i]?.x||0)*(me?-1:1)*.52,s.p[e.i]?.tech==='smash'?1.24:.51);
 if(['hit','bounce','net'].includes(e.type))tap(e,me);
 if(e.type==='point'&&s.phase==='over'&&!s.drill&&s.winner===e.i&&e.i>=0){
   endMusic(true);fans(e.i);victory(e.i)
 }
}
function preview(k){
 if(!A||!enabled)return;
 stop();
 if(k==='court'){tap({type:'hit',kind:'drive',at:1,i:0,x:0},0)}
 if(k==='fans')fans(0);
 if(k==='music')play(bank.music,'music',.89,0,0,0,9,1,.35);
 if(k==='roo'||k==='frog')victory(k==='frog'?1:0)
}
function envelope(key,t){
 const b=bank[key];if(!enabled||!gains.voice||!b||t<0||t>=b.duration)return 0;
 const a=b.getChannelData(0),start=Math.floor(t*b.sampleRate);
 let v=0;
 for(let j=start;j<Math.min(a.length,start+Math.floor(b.sampleRate*.044));j+=4)v+=Math.abs(a[j]);
 return limit(v*4/(b.sampleRate*.044)*4.7,0,1)
}
window.SpinSound={music,envelope,init,level,stop,enable,event,preview,gains};
})();
