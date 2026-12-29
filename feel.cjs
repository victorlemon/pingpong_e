'use strict';
// Runs on Node 22+, with no browser, network or third-party packages.
const assert=require('node:assert/strict');
const {Match,DT,LEAD,TECH,intercept,moveX}=require('./dist/engine');
const forbiddenRandom=()=>{throw Error('No random calls allowed in a drill or a two-player game')};
function replay({tech='drive',offset=0,early=0,slice=0,power=.69,skip=false,rate=60}={}){
 const game=new Match(-1,1,forbiddenRandom,true),s=game.s;
 const until=t=>{while(s.time+game.acc<t-1e-8)game.step(Math.min(1/rate,t-s.time-game.acc))};
 until(.91);
 const goal=intercept(s,tech);
 assert.ok(goal);
 game.input(0,{x:goal.x+offset});
 until(goal.at-LEAD[tech]-early+DT/2);
 if(!skip)game.input(0,{tech,swing:true,slice,power});
 let path=null;
 for(let n=0;n<400&&s.phase==='live';n++){
   game.step(DT);
   if(s.hitter===0&&!path){
     path={...s.ball};
     if(early>=0&&Math.abs(offset)<.12)assert.ok(Math.abs(s.time-goal.at)<DT/2);
   }
 }
 assert.equal(s.phase,'point');
 return {path,feel:s.p[0].feel,kind:s.kind,speed:s.speed,x:s.ball.x,depth:-s.ball.z,result:s.reason,score:s.score}
}
const clean=replay(),early=replay({early:.115}),late=replay({early:-.09});
assert.equal(clean.feel.grade,'clean');
assert.equal(early.feel.grade,'early');
assert.equal(late.feel.grade,'late');
assert.ok(early.depth<clean.depth&&clean.depth<late.depth);
assert.ok(clean.speed>early.speed&&clean.speed>late.speed);
assert.equal(replay({early:.16}).result,'挥拍太早');
assert.equal(replay({early:-.176}).result,'挥拍太晚');
assert.equal(replay({offset:.25}).result,'球拍没对准');
assert.equal(replay({skip:true}).result,'没有挥拍');
assert.equal(replay({offset:.08}).feel.grade,'edge');
assert.ok(replay({offset:.08}).x<-.15&&replay({offset:-.08}).x>.30);
assert.ok(replay({slice:-.72}).x<-.25&&replay({slice:.72}).x>.35);
assert.ok(replay({power:.98}).speed>replay({power:.38}).speed);
assert.equal(replay({tech:'smash',early:.115}).result,'下网');
for(let t of Object.keys(TECH)){
 const r=replay({tech:t});assert.equal(r.result,'回球上台',t);
 assert.equal(r.kind,t);assert.deepEqual(r.score,[1,0]);assert.equal(r.feel.grade,'clean');
}
for(let i=0;i<100;i++){
 const rate=[30,60,90,120,144][i%5],trial=replay({rate});
 assert.deepEqual(trial,clean);
 let x=-.44;
 for(let j=0;j<rate;j++)x=moveX(x,j<rate/2?.74:-.22,1/rate);
 assert.ok(Math.abs(x+.22)<1e-6)
}
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-8);
for(const t of [.03,.095,.141,.198,.27,.4]){
 let x=-.45;
 for(let j=0;j<24;j++)x=moveX(x,.94,t/24);
 approx(x,moveX(-.45,.94,t));
}
// A left brush always goes to the local left, including the far player.
for(let i of [0,1]){
 const m=new Match(-1,i,forbiddenRandom);
 m.input(i,{swing:true,slice:-.6});m.step(.48);
 assert.ok(m.s.ball.x*(i?-1:1)<0);
 const j=1-i,t=intercept(m.s,'drive');
 m.input(j,{x:t.x*(j?-1:1)});m.step(t.at-m.s.time-LEAD.drive);
 m.input(j,{swing:true,tech:'drive',slice:-.9});m.step(.122);
 assert.equal(m.s.hitter,j);assert.equal(m.s.p[j].feel.grade,'clean');
 assert.ok(m.s.drop[0]*(j?-1:1)<0);
}
// The very same half-height smash must not roll a different vertical impulse.
const half=()=>{
 const m=new Match(-1,0,forbiddenRandom);
 Object.assign(m.s,{phase:'live',hitter:1,rally:2,bounce:1});
 Object.assign(m.s.ball,{z:1.03,y:.24,vz:3,vy:.85});
 m.input(0,{swing:true,tech:'smash'});m.step(.18);
 assert.equal(m.s.note,'半高球扣杀');return m.s.ball
};
assert.deepEqual(half(),half());
console.log('PASS 100 identical returns at 30/60/90/120/144 Hz, 8 strokes, active timing, missed balls, power, lateral aim and mirrored inputs');
console.table([early,clean,late].map(r=>({msEarly:r.feel.ms,depthCm:Math.round(r.depth*100),speedKmh:r.speed})));
