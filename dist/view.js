/* Perspective renderer on WebGL. The court, net, ball and both players are drawn from
   world-space coordinates over a transparent canvas; a coastal panorama is painted behind it.
   y is up from the table surface and +z runs to the near player. The camera stands behind and
   above the near player, a little to their right, so both figures are in view. */
(function(){
'use strict';
const {W,L,NET,clamp,SMASH}=Spin,T=THREE,pi=Math.PI;
const c=document.getElementById('arena');
const lin=hex=>new T.Color(hex).convertSRGBToLinear();
// Camera rig, in table space: height and distance, how far right of the near player it stands,
// how much of their side-to-side movement it follows, and the point it looks at.
const WIDE={y:2.40,z:5.12,side:.71,follow:.095,aim:-.68,ty:.177,fov:38};
const TALL={y:2.94,z:5.3,side:.31,follow:.10,aim:-.26,ty:.15,fov:41};
const CLEAR={y:1.63,z:3.45,side:0,follow:0,aim:0,ty:.247,fov:44};
let clear=false,flat=null,light=false,frameCost=0,slow=0;
const marker=document.getElementById('camera');
let renderer,scene,camera,w,h,rig=WIDE,camX=0,handY=0,last=0,when=0,shake=0,wobble=0,flashT=9,flashBig=false,turn=0;
const hand=new T.Vector3(),projection=new T.Vector3();
const players=[Rig.create({own:true,slot:0}),Rig.create({own:false,slot:1})],anim=[{},{}];
let [near,far]=players;
function perspective(me){
  if(near===players[me])return;
  [near,far]=[far,near];
  for(const player of players){
    focus(player);
    for(const obj of player.parts)obj.visible=player!==near||!clear;
    const rubber=player.bat.children[0].material;
    [rubber[1],rubber[2]]=[rubber[2],rubber[1]];
  }
  
}
// Fade only a small circle around the ball and landing target. The cue
// sits in framebuffer coordinates so it remains aligned at any pixel ratio.
for(const r of players){
  r.focus={value:new T.Vector4(-900,-900,-900,-900)};
  r.radius={value:1};
  for(const material of r.mats){
    material.onBeforeCompile=shader=>{
      shader.uniforms.spinFocus=r.focus;
      shader.uniforms.spinRadius=r.radius;
      shader.fragmentShader='uniform vec4 spinFocus; uniform float spinRadius;\n'+shader.fragmentShader.replace('#include <dithering_fragment>',`
        #include <dithering_fragment>
        float gap=min(distance(gl_FragCoord.xy,spinFocus.xy),distance(gl_FragCoord.xy,spinFocus.zw));
        gl_FragColor.a*=mix(.18,1.,smoothstep(.16,1.,gap/spinRadius));
      `);
    }
  }
}
function focus(r,bounce,position){
  const v=r.focus.value;
  v.set(-900,-900,-900,-900);
  if(!position)return;
  r.radius.value=Math.max(45,c.height*.11);
  projection.copy(position).project(camera);
  v.x=(projection.x+1)*c.width/2;v.y=(projection.y+1)*c.height/2;
  if(bounce){
    projection.copy(bounce).project(camera);
    v.z=(projection.x+1)*c.width/2;v.w=(projection.y+1)*c.height/2;
  }
}
const history=[];
const swings=new T.Object3D();
function reset(){
  if(stand)stand.reset();
  for(const r of players)r.root.visible=true;
  awardAt=null;homeReady=false; for(const part of near.parts)part.visible=!clear;anim[0]={};anim[1]={};last=when=0;history.length=0;
  shake=wobble=0;flash.visible=false;flashT=9;
  for(const obj of ripples)obj.visible=false;
  if(net)net.rotation.x=0;camX=rig.side
}
function toggle(){
 if(flat)return;
 clear=!clear;marker.setAttribute('aria-pressed',String(clear));
 for(const part of near.parts)part.visible=!clear;
 resize();camX=rig.side;return clear
}
function texture(w,h,paint){
  const cv=document.createElement('canvas');cv.width=w;cv.height=h;paint(cv.getContext('2d'),w,h);
  const t=new T.CanvasTexture(cv);t.encoding=T.sRGBEncoding;t.anisotropy=8;return t
}
const solid=(hex,rough=.8,metal=0)=>new T.MeshStandardMaterial({color:lin(hex),roughness:rough,metalness:metal});
const halo=(stops)=>texture(128,128,g=>{const t=g.createRadialGradient(64,64,2,64,64,63);stops.forEach(([at,rgba])=>t.addColorStop(at,rgba));g.fillStyle=t;g.fillRect(0,0,128,128)});
function box(w,h,d,m,x,y,z,parent){
  const o=new T.Mesh(new T.BoxGeometry(w,h,d),m);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;(parent||scene).add(o);return o
}
function plane(geo,m){
  const o=new T.Mesh(geo,m);o.rotation.x=-pi/2;return o
}
let net,env,topSurface,stand;
const tableAssembly=new T.Group();
// The court is built once: steel frame and legs under a teal top, the net on its posts, and a
// deck with a textured surface for the players’ shadows.
function court(){
  scene.add(new T.HemisphereLight(0xfffaf2,0xd2b5a0,.70));
  const key=new T.DirectionalLight(0xfff0dc,.66);key.position.set(-2.6,6.2,4.6);key.castShadow=true;
  Object.assign(key.shadow.camera,{left:-3.4,right:3.4,top:3.8,bottom:-3.8,near:1,far:18});
  key.shadow.mapSize.set(1024,1024);key.shadow.bias=-.0004;key.shadow.normalBias=.02;scene.add(key);
  const fill=new T.DirectionalLight(0xdfe6ff,.48);fill.position.set(3,2.4,-4);scene.add(fill);
  const startAt=scene.children.length;
  // Chalk lines are painted into the top so they can never z-fight with it.
  const top=new T.MeshStandardMaterial({roughness:.46,metalness:.02,map:texture(512,1024,(g,w,h)=>{
    g.fillStyle='#1b5299';g.fillRect(0,0,w,h);let seed=7;const rnd=()=>((seed=seed*16807%2147483647)/2147483647);
    for(let i=0;i<26000;i++){g.fillStyle=rnd()<.5?'rgba(233,246,249,.09)':'rgba(22,44,52,.1)';g.fillRect(rnd()*w,rnd()*h,1.6,.74)}
    g.fillStyle='#eff8f7';const e=7;g.fillRect(0,0,w,e);g.fillRect(0,h-e,w,e);g.fillRect(0,0,e,h);g.fillRect(w-e,0,e,h);
    g.fillStyle='#e4f7f3';g.fillRect(w/2-.7,0,1.4,h);
  })});
  topSurface=top;box(W*2,.022,L*2,top,0,-.011,0);
  const steel=solid('#87989c',.32,.55),leg=solid('#26343c',.4,.5);
  box(W*2+.032,.026,L*2+.032,steel,0,-.035,0);
  box(W*2-.05,.1,L*2-.05,solid('#132430',.55,.25),0,-.098,0);
  const label=new T.Mesh(new T.PlaneGeometry(.46,.065),new T.MeshBasicMaterial({transparent:true,map:texture(256,36,g=>{
    g.fillStyle='#132430';g.fillRect(0,0,256,36);g.fillStyle='#e8efeb';g.font='italic 900 30px Arial';g.textAlign='center';g.fillText('SPIN',128,29);
  })}));
  label.position.set(0,-.096,L-.0244);scene.add(label);
  for(const d of [-1,1])for(const e of [-1,1])box(.07,.62,.07,leg,.6*d,-.45,1.21*e);
  for(const e of [-1,1])box(1.2,.035,.035,leg,0,-.6,1.21*e);
  net=new T.Group();scene.add(net);
  const mesh=new T.Mesh(new T.PlaneGeometry(W*2+.305,NET),new T.MeshBasicMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,map:texture(736,62,(g,w,h)=>{
    g.fillStyle='rgba(10,28,40,.22)';g.fillRect(0,0,w,h);g.strokeStyle='rgba(8,22,31,.9)';g.lineWidth=.65;
    for(let x=.5;x<w;x+=4){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()}
    for(let y=.5;y<h;y+=4){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()}
  })}));
  mesh.position.y=NET/2;net.add(mesh);
  // Keep the silhouette legible even where a projected thread is subpixel.
  const thread=[];
  for(let j=0;j<=9;j++){let y=NET*j/9;thread.push(-.912,y,.001,.912,y,.001)}
  for(let j=0;j<=102;j++){let x=-.912+1.824*j/102;thread.push(x,0,.001,x,NET,.001)}
  const grid=new T.BufferGeometry();grid.setAttribute('position',new T.Float32BufferAttribute(thread,3));
  net.add(new T.LineSegments(grid,new T.LineBasicMaterial({color:0x102036,transparent:true,opacity:.46,depthWrite:false})));
  box(W*2+.305,.013,.006,solid('#f4f7f4',.5),0,NET-.0065,0,net);
  for(const d of [-1,1]){
    const post=new T.Mesh(new T.CylinderGeometry(.011,.011,.22,12),solid('#3c4d57',.35,.7));
    post.position.set(d*(W+.1525),.04,0);post.castShadow=true;net.add(post);
    box(.168,.028,.046,leg,d*(W+.076),-.024,0);
    box(.05,.03,.14,solid('#1c2a33',.5,.4),d*(W+.1525),-.05,0,net);
  }

  tableAssembly.add(...scene.children.slice(startAt));
  scene.add(tableAssembly);
  const sideLogo=label.clone();sideLogo.rotation.y=-pi/2;sideLogo.position.set(-W+.022,-.096,-.32);tableAssembly.add(sideLogo);
  stand=SpinStands.create(scene);
  env=Coast.build(scene,{box,solid,texture,lin,halo,topSurface,key,fill});
  scene.add(far.root,near.root);
}
// The ball and the marks drawn around it.
const ball=new T.Mesh(new T.SphereGeometry(.028,20,16),new T.MeshStandardMaterial({color:lin('#fffdf5'),roughness:.32,emissive:lin('#fff3d6'),emissiveIntensity:.12}));
ball.castShadow=true;
ball.material.depthTest=false;ball.material.transparent=true;ball.renderOrder=15;
const outline=new T.Mesh(new T.SphereGeometry(.0335,20,16),
 new T.MeshBasicMaterial({color:lin('#120f3d'),transparent:true,opacity:.82,side:T.BackSide,depthWrite:false,depthTest:false}));
outline.renderOrder=14;ball.add(outline);
const blob=plane(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:halo([[0,'rgba(0,20,28,.6)'],[1,'rgba(0,20,28,0)']])}));
blob.position.y=.003;
const ring=plane(new T.RingGeometry(.045,.06,48),new T.MeshBasicMaterial({color:lin('#ffe9a8'),transparent:true,opacity:.6,depthWrite:false,side:T.DoubleSide}));
ring.position.y=.004;
const ripples=[];
for(let i=0;i<6;i++){
  const r=plane(new T.RingGeometry(.02,.03,36),new T.MeshBasicMaterial({color:lin('#ffffff'),transparent:true,depthWrite:false,side:T.DoubleSide}));
  r.position.y=.0045;r.visible=false;ripples.push(r);
}
const streak=new T.InstancedMesh(new T.SphereGeometry(.014,6,5),new T.MeshBasicMaterial({color:lin('#fff1c2'),transparent:true,opacity:.34,depthWrite:false}),16);
streak.frustumCulled=false;
const flash=new T.Sprite(new T.SpriteMaterial({transparent:true,depthWrite:false,depthTest:false,map:halo([[0,'rgba(255,255,255,1)'],[.35,'rgba(255,236,190,.7)'],[1,'rgba(255,220,160,0)']])}));
flash.visible=false;
function start(){
  try{
    if(!c.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'high-performance'})&&!c.getContext('webgl',{alpha:true,antialias:true}))throw new Error('WebGL unavailable');
    renderer=new T.WebGLRenderer({canvas:c,alpha:true,antialias:true,powerPreference:'high-performance'})}
  catch{
    flat=makeFlatCourt();marker.hidden=true;flat.resize();return
  }
  renderer.setClearColor(0,0);renderer.outputEncoding=T.sRGBEncoding;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  scene=new T.Scene();camera=new T.PerspectiveCamera(WIDE.fov,1,.05,80);
  court();scene.add(ball,blob,ring,streak,flash,...ripples);
}
function resize(){
  w=innerWidth;h=innerHeight;Coast.resize(!document.getElementById('home').hidden);if(!w||!h)return;
  if(camera)camera.clearViewOffset();
  if(flat)return flat.resize();
  if(!renderer)start();if(!renderer)return;
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,light?1:1.7,(light?1180:2280)/w));renderer.setSize(w,h,false);
  const previous=rig;rig=clear?CLEAR:(w/h<.88?TALL:WIDE);
  if(rig!==previous)camX=rig.side;
  const ratio=w/h;
  camera.fov=clear?Math.max(rig.fov,360/pi*Math.atan(.355/ratio)):
    Math.max(rig.fov,360/pi*Math.atan(.196/ratio));camera.aspect=w/h;camera.updateProjectionMatrix();
}
function burst(e,s,m){
  if(e.type==='hit'){
    history.length=0;
    flash.position.set(m*e.x,e.y,m*e.z);flashT=0;flashBig=e.kind==='smash';flash.material.rotation=Math.random()*pi;
    streak.material.color.copy(lin(flashBig?"#ff9739":e.feel==="clean"?"#52ffd8":"#fff4cf"));streak.material.opacity=flashBig?.9:.61;
    shake=Math.max(shake,flashBig?.024:s.kind==='push'?0:.007);
  }else if(e.type==='bounce'){const r=ripples[turn++%ripples.length];r.position.set(m*e.x,.0045,m*e.z);r.visible=true;r.userData.t=0}
  else if(e.type==='net')wobble=1;
}
function actor(r,a,i,z,face,s,me,m,dt,x){
  const p=Rig.pose(a,s,i,me,s.time,dt,m);
  r.root.position.set(x,-.76,z);r.root.rotation.y=face;
  Rig.apply(r,p);SpinMascots.animate(r,s,i);
}
let awardAt=null;
function celebration(s,now,me){
 if(awardAt===null)awardAt=now;
 const u=now-awardAt,i=s.winner,champ=players[i],loser=players[1-i];
 const pitch=i?13:8,step=Math.sin(pitch*u),energy=Math.exp(-u*.76);
 const talk=u-(i?.48:.64),loud=SpinSound.envelope(i?'frog':'roo',talk);
 const jumping=(i?.087:.16)*Math.max(0,Math.sin(7*u))*(.17+energy);
 for(const part of champ.parts)part.visible=true;
 loser.root.visible=false;champ.root.visible=true;focus(champ);
 champ.root.position.set(0,-.76,1.96);champ.root.rotation.y=pi+.16*Math.sin(2.1*u);
 Rig.apply(champ,{...Rig.READY,twist:.05*step,lean:i?.075+.13*loud:-.042,crouch:.09+.016*step,hop:jumping,
  hand:[.44,1.58+.18*step,-.13],free:i?[-.23,1.1,-.31]:[-.466,1.4+.18*Math.cos(5*u),-.22],
  bat:[.22,pi+.08,-.28+.5*Math.sin(6*u)],look:new T.Vector3(.1,.35,5)});
 const snap={...s,time:s.time+u};
 SpinMascots.animate(champ,snap,i);
 champ.head.rotation.x=-.02-.1*loud;champ.head.rotation.z=.093*Math.cos(5*u)+loud*.06;
 champ.mouth.visible=loud>.07;(champ.grin||champ.smile).visible=!champ.mouth.visible;
 champ.mouth.scale.set(1+.29*loud,.32+.85*loud,1);
 if(i&&loud>.2)for(const eye of champ.eyes)eye.eye.scale.y=.18;
 camera.clearViewOffset();camera.fov=38;camera.aspect=w/h;
 const dist=Math.max(4.63,2.42*h/w);
 camera.position.set(.57*Math.cos(1.28*u),.69,1.96+dist-.32*Math.min(1,u*.65));
 camera.lookAt(0,.25,1.96);camera.updateProjectionMatrix();
 stand.update(now,s,me);
 env.shadows(players);renderer.render(scene,camera)
}
function draw(s,me,override){
  Coast.draw(performance.now()/1000,false);if(!renderer){if(!flat)resize();if(flat)return flat.draw(s,me,override);if(!renderer)return}
  if(tableAssembly.rotation.y!==0){
    tableAssembly.rotation.y=0;tableAssembly.scale.setScalar(1);tableAssembly.position.z=0;
  }
  const m=me?-1:1,now=performance.now()/1000,dt=Math.min(.05,Math.max(0,when?now-when:.016));when=now;
  const b=s.ball,live=s.phase!=='point'&&s.phase!=='over',px=override!=null?override:m*s.p[me].x;
  if(dt>0&&frameCost++>15&&!light){
    slow=Math.max(0,slow+(dt>.039?1:-1));if(slow>14){light=true;renderer.shadowMap.enabled=false;resize()}
  }
  for(const e of s.events)if(e.n>last){last=e.n;burst(e,s,m)}
  // The camera rides behind the near player and looks past them at the table. It shivers
  // when a shot is struck hard, and the net shivers when the ball clips it.
  camX+=(px*rig.follow+rig.side-camX)*(1-Math.exp(-dt*10));
  shake*=Math.exp(-dt*13);
  camera.position.set(camX+(Math.sin(now*71)+Math.sin(now*113)*.6)*shake*.5,rig.y+Math.sin(now*89)*shake*.35,rig.z);
  camera.lookAt(camX+rig.aim,rig.ty,0);
  if(wobble>0){wobble*=Math.exp(-dt*7);net.rotation.x=Math.sin(now*34)*.05*wobble}
  // Ball, the mark it casts on the table, and a streak once it is flying.
  ball.visible=blob.visible=live;
  if(live){
    ball.position.set(m*b.x,b.y,m*b.z);
    ball.scale.setScalar(clamp(1.08+(-m*b.z)*.135+(w<600?.34:0),1.01,1.68));
    blob.position.x=m*b.x;blob.position.z=clamp(m*b.z,-L,L);
    const k=1+b.y*1.6;blob.scale.set(.12*k,.09*k,1);blob.material.opacity=.55*(1-clamp(b.y,.02,.9)*.75);
    if(Math.hypot(b.vx,b.vy,b.vz)>3.7&&s.phase==='live'){
      if(!history.length||history[0][3]!==s.time)history.unshift([m*b.x,b.y,m*b.z,s.time]);
      while(history.length>16||s.time-history[history.length-1][3]>.085)history.pop();
    }
    else if(history.length)history.pop();
  }else history.length=0;
  streak.visible=history.length>1;
  if(streak.visible){
    const o=swings;
    // Join time-stamped ball positions, preserving the corner of each bounce.
    for(let i=0;i<history.length-1;i++){
      const a=history[i],b=history[i+1],k=1-i/history.length;
      o.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
      o.lookAt(a[0],a[1],a[2]);
      o.scale.set(.74*k,.74*k,Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])/.027);
      o.updateMatrix();streak.setMatrixAt(i,o.matrix);
    }
    streak.count=history.length-1;streak.instanceMatrix.needsUpdate=true;
  }
  // Where a ball on its way to the near player will land. It burns orange when that player
  // will meet it high enough to smash.
  const mine=live&&s.hitter===1-me&&s.drop&&s.drop[1]*m>0&&Math.abs(s.drop[0])<=W&&Math.abs(s.drop[1])<=L;
  ring.visible=!!mine;
  if(mine){
    const hot=s.rise&&s.rise[1]>=SMASH,t=now*9;
    ring.position.set(m*s.drop[0],.004,m*s.drop[1]);ring.scale.setScalar(hot?1.3+.25*Math.sin(t):1);
    ring.material.color.copy(lin(hot?'#ff9a3c':'#ffe9a8'));ring.material.opacity=hot?.7+.3*Math.sin(t):.6;
  }
  for(const r of ripples)if(r.visible){
    const t=(r.userData.t+=dt);r.scale.setScalar(1+t*9);r.material.opacity=.8*(1-t/.32);if(t>.32)r.visible=false;
  }
  if(flashT<.2){flashT+=dt;const u=flashT/.16;flash.visible=u<1;flash.scale.setScalar((flashBig?.38:.19)*(1.2+u*2.4));flash.material.opacity=.74*(1-u)}
  perspective(me);
  if(s.phase==='over')return celebration(s,now,me);
  actor(far,anim[1-me],1-me,-Rig.ROOT,pi,s,me,m,dt,m*s.p[1-me].x+.32);
  actor(near,anim[me],me,Rig.ROOT,0,s,me,m,dt,px-.365);
  camera.updateMatrixWorld();
  near.arms.r.wr.getWorldPosition(hand);
  handY=hand.clone().project(camera).y;
  stand.update(now,s,me);
  focus(near,ring.visible?ring.position:null,!clear&&s.phase==='live'?ball.position:null);
  env.shadows(players);renderer.render(scene,camera);
}
// Project the same fixed guide plane in both directions. Offset the neutral
// camera by the fraction of each step it will follow. No jitter from shake.
function track(x){
  if(flat)return flat.track(x);
  const yaw=Math.atan2(rig.aim,rig.z),pitch=Math.atan2(rig.y-rig.ty,Math.hypot(rig.z,rig.aim));
  const across=x*(1-rig.follow)-rig.side,along=rig.z-1.32;
  const right=across*Math.cos(yaw)-along*Math.sin(yaw);
  const forward=across*Math.sin(yaw)+along*Math.cos(yaw);
  const d=forward*Math.cos(pitch)+rig.y*Math.sin(pitch);
  const f=h/(2*Math.tan(camera.fov*pi/360)*d);
  return [w/2+right*f,h/2+(rig.y*Math.cos(pitch)-forward*Math.sin(pitch))*f]
}
function xAt(x){
  let a=-1.1,b=1.1;
  for(let i=0;i<14;i++){const mid=(a+b)/2;if(track(mid)[0]<x)a=mid;else b=mid}
  return (a+b)/2
}
const contactPoints=[new T.Vector3(),new T.Vector3()];
let lastPreview=-1,homeReady=false;
function showcase(t){
  if(document.hidden||t-lastPreview<.033)return;lastPreview=t;
  if(!homeReady||w!==innerWidth||h!==innerHeight){resize();homeReady=true}
  Coast.draw(t,true);
  if(flat){document.body.classList.add('flat');return}
  const portrait=w/h<=1,dx=portrait?0:-.147,dy=portrait?.245:0;
  const z=portrait?Math.max(7.45,5.46*h/w):Math.max(5.1,(h<551?11.55:10.65)*h/w);
  camera.fov=portrait?38:29;camera.aspect=w/h;camera.position.set(portrait?0:.34,.94,z);
  camera.lookAt(0,.32,0);camera.setViewOffset(w,h,w*dx,h*dy,w,h);camera.updateProjectionMatrix();
  tableAssembly.rotation.y=pi/2;tableAssembly.position.z=.36;tableAssembly.scale.set(.93,1,.79);
  net.rotation.x=0;history.length=0;streak.visible=ring.visible=blob.visible=flash.visible=false;ripples.forEach(o=>o.visible=false);
  const phase=t*1.16,receiving=phase%2<1?1:0,f=phase%1,u=Math.PI*phase-Math.PI/2,ballX=(receiving?1:-1)*(f-.5)*1.04;
  ball.visible=true;ball.position.set(ballX,.4,.16);ball.scale.setScalar(1.29);
  for(const [i,r] of players.entries()){
    r.root.visible=true;
    const side=i?1:-1,k=.5+.5*side*Math.sin(u),bounce=.043*Math.sin(u*2+i);
    if(r.parts.length&&!r.parts[0].visible)for(const part of r.parts)part.visible=true;
    focus(r);
    r.root.position.set(side*1.25,-.76,-.06+i*.03);r.root.rotation.y=Math.PI-side*.87;
    Rig.apply(r,{...Rig.READY,crouch:.12+bounce,lean:.22+.13*k,twist:side*.19,hand:[i?.39:-.01,.981+.135*k+.03*Math.sin(u*2),-.51],bat:[-.12,Math.PI-.04*side,side*(.48+.32*k)],free:[-.38,1.06+.08*k,-.22],look:ball.position});
    r.bat.children[0].getWorldPosition(contactPoints[i]);
    SpinMascots.animate(r,{time:t,phase:'live',hitter:ballX<0?1:0,ball:ball.position,p:[{x:-1,dx:0,hit:-1},{x:1,dx:0,hit:-1}]},i)
  }
  const a=contactPoints[1-receiving],b=contactPoints[receiving];
  stand.update(t,null,0,true);
  ball.position.lerpVectors(a,b,f);
  ball.position.x+=.033*(receiving?1:-1)*(1-2*f);
  const p=f/.73,q=(f-.73)/.27;
  ball.position.y=f<=.73?a.y*(1-p)+.036*p+1.04*p*(1-p):.036*(1-q)+b.y*q+.2*q*(1-q);
  env.shadows(players);renderer.render(scene,camera);
}
window.Court={showcase,draw,resize,xAt,track,reset,toggle,get mode(){return flat?'flat':clear?'clear':'player'}};
})();
