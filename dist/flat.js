/* Perspective renderer. The court is a still plate. All moving objects, the
   table, mesh, lights and shadows are drawn from world-space coordinates. */
window.makeFlatCourt=function(){
'use strict';
const {W,L,NET,clamp}=Spin, pi=Math.PI;
const c=document.getElementById('arena'),ctx=c.getContext('2d');
let g=ctx,w,h,dpr,fx,fy,near,far;
const table=document.createElement('canvas'),net=document.createElement('canvas');
function layer(cv){cv.width=c.width;cv.height=c.height;g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0)}
function path(points,color,close=true,line=0){
 g.beginPath();for(const p of points)g.lineTo(...p);if(close)g.closePath();
 if(line){g.strokeStyle=color;g.lineWidth=line;g.stroke()}else{g.fillStyle=color;g.fill()}
}
function line(a,b,col,width=1){path([a,b],col,false,width)}
function rect(x,y,a,b,col){g.fillStyle=col;g.fillRect(x,y,a,b)}
function ellipse(x,y,rx,ry,col){
 g.beginPath();g.ellipse(x,y,Math.max(rx,.01),Math.max(ry,.01),0,0,pi*2);g.fillStyle=col;g.fill()
}
function grad(x,y,a,b,...cols){
 const t=g.createLinearGradient(x,y,a,b);cols.forEach((s,i)=>t.addColorStop(i/(cols.length-1),s));return t
}
function blur(x,y,rx,ry,col){
 g.save();g.translate(x,y);g.scale(rx,ry);
 const t=g.createRadialGradient(0,0,.03,0,0,1);t.addColorStop(0,col);t.addColorStop(1,'#0000');rect(-1,-1,2,2,t);g.restore()
}
const D=3.23;
function k(z){return (D-L)/(D-z)}
function P(x,y,z){
 const a=k(z);
 return [w*.5+fx*x*a,far+(near-far)*(z+L)/(2*L)*a-y*fy*a];
}
function panel(x1,x2,z1,z2,color){path([P(x1,0,z1),P(x2,0,z1),P(x2,0,z2),P(x1,0,z2)],color)}
function resize(){
 w=innerWidth;h=innerHeight;dpr=Math.min(devicePixelRatio||1,2,2900/w);
 if(!w||!h)return;
 c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
 const portrait=w/h<.9;
 fx=Math.min(h*1.19,w*.875)/(W*2);
 fy=clamp(fx*.92,h*.53,h*.73);
 near=h*(portrait?.695:.745);far=h*(portrait?.346:.357);
 layer(table);
 rect(0,0,w,h,grad(0,0,0,h,'#07152058','#0b141400','#210e1333'));
 const a=P(-W,0,L)[0],b=w-a;
 blur(w/2,h*.91,fx*1.4,h*.45,'#0a0b10e6');
 blur(w/2,h*.87,fx*1.12,h*.30,'#0a0b10c9');
 // Powder-coated steel legs, frame and recessed apron.
 for(const d of [-1,1]){
   const [x,y]=P(.60*d,0,L-.16),m=fx*.07;
   rect(x-m/2,y,m,h*.36,grad(x-m/2,y,x+m/2,y,'#0b161c','#334450','#162630','#08171d'));
   path([[x-m/2,y+fy*.09],[x+m/2,y+fy*.09],[x+m*.65,h+10],[x-m*.65,h+10]],grad(x-m*.55,0,x+m*.55,0,'#111d22','#273139','#161e26','#090f17'));
   line([x,near+.1*fy],[w/2,h*1.02],'#14212b',m*.4);
   line([x,near+.1*fy],[w/2,h*1.02],'#303c42',m*.09);
 }
 const th=fy*.068,depth=fy*.032;
 rect(a+fx*.024,near+depth,fx*(2*W-.048),th,grad(a,0,b,0,'#151f26','#293e47','#111f27','#172934','#07151a'));
 rect(a,near,b-a,depth,grad(0,near,0,near+depth,'#185265','#0a303f','#081c24'));
 rect(a+fx*.024,near+depth,b-a-fx*.048,th*.17,'#02101866');
 line([a+fx*.027,near+depth+th],[b-fx*.027,near+depth+th],'#8d9c9d77',1.3);
 g.textAlign='center';g.fillStyle='#e8efeb';g.font='italic 1000 '+Math.round(fy*.037)+'px Arial';g.fillText('SPIN',w*.5,near+depth+th*.74);
 for(let f of [.073,.288,.712,.927]){
    const x=a+(b-a)*f;ellipse(x,near+depth+th*.56,fx*.005,fx*.005,'#0b1419');
    ellipse(x,near+depth+th*.53,fx*.003,fx*.003,'#617078');
 }
 panel(-W,W,-L,L,grad(0,far,0,near,'#284e90','#3469b2','#2b66b4','#27529b','#244580'));
 g.save();g.clip();
 blur(w*.38,far,fx*.82,h*.58,'#b0e6e952');
 blur(a+.23*fx,near,fx*.5,h*.44,'#79bece3a');
 rect(a,far,b-a,near-far,grad(a,0,b,0,'#9addf024','#56caee00','#002a421c','#00293a52'));
 let rnd=457;const rand=()=>((rnd=(rnd*16807)%2147483647)/2147483647);
 for(let j=0;j<Math.min(w*h*.14,180000);j++){
    rect(a+rand()*(b-a),far+rand()*(near-far),rand()*1.8,.74,(j&1)?'#e9f6f918':'#162c3419')
 }
 g.restore();
 const chalk=grad(0,far,0,near,'#eff8f7','#e4f2ef','#f6f7f1');
 panel(-W,-W+.02,-L,L,chalk);panel(W-.02,W,-L,L,chalk);
 panel(-W,W,-L,-L+.023,chalk);panel(-W,W,L-.02,L,chalk);
 panel(-.00165,.00165,-L,L,'#e4f7f3dd');
 line(P(-W,0,L),P(W,0,L),'#fbffff',1);
 const netBase=P(0,0,0)[1],n=P(.91,0,0)[0]-w/2;
 panel(-W,W,-.007,.006,'#022c3980');
 panel(-W,W,0,.2,grad(0,netBase,0,P(0,0,.2)[1],'#011e2c57','#10334600'));
 for(const d of [-1,1])blur(w/2+n*d,netBase,fx*.1,fy*.037,'#06232bbb');
 layer(net);
 const top=P(0,NET,0)[1],left=w*.5-n,right=w*.5+n;
 rect(left,top,right-left,netBase-top,'#05172253');
 const step=n/66;
 for(let i=0;i<=132;i++)line([left+i*step,top],[left+i*step,netBase],'#101e23c4',clamp(step*.26,.72,1.7));
 const nh=Math.ceil((netBase-top)/step);
 for(let i=0;i<=nh;i++) {
    const y=top+i*(netBase-top)/nh;
    line([left,y],[right,y],'#101c21c9',clamp(step*.29,.8,1.8));
 }
 rect(left,top-1,right-left,Math.max(3,fy*.0115),grad(0,top-1,0,top+fy*.012,'#fff','#e4e9e6','#8e9c9f'));
 for(const d of [-1,1]){
   const x=w*.5+d*n,post=fx*.019;
   rect(x-post*.53,top-3,post,netBase-top+fy*.045,grad(x-post*.5,0,x+post*.5,0,'#0c1b22','#465863','#192b35','#021017'));
   ellipse(x,top-3,post*.52,post*.21,'#61717c');
   const b=P(W*d,0,0);
   path([[x-post*.55*d,netBase],[b[0],netBase],[b[0],netBase+fy*.026],[x-post*.55*d,netBase+fy*.026]],'#10222c');
   line([b[0],netBase],[x,netBase],'#7c8e94',2);
   ellipse(x,netBase+fy*.012,post*.21,post*.21,'#b4c4c6')
 }
 g=ctx;g.setTransform(dpr,0,0,dpr,0,0);
}
// Rubber, laminated wood and flared handles at high resolution.
function makeBat(red){
 const cv=document.createElement('canvas');cv.width=350;cv.height=500;g=cv.getContext('2d');g.translate(175,154);
 const blade=new Path2D('M-123 -9 C-123 -88 -69 -137 0 -137 C69 -137 123 -88 123 -9 Q123 74 65 107 Q26 130 25 171 L-25 171 Q-26 130 -65 107 Q-123 74 -123 -9');
 const grip=new Path2D('M-26 84 L26 84 Q23 197 36 286 Q0 302 -36 286 Q-23 197 -26 84');
 for(const [x,y,col] of [[-10,15,'#130f0d'],[-9,11,'#292429'],[-7,8,'#9a572e'],[-5,6,'#f5bf82'],[-3,4,'#52331c'],[0,0,'#dfae72']]){
   g.save();g.translate(x,y);g.fillStyle=col;g.fill(blade);g.restore()
 }
 g.save();g.clip(blade);
 g.fillStyle=red?grad(-105,-105,75,128,'#ff754a','#f33c26','#d71f12','#971511'):grad(-105,-105,75,128,'#59606a','#303841','#171e26','#0d1319');
 g.fillRect(-130,-145,260,228);
 for(let y=-134;y<82;y+=3.3)for(let x=-123;x<126;x+=3.2){
    rect(x+(y%2),y,1.65,1.65,'#17070539');rect(x+(y%2),y+1.2,1.35,.92,'#ffe9da40')
 }
 rect(-128,81,256,4,'#682e1c6c');
 g.restore();
 g.lineWidth=1.4;g.strokeStyle='#fff6df65';g.stroke(blade);
 g.fillStyle='#704223';g.save();g.translate(-6,8);g.fill(grip);g.restore();
 g.fillStyle=grad(-37,0,38,0,'#955629','#fbd39a','#dfab73','#c38851','#915832');g.fill(grip);
 g.save();g.clip(grip);
 for(let x=-36;x<36;x+=1.82)line([x,84],[x*1.25+Math.sin(x)*4,305],x%3>1?'#591f1363':'#fff1cb45',1);
 for(const d of [-1,1])rect(10*d-3.5,83,7,220,'#27292a');
 rect(-14,211,28,55,'#181d20');g.save();g.translate(-5,254);g.rotate(-pi/2);
 g.font='italic 900 14px Arial';g.fillStyle='#f9e7c8';g.fillText('SPIN',0,10);g.restore();g.restore();
 ellipse(0,286,35,5.7,'#623919');g=ctx;return cv;
}
const bats=[makeBat(true),makeBat(false)];
function paddle(s,i,me,override){
 const own=me===i,sign=own?1:-1,p=s.p[i],swing=s.time-p.swing,dt=s.time-p.hit;
 const toss=s.phase==='toss'&&s.server===i,ready=s.phase==='ready'&&s.server===i;
 const t=dt<.24?Math.sin(pi*dt/.24):swing<.17?Math.sin(pi*swing/.17)*.78:0;
 const ext=toss?Math.min(1,s.age/.3):0;
 const z=sign*(p.reach+.045-.18*t+.06*ext);
 const pos=own&&override!=null?override:p.x*(me?-1:1);
 const dis=(ready||toss)?.16*(1-ext*ext):0;
 const [x,y]=P(pos+sign*(dis-.07*t),p.y+.05*ext+.068*t,z);
 const scale=Math.max(fx,fy*.79)*k(z)*(own?.211:.219)/245;
 const spin=(dt<.24||swing<.24)?p.spin:0;
 g.save();g.translate(x,y);g.rotate(-sign*.53+clamp(p.dx*(me?-1:1),-3,3)*.052-sign*t*.28);
 g.scale(scale*(.92-.12*t),scale*(.96-.23*spin*t));
 g.drawImage(bats[own?0:1],-175,-154);g.restore();
}
function ball(b,sg){
 const [x,y]=P(b.x*sg,b.y,b.z*sg),r=Math.max(5.3,Math.max(fx,fy*.85)*k(b.z*sg)*.0248);
 const mat=g.createRadialGradient(x-.34*r,y-.37*r,0,x-.14*r,y-.12*r,r*1.17);
 mat.addColorStop(0,'#fff');mat.addColorStop(.49,'#fffbef');mat.addColorStop(.83,'#d6d3c8');mat.addColorStop(1,'#a9b1af');
 g.shadowColor='#0b1d2480';g.shadowBlur=4;g.shadowOffsetY=1;
 ellipse(x,y,r,r,mat);g.shadowBlur=0;g.shadowOffsetY=0;g.shadowColor='transparent'
}
function opponent(s,me){
 // Software mode uses the same bat position and follows the rally with its eyes.
 const p=s.p[1-me],sg=me?-1:1;
 const [bx,by]=P(p.x*sg,p.y,-p.reach),base=far+2;
 const scale=Math.min(h*.0021,fx*.0032),x=bx+scale*39;
 const age=s.time-p.hit;
 const snap=p.hit>=0&&age>0?.20*Math.sin(age*20)*Math.exp(-age*7):0;
 const movement=.045*Math.cos(s.time*3)+snap-.07*Math.tanh(p.dx*.35)*sg;
 g.save();g.translate(x,base);g.scale(scale,scale);
 const {kangaroo}=SpinMascots.roster[1-me];
 const skin=grad(-20,-67,10,4,'#fff075','#ffc21a','#f28c08'),tip=kangaroo?'#ffb612':'#585322';
 g.lineCap='round';
 line([10,-14],[30,-17+movement*46],'#ffb617',13);
 ellipse(31,-17+movement*46,6,6,tip);
 if(kangaroo){
   for(const d of [-1,1])line([d*8,-48],[d*15+movement*13,-67],'#ffbf11',11);
 }
 g.beginPath();g.moveTo(-26,2);g.bezierCurveTo(-26,-22,-16,-32,-16,-42);
 g.bezierCurveTo(-16,-65,16,-65,16,-42);g.bezierCurveTo(16,-32,26,-22,26,2);
 g.lineTo(26,21);g.lineTo(-26,21);g.closePath();g.fillStyle=skin;g.fill();
 ellipse(0,0,19,18,kangaroo?'#ffe394':'#fff0ce');
 line([-17,-16],[(bx-x)/scale+8,(by-base)/scale+12],'#ffbb18',12);
 ellipse((bx-x)/scale+8,(by-base)/scale+12,6,6,tip);
 g.translate(0,-43+movement*10);g.rotate(movement);
 for(const d of [-1,1]){
   ellipse(d*7,0,4.4,4.6,kangaroo?'white':'#55ae4b');
   ellipse(d*7+Math.tanh((s.ball.x-p.x)*sg)*1.3,0,2.9,3,'#20180e');
   ellipse(d*7+.2,-1,.9,.9,'white');
 }
 if(kangaroo){
   ellipse(-1,9,12,8,grad(0,1,0,16,'#ffca1a','#ef930c'));
   ellipse(-2,7,7,5.5,'#773113');
 }else{
   g.beginPath();g.moveTo(-6,8);g.quadraticCurveTo(0,12,6,8);g.strokeStyle='#442603';g.lineWidth=1.3;g.stroke();
 }
 g.restore();
}
// A compact stand for software rendering. Leave the centre open for the ball.
function gallery(s,me){
 const t=performance.now()*.001,over=s.phase==='over',pt=(s.phase==='point'||over)&&s.winner>=0;
 const r=Math.min(h*.026,w*.033),faces=['#f9bc76','#afdcca','#fff0df','#ec995b','#dbbbe0'];
 for(const d of [-1,1]){
  const team=d<0?'#ca3d43':'#127e92';
  for(const row of [1,0]){
   const base=far-r*.4-row*r*1.77;
   const n=Math.min(7,Math.max(2,Math.floor((w*.46-r*3)/(r*2.22))));
   const edge=w*.5+d*r*3.5;
   rect(edge+(d<0?-n*2.22:0)*r,base-r*.26,n*r*2.22,r*.56,'#1d203a');
   for(let j=0;j<n;j++){
    const skin=faces[(j+row*3+(d===1?1:0))%5];
    const u=t*6+j*1.35+row,up=pt?.81+.38*Math.sin(u*1.75):.05*Math.cos(u);
    const x=edge+d*(1+j*2.22)*r,y=base-r*(1.82+up);
    ellipse(x,y+r*1.12,r*.87,r*.68,team);
    for(const side of [-1,1])ellipse(x+side*.69*r,y-r*.65,r*.34,r*.42,skin);
    ellipse(x,y,r,r*.89,skin);
    for(const side of [-1,1]){
     ellipse(x+side*r*.34-d*r*.13,y,r*.088,r*.132,'#261431');
     const spread=pt?.62+.39*Math.cos(u*4.5):.78;
     ellipse(x+side*spread*r,y+r*(pt?.62:1.13),r*.27,r*.27,skin)
    }
    ellipse(x-d*r*.16,y+.25*r,.118*r,r*(pt?.13:.072),'#261431')
   }
  }
 }
 if(over)for(let j=0;j<70;j++){
  const x=w*(.5+.49*Math.sin(j*41+.26*t)),y=h*((t*.41+j*.17)%1);
  rect(x,y,4,8,['#ff8155','#edffa3','#95fff5'][j%3])
 }
}
function draw(s,me,override){
 if(!w)resize();
 const sg=me?-1:1,b=s.ball,z=b.z*sg,before=s.phase==='ready'||s.phase==='toss',visible=s.phase!=='point'&&s.phase!=='over';
 g.clearRect(0,0,w,h);gallery(s,me);opponent(s,s.phase==='over'?1-s.winner:me);g.drawImage(table,0,0,w,h);
 if(visible) {
   const [x,y]=P(b.x*sg+.024*b.y,0,clamp(z,-L,L)),r=k(z)*fx*(.033+b.y*.058);
   blur(x,y,r*1.5,r*.6,'#001720a6');
   if(s.drop&&s.drop[1]*sg>0&&s.hitter!==me&&Math.abs(s.drop[0])<=W&&Math.abs(s.drop[1])<=L){
     const [a,b]=P(s.drop[0]*sg,0,s.drop[1]*sg);
     const rad=fx*.049;
     ellipse(a,b,rad,rad*.42,'#fff8ca29');g.lineWidth=1.6;g.strokeStyle='#ffebaaa6';g.stroke()
   }
   for(const ev of s.events){
     let t=(s.time-ev.at)*4.5;
     if(ev.type!=='bounce'||t>1||t<0)continue;
     let [a,b]=P(ev.x*sg,0,ev.z*sg),r=(.024+t*.073)*fx*k(ev.z*sg);
     ellipse(a,b,r,r*.4,'#ffffff00');g.lineWidth=1.5;g.strokeStyle='rgba(255,255,255,'+(.75-t*.75)+')';g.stroke()
   }
 }
 paddle(s,1-me,me);
 if(visible&&z<0)ball(b,sg);
 g.drawImage(net,0,0,w,h);
 paddle(s,me,me,override);
 if(visible&&z>=0)ball(b,sg);
}
return {draw,resize,track:x=>P(x,0,1.32)};
};

