/* SPIN • Two playable mascots. All distances are metres.
   The single continuous skin spans pelvis, spine and head. Its bind pose is
   constructed before the first frame, so neck turns also deform the shoulders. */
(function(){
'use strict';
const T=THREE, pi=Math.PI;
const smooth=t=>(t=Math.max(0,Math.min(1,t)), t*t*(3-2*t));
// Slots are shared by the scoreboard, the two perspectives and the 2D renderer.
const roster=Object.freeze([
  Object.freeze({name:'肥嘟嘟',kangaroo:true}),
  Object.freeze({name:'奶蛙',kangaroo:false})
]);
function body(r,kangaroo){
  // Radius / height pairs in spine space. The latitude at each end is a pole.
  const outline=[[0,-.531],[.142,-.508],[.267,-.437],[.34,-.323],[.364,-.179],
      [.351,-.033],[.312,.106],[.258,.244],[.227,.365],[.211,.493],
      [.197,.593],[.161,.67],[.094,.724],[0,.743]];
  const profile=new T.SplineCurve(outline.map(a=>new T.Vector2(...a))).getPoints(60);
  const geo=new T.LatheGeometry(profile,64), pos=geo.attributes.position;
  const weights=[],bones=[];
  for(let n=0;n<pos.count;n++){
    const y=pos.getY(n), x=pos.getX(n),z=pos.getZ(n);
    const head=smooth((y-.12)/.296), hip=1-smooth((y+.32)/.42);
    pos.setXYZ(n,x*(kangaroo?1.035:1),y,z*(kangaroo?.942:.91)-.012*head);
    geo.attributes.uv.setY(n,(y+.531)/1.274);
    bones.push(0,1,2,0);weights.push(hip,1-hip-head,head,0);
  }
  geo.computeVertexNormals();
  geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(bones,4));
  geo.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const c=document.createElement('canvas');c.width=1024;c.height=768;
  const g=c.getContext('2d');
  g.fillStyle=kangaroo?'#ffbb12':'#ffca21';g.fillRect(0,0,c.width,c.height);
  g.fillStyle=kangaroo?'#ffe598':'#fff0d0';
  g.beginPath();g.ellipse(512,544,kangaroo?154:170,189,0,0,2*pi);g.fill();
  // Paint the jersey directly into the skinned surface. No cloth intersections.
  const dark=kangaroo?'#741831':'#093666',mid=kangaroo?'#ce2734':'#1468ae',bright=kangaroo?'#ff5537':'#04aea9',line=kangaroo?'#ffdf8a':'#bcffe3';
  const dye=g.createLinearGradient(0,285,0,720);dye.addColorStop(0,bright);dye.addColorStop(.62,mid);dye.addColorStop(1,dark);
  g.fillStyle=dye;g.fillRect(0,302,1024,370);
  g.fillStyle='#111632';g.fillRect(0,661,1024,107);
  for(let i=0;i<3;i++){
    const cx=i*512;
    for(const side of [-1,1]){
      g.save();g.translate(cx,300);g.scale(side,1);
      for(const [off,tint] of [[0,dark],[18,bright],[24,line]]){
        g.fillStyle=tint;g.beginPath();g.moveTo(93+off,0);g.lineTo(158+off,186);g.lineTo(92+off,361);g.lineTo(300,361);g.lineTo(300,0);g.fill()
      }
      g.restore()
    }
  }
  g.fillStyle=dark;g.fillRect(0,302,1024,24);g.fillStyle=line;
  for(const y of [311,639,649])g.fillRect(0,y,1024,5);
  for(let y=340;y<634;y+=8)for(let x=0;x<1024;x+=7){g.fillStyle='#ffffff14';g.fillRect(x+y%3,y,2,2)}
  g.textAlign='center';g.fillStyle='#fff9ed';
  for(const x of [0,512,1024]){
   g.save();g.translate(x,0);
   g.font='italic 1000 34px Arial';g.fillText('SPIN',0,413);g.font='italic 1000 118px Arial';g.fillText(kangaroo?'07':'23',0,537);g.restore()
  }
  const map=new T.CanvasTexture(c);map.encoding=T.sRGBEncoding;map.anisotropy=4;
  const coat=new T.MeshStandardMaterial({map,roughness:.72,emissive:0x160900});
  const torso=new T.SkinnedMesh(geo,coat);
  torso.name=roster[r.slot].name;torso.castShadow=true;torso.frustumCulled=false;
  r.spine.add(torso);r.root.updateMatrixWorld(true);
  torso.bind(new T.Skeleton([r.hips,r.spine,r.head]));
  r.body=torso;
}
function add(r,{mat,orb,mesh,joint,skin,tip}){
  const kangaroo=r.kangaroo,head=r.head;
  body(r,kangaroo);
  const accent=mat(kangaroo?'#ed3938':'#078e9b',.67),team=mat(kangaroo?'#96213a':'#16447f'),cream=mat('#fff7da');
  function wrap(parent,y,rad,h,pigment,z=0){
    const b=mesh(new T.CylinderGeometry(rad*.99,rad,h,44),pigment,parent,0,y,z);b.scale.z=.97;return b
  }
  wrap(head,.129,.177,.057,accent,-.014);wrap(head,.128,.18,.012,cream,-.014);
  const knot=joint(head,kangaroo?-.106:.095,.125,.119);
  orb(knot,.036,team);
  r.streams=[];
  for(let j=0;j<2;j++){
   const strip=joint(knot);strip.rotation.z=(kangaroo?-1:1)*(.25+j*.68);
   orb(strip,.029,j?accent:team,0,-.06,.016,1,3.14,.61);
   r.streams.push(strip);
  }
  r.brows=[];
  const browMat=mat(kangaroo?'#57212a':'#324424');
  for(const d of [-1,1]){
    const x=d*(kangaroo?.079:.094);
    const b=joint(head,x,kangaroo?.104:.092,-.181);b.rotation.y=-d*.38;
    orb(b,.009,browMat,0,0,0,4.05,1.13,1);r.brows.push(b);
    orb(head,.021,mat(kangaroo?'#fa8151':'#f59054'),d*.132,-.021,-.159,1.34,.61,.49).rotation.y=-d*.62
  }
  const white=mat('#fffdf4',.24),iris=mat('#7bb447',.42);
  const dark=mat(kangaroo?'#391707':'#07161b',.26);
  const gleam=new T.MeshBasicMaterial({color:0xffffff});
  r.eyes=[];
  for(const d of [-1,1]){
    const socket=joint(head,d*(kangaroo?.080:.094),kangaroo?.055:.035,kangaroo?-.171:-.164);
    socket.rotation.y=-d*.36;
    const eye=joint(socket,0,0,0);
    if(!kangaroo)orb(eye,.055,mat('#315527'),0,0,.004,1,1.065,.46);
    orb(eye,kangaroo?.052:.051,kangaroo?white:iris,0,0,-.002,1,1.065,.50);
    const pupil=joint(eye,-d*.007,.001,-.023);
    orb(pupil,kangaroo?.033:.032,dark,0,0,0,1,1.12,.51);
    orb(pupil,.009,gleam,.011,.015,-.014).castShadow=false;
    orb(pupil,.0038,gleam,-.011,-.008,-.016).castShadow=false;
    r.eyes.push({eye,pupil,d});
    if(kangaroo){
      const ear=joint(head,d*.101,.136,.025);
      ear.rotation.z=-d*(d>0?.28:.59);
      orb(ear,.079,skin,0,.121,0,1,2.44,.83);
      orb(ear,.048,mat('#f68f58'),0,.135,-.045,1,2.82,.45);
      r.ears.push(ear);
    }
  }
  if(kangaroo){
    orb(head,.154,skin,0,-.079,-.16,1.04,.80,1.17);
    orb(head,.083,mat('#87370f',.56),0,-.059,-.318,1.06,.82,.64);
    const smile=new T.QuadraticBezierCurve3(new T.Vector3(-.089,-.105,-.305),new T.Vector3(0,-.198,-.356),new T.Vector3(.089,-.105,-.305));
    r.grin=mesh(new T.TubeGeometry(smile,18,.0078,7,false),mat('#57212a'),head);
    r.tail=joint(r.hips,-.145,-.18,.19);
    const path=new T.CatmullRomCurve3([[0,0,0],[-.135,-.033,.122],[-.264,.02,.19],[-.34,.162,.19]].map(v=>new T.Vector3(...v)));
    const tube=new T.TubeGeometry(path,24,.06,16,false);
    mesh(tube,skin,r.tail);orb(r.tail,.06,skin,-.34,.162,.19);
  }else{
    const smile=new T.QuadraticBezierCurve3(new T.Vector3(-.084,-.038,-.181),new T.Vector3(0,-.078,-.226),new T.Vector3(.084,-.038,-.181));
    r.smile=mesh(new T.TubeGeometry(smile,22,.0058,8,false),mat('#421e0b'),head);
  }
  const lip=joint(head,0,kangaroo?-.145:-.053,kangaroo?-.319:-.212);
  orb(lip,.047,mat('#502034'),0,0,0,1.19,1,.36);
  orb(lip,.023,mat('#ff8890'),0,-.02,-.013,1.29,.56,.2);
  r.mouth=lip;lip.visible=false;
  // Plump limbs follow the existing two-bone IK. Overlapping rounded ends
  // keep elbows and knees closed on a deep crouch or a high follow-through.
  for(const d of [-1,1]){
    const k=d>0?'r':'l',{sh,el,wr}=r.arms[k],{hip,knee,ankle}=r.legs[k];
    orb(sh,.102,skin,d*.022,-.094,0,1,1.87,1);
    orb(sh,.112,accent,d*.022,-.087,0,1,1.67,1);
    wrap(sh,-.166,.115,.04,team);wrap(sh,-.172,.116,.012,cream);
    wrap(el,-.226,.083,.078,accent);wrap(el,-.232,.084,.024,cream);
    orb(el,.09,skin,0,-.082,0,1,1.86,1);
    orb(wr,.073,tip,0,-.004,0,1,1.07,1.02);
    for(let j=-1;j<=1;j++)orb(wr,.029,tip,d*.049,j*.032-.004,-.022,1,.94,1.23);
    orb(wr,.031,tip,-d*.042,.027,-.034,.9,1.18,1);
    orb(hip,.128,skin,d*.032,-.214,0,1,2.16,1);
    orb(knee,.092,skin,0,-.135,0,1,2.62,1);
    wrap(knee,-.315,.079,.116,cream);wrap(knee,-.291,.081,.02,accent);
    orb(ankle,.11,cream,0,-.02,-.066,1.07,.41,1.84);
    orb(ankle,.097,team,0,.024,-.07,1.15,.78,1.98);
    orb(ankle,.072,accent,0,.032,-.15,1.46,.78,1.51);
    for(let j=0;j<3;j++)orb(ankle,.01,cream,0,.092-j*.007,-.083-.024*j,6,.8,.86);
    orb(ankle,.086,tip,0,.01,-.054,kangaroo?1.21:1,.79,1.87);
    for(let j=-1;j<=1;j++)orb(ankle,.038,tip,.055*j,-.006,-.155+.014*Math.abs(j),1.06,1,1.43);
  }
}
// Deterministic secondary motion. Follow the simulation clock on both peers.
function animate(r,s,i){
  const t=s.time,phase=t+i*1.93,finish=s.phase==='point'||s.phase==='over';
  const win=finish&&s.winner===i,loss=finish&&s.winner===1-i;
  r.mouth.visible=false;(r.grin||r.smile).visible=true;
  const player=s.p[i],age=t-player.hit;
  const impact=player.hit>=0&&age>=0&&age<.65?Math.exp(-age*8)*Math.sin(23*age):0;
  const travel=Math.tanh(player.dx*.32)*(i?-1:1);
  const alert=s.phase==='live'&&s.hitter!==i;
  const turn=Math.tanh((s.ball.x-player.x)*1.8)*(i?-1:1);
  const tilt=win?.118:loss?-.065:alert?.065*turn:.023*Math.sin(phase*2.6);
  r.head.rotation.z=tilt+.047*impact-.045*travel;
  r.head.rotation.x+=.035*impact+(win?.03:loss?-.045:0);
  for(const {eye,pupil,d} of r.eyes){
    const blink=(phase+1.21)%3.9;
    const shut=!alert&&blink<.14?.94*Math.sin(Math.PI*blink/.14):0;
    eye.scale.y=win&&d===1?.10:1-shut+(alert?.045:0);
    pupil.position.x=-d*.005+turn*.012;
    pupil.position.y=Math.tanh(s.ball.y-.39)*.012;
  }
  for(let j=0;j<2;j++){
    r.streams[j].rotation.x=-.51+.17*Math.sin(phase*4+j)+.26*travel-.3*impact;
    r.brows[j].rotation.z=(j?1:-1)*(alert?.31:loss?-.31:win?.18:.075)+.09*impact;
  }
  if(r.tail){
    r.tail.rotation.x=.13*Math.sin(phase*4.6)+.21*impact;
    r.tail.rotation.y=(win?.52:.17)*Math.sin(phase*(win?13:3.4))+.28*travel;
    r.ears.forEach((ear,j)=>{
      const d=j?1:-1;
      ear.rotation.x=-.09+.055*Math.sin(phase*3+j)+impact*(j?.36:.46);
      ear.rotation.z=-d*(j?.28:.59)+.13*travel+d*(loss?-.18:.05*impact);
    });
  }else{
    // The fine closed smile changes subtly without opening the mouth.
    r.smile.scale.y=win?1.12:alert?.91:1+.025*Math.sin(phase*2.3);
  }
}
window.SpinMascots={roster,add,animate};
})();
