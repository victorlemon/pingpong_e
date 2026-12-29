/* Instancing keeps 26 independent supporters, their faces, paws, scarves and
   celebratory confetti in three draw calls. Never modify the match state. */
(function(){
'use strict';
const T=THREE,tau=Math.PI*2,clip=n=>Math.max(0,Math.min(1,n)),mix=(a,b,t)=>a+(b-a)*t;
const tan=['#ed9c59','#f1e8d7','#fcb654','#cc7948','#dbc6e6','#85bca4','#ee955f','#86c8e3'];
const teams=[['#fe6245','#9e2544','#ffdc7c'],['#08b7b6','#205082','#befff2']];
const ink='#2a2030',ivory='#fff3d7';
function create(scene){
 const dummy=new T.Object3D(),colors={};
 const color=c=>colors[c]||(colors[c]=new T.Color(c).convertSRGBToLinear());
 function batch(geo,n,flat=false){
  const mesh=new T.InstancedMesh(geo,flat?new T.MeshBasicMaterial():new T.MeshLambertMaterial(),n);
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;scene.add(mesh);
  return mesh
 }
 const balls=batch(new T.SphereGeometry(1,12,9),850),cubes=batch(new T.BoxGeometry(1,1,1),220),paper=batch(new T.BoxGeometry(1,1,1),160,true);
 const batches=[balls,cubes,paper];
 function put(obj,x,y,z,w,h,d,tint,rx=0,ry=0,rz=0){
  dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(w,h,d);dummy.updateMatrix();
  const i=obj.count++;obj.setMatrixAt(i,dummy.matrix);obj.setColorAt(i,color(tint))
 }
 let seed=1964;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
 const fans=[];
 function seat(x,y,z,yaw,team,k){
  fans.push({x,y,z,yaw,team,k,coat:tan[(k+Math.floor(rnd()*6))%tan.length],mood:rnd()*tau,size:.88+rnd()*.15,speed:4.8+rnd()*2.1,delay:.03+rnd()*.12,look:yaw})
 }
 for(const side of [-1,1]){
  const team=side<0?0:1;
  for(let row=0;row<2;row++)for(let j=0;j<5;j++)
    seat(side*(.925+.41*j+row*.12),-.436+row*.265,-3.315-row*.63,-side*.24,team,j+row*5+team);
  for(let j=0;j<3;j++)seat(side*2.99,-.43,-1.06+.52*j,-side*1.4,team,10+j+team)
 }
 const flakes=Array.from({length:148},(_,i)=>[rnd(),rnd(),rnd(),rnd(),rnd(),rnd(),i%2]);
 let last=null,t=0,overAt=-1,prevScene=false,age=10,grade=0,teamWin=0,prevPoint=-1;
 function update(now,s,me,home=false){
  const dt=last===null?.017:Math.min(.105,Math.max(0,now-last));
  if(last!==null&&now-last<.032&&prevScene===home&&s?.phase!=='point'&&s?.phase!=='over')return;
  last=now;
  t+=dt;
  const over=s?.phase==='over',point=over||s?.phase==='point',live=s?.phase==='live';
  if(prevScene!==home||!point){prevPoint=-1;overAt=-1}
  prevScene=home;
  if(point&&s.winner>=0&&prevPoint===-1){
   prevPoint=s.time-s.age;teamWin=s.winner;age=0;
   grade=over?1:s.drill?(s.winner===0?.32:0):s.rally>=8||s.kind==='smash'&&s.winner===s.hitter?.89:s.rally>=4?.71:.53;
   if(over)overAt=t
  }
  if(!point&&!home)age=Math.max(age,1.05);
  if(home||s?.phase==='ready')age=10;
  age+=dt;
  const heat=live?clip((s.rally-2)/9):0,burst=over?3.75:1.17;
  const fx=home?.63*Math.sin(3.64*now):live?s.ball.x*(me?-1:1):0;
  const fz=live?s.ball.z*(me?-1:1):0;
  for(const m of batches)m.count=0;
  for(const d of [-1,1]){
   for(let j=0;j<2;j++){
    const y=-.436+j*.265,z=-3.315-j*.63;
    put(cubes,d*(1.75+j*.12),y-.075,z,2.11,.15,.55,'#31334f');
    put(cubes,d*(1.75+j*.12),y-.048,z+.28,2.11,.023,.015,teams[d<0?0:1][0]);
    put(cubes,d*(1.75+j*.12),y-.225,z,2.05,.24+j*.26,.46,'#212641');
   }
  }
  for(const fan of fans){
   const {x,z,mood,k,size,coat,speed,team}=fan;
   const c=teams[team],own=teamWin===team;
   const u=Math.max(0,age-fan.delay-(over?.13*Math.abs(x):0));
   const cheer=clip(u*7)*clip((burst-u)*3.7)*grade*(own||over?1:.61);
   const lift=cheer*(.096+.127*Math.max(0,Math.sin(u*11+mood)))+.042*heat+.006*Math.sin(3*t+mood);
   const y=fan.y+lift;
   const dir=fan.yaw;
   let look=Math.atan2(fx-x,fz-z);
   if(z>-.4&&x>0&&look>0)look-=tau;
   fan.look+=Math.max(-.68,Math.min(.68,look-fan.look))*Math.min(1,dt*9);
   const angle=dir+Math.max(-.74,Math.min(.74,fan.look-dir))*.85+.041*Math.sin(t*2+mood);
   const nod=.008*Math.sin(t*4+mood)+.017*heat;
   function part(a,b,h,r,v,w,col,theta=dir,rz=0,mesh=balls){
    const sn=Math.sin(theta),cs=Math.cos(theta);
    put(mesh,x+(a*cs+h*sn)*size,y+b*size,z+(h*cs-a*sn)*size,r*size,v*size,w*size,col,0,theta,rz)
   }
   part(0,.133,0,.157,.166,.134,c[(k%3===1)?1:0]);
   part(0,.217,0,.158,.058,.141,c[1]);part(0,.235,0,.16,.024,.14,c[2]);
   const head=.37+nod,style=k%4;
   part(0,head,.022,.192,.17,.165,coat,angle,.05*Math.sin(t*2.8+mood));
   const shut=(t+mood)%4<.112;
   const up=cheer>.17&&k%3===1;
   const clap=.5+.5*Math.cos(u*speed*tau);
   for(const d of [-1,1]){
    const leg=lift*.45;
    part(d*.071,.041-leg*.49,.058,.052,.056+leg*.48,.052,c[1]);
    part(d*.086,.012-leg,.093,.070,.052,.095,c[1]);
    if(style!==2){
     const bunny=style===1;
     part(d*(bunny?.085:.133),head+(bunny?.171:.117),.02,bunny?.046:.067,bunny?.131:.071,.047,coat,angle,-d*(bunny?.18:.42));
     part(d*(bunny?.088:.134),head+(bunny?.19:.125),.051,.032,bunny?.082:.039,.021,style===3?ink:'#f39781',angle,-d*.21)
    }
    part(d*.066,head+.012,.175,.017,shut?.004:.024,.012,ink,angle);
    part(d*.109,head-.025,.156,.029,.014,.012,'#ec856d',angle);
    const out=up?.194:mix(.145,.047+.089*clap,clip(cheer*3));
    const high=up?.345+.035*Math.cos(t*16+mood):.145+.115*cheer+.047*heat;
    part(d*.143,(.145+high)/2,.115,.052,.083,.077,c[0],dir,-d*.35);
    part(d*out,high,up?.12:.188,.055,.057,.054,coat);
    if(up&&d===1)part(d*out,high+.127,.112,.047,.233,.045,c[2],dir,-d*.23,cubes)
   }
   if(style===2){
    part(0,head+.125,.021,.198,.074,.162,c[0],angle);
    part(0,head+.104,.165,.139,.017,.087,c[1],angle)
   }
   if(style===0||style===3)part(0,head-.043,.176,.071,.049,.031,ivory,angle);
   part(0,head-.034,.206,.026,.014+cheer*.024,.013,ink,angle)
  }
  if(over&&overAt>=0&&t-overAt<4.5){
   for(const [a,b,c,d,e,f,side] of flakes){
    const v=t-overAt-a*.85;
    if(v<0)continue;
    const x=(side?1:-1)*(2.36-v*(.8+1.27*b))+.12*Math.sin(v*8+d*7);
    const y=-.31+(3.18+3*c)*v-1.94*v*v;
    if(y<-.7)continue;
    put(paper,x,y,2.42-2.8*d,.032,.072,.006,[...teams[teamWin],ivory,'#ffe471'][Math.floor(e*5)],v*11+f*3,v*13,c+v*6)
   }
  }
  for(const m of batches){
   m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;m.visible=m.count>0
  }
 }
 return {update,reset(){age=10;last=null;prevPoint=overAt=-1}}
}
window.SpinStands={create};
})();
