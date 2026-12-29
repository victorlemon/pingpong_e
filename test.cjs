'use strict';
const assert=require('node:assert/strict');
const {Match,server,win,NET,R,DT,SMASH,LEAD,TECH,FACE,CATCH,CATCH_MAX,clamp}=require('./dist/engine');
const {once}=require('node:events');
const srv=require('./server.cjs');
const sleep=t=>new Promise(r=>setTimeout(r,t));
function unit(){
 assert.deepEqual([0,1,2,3,4,19,20,21,22,23].map(n=>server(n,0)),[0,0,1,1,0,1,0,1,0,1]);
 assert.ok(!win(10,0)&&win(11,6)&&!win(11,10)&&win(13,11));
 for(let i of [0,1]){
   // Training rules: a serve nobody swings at is a point.
   let m=new Match(-1,i);m.s.assist=false;m.input(1-i,{swing:true});assert.equal(m.s.phase,'ready');
   m.input(i,{swing:true});let top=0;
   for(let j=0;j<220;j++){m.step(DT);top=Math.max(m.s.ball.y,top)}
   assert.ok(top>.385);
   const bs=m.s.events.filter(e=>e.type==='bounce');
   assert.equal(bs.length,2);assert.ok(bs[0].z*bs[1].z<0);
   assert.ok((i?-1:1)*bs[0].z>0);
   m.step(.25);assert.equal(m.s.rally,1,'in training an idle player cannot return a serve');
   m.step(.4);assert.equal(m.s.winner,i);assert.equal(m.s.reason,'没有挥拍');
   // Casual rules: the same serve, met by a waiting bat in line with it, comes back
   // as a plain block with nothing carried over from the last stroke.
   m=new Match(-1,i);m.input(1-i,{swing:true});m.input(i,{swing:true});
   for(let j=0;j<600&&m.s.rally<2&&m.s.phase!=='point'&&m.s.phase!=='over';j++){
     // Player 1 sees the table mirrored, so aim is given from that player's own side.
     if(m.s.bounce===0&&m.s.drop)m.input(1-i,{x:(i?1:-1)*m.s.drop[0]});
     m.step(DT)
   }
   assert.equal(m.s.rally,2,'a waiting bat blocks an aligned serve');assert.equal(m.s.hitter,1-i);
   assert.equal(m.s.kind,'push');assert.equal(m.s.ball.spin,0);assert.equal(m.s.ball.curve,0);
   assert.equal(m.s.p[1-i].feel.grade,'block');
   // Out of line by more than a bat's width, the same bat lets it through.
   m=new Match(-1,i);m.input(i,{swing:true});
   for(let j=0;j<600&&m.s.phase!=='point'&&m.s.phase!=='over';j++){
     if(m.s.phase==='live'&&m.s.hitter===i)m.input(1-i,{x:1.1});
     m.step(DT)
   }
   assert.equal(m.s.rally,1,'a bat a table width away does not reach the serve');
   assert.equal(m.s.winner,i);assert.notEqual(m.s.reason,'没有挥拍');
 }
 function serve(spin,slice){
   let m=new Match();m.input(0,{swing:true,spin,slice});m.step(1.08);
   return m.s.ball;
 }
 assert.ok(serve(1,0).z<serve(-1,0).z);
 assert.ok(serve(0,-.5).x<0&&serve(0,.5).x>0);
 const net=new Match();net.phase('live');net.s.rally=1;
 Object.assign(net.s.ball,{z:.001,vz:-3,y:NET+R-.002,vy:.02});
 net.step(.32);assert.equal(net.s.winner,-1);assert.equal(net.s.phase,'point');assert.deepEqual(net.s.score,[0,0]);
 const fail=new Match();fail.phase('live');Object.assign(fail.s.ball,{z:.001,vz:-3,y:.09});fail.step(DT);assert.deepEqual(fail.s.score,[0,1]);
 const out=new Match();out.phase('live');Object.assign(out.s.ball,{x:.81,z:-.51,vy:-.81,y:.022});out.step(DT);assert.equal(out.s.reason,'出界');
 const deuce=new Match();deuce.s.score=[10,10];deuce.point(1,'test');assert.equal(deuce.s.phase,'point');deuce.step(1.4);assert.equal(deuce.s.server,1);
 deuce.point(1,'test');assert.equal(deuce.s.phase,'over');
 for(let d=0;d<3;d++){
  let seed=d+1;
  let m=new Match(d,0,()=>((seed=seed*16807%2147483647)/2147483647));
  for(let j=0;j<9000&&m.s.phase!=='over';j++){
    if(m.s.phase==='ready'&&m.s.server===0)m.input(0,{swing:true});
    m.step(.025);
  }
  assert.equal(m.s.phase,'over');assert.ok(win(...m.s.score)||win(...m.s.score.slice().reverse()))
 }
 // Techniques: each lands in with a character of its own.
 const away=m=>Object.assign(m.s.p[1],{x:3,aim:3});
 const hit=(tech,y)=>{
   const m=new Match();away(m);Object.assign(m.s,{phase:'live',hitter:1,rally:3,bounce:1});
   Object.assign(m.s.ball,{x:0,z:(TECH[tech]?.reach||1.235)-2.91*(typeof LEAD[tech]==="number"?LEAD[tech]:.105),y,vy:.6,vz:3,vx:0,spin:0,curve:0});
   m.input(0,{swing:true,tech,power:.9});for(let i=0;i<400&&m.s.hitter===1;i++)m.step(DT);return m
 };
 const flight=m=>{
   let seen=m.seq,net=null,land=null,top=m.s.ball.y,prev=m.s.ball.z;
   for(let i=0;i<900;i++){
     m.step(DT);const b=m.s.ball;top=Math.max(top,b.y);
     if(prev>0&&b.z<=0&&net===null)net=b.y;prev=b.z;
     for(const e of m.s.events)if(e.n>seen){seen=e.n;if(e.type==='bounce'&&e.i===1&&land===null)land=-e.z}
     if(m.s.phase!=='live')break
   }
   return {net,land,top}
 };
 assert.equal(hit('push',.25).s.kind,'push');
 assert.equal(hit('flick',.25).s.kind,'flick');
 assert.equal(hit('constructor',.25).s.kind,'drive');
 const drive=hit('drive',.25),fd=flight(drive);
 assert.equal(drive.s.kind,'drive');assert.ok(fd.net>NET&&fd.land>.6&&fd.land<1.3);
 const loop=hit('loop',.25),ls=loop.s.ball.spin,fl=flight(loop);
 assert.equal(loop.s.kind,'loop');assert.ok(ls>.9&&fl.net>fd.net&&fl.land>fd.land);
 const chop=hit('chop',.25),cs=chop.s.ball.spin;assert.ok(cs<-.9&&flight(chop).land<fl.land);
 const smash=hit('smash',.5),fs=flight(smash);
 assert.equal(smash.s.kind,'smash');assert.ok(smash.s.speed>40&&fs.net>NET&&fs.land<1.37);assert.deepEqual(smash.s.smash,[1,0]);
 const low=hit('smash',.12);assert.equal(low.s.kind,'drive');assert.equal(low.s.note,'球太低，无法扣杀');
 const drop=hit('drop',.2),dr=drop.s.rise,fr=flight(drop);
 assert.ok(fr.land<.7&&fr.net>NET&&dr&&!dr[1]);
 assert.ok(flight(hit('lob',.2)).top>.7);
 const lift=hit('drive',.08);assert.ok(lift.s.weak&&lift.s.shot==='被迫起球'&&lift.s.rise[1]>=SMASH);
 // A smash needs its backswing: one started too late comes out as a drive.
 {
   const m=new Match();away(m);Object.assign(m.s,{phase:'live',hitter:1,rally:3,bounce:1});
   Object.assign(m.s.ball,{x:0,z:1.49,y:.4,vy:.5,vz:3,vx:0,spin:0,curve:0});
   m.input(0,{swing:true,tech:'smash',power:.9});for(let i=0;i<12;i++)m.step(DT);
   assert.equal(m.s.kind,'drive');assert.equal(m.s.note,'引拍太晚，已改为快攻');
   assert.ok(m.s.p[0].reach>=1.445);
 }
 // A drop shot is short: whoever is there gets it, whoever is a step away does not.
 // Training needs a stroke to pick it up; casual play lets a waiting bat scoop it.
 for(const [off,swing,assist,back] of [[0,false,false,false],[0,true,false,true],[.25,false,false,false],[.25,true,false,false],[0,false,true,true],[.25,false,true,false]]){
   const m=new Match();m.s.assist=assist;Object.assign(m.s.p[1],{x:off,aim:off});Object.assign(m.s,{phase:'live',hitter:1,rally:3,bounce:1});
   Object.assign(m.s.ball,{x:0,z:1.15,y:.15,vy:.6,vz:3,vx:0,spin:0,curve:0});
   m.input(0,{swing:true,tech:'drop',power:.7});for(let i=0;i<400&&m.s.hitter===1;i++)m.step(DT);
   let sw=false;
   for(let i=0;i<900&&m.s.phase==='live'&&m.s.hitter!==1;i++){
     if(swing&&!sw&&m.s.hitter===0&&m.s.bounce===1&&m.s.p[1].due&&m.s.time>=m.s.p[1].due-.12){m.input(1,{swing:true,tech:'drive',power:.7});sw=true}
     m.step(DT)
   }
   assert.equal(m.s.hitter===1,back,'drop return off='+off+' swing='+swing+' assist='+assist)
 }
 // Catch width. A ball is sent down player 1's side at a chosen distance from the bat,
 // which waits there without swinging. face 0 stands for a client that sends no width.
 const caught=(assist,face,off)=>{
   const m=new Match();m.s.assist=assist;Object.assign(m.s.p[1],{x:.3,aim:.3});Object.assign(m.s,{phase:'live',hitter:0,rally:3,bounce:1});
   Object.assign(m.s.ball,{x:.3+off,z:-1.15,y:.15,vy:.6,vz:-3,vx:0,spin:0,curve:0});
   m.input(1,face?{x:-.3,face}:{x:-.3});
   for(let i=0;i<600&&m.s.phase==='live'&&m.s.hitter===0;i++)m.step(DT);
   return m.s.hitter===1
 };
 for(const [face,off,assist,want,why] of [
   [0,0,true,true,'the middle is always caught'],
   [0,.18,true,true,'casual play defaults to .20'],
   [0,.22,true,false,'the casual default is no wider than .20'],
   [.26,.24,true,true,'a player may ask for .26'],
   [.26,.28,true,false,'nobody catches beyond .26'],
   [9,.24,true,true,'an absurd width is capped'],
   [9,.28,true,false],
   [.05,.15,true,false,'a width under FACE is raised to FACE'],
   [.05,.12,true,true],
   [.26,.12,false,false,'training never blocks without a swing'],
 ]){
   const m=new Match();m.s.assist=assist;m.input(1,face?{x:-.3,face}:{x:-.3});
   if(assist)assert.equal(m.faceOf(1),clamp(face||CATCH,FACE,CATCH_MAX),'width in force');
   else assert.equal(m.faceOf(1),FACE,'training ignores the setting');
   assert.equal(caught(assist,face,off),want,'catch face='+face+' off='+off+' assist='+assist+': '+why)
 }
 // The predicted contact time lets a swing begin its backswing before the ball arrives.
 {
   const m=new Match();Object.assign(m.s,{phase:'live',hitter:0,rally:3,bounce:1});
   Object.assign(m.s.ball,{x:0,z:-.94,y:.35,vy:1,vz:-4,vx:0,spin:0,curve:0});
   let due=0;m.input(1,{swing:true,tech:'smash'});
   for(let i=0;i<900&&m.s.hitter!==1;i++){m.step(DT);due=m.s.p[1].due||due}
   assert.ok(due>0&&Math.abs(m.s.p[1].hit-due)<.02,'hit at '+m.s.p[1].hit+' predicted '+due);
   assert.ok(m.s.events.some(e=>e.type==='hit'&&e.y>0));
 }
 // Serves: an armed smash serves long and fast, and every spin stays legal. The receiver
 // stands clear of the table, so in casual play the serve is simply not reached.
 const service=(power,spin,tech)=>{
   const m=new Match();away(m);m.input(0,{swing:true,power,spin,tech});
   for(let i=0;i<600&&m.s.phase!=='point'&&m.s.phase!=='over';i++)m.step(DT);return m
 };
 assert.equal(service(.9,0,'smash').s.shot,'奔球');assert.ok(service(.9,0,'smash').s.speed>service(.6,0,'drive').s.speed);
 for(const power of [.25,.6,1])for(const spin of [-1,0,1])for(const tech of ['drive','smash']){
   const s=service(power,spin,tech).s;assert.equal(s.reason,'球拍没对准');assert.equal(s.score[0],1);assert.equal(s.winner,0)
 }
 // The bot reads the situation: it smashes the lobs it is fed and flicks the short balls.
 let smashed=0,flicked=0;
 for(let g=0;g<6;g++){
   let seed=g+11;const random=()=>((seed=seed*16807%2147483647)/2147483647);
   let m=new Match(2,0,random),sw=false,kind='';
   for(let j=0;j<450000&&m.s.phase!=='over';j++){
     const s=m.s;
     if(s.phase==='ready'&&s.server===0){if(s.age>.3)m.input(0,{swing:true})}
     else if(s.phase==='live'&&s.hitter===1){
       m.input(0,{x:Math.max(-1.1,Math.min(1.1,s.bounce===0&&s.drop?s.drop[0]:s.ball.x))});
       if(!sw&&s.bounce===1&&s.p[0].due&&s.time>=s.p[0].due-.1){m.input(0,{swing:true,tech:g%2?'lob':'drop',power:.7});sw=true}
     }else sw=false;
     m.step(DT);
     if(m.s.kind!==kind){kind=m.s.kind;if(kind==='flick'&&m.s.hitter===1)flicked++}
   }
   assert.equal(m.s.phase,'over');smashed+=m.s.smash[1]
 }
 assert.ok(smashed>0,'bot never smashed');assert.ok(flicked>0,'bot never flicked');
 console.log('PASS physics, spin, service, net, let, out, deuce, 3 AI games, techniques, bot judgement, casual block, catch width')
}
async function test(){
 unit();
 if(typeof WebSocket==='undefined')throw Error('Please run this test using Node.js 22+');
 srv.listen(0,'127.0.0.1');await once(srv,'listening');
 const url='ws://127.0.0.1:'+srv.address().port+'/play';
 async function open(msg){
   const p={ws:new WebSocket(url)};
   p.send=d=>p.ws.send(JSON.stringify(d));
   p.ws.onmessage=e=>{const d=JSON.parse(e.data);p[d.type]=d;if(d.type==='state')p.s=d.s};
   await once(p.ws,'open');p.send(msg);return p
 }
 async function until(check,max=3600){
  const start=Date.now();
  while(!check()){if(Date.now()-start>max)throw Error('Timed out: '+check);await sleep(22)}
 }
 const a=await open({type:'create'});await until(()=>a.welcome);
 const code=a.welcome.code;assert.match(code,/^\d{6}$/);
 let b=await open({type:'join',code});await until(()=>a.s&&b.s);
 const c=await open({type:'join',code});await until(()=>c.error);c.ws.close();
 a.send({type:'input',x:0,swing:true,tech:'lob'});await until(()=>b.s.contacts?.[1.235]&&b.s.contacts[1.235].at-b.s.time<=.13);
 b.send({type:'input',x:0,swing:true,tech:'drive'});await until(()=>a.s.rally>=2&&b.s.rally>=2);
 // Technique fields travel with the state to both sides.
 for(const p of [a,b]){assert.equal(p.s.p[0].tech,'lob');assert.deepEqual(p.s.smash,[0,0]);assert.ok(p.s.events.every(e=>typeof e.y==='number'))}
 await until(()=>a.s.contacts?.[1.235]&&a.s.contacts[1.235].at-a.s.time<=.13);
 a.send({type:'input',x:0,swing:true,tech:'drive'});
 b.send({type:'input',x:1});await until(()=>a.s.score[0]===1&&b.s.score[0]===1);
 const token=b.welcome.token;b.ws.close();await until(()=>a.wait);
 b=await open({type:'resume',code,token});await until(()=>b.s);
 assert.deepEqual(b.s.score,[1,0]);console.log('PASS websocket, two players, room capacity, rally, scoring, reconnect');
 if(process.argv.includes('--full')){
   // Player 0 always returns down the line. Player 1 moves clear after serving.
   while(a.s.phase!=='over'){
     await until(()=>a.s.phase==='ready'||a.s.phase==='over');
     if(a.s.phase==='over')break;
     const i=a.s.server,who=i?b:a;
     for(const p of [a,b])p.send({type:'input',x:0});
     await sleep(250);who.send({type:'input',x:0,swing:true});
     await until(()=>a.s.phase==='live');b.send({type:'input',x:1});
     if(i){
       await until(()=>a.s.contacts?.[1.235]&&a.s.contacts[1.235].at-a.s.time<=.13);
       a.send({type:'input',x:0,swing:true,tech:'drive'});
     }
     await until(()=>a.s.phase==='point'||a.s.phase==='over')
   }
   await until(()=>b.s.phase==='over');assert.deepEqual(a.s.score,[11,0]);assert.deepEqual(b.s.score,a.s.score);
   a.send({type:'again'});await until(()=>b.again);b.send({type:'again'});
   await until(()=>a.s.phase==='ready'&&b.s.phase==='ready');assert.deepEqual(a.s.score,[0,0]);assert.equal(a.s.server,1);
   console.log('PASS 11:0 and both clients agreeing to rematch')
 }
 a.send({type:'leave'});await until(()=>b.left);console.log('PASS leave')
}
test().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});

