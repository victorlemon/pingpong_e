/* SPIN — shared, metre-based fixed-step simulation. Near end = +z, up = +y. */
(function(root){
'use strict';
const W=.7625,L=1.37,NET=.1525,R=.02,DT=1/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const side=i=>i===0?1:-1;
const v=(x,y,z)=>({x,y,z,vx:0,vy:0,vz:0,spin:0,curve:0});
const bat=()=>({x:0,aim:0,y:.17,dx:0,power:0,spin:0,slice:0,swing:-10,hit:-10,reach:1.51,tech:'',due:0,feel:null,face:0});
const server=(total,first)=>first^((total<20?Math.floor(total/2):total-20)%2);
const win=(a,b)=>a>=11&&a>=b+2;
const drag=.42;
// Techniques. speed sets how flat the solved arc flies, arc stretches the flight time,
// depth is the landing distance past the net, reach is where the ball is met, from the net.
const SMASH=.28;
const TECH={
 drive:{name:'快攻',speed:[5.2,7.6],depth:[.74,1.02],spin:.1,arc:0,reach:1.235},
 loop:{name:'弧圈',speed:[6,8],depth:[.88,1.2],spin:.95,arc:.25,reach:1.235},
 chop:{name:'削球',speed:[4.6,5.6],depth:[.7,1],spin:-.92,arc:.2,reach:1.235},
 smash:{name:'扣杀',speed:[9.6,13.4],depth:[.85,1.12],spin:.28,arc:0,reach:1.5},
 drop:{name:'放短',speed:[3,3.6],depth:[.26,.42],spin:-.6,arc:.15,reach:1},
 flick:{name:'挑打',speed:[4.8,6.2],depth:[.75,1.05],spin:.55,arc:.15,reach:1.1},
 lob:{name:'挑高',speed:[5.2,6.2],depth:[.95,1.15],spin:.62,arc:.7,reach:1.235},
 push:{name:'挡球',speed:[4.81,4.81],depth:[.8,.8],spin:0,arc:0,reach:1.445}
};
// A press starts a stroke now, even if the incoming ball hasn't bounced yet.
// Each stroke has its own peak, in seconds before contact. The tracker and
// collision code share these times and the same fixed-step flight prediction.
const LEAD={drive:.105,loop:.13,chop:.118,smash:.165,drop:.085,flick:.083,lob:.126,push:.078};
// FACE is how far the ball may miss the middle of the bat and still be played, as a
// fraction of the table it is tiny: .139 m either side. Training keeps that width.
// Casual play starts wider (CATCH) and lets a player ask for up to CATCH_MAX.
const SWEET=.046, FACE=.139, CATCH=.20, CATCH_MAX=.26;
const reaches=[...new Set(Object.values(TECH).map(t=>t.reach))];
function plane(b,dir,reach){
 const z=b.z*dir;
 return z<=1.79&&b.y<=(reach===TECH.smash.reach?.8:.49)&&
   ((z>=reach&&(b.y>=.096||b.vy<=0))||(z>.76&&b.vy<0&&b.y<.11));
}
function preview(s){
 const b={...s.ball},dir=-side(s.hitter),out={};
 let count=s.bounce,n=0;
 for(let j=1;j<=360&&n<reaches.length;j++){
   const last=b.z;advance(b,DT);
   if(last*b.z<=0&&last!==0&&Math.abs(b.x)<W+.1525&&b.y<=NET+R)break;
   if(b.y<=R&&b.vy<0){
     if(count>=1||Math.abs(b.x)>W||Math.abs(b.z)>L||(count<0?b.z*dir>=0:b.z*dir<=0))break;
     bounce(b);count++;
     if(count===1&&s.net&&s.rally===1)break;
   }
   if(count===1){
     if(b.z*dir>1.79||Math.abs(b.x)>1.36)break;
     for(const reach of reaches)if(!out[reach]&&plane(b,dir,reach)){
       out[reach]={at:s.time+j*DT,x:b.x,y:b.y,z:b.z};n++;
     }
   }
 }
 return out;
}
function intercept(s,tech){
 return s.contacts?.[TECH[tech]?.reach]||null;
}
// Analytic exponential ease with a speed limit. Movement is integrated at 180 Hz
// on the authority. The same response is used for the owner's visual prediction.
function moveX(x,aim,dt,cap=5.6){
 const d=aim-x,sign=Math.sign(d),a=Math.abs(d),k=46;
 const run=Math.min(dt,Math.max(0,(a-cap/k)/cap));
 return aim-sign*(a-cap*run)*Math.exp(-k*(dt-run));
}
// The practice bot, one row per level (入门 / 进阶 / 挑战): whiffs, aim noise, reaction and
// footwork, then how readily it attacks. rush / rushNoise are added when a smash is coming in.
const BOT=[
 {miss:.12,rush:.14,noise:.1,rushNoise:.16,react:.22,foot:2.3,attack:.25,block:.2,smash:.55,smashErr:.9,lob:.3,drop:.06,chop:.18,loop:.4,spin:.6,slice:.54,power:.36},
 {miss:.05,rush:.08,noise:.1,rushNoise:.1,react:.14,foot:3.6,attack:.6,block:.35,smash:.7,smashErr:.55,lob:.35,drop:.1,chop:.22,loop:.55,spin:1.15,slice:1.1,power:.58},
 {miss:.025,rush:.04,noise:.085,rushNoise:.05,react:.105,foot:4.4,attack:.85,block:.5,smash:.85,smashErr:.3,lob:.4,drop:.14,chop:.26,loop:.65,spin:1.6,slice:1.46,power:.88}
];
// The technique a swing has armed; a plain swing is a drive.
const armed=p=>Object.hasOwn(TECH,p.tech)?p.tech:'drive';
function advance(b,dt) {
  const gravity=9.81+2.5*b.spin;
  const m=1-drag*dt;
  b.vx=b.vx*m+b.curve*dt; b.vy=b.vy*m-gravity*dt;b.vz*=m;
  b.x+=b.vx*dt; b.y+=b.vy*dt;b.z+=b.vz*dt;
}
function bounce(b) {
  // Topspin kicks on low and fast, backspin sits up and checks.
  b.y=R+(R-b.y)*.86; b.vy*=-(.875-.08*b.spin);
  b.vz*=.926+.14*b.spin; b.vx=b.vx*.93+b.curve*.075;
  b.spin*=.56; b.curve*=.6;
}
function target(b) {
  const t={...b};
  for(let j=0;j<180;j++) {
    advance(t,DT);
    if(t.y<=R&&t.vy<0) return [t.x,t.z];
  }
  return null;
}
// Where and how high the receiver meets the ball, or null when it will not get that far.
function rise(b,dir,count) {
  const t={...b};let last=t.z;
  for(let j=0;j<240;j++) {
    last=t.z;advance(t,DT);
    if(last*t.z<=0&&last!==0&&Math.abs(t.x)<W+.1525&&t.y<=NET+R)return null;
    if(t.y<=R&&t.vy<0) {
      // A second bounce on the receiver's side: the ball dies before anyone can smash it.
      if(count>=1)return [t.x,0];
      if(Math.abs(t.x)>W||Math.abs(t.z)>L||count>=0&&t.z*dir<0)return null;
      bounce(t);count++;
    }
    if(count>=1&&t.z*dir>=1.5)return [t.x,t.y];
  }
  return null;
}
// A smash is thrown down from height: the pace follows how high the ball is met, the arc keeps
// a margin over the net, and the landing follows. Low balls can only be punched through.
// Returns the upward speed and the horizontal flight integral, and sets the forward speed.
function smashArc(b,dir,power) {
  const dist=Math.abs(b.z),fall=9.81+2.5*TECH.smash.spin,A=t=>(1-Math.exp(-drag*t))/drag;
  let v=(9.8+clamp((b.y-.22)/.2,0,1)*3.6)*(.9+power*.1),vy=0,a=A(.5);
  for(let k=0;k<16;k++) {
    const t1=-Math.log(1-drag*dist/v)/drag;
    vy=(NET+R+.035-b.y+fall*(t1-A(t1))/drag)/A(t1);
    let t=0,land=9;
    for(let j=0;j<240;j++) {
      t+=DT;
      if(b.y+vy*A(t)-fall*(t-A(t))/drag<=R){land=v*A(t)-dist;a=A(t);break}
    }
    if(land<=1.25)break;
    v*=.95;
  }
  b.vz=-dir*v;
  return [vy,a];
}
// A drop shot is aimed by where it dies: it lands short and its second bounce comes just before
// a waiting blocker, so only a swing that steps in can pick it up.
function dropArc(b,dir,power) {
  const t=TECH.drop,fall=9.81+2.5*t.spin,speed=t.speed[0]+power*(t.speed[1]-t.speed[0]),die=1.28+power*.08;
  let lo=.15,hi=1.1,vy=0,a=(1-Math.exp(-drag))/drag;
  for(let k=0;k<9;k++) {
    const d=(lo+hi)/2,c={...b,spin:t.spin,curve:0},length=Math.abs(b.z)+d;
    const travel=-Math.log(1-drag*length/speed)/drag*(1+t.arc),A=(1-Math.exp(-drag*travel))/drag;
    const v0=[(R-c.y+fall*(travel-A)/drag)/A,-dir*length/A];
    c.vy=v0[0];c.vz=v0[1];
    let last=c.z,n=0;
    for(let j=0;j<300;j++) {
      last=c.z;advance(c,DT);
      if(last*c.z<=0&&last!==0&&c.y<=NET+R)break;
      if(c.y<=R&&c.vy<0){if(++n===2)break;bounce(c)}
    }
    // Clipped the net or died in time: it may land shorter still.
    if(n<2||-c.z*dir<die){lo=d;vy=v0[0];a=A;b.vz=v0[1]}else hi=d;
  }
  return [vy,a];
}
class Match {
 constructor(ai=-1,first=0,random=Math.random,drill=false){
   this.ai=ai;this.random=random;this.first=first;this.seq=0;this.acc=0;
   // assist: casual play (practice and online) blocks a ball that reaches a waiting bat.
   // Training switches it off, so every ball there has to be struck deliberately.
   this.s={phase:'ready',time:0,age:0,score:[0,0],server:first,hitter:first,ball:v(0,.25,1.5),p:[bat(),bat()],rally:0,best:0,speed:0,shot:'',kind:'',weak:false,note:'',rise:null,smash:[0,0],ace:[0,0],bounce:0,winner:-1,reason:'',events:[],drop:null,net:false,contacts:null,drill,assist:!drill};
   this.ready();
 }
 event(type,i=0,x=0,z=0,y=0) {
   let a=this.s.events;a.push({n:++this.seq,type,i,x,z,y,at:this.s.time,kind:type==='hit'?this.s.kind:undefined,feel:type==='hit'?this.s.p[i].feel?.grade:undefined}); if(a.length>8)a.shift();
 }
 phase(p){this.s.phase=p;this.s.age=0}
 ready(){
   let s=this.s;this.phase('ready');s.server=server(s.score[0]+s.score[1],this.first);
   this.passing=null;s.contacts=null;s.rally=0;s.bounce=0;s.net=false;s.hitter=s.server;s.drop=null;s.rise=null;s.speed=0;s.shot='';s.kind='';s.weak=false;s.note='';
   for(const p of s.p){p.reach=1.51;p.y=.17;p.power=0;p.swing=-10;p.tech='';p.due=0;p.feel=null}
   s.ball=v(clamp(s.p[s.server].x,-.6,.6),.225,side(s.server)*1.49);
   this.botServe=this.ai>=0?.9+this.random()*.38:0;
   if(s.drill){s.server=s.hitter=1;s.ball=v(-.15,.29,-1.36)}
 }
 feed(){
   const s=this.s,b=s.ball;
   Object.assign(b,{vx:.62,vy:1.98,vz:4.62,spin:.16,curve:0});
   s.kind='drive';s.shot='定点来球';s.rally=1;s.speed=18;
   s.p[1].hit=s.time;s.drop=target(b);s.rise=rise(b,1,0);
   this.phase('live');s.contacts=preview(s);this.event('hit',1,b.x,b.z,b.y);
 }
 input(i,d) {
   if(i!==0&&i!==1)return;
   const s=this.s,p=s.p[i],dir=side(i);
   if(Number.isFinite(d.x))p.aim=dir*clamp(d.x,-1.1,1.1);
   // How wide this player's bat catches, asked for in the input and capped here.
   if(Number.isFinite(d.face))p.face=clamp(d.face,FACE,CATCH_MAX);
   if(!d.swing||s.time-p.swing<.21)return;
   if(s.phase==='ready'?(s.server!==i||s.drill):(s.phase!=='live'||s.hitter===i))return;
   if(d.rally!=null&&d.rally!==s.rally)return;
   p.spin=Number.isFinite(d.spin)?clamp(d.spin,-1,1):0;
   p.slice=Number.isFinite(d.slice)?dir*clamp(d.slice,-1,1):0;
   p.power=Number.isFinite(d.power)?clamp(d.power,.25,1):.62;
   p.tech=typeof d.tech==='string'&&Object.hasOwn(TECH,d.tech)?d.tech:'';
   if(s.phase==='ready'&&s.server===i){
     this.phase('toss');s.ball.x=clamp(p.x,-.59,.59);s.ball.vy=2.14;
     this.event('toss',i);return;
   }
   if(s.phase==='live'){
     if(armed(p)==='drive')p.tech=p.spin>.36?'loop':p.spin<-.36?'chop':'drive';
     p.swing=s.time;this.event('swing',i)
   }
 }
 // Where this player's next contact happens: an armed attack meets the ball earlier or later.
 reachOf(i){const p=this.s.p[i];return this.s.time-p.swing<=LEAD[armed(p)]+.14?TECH[armed(p)].reach:1.445}
 // How far either side of the bat a ball is still played. Casual play follows the player's
 // choice; training is always the narrow reference width.
 faceOf(i){return this.s.assist?clamp(this.s.p[i].face||CATCH,FACE,CATCH_MAX):FACE}
 // Seconds until player i can next meet the ball: when it reaches that reach, or when a
 // descending ball drops low enough to be taken early, whichever comes first.
 eta(i,reach=this.reachOf(i)) {
   const next=this.s.contacts?.[reach];
   if(next)return Math.max(0,next.at-this.s.time);
   const b=this.s.ball,d=Math.max(0,reach-b.z*side(i)),v=Math.max(.3,Math.abs(b.vz));
   const low=b.y>.11?(b.vy+Math.sqrt(b.vy*b.vy+19.62*(b.y-.11)))/9.81:b.vy<0?0:9;
   return Math.min(drag*d<v?-Math.log(1-drag*d/v)/drag:9,low);
 }
 // passive: the ball ran into a waiting bat. It goes back as a plain block, carrying no
 // spin or power from the player's last stroke.
 fire(i,isServe=false,passive=false) {
   const s=this.s,b=s.ball,p=s.p[i],dir=side(i);
   const bot=this.ai>=0&&i===1;
   let tech=isServe?'serve':passive?'push':armed(p);
   const error=isServe||passive?0:s.time-p.swing-LEAD[tech]; // positive = started early
   // Off-centre is measured as a share of this player's catch width, so the edge of a
   // wide bat sprays no further than the edge of a narrow one.
   const face=this.faceOf(i),edge=isServe?0:(b.x-p.x)/face;
   const leadError=clamp(error/.123,-1,1);
   // Outside training a mistimed stroke gives up placement, not the point.
   const give=s.assist?.5:1,timing=clamp((Math.abs(error)-.018)/.112,0,1)*give;
   const rim=clamp((Math.abs(edge)-.25)/.75,0,1);
   const clean=Math.abs(error)<=SWEET&&Math.abs(edge)<=.42;
   const loss=clamp(.58*timing*timing+.52*rim*rim,0,1);
   const slice=passive?0:p.slice;
   let power=passive?.08:p.power,note='';
   if(tech==='smash'){
     if(s.time-p.swing<.05){tech='drive';note='引拍太晚，已改为快攻'}
     else if(b.y<.22){tech='drive';note='球太低，无法扣杀'}
     else{power=Math.max(power,.9);if(b.y<SMASH){power*=.75;note='半高球扣杀'}}
   }
   const t=TECH[tech==='serve'?'push':tech];
   const baseSpin=passive?0:tech==='drive'||tech==='push'||isServe?p.spin:t.spin;
   const spin=baseSpin*(1-.14*loss);
   const weak=!isServe&&b.y<.12&&(tech==='drive'||tech==='loop'||tech==='flick');
   // Carry a fraction of the incoming horizontal speed. An off-centre
   // impact, a brush across the ball and a moving bat change the exit angle.
   // The only opponent variation comes from the bot's chosen input.
   const running=clamp(p.dx*.049,-.17,.17);
   const aim=clamp((isServe?-.24:.26)*b.x+edge*.53+slice*.52+running+
       (isServe?0:clamp(b.vx*.064+b.curve*.034,-.19,.19)+edge*leadError*.14)+
       (bot&&this.bot&&!isServe?this.bot.err:0),-1.18,1.18);
   if(!isServe){
     p.feel={at:s.time,ms:Math.round(error*1000),mm:Math.round(edge*face*1000*dir),
       grade:passive?'block':clean?'clean':Math.abs(error)>SWEET?(error>0?'early':'late'):'edge'};
   }
   if(isServe) {
      // An armed smash serves long and fast.
      b.x=clamp(b.x,-.59,.59);b.y=.303;b.z=dir*1.49;
      b.vz=-dir*(4.12+power*.38+spin*.21+(p.tech==='smash'?.75:0));
      b.vy=-1.22-.22*spin; b.vx=(aim-b.x)*1.68;
      b.spin=spin*.58;b.curve=slice*1.15;
      s.bounce=-1;
   } else {
      // A closing face hits lower when early. Late contact opens the
      // face and carries long. Short strokes absorb more of the incoming pace.
      const incoming=clamp(Math.abs(b.vz)-4.6,-2,6);
      const kick=b.spin*(tech==='push'?.37:.23)+clamp(b.vy*.032,-.09,.09)
        -leadError*timing*.55+rim*rim*.39;
      const curve=slice*2.45*(1-.3*loss)+b.curve*.09;
      power=clamp(power*(1-.46*loss),.14,1);
      let a;
      if(tech==='smash') {
        const solved=smashArc(b,dir,power);
        a=solved[1];b.vy=solved[0]+kick*(note?1.35:1);
        b.vz*=1-.14*loss;
      } else if(tech==='drop') {
        const solved=dropArc(b,dir,power);
        a=solved[1];b.vy=solved[0]+kick;
      } else {
        // Solve the damped ballistic arc to an intended landing point.
        // Faster shots fly flatter, an arc floats, and extreme offsets can miss the end or net.
        const depth=t.depth[0]+power*(t.depth[1]-t.depth[0])+.08*rim+spin*.035+incoming*(tech==='push'?.046:.016);
        const length=dir*b.z+depth;
        const speed=(t.speed[0]+power*(t.speed[1]-t.speed[0])+Math.max(0,spin)*.46+incoming*(tech==='push'?.29:.115))*(weak?.85:1)*(1-.115*loss);
        const travel=-Math.log(1-drag*length/speed)/drag*(1+t.arc+(weak?.55:0));
        a=(1-Math.exp(-drag*travel))/drag;
        b.vz=-dir*length/a;
        b.vy=(R-b.y+(9.81+2.5*spin)*(travel-a)/drag)/a+kick;
      }
      b.curve=curve;
      b.vx=(aim-b.x)/a-curve*.13;
      b.spin=spin;
      s.bounce=0;
   }
   s.kind=tech;s.weak=weak;s.note=note;
   s.shot=isServe?(p.tech==='smash'?'奔球':Math.abs(slice)>=.5?'侧旋发球':spin>.36?'上旋发球':spin<-.36?'下旋发球':'发球'):(Math.abs(slice)>=.5?'侧旋':'')+(weak?'被迫起球':t.name);
   s.speed=Math.round(Math.hypot(b.vx,b.vy,b.vz)*3.6);
   s.net=false;s.hitter=i;s.rally++;s.best=Math.max(s.best,s.rally);
   this.passing=null;s.p[1-i].feel=null;p.hit=s.time;p.swing=-10;p.reach=Math.abs(b.z);p.y=b.y;
   if(tech==='smash')s.smash[i]++;
   s.drop=target(b);s.rise=rise(b,-dir,s.bounce);this.phase('live');s.contacts=preview(s);this.event('hit',i,b.x,b.z,b.y);
   if(this.ai>=0&&i===0)this.planBot();
 }
 planBot(){
   const s=this.s,b={...s.ball},r=this.random,c=BOT[this.ai];
   let count=s.bounce;
   for(let j=0;j<240;j++){
     advance(b,DT);
     if(b.y<=R&&b.vy<0){bounce(b);count++}
     if((b.z<-1.39&&count>=1)||count>1)break;
   }
   const pace=Math.abs(s.ball.vz),high=s.rise?s.rise[1]:0,short=s.rise&&!s.rise[1],rushed=pace>9;
   // Fast balls rush the bot: more whiffs and wider noise.
   const miss=r()<c.miss+(rushed?c.rush:0);
   const noise=(r()-.5)*(c.noise+(rushed?c.rushNoise:0))+(miss?(r()<.5?-.26:.26):0);
   // The plan follows the situation: a short ball must be flicked or it dies twice, a smash is
   // blocked with a short stroke, high balls are smashed, fast low balls
   // lobbed, and the occasional chop or drop shot breaks the rhythm.
   const pick=r(),secon=r(),third=r();let tech='push';
   if(short)tech='flick';
   else if(rushed)tech=secon<c.block?'drive':'push';
   else if(pick<c.attack){
     tech=high>=SMASH?(secon<c.smash?'smash':'drive')
       :high<.13&&pace>7?(secon<c.lob?'lob':'drive')
       :third<c.drop?'drop':third<c.drop+c.chop?'chop':secon<c.loop?'loop':'drive';
   }
   // Use the chosen stroke's contact plane, including spin and the second bounce.
   this.bot={x:(intercept(s,tech)?.x??b.x)+noise,when:s.time+c.react,tech,spin:(r()-.36)*c.spin,slice:(r()-.5)*c.slice,power:c.power,err:tech==='smash'?(r()-.5)*c.smashErr:0};
 }
 botStep(){
   const s=this.s,p=s.p[1];
   if(s.phase==='ready'&&s.server===1&&s.age>this.botServe){
     this.input(1,{swing:true,power:.54,spin:(this.random()-.5)*.65,slice:(this.random()-.5)*1.05});
   }
   if(s.phase==='live'&&s.hitter===0&&this.bot){
     const a=this.bot;if(s.time>=a.when)p.aim=clamp(a.x,-1.1,1.1);
     // Swing ahead of the planned contact. The lead follows the reach of the shot the bot
     // intends: a smash is waited for and needs the longest backswing, a flick reaches in early.
     const eta=this.eta(1,TECH[a.tech].reach);
     if(!a.swung&&s.time>=a.when&&eta<=LEAD[a.tech]){
       this.input(1,{...a,x:-a.x,swing:true});a.swung=true
     }
   }else p.aim=0;
 }
 point(w,reason){
   const s=this.s;s.winner=w;s.reason=reason;s.drop=null;s.rise=null;
   if(w>=0){s.score[w]++;if(s.kind==='smash'&&s.hitter===w)s.ace[w]++}
   this.phase(!s.drill&&w>=0&&win(s.score[w],s.score[1-w])?'over':'point');
   this.event(w<0?'let':'point',w);
 }
 tick(dt) {
   const s=this.s,b=s.ball;
   if(s.phase==='over')return;
   s.time+=dt;s.age+=dt;
   if(this.ai>=0)this.botStep();
   for(let i=0;i<2;i++){
     const p=s.p[i],cap=this.ai>=0&&i===1?BOT[this.ai].foot:5.6;
     const x=moveX(p.x,p.aim,dt,cap);
     p.dx+=((x-p.x)/dt-p.dx)*(1-Math.exp(-dt*52));p.x=x;
     const inbound=s.phase==='live'&&s.hitter!==i&&b.z*side(i)>.56;
     const dtHit=s.time-p.hit;
     const height=inbound?clamp(b.y,.086,.44):.164;
     p.y+=(height-p.y)*dt*23;
     if(dtHit>.14)p.reach+=(1.51-p.reach)*dt*17;
     // When this player next meets the ball, so a swing can start its backswing in time.
     p.due=0;
     if(s.phase==='toss'&&s.server===i)p.due=s.time+(b.vy+Math.sqrt(b.vy*b.vy+19.62*Math.max(0,b.y-.303)))/9.81;
     else if(s.phase==='live'&&s.hitter!==i){
       const reach=this.reachOf(i);
       if(s.contacts?.[reach])p.due=s.contacts[reach].at;
       else if(s.bounce===1)p.due=s.time+this.eta(i);
     }
   }
   if(s.phase==='point'){
     if(s.age>(s.drill?1.05:1.25))this.ready();return;
   }
   if(s.phase==='ready'&&s.drill){if(s.age>.84)this.feed();return}
   if(s.phase==='ready'){b.x=clamp(s.p[s.server].x,-.59,.59);return}
   if(s.phase==='toss'){
     b.vy-=9.81*dt;b.y+=b.vy*dt;
     if(b.vy<0&&b.y<=.303)this.fire(s.server,true);return;
   }
   const last=b.z;
   advance(b,dt);
   const defender=1-s.hitter,dir=side(defender);
   if(last*b.z<=0&&last!==0&&Math.abs(b.x)<W+.1525&&b.y<=NET+R){
     if(b.y<NET-.003){this.event('net');return this.point(defender,'下网')}
     b.vz*=.74;b.vy=Math.max(b.vy,.18);b.y=NET+R;s.net=true;this.event('net');s.drop=target(b);s.rise=rise(b,dir,s.bounce);s.contacts=preview(s);
   }
   if(b.y<=R&&b.vy<0){
     if(s.bounce>=1)return this.miss(defender);
     const correct=s.bounce===-1?b.z*dir<0:b.z*dir>0;
     if(Math.abs(b.x)>W||Math.abs(b.z)>L||!correct)return this.point(defender,s.bounce<0?'发球失误':!correct?'未过网':'出界');
     bounce(b);s.bounce++;this.event('bounce',defender,b.x,b.z);
     if(s.bounce===1&&s.net&&s.rally===1)return this.point(-1,'发球擦网，重发');
     if(s.drill&&s.hitter===0&&s.bounce===1)return this.point(0,'回球上台');
     s.drop=s.bounce===0?target(b):null;
   }
     const p=s.p[defender],depth=b.z*dir,face=this.faceOf(defender);
     if(s.bounce===1){
       const tech=armed(p),age=s.time-p.swing,reach=TECH[tech].reach;
       const goal=intercept(s,tech);
       if(goal&&Math.abs(s.time-goal.at)<DT*.5)this.passing={at:goal.at,x:p.x};
       // A stroke that peaks before the ball arrives cannot turn into an automatic block.
       // A late reach has at most 55 ms of travel beyond the normal contact plane.
       const stroke=p.swing>=0&&age<=LEAD[tech]+.14&&(!goal||s.time-goal.at<=.055);
       if(stroke&&plane(b,dir,reach)&&Math.abs(b.x-p.x)<=face)return this.fire(defender);
       // Casual play keeps the courtesy of a waiting bat: a ball that comes within the
       // bat's catch width of it is blocked back, stroke or no stroke.
       if(s.assist&&!stroke&&plane(b,dir,TECH.push.reach)&&Math.abs(b.x-p.x)<=face)return this.fire(defender,false,true);
     if(depth>1.79||Math.abs(b.x)>1.36)return this.miss(defender);
   }else if(depth>L+.03||Math.abs(b.x)>1.28||s.age>2)return this.point(defender,'出界');
 }
 miss(i){
   const s=this.s,p=s.p[i],tech=armed(p),goal=intercept(s,tech),idle=p.swing<0,face=this.faceOf(i);
   // In casual play the bat was there to block, so a miss is always about where it
   // stood, never about the swing. Training names the stroke that was missing.
   let reason='未能回球';
   if(idle&&!s.assist)reason='没有挥拍';
   else if(!goal)reason=s.rise?.[1]===0?'短球二跳，试试挑打':s.rise?.[1]>=SMASH?'高球，要挥拍扣杀':'未到击球点';
   else if(!s.assist&&goal.at-p.swing>LEAD[tech]+.14)reason='挥拍太早';
   else if(!s.assist&&p.swing>goal.at+.055)reason='挥拍太晚';
   else reason='球拍没对准';
   if(goal){
     const diff=(goal.x-(this.passing?.at===goal.at?this.passing.x:p.x))*side(i),ms=Math.round((goal.at-p.swing-LEAD[tech])*1000);
     let hint;
     if(idle&&!s.assist)hint='绿区按空格或点挥拍';
     else if(reason==='球拍没对准')hint=Math.abs(diff)<face?'提早移动，等球进拍面':'下次向'+(diff>0?'右':'左')+'移约 '+Math.round(Math.abs(diff)*100)+' cm';
     else hint='下次'+(ms>0?'晚':'早')+'约 '+Math.abs(ms)+' ms 挥拍';
     p.feel={at:s.time,grade:'miss',hint};
   }
   this.point(s.hitter,reason);
 }
 step(seconds) {
    this.acc+=Math.max(0,seconds);
    while(this.acc+1e-10>=DT){this.tick(DT);this.acc-=DT}
    return this.s;
 }
}
const api={Match,advance,bounce,server,win,W,L,NET,R,DT,clamp,TECH,SMASH,LEAD,SWEET,FACE,CATCH,CATCH_MAX,moveX,intercept};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.Spin=api;
})(globalThis);
