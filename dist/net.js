/* Room transport. Server builds use WebSocket, standalone uses WebRTC.
   Direct invitations are exchanged manually, without a signalling account. */
(function(){
'use strict';
const http=/^https?:/.test(location.protocol);
async function check(){
 if(!http)return false;
 try{
   // Relative so the service also works behind a reverse proxy under a sub path.
   const r=await fetch('ping',{cache:'no-store',signal:AbortSignal.timeout(2200)});
   return r.ok&&(await r.text())==='SPIN-2'
 }catch{return false}
}
class Room{
 constructor(receive){
   this.receive=receive;this.closed=false;this.side=0;
   this.timer=setInterval(()=>this.send({type:'ping',n:performance.now()}),1500);
 }
 push(d){if(!this.closed)this.receive(d)}
 message(d){
   if(d.type==='pong'){this.push({type:'latency',value:Math.round(performance.now()-d.n)});return}
   if(d.type==='welcome'){this.code=d.code;this.token=d.token;this.side=d.side;this.lost=0}
   this.push(d)
 }
 connect(code){
   if(this.closed)return;
   const base=location.pathname.replace(/[^/]*$/,'');
   const link=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+base+'play');
   this.ws=link;
   const t=setTimeout(()=>{if(link.readyState===0)link.close()},6300);
   link.onopen=()=>{clearTimeout(t);this.send(this.token?{type:'resume',token:this.token,code:this.code}:code?{type:'join',code}:{type:'create'})};
   link.onmessage=e=>this.message(JSON.parse(e.data));
   link.onclose=()=>{
     clearTimeout(t);
     if(this.closed)return;
     if(!this.token)return this.push({type:'error',message:'连接失败，请检查网络后重试'});
     if(!this.lost)this.lost=Date.now();
     if(Date.now()-this.lost>26500)return this.push({type:'error',message:'重连超时，房间已关闭'});
     this.push({type:'wait'});setTimeout(()=>this.connect(),900)
   }
 }
 send(d){
   if(this.closed)return;
   if(this.ws?.readyState===1)this.ws.send(JSON.stringify(d));
   else if(this.tab||this.channel?.readyState==='open'){
     if(this.host&&['input','again'].includes(d.type))this.apply(d,0);
     else if(this.tab)this.bus.postMessage(d);
     else if(this.channel.bufferedAmount<30000||d.type!=='state')this.channel.send(JSON.stringify(d))
   }
 }
 apply(d,i){
   if(!this.match)return;
   if(d.type==='input')this.match.input(i,d);
   if(d.type==='again'&&this.match.s.phase==='over'){
     this.again[i]=true;this.push({type:'again',i});this.send({type:'againNotice',i});
     if(this.again.every(Boolean))this.begin(1-this.match.first)
   }
 }
 begin(first=0){
   clearInterval(this.sim);
   this.match=new Spin.Match(-1,first);this.again=[false,false];
   let last=performance.now();
   this.sim=setInterval(()=>{
      const now=performance.now(),s=this.match.step(Math.min(.1,(now-last)/1000));last=now;
      this.send({type:'state',s});this.push({type:'state',s:structuredClone(s)});
      if(s.phase==='over')clearInterval(this.sim)
   },20)
 }
 receiveDirect(d){
   if(!d||typeof d.type!=='string')return;
   if(d.type==='ping')return this.send({type:'pong',n:d.n});
   if(d.type==='pong'||d.type==='leave')return this.message(d.type==='leave'?{type:'left'}:d);
   if(this.host)this.apply(d,1);
   else if(d.type==='state'&&d.s?.p?.length===2&&d.s?.ball&&Array.isArray(d.s.events))this.message(d);
   else if(d.type==='againNotice')this.message({type:'again',i:d.i})
 }
 // If the two invitations belong to tabs on the same device, there is no
 // need for the network to route data back to the sender's own address.
 pairTabs(){
   if(!window.BroadcastChannel||this.closed||this.channel?.readyState==='open')return;
   try{
     const pc=this.pc,token=[pc.localDescription.sdp,pc.remoteDescription.sdp].map(s=>s.match(/a=fingerprint:[^\r\n]+/)[0]).sort().join('/');
     const bus=this.bus=new BroadcastChannel('spin-pair/'+token);
     bus.onmessage=e=>{
       if(this.closed||this.channel?.readyState==='open'&&!this.tab)return;
       if(!this.tab&&((this.host&&e.data==='accepted')||(!this.host&&e.data==='local'))){
         this.tab=true;clearTimeout(this.expiry);pc.onconnectionstatechange=null;pc.close();
         if(this.host)this.begin();else bus.postMessage('accepted')
       }else if(this.tab)this.receiveDirect(e.data)
     };
     if(this.host)bus.postMessage('local');
   }catch{}
 }
 async direct(offer){
   if(typeof RTCPeerConnection==='undefined')throw Error('当前浏览器不支持直连，请使用 Chrome 或 Edge');
   this.host=!offer;this.side=this.host?0:1;
   const pc=this.pc=new RTCPeerConnection({iceServers:[{urls:['stun:stun.cloudflare.com:3478','stun:stun.l.google.com:19302']}]});
   pc.onconnectionstatechange=()=>{
     if(!this.tab&&pc.connectionState==='failed')this.push({type:'error',message:'网络无法直连，请换用房间服务或尝试其他网络'})
   };
   const attach=ch=>{
     if(this.channel)return ch.close();
     this.channel=ch;
     ch.onclose=()=>{if(!this.tab)this.push({type:'left'})};
     ch.onopen=()=>{if(this.tab)return;this.bus?.close();clearTimeout(this.expiry);if(this.host)this.begin()};
     ch.onmessage=e=>{
       if(typeof e.data!=='string'||e.data.length>16000)return;
       let d;try{d=JSON.parse(e.data)}catch{return}
       this.receiveDirect(d);
     }
   };
   if(this.host)attach(pc.createDataChannel('spin',{ordered:true}));
   else{
     pc.ondatachannel=e=>attach(e.channel);
     await pc.setRemoteDescription(unpack(offer,'offer'))
   }
   await pc.setLocalDescription(this.host?await pc.createOffer():await pc.createAnswer());
   await new Promise(resolve=>{
     if(pc.iceGatheringState==='complete')return resolve();
     const t=setTimeout(resolve,3600);
     pc.onicegatheringstatechange=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);resolve()}}
   });
   if(this.closed)return '';
   const sdp=pc.localDescription.sdp;
   if(!sdp.includes('a=candidate:'))throw Error('未找到可用网络地址，请关闭浏览器的网络限制或改用房间服务');
   this.expiry=setTimeout(()=>this.push({type:'error',message:'直连邀请已超时，请重新创建'}),180000);
   if(!this.host)this.pairTabs();
   return (this.host?'SPIN1-':'SPIN2-')+btoa(sdp)
 }
 async answer(str){
   await this.pc.setRemoteDescription(unpack(str,'answer'));
   clearTimeout(this.expiry);
   this.pairTabs();
   if(this.channel?.readyState!=='open')this.expiry=setTimeout(()=>this.push({type:'error',message:'直连超时。部分网络不支持点对点通信，请换用房间服务。'}),20000)
 }
 close(){
   if(this.closed)return;
   this.send({type:'leave'});this.closed=true;
   clearInterval(this.sim);clearInterval(this.timer);clearTimeout(this.expiry);
   this.ws?.close();this.bus?.close();this.channel?.close();this.pc?.close()
 }
}
function unpack(str,type){
 const code=str.trim().replace(/\s+/g,'');
 if(!code.startsWith(type==='offer'?'SPIN1-':'SPIN2-')||code.length>24000)throw Error('请粘贴完整的'+(type==='offer'?'邀请':'应答')+'码');
 const sdp=atob(code.slice(6));if(!sdp.startsWith('v=0')||!sdp.includes('m=application'))throw Error('无效的房间信息');
 return {type,sdp}
}
window.Network={Room,check};
})();
