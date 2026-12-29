/* SPIN: self-contained room service. One authoritative Match per pair. */
'use strict';
const http=require('node:http'),fs=require('node:fs'),os=require('node:os');
const {randomInt,randomBytes,createHash}=require('node:crypto');
const {Match}=require('./dist/engine.js');
const PORT=Number(process.env.PORT||8787);
const HOST=process.env.HOST||'0.0.0.0';
const loopback=HOST==='127.0.0.1'||HOST==='localhost'||HOST==='::1';
const gameURL=port=>'http://127.0.0.1'+(port===80?'':':'+port)+'/';
function openGame(port=PORT){
 if(process.argv.includes('--open')&&process.platform==='win32'){
  const proc=require('node:child_process').spawn('explorer.exe',[gameURL(port)],{windowsHide:true,stdio:'ignore',detached:true});
  proc.on('error',()=>{});proc.unref()
 }
}
let interfaces={};
if(!loopback)try{interfaces=os.networkInterfaces()}catch{}
const ips=Object.entries(interfaces).filter(([name])=>!/virtual|vmware|docker|vethernet|wsl|vpn|tunnel|hyper-v/i.test(name)).flatMap(([,list])=>list).filter(n=>n.family==='IPv4'&&!n.internal).map(n=>n.address);
const lan=process.env.LAN_IP||ips.find(a=>a.startsWith('192.168.'))||ips.find(a=>a.startsWith('10.'))||ips.find(a=>/^172\.(1[6-9]|2\d|3[01])\./.test(a));
const files=new Map();
for(let name of ['index.html','style.css','engine.js','three.js','mascot.js','rig.js','flat.js','coast.js','stands.js','samples.js','soundscape.js','controls.js','game.js','view.js','net.js','cover.webp','hall.webp']){
 const ext=name.split('.').pop();
 files.set('/'+name,[{js:'text/javascript; charset=utf-8',html:'text/html; charset=utf-8',css:'text/css; charset=utf-8',webp:'image/webp'}[ext],name]);
}
const srv=module.exports=http.createServer((req,res)=>{
 const p=req.url.split('?')[0],entry=files.get(p==='/'?'/index.html':p);
 if(p==='/ping'){res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end('SPIN-2');return}
 if(!entry||!['GET','HEAD'].includes(req.method)){res.writeHead(404);return res.end()}
 fs.readFile(__dirname+'/dist/'+entry[1],(err,buf)=>{
  if(err){res.writeHead(404);return res.end()}
  res.writeHead(200,{'Content-Type':entry[0],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
  res.end(buf)
 })
});
const peers=new Set(),rooms=new Map();
function send(p,d,op=1){
 if(!p||p.sock.destroyed||!p.sock.writable)return;
 const bytes=Buffer.isBuffer(d)?d:Buffer.from(JSON.stringify(d));
 const header=bytes.length<126?Buffer.from([128|op,bytes.length]):Buffer.from([128|op,126,bytes.length>>8,bytes.length&255]);
 p.sock.write(Buffer.concat([header,bytes]))
}
const emit=(r,data)=>r.players.forEach(p=>send(p,data));
const fail=(p,message)=>send(p,{type:'error',message});
function remove(r){
 rooms.delete(r.code);
 for(const p of r.players)if(p){p.room=null;send(p,{type:'left'});p.sock.end()}
}
function off(p){
 if(!peers.delete(p))return;
 const r=p.room;if(!r||r.players[p.i]!==p)return;
 r.players[p.i]=null;
 r.until=Date.now()+30000;emit(r,{type:'wait'});
}
function welcome(p){
 const r=p.room;
 send(p,{type:'welcome',code:r.code,side:p.i,token:r.keys[p.i],lan:p.local&&!loopback?lan:undefined,loopback});
 if(r.game&&r.players.every(Boolean)){
    r.until=0;r.last=performance.now();emit(r,{type:'state',s:r.game.s});
 }
}
function onMessage(p,d){
 if(!d||typeof d!=='object')return;
 if(d.type==='ping')return send(p,{type:'pong',n:d.n});
 if(!p.room){
   if(d.type==='create'){
     if(rooms.size>255)return fail(p,'房间已满，请稍后再试');
     let code;do{code=String(randomInt(100000,1000000))}while(rooms.has(code));
     const r={code,players:[p,null],keys:[randomBytes(20).toString('hex'),null],game:null,created:Date.now(),until:0};
     rooms.set(code,r);p.room=r;p.i=0;welcome(p)
   }else if(d.type==='join'||d.type==='resume'){
     const r=rooms.get(d.code);
     if(!r)return fail(p,'房间不存在或已关闭');
     if(d.type==='resume'){
       const i=r.keys.indexOf(d.token);
       if(!d.token||i<0)return fail(p,'重连信息已失效');
       if(r.players[i]){r.players[i].room=null;r.players[i].sock.destroy()}
       r.players[i]=p;p.room=r;p.i=i;r.until=0;return welcome(p)
     }
     if(r.game||!r.players[0])return fail(p,'房间已满或房主暂时离线');
     p.room=r;p.i=1;r.players[1]=p;r.keys[1]=randomBytes(20).toString('hex');
     r.game=new Match();r.again=[false,false];welcome(p)
   }
   return
 }
 const r=p.room;
 if(d.type==='leave')return remove(r);
 if(!r.game||r.until)return;
 if(d.type==='input')r.game.input(p.i,d);
 if(d.type==='again'&&r.game.s.phase==='over'){
   r.again[p.i]=true;emit(r,{type:'again',i:p.i});
   if(r.again.every(Boolean)){
     r.again=[false,false];r.game=new Match(-1,1-r.game.first);r.last=performance.now();
     emit(r,{type:'state',s:r.game.s})
   }
 }
}
// Small RFC 6455 endpoint. Browsers only send bounded text control messages.
function parse(p,bytes){
 p.buf=p.buf.length?Buffer.concat([p.buf,bytes]):bytes;
 while(p.buf.length>=2){
   const b=p.buf,op=b[0]&15;let n=b[1]&127,off=2;
   if((b[0]&0xf0)!==128||!(b[1]&128)||n===127||![1,8,9,10].includes(op))return p.sock.destroy();
   if(n===126){if(b.length<4)return;n=b.readUInt16BE(2);off=4}
   if(n>1024||(op>=8&&n>125))return p.sock.destroy();
   if(b.length<off+4+n)return;
   const payload=b.subarray(off+4,off+4+n);
   for(let j=0;j<n;j++)payload[j]^=b[off+j%4];
   p.buf=b.subarray(off+4+n);
   p.alive=Date.now();
   if(op===8){send(p,Buffer.alloc(0),8);p.sock.end();return}
   if(op===9){send(p,payload,10);continue}
   if(op===10)continue;
   if(++p.packets>200)return p.sock.destroy();
   try{onMessage(p,JSON.parse(payload.toString()))}catch{p.sock.destroy();return}
 }
}
srv.on('upgrade',(req,sock,head)=>{
 const key=req.headers['sec-websocket-key'];let origin;
 try{origin=new URL(req.headers.origin||'http://'+req.headers.host)}catch{return sock.destroy()}
 if(req.url!=='/play'||origin.host!==req.headers.host||req.headers.upgrade?.toLowerCase()!=='websocket'||!key||req.headers['sec-websocket-version']!=='13'||peers.size>=512)return sock.destroy();
 const accept=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 sock.on('error',()=>sock.destroy());
 sock.setNoDelay(true);
 sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
 const p={sock,local:['localhost','127.0.0.1','[::1]'].includes(origin.hostname),alive:Date.now(),packets:0,buf:Buffer.alloc(0)};
 peers.add(p);sock.on('close',()=>off(p));sock.on('end',()=>{off(p);sock.end()});sock.on('data',data=>parse(p,data));if(head.length)parse(p,head)
});
setInterval(()=>{
 const now=performance.now();
 for(let r of rooms.values()){
   if(r.until||!r.game||r.sentOver===r.game)continue;
   const s=r.game.step(Math.min(.08,(now-r.last)/1000));r.last=now;
   if(s.phase==='over')r.sentOver=r.game;
   const payload=Buffer.from(JSON.stringify({type:'state',s},(k,v)=>typeof v==='number'?Math.round(v*10000)/10000:v));
   for(const p of r.players)if(p.sock.writableLength<24000||s.phase==='over')send(p,payload)
 }
},20);
let n=0;
setInterval(()=>{
 n++;
 const now=Date.now();
 for(const p of peers){
  p.packets=0;
  if(now-p.alive>16000)p.sock.destroy();
  else if(n%5===0)send(p,Buffer.alloc(0),9)
 }
 for(const r of rooms.values())if((r.until&&now>r.until)||now-r.created>(r.game?7200000:1200000))remove(r)
},1000);
let retried=false;
srv.on('error',async err=>{
 if(err.code==='EADDRINUSE'&&process.argv.includes('--open')){
  try{if(await (await fetch(gameURL(PORT)+'ping',{signal:AbortSignal.timeout(2000),redirect:'error'})).text()==='SPIN-2'){openGame();process.exit(0)}}catch{}
 }
 if(require.main===module&&HOST==='127.0.0.1'&&PORT===80&&!retried&&['EADDRINUSE','EACCES'].includes(err.code)){
   retried=true;console.log('80 端口不可用，正在选择本机空闲端口。请使用下方显示的地址。');srv.listen(0,HOST);return
 }
 console.error(err.message);process.exit(1)
});
if(require.main===module){
 srv.once('listening',()=>{
   const port=srv.address().port;
   console.log('SPIN  '+gameURL(port));
   if(lan&&!loopback)console.log('LAN   http://'+lan+':'+port);
   if(process.argv.includes('--open'))console.log('保持此窗口打开即可联机，在此按 Ctrl+C 停止服务。');
   openGame(port)
 });
 srv.listen(PORT,HOST)
}
