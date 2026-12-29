// Three coastal venues. The horizon is cached, only the boat, reflections and birds move.
(function(){
'use strict';
const T=THREE, $=s=>document.getElementById(s),TAU=Math.PI*2;
const venues=[
 {name:'落日海湾',sky:['#494785','#bd6683','#ff9b73','#ffdc94'],water:['#f9a080','#a35982','#464072'],floor:'#9a5860',rail:'#41314c',cloth:'#2252ad',stripe:'#ffb55d',light:0xffdbc0},
 {name:'晴岚灯塔',sky:['#1985b7','#4cbde1','#9cdef1','#fff6d7'],water:['#73d6d8','#37aaba','#206ca1'],floor:'#478a8e',rail:'#165469',cloth:'#195599',stripe:'#ffe174',light:0xfff3dd},
 {name:'霓虹天际',sky:['#10132e','#212562','#613f95','#fa82ad'],water:['#724081','#352e7e','#102352'],floor:'#333063',rail:'#221e40',cloth:'#284898',stripe:'#42e5fa',light:0xe0ddff}
];
let slot=0;try{slot=Number(localStorage.getItem('spin.venue'))||0}catch{}if(!venues[slot])slot=0;
let env,back,prev=-1,ratio=0,isHome=false;
const canvas=$('vista'),g=canvas.getContext('2d'),W=2048,H=1080;
function horizonY(home){return home?(ratio<=1?258:511):(ratio<.88?328:310)}
function paintHome(home){
 let seed=21349;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 const c=back=document.createElement('canvas');c.width=W;c.height=H;
 const p=c.getContext('2d'),day=slot===1,night=slot===2,v=venues[slot];
 const line=(x,y,a,b,col,w)=>{p.strokeStyle=col;p.lineWidth=w;p.beginPath();p.moveTo(x,y);p.lineTo(a,b);p.stroke()};
 const dot=(x,y,r,col)=>{p.fillStyle=col;p.beginPath();p.arc(x,y,r,0,TAU);p.fill()};
 const rect=(x,y,w,h,col)=>{p.fillStyle=col;p.fillRect(x,y,w,h)};
 const poly=(pts,col)=>{p.beginPath();for(let i=0;i<pts.length;i+=2)p.lineTo(pts[i],pts[i+1]);p.closePath();p.fillStyle=col;p.fill()};
 const gradient=(y,h,colors)=>{const a=p.createLinearGradient(0,y,0,y+h);colors.forEach((k,i)=>a.addColorStop(i/(colors.length-1),k));rect(0,y,W,h,a)};
 const horizon=horizonY(home), sunX=ratio<=1?1275:home?1370:1430,sunY=horizon-(night?156:home?114:98);
 gradient(0,horizon,v.sky);gradient(horizon,H-horizon,v.water);
 const glow=p.createRadialGradient(sunX,sunY,4,sunX,sunY,night?190:460);
 glow.addColorStop(0,night?'#d9e9ffad':'#ffedaaed');glow.addColorStop(1,'#ffedd000');rect(0,0,W,horizon,glow);
 if(night)for(let i=0;i<244;i++)dot(rnd()*W,rnd()*horizon,rnd()*1.54,'#fffbdcbd');
 dot(sunX,sunY,night?45:day?55:84,night?'#cbefff':'#fff3be');
 for(let j=0;j<19;j++){
  const x=rnd()*W,y=10+rnd()*(horizon-55),a=60+220*rnd(),b=4+16*rnd();
  p.globalAlpha=night?.12:.25;
  poly([x-a,y,x-.38*a,y-b*.55,x-.2*a,y-b*1.2,x+a*.08,y-b,x+.52*a,y-b*.4,x+a,y-3,x+.26*a,y+2],night?'#efaded':'#fffbe8');p.globalAlpha=1
 }
 for(let k=0;k<3;k++){
  const dots=[0,horizon];
  for(let x=0;x<=W+20;x+=20){
   const y=horizon-12-(day?123:57)*(1.3-k*.31)*(.62+Math.sin(x/153+k)*.38+.26*Math.sin(x/66+5*k)+rnd()*.11);
   dots.push(x,y)
  }
  dots.push(W,horizon);poly(dots,(day?['#93c9c5','#67a6ac','#418c9d']:night?['#73549c','#343076','#22255a']:['#e08986','#ba7485','#8f6381'])[k])
 }
 if(!day){
  for(let depth=0;depth<2;depth++)for(let x=-15;x<W;){
   const w=14+rnd()*43,ht=(12+rnd()**2*173)*(1-.7*Math.exp(-((x-1350)**2)/68000))*(depth?.71:1),y=horizon-ht;
   const wall=night?(depth?'#171940':'#383171'):(depth?'#5b496c':'#986381');
   rect(x,y,w,ht,wall);rect(x,y,w*.24,ht,night?'#7164d644':'#ffbe9e33');
   if(rnd()>.59){rect(x+w*.29,y-7,w*.55,7,wall);line(x+w*.4,y-28,x+w*.4,y,wall,2);dot(x+w*.4,y-28,2,'#ff8055')}
   if(night&&rnd()>.68)rect(x,y,3,ht,rnd()<.5?'#f180db':'#56cddd');
   for(let yy=y+6;yy<horizon-4;yy+=8)for(let xx=x+4;xx<x+w-3;xx+=7)if(rnd()>.65)rect(xx,yy,3.8,3,night?(rnd()>.44?'#ffcb81':'#80cdff'):'#ffe1ae95');
   x+=w+3;
  }
  const ink=night?'#16173c':'#654663';
  for(let base of [124,1055]){
   const n=base+590,deck=horizon-37;
   for(let x=base-140;x<n+140;x+=131)rect(x,deck,7,37,ink);
   for(const x of [base,n]){
    rect(x-10,deck-115,8,153,ink);rect(x+6,deck-115,8,153,ink);
    for(let j=0;j<3;j++)rect(x-10,deck-110+j*38,22,5,ink);
    dot(x-6,deck-118,2.5,'#ff836a')
   }
   let lastY;
   for(let x=base-140;x<n+140;x+=5){
    const y=deck-15-92*(Math.abs(x-base-295)<295?((x-base-295)/295)**2:Math.max(0,1-Math.min(Math.abs(x-base),Math.abs(x-n))/147));
    if(lastY)line(x-5,lastY,x,y,ink,3);
    if((x-base)%20===0)line(x,deck,x,y,ink,1.55);lastY=y;
   }
   rect(base-141,deck,872,8,ink);
   for(let j=base-140;j<n+140;j+=19)dot(j,deck,1.7,'#ffda83')
  }
 }else{
  for(const [x,scale] of [[ratio<=1?1430:1620,ratio<=1?.63:1],[455,.61]]){
   p.save();p.translate(x,horizon);p.scale(scale,scale);
   poly([-240,0,-120,-46,-46,-49,90,-28,175,0],'#236466');
   for(let j=0;j<15;j++){let cx=rnd()*240-140;poly([cx-22,-25,cx,-64-rnd()*67,cx+25,-22],'#22615a')}
   poly([-30,-28,-19,-185,19,-185,30,-28],'#fff0d2');
   for(let j=0;j<2;j++)rect(-23-j*3,-162+j*69,46+6*j,23,'#de5542');
   rect(-26,-194,52,12,'#25405b');rect(-17,-223,34,29,'#ffe19a');poly([-30,-220,0,-244,30,-220],'#dd5145');p.restore()
  }
 }
 for(let j=0;j<2400;j++){
  let x=rnd()*W,y=rnd()*435+horizon;
  rect(x,y,rnd()*46+2,.7+1.8*rnd(),Math.abs(x-sunX)<rnd()*(82+.4*(y-horizon))?'#fff4b999':rnd()>.55?'#fff8e52e':'#181a6024')
 }
}
function resize(home){
 const d=Math.min(1.25,2200/innerWidth,1600/innerHeight),w=innerWidth*d,h=innerHeight*d;
 canvas.width=w;canvas.height=h;ratio=w/h;isHome=home;paintHome(home);prev=-1;
}
function draw(t,home){
 if(!back||isHome!==home)resize(home);if(t-prev<.049&&t>=prev)return;prev=t;
 const w=canvas.width,h=canvas.height,scale=Math.min(1.15,ratio/1.73),span=Math.min(W,ratio*H),center=ratio<=1?1275:1024;
 const x=Math.max(0,Math.min(W-span,center-span/2)),y=horizonY(home);
 g.setTransform(w/span,0,0,h/H,-x*w/span,0);
 g.drawImage(back,0,0);g.fillStyle='#fff5bc9c';
 for(let i=0;i<92;i++){let dx=53*Math.sin(i*7.2);g.fillRect((ratio<=1?1275:home?1370:1430)+dx+Math.sin(t+i)*13,y+6+i*2.08,10+9*Math.sin(t*2+i),1.5)}
 const bx=2070-((t*11+250)%2110),by=y+34+2*Math.sin(t*2);
 g.fillStyle='#29334c';g.beginPath();g.moveTo(bx-47,by);g.lineTo(bx+45,by);g.lineTo(bx+30,by+11);g.lineTo(bx-34,by+11);g.fill();
 g.fillStyle='#fff2ce';g.beginPath();g.moveTo(bx,by-73);g.lineTo(bx-31,by-4);g.lineTo(bx,by-4);g.fill();g.beginPath();g.moveTo(bx+4,by-58);g.lineTo(bx+4,by-4);g.lineTo(bx+33,by-4);g.fill();
 g.strokeStyle='#352046ba';g.lineWidth=3;
 for(let i=0;i<6;i++){
   let a=(t*17+i*45+775)%2200,b=y-179+Math.sin(t*.6+i)*18-(i%3)*32,k=6*Math.cos(3*t+i);
   g.beginPath();g.moveTo(a-13,b-k);g.quadraticCurveTo(a-5,b-4,a,b+4);g.quadraticCurveTo(a+5,b-4,a+13,b-k);g.stroke()
 }
}
function build(scene,helpers){
 const {texture,lin,box,solid,halo,topSurface,key,fill:rim}=helpers,group=new T.Group();scene.add(group);
 const basic=color=>new T.MeshBasicMaterial({color:lin(color)});
 const brick=(x,y,z,w,h,d,m)=>{const o=box(w,h,d,m,x,y,z,group);o.castShadow=false;return o};
 const floor=brick(30,-.79,0,1,.04,1,basic('#ffffff'));floor.position.x=0;floor.scale.set(7.45,1,9.24);floor.receiveShadow=true;
 const floorTex=texture(1024,1024,(p,w,h)=>{
  p.fillStyle='#e6e1de';p.fillRect(0,0,w,h);let n=9;const rand=()=>((n=n*48271%2147483647)/2147483647);
  for(let y=0;y<h;y+=64){for(let x=y%128?-128:0;x<w;x+=256){
    p.fillStyle='rgba(40,23,50,'+(.025+.1*rand())+')';p.fillRect(x,y,256,64);
    p.fillStyle='#28192950';p.fillRect(x,y,256,2);p.fillRect(x,y,2,64);p.fillStyle='#ffe9cc50';p.fillRect(x,y+2,256,1);
    for(let i=0;i<75;i++){p.fillStyle=rand()>.5?'#fff2d414':'#230b3613';p.fillRect(x+rand()*220,y+4+56*rand(),4+rand()*32,1)}
  }}
 });
 floorTex.wrapS=floorTex.wrapT=T.RepeatWrapping;floorTex.repeat.set(3.5,3);
 const wood=solid('#ffffff',.78);wood.map=floorTex;floor.material=wood;
 const rail=solid('#354354'),stripe=basic('#ffae54'),light=basic('#fff2ae');
 const navy=solid('#192a49'),ivory=solid('#ffeac3');
 const garland=new T.Group();group.add(garland);
 const gleam=halo([[0,'rgba(255,255,236,1)'],[.12,'rgba(255,215,143,.95)'],[.31,'rgba(255,163,75,.38)'],[1,'rgba(255,136,70,0)']]);
 const glowMat=new T.SpriteMaterial({map:gleam,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
 const lamp=(x,y,z,d)=>{const o=new T.Sprite(glowMat);o.position.set(x,y,z);o.scale.set(d,d,1);garland.add(o)};
 // Side strings stay outside the playing lane.
 for(const d of [-1,1]){
   const pts=[];
   for(let j=0;j<=14;j++){
     let u=j/14,x=d*2.86,y=1.51-.61*Math.sin(Math.PI*u),z=-3.86+7.72*u;
     pts.push(new T.Vector3(x,y,z));
     if(j>0&&j<14){
       const o=new T.Mesh(new T.SphereGeometry(.028,8,6),light);
       o.position.set(x,y-.031,z);garland.add(o);lamp(x,y-.032,z,.26)
     }
   }
   garland.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:lin('#352639')})));
   lamp(d*2.86,1.54,-3.745,.85);
 }
 const courtMat=new T.MeshStandardMaterial({roughness:.75,map:texture(1024,1024,(c,w,h)=>{
   c.fillStyle='#a596aa';c.fillRect(0,0,w,h);
   c.fillStyle='#ffffff0d';for(let a=-h;a<w;a+=84){c.beginPath();c.moveTo(a,0);c.lineTo(a+26,0);c.lineTo(a+26+h,h);c.lineTo(a+h,h);c.fill()}
   c.lineWidth=3;c.strokeStyle='#fff5e09a';c.strokeRect(24,24,976,976);c.lineWidth=1.4;c.strokeRect(31,31,962,962);
   c.fillStyle='#fffaf155';c.font='italic 1000 29px Arial';c.textAlign='center';
   for(const x of [68,956]){c.save();c.translate(x,512);c.rotate(x===68?-1.57:1.57);c.fillText('S P I N   /   T A B L E   T E N N I S',0,0);c.restore()}
 })});
 const pad=brick(0,-.765,0,5.02,.012,6.65,courtMat);
 for(const d of [-1,1]){
   brick(d*2.49,-.757,0,.014,.002,6.6,stripe);
   for(const end of [-1,1])for(let j=0;j<5;j++){
     const slash=brick(d*2.24,-.757,end*(2.56+j*.085),.21,.002,.034,stripe);slash.rotation.y=.41*d*end;
   }
 }
 for(const d of [-1,1]){
   brick(d*3.66,-.24,0,.064,.064,9,rail);brick(d*3.66,-.465,0,.025,.025,9,rail);
   for(let j=-4;j<=4;j++)brick(d*3.66,-.5,j,.042,.54,.042,rail);
   brick(0,-.18,d*4.53,7.4,.075,.064,rail);
   for(let j=0;j<3;j++)brick(0,-.34-j*.135,d*4.53,7.4,.019,.018,rail);
   for(let j=-4;j<=4;j++)brick(j*.903,-.46,d*4.53,.052,.63,.053,rail);
   for(let i of [-1,1]){
    const x=2.86*i,z=d*3.86;
    brick(x,.42,z,.054,2.36,.054,rail);
    brick(x,1.55,z,.36,.12,.17,rail);brick(x,1.54,z,.325,.069,.188,light);
    brick(x,-.46,z,.12,.62,.13,navy);brick(x,-.2,z,.13,.036,.14,stripe)
   }
   const sign=texture(768,110,(p,w,h)=>{
    p.fillStyle='#1c2843';p.fillRect(0,0,w,h);p.fillStyle='#ecff84';p.font='italic 1000 69px Arial';p.textAlign='center';p.fillText('SPIN',w/2,80);
    for(const x of [0,536])for(let j=0;j<6;j++){p.fillStyle=j%2?'#364366':'#58638c';p.beginPath();let a=x+j*40;p.moveTo(a,0);p.lineTo(a+22,0);p.lineTo(a-16,110);p.lineTo(a-38,110);p.fill()}
   });
   for(let i of [-1,1])brick(1.71*i,-.45,d*4.424,1.84,.31,.024,new T.MeshBasicMaterial({map:sign}));
   // Slatted bench and a pair of low round planters with clusters of leaves.
   for(let j=-1;j<=1;j++)brick(d*2.99+.105*j,-.45,-.53,.094,.047,1.67,ivory);
   for(let j of [-1,1])brick(d*2.99,-.605,-.53+j*.62,.27,.32,.052,navy);
   for(let z of [-2.48,1.39]){
    brick(d*3.05,-.577,z,.47,.38,.55,ivory);
    brick(d*3.05,-.42,z,.482,.065,.566,rail);
    for(let j=0;j<13;j++){
     const o=new T.Mesh(new T.SphereGeometry(1,7,5),solid(['#19705d','#78ae55','#3e995e'][j%3]));
     o.position.set(d*3.05+.148*Math.sin(j*7),-.26+.16*Math.sin(10*j),z+.21*Math.cos(7*j));o.rotation.set(.58*Math.cos(j),0,Math.sin(j*3.65)*1.12);o.scale.set(.092,.24+j%3*.055,.048);group.add(o)
    }
   }
 }
 const bs=texture(256,256,(p,w,h)=>{const r=p.createRadialGradient(128,128,0,128,128,127);r.addColorStop(0,'#240f29c4');r.addColorStop(1,'#26093400');p.fillStyle=r;p.fillRect(0,0,w,h)});
 const shades=Array.from({length:2},()=>{const obj=new T.Mesh(new T.PlaneGeometry(1.35,.85),new T.MeshBasicMaterial({transparent:true,map:bs,depthWrite:false}));obj.rotation.x=-Math.PI/2;group.add(obj);return obj});
 const fill=new T.DirectionalLight(0xffffff,.54);fill.position.set(2.5,4,-6);scene.add(fill);
 env={update(idx){
  const v=venues[idx];wood.color.copy(lin(v.floor));rail.color.copy(lin(v.rail));stripe.color.copy(lin(v.stripe));fill.color.set(v.light);fill.intensity=idx===2?.93:.5;
  courtMat.color.copy(lin(['#c185a5','#5abcc1','#6357b2'][idx]));
  garland.visible=idx!==1;
  rim.color.copy(lin(['#ffd2a8','#d6ecff','#56bcff'][idx]));
  key.color.copy(lin(['#fff0df','#fffbee','#ffe2ee'][idx]));key.intensity=[.66,.74,.49][idx];
  rim.intensity=[.48,.43,.76][idx];
  topSurface.color.copy(lin(['#f2f4ff','#d6fff2','#e5d6ff'][idx]));

 },shadows(players){players.forEach((r,i)=>{const o=shades[i];o.visible=r.root.visible;o.position.set(r.root.position.x,-.755,r.root.position.z)})}};
 env.update(slot);return env
}
function choose(i){
 slot=(i+venues.length)%venues.length;try{localStorage.setItem('spin.venue',slot)}catch{}
 $('venueName').textContent=venues[slot].name;env?.update(slot);back=null;
 for(let j=0;j<3;j++)$('dot'+j).setAttribute('aria-pressed',String(j===slot));
}
window.Coast={build,draw,resize,choose,get slot(){return slot},get theme(){return venues[slot]}};
for(let i=0;i<3;i++)$('dot'+i).onclick=()=>choose(i);
$('prevVenue').onclick=()=>choose(slot-1);$('nextVenue').onclick=()=>choose(slot+1);choose(slot)
})();
