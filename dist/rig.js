/* SPIN — player rigs built from primitives and posed by key frames with two-bone IK.
   Rig space: +x is the player's right, +y is up, -z is forward, the origin sits on the floor.
   A pose gives the body line (crouch, lunge, lean, twist, hop), where the bat hand and the free
   hand are, and how the blade is turned. Hands are the grip, in metres from the origin. */
(function(root){
'use strict';
const T=root.THREE,Spin=root.Spin,pi=Math.PI,DOWN=new T.Vector3(0,-1,0),cache={};
// How far behind the net line a player stands.
const ROOT=1.82;
const lin=hex=>new T.Color(hex).convertSRGBToLinear();
const mat=(hex,rough=.78)=>{const k='m'+hex+rough;return cache[k]||(cache[k]=new T.MeshStandardMaterial({color:lin(hex),roughness:rough}))};
const sphere=()=>cache.sphere||(cache.sphere=new T.SphereGeometry(1,24,18));
function mesh(geo,material,parent,x=0,y=0,z=0){const m=new T.Mesh(geo,material);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m}
function orb(parent,r,material,x,y,z,sx=1,sy=1,sz=1){const m=mesh(sphere(),material,parent,x,y,z);m.scale.set(r*sx,r*sy,r*sz);return m}
function joint(parent,x=0,y=0,z=0){const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
// Rubber with fine pips, painted once per side.
function pips(hex){
  const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');
  g.fillStyle=hex;g.fillRect(0,0,96,96);
  for(let y=4;y<96;y+=6)for(let x=4;x<96;x+=6){
    g.fillStyle='rgba(0,0,0,.3)';g.beginPath();g.arc(x,y,1.7,0,pi*2);g.fill();
    g.fillStyle='rgba(255,255,255,.13)';g.beginPath();g.arc(x-.6,y-.7,.8,0,pi*2);g.fill()
  }
  const t=new T.CanvasTexture(c);t.encoding=T.sRGBEncoding;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(4,4);return t
}
// The blade: an oval face with rubber on both sides, and a flared wooden handle. The grip is
// the origin, the blade centre sits .19 up the handle, the red face looks down +z. flipped
// shows the red side to the player who holds it rather than to the ball.
function makeBat(flipped){
  const g=new T.Group();
  for(const [k,hex] of [['r','#e23a2b'],['k','#20242a']])if(!cache[k])cache[k]=new T.MeshStandardMaterial({map:pips(hex),roughness:.62});
  const blade=new T.Mesh(new T.CylinderGeometry(.082,.082,.011,44),[mat('#b8894f',.6),flipped?cache.k:cache.r,flipped?cache.r:cache.k]);
  blade.rotation.x=pi/2;blade.scale.set(1,1,1.1);blade.position.y=.155;blade.castShadow=true;g.add(blade);
  mesh(new T.CylinderGeometry(.013,.017,.125,12),mat('#b97743',.55),g,0,.015,0);
  return g
}
// Keep contact targets independent of the visual bulk of each player.
function create(o={}){
  const slot=o.slot??(o.own?0:1),{kangaroo}=SpinMascots.roster[slot];
  const skin=mat(kangaroo?'#ffbb12':'#ffca21',.72),tip=kangaroo?skin:mat('#585327',.69);
  const r={slot,kangaroo,root:new T.Group(),ears:[],len:{arm:[.28,.262],leg:[.412,.392]},mats:[],parts:[]};
  const hips=r.hips=joint(r.root,0,1.04,0);
  const spine=r.spine=joint(hips,0,.09,0);
  const chest=r.chest=joint(spine,0,.31,0);
  r.neck=joint(chest,0,.026,0);
  r.head=joint(r.neck,0,.19,-.012);
  r.arms={};r.legs={};
  for(const d of [-1,1]){
    const k=d>0?'r':'l';
    const sh=joint(chest,d*.176,-.03,0),el=joint(sh,0,-r.len.arm[0],0),wr=joint(el,0,-r.len.arm[1],0);
    r.arms[k]={sh,el,wr};
    if(d>0){r.bat=makeBat(!!o.own);wr.add(r.bat)}
    const hip=joint(hips,d*.1,-.075,0),knee=joint(hip,0,-r.len.leg[0],0),ankle=joint(knee,0,-r.len.leg[1],0);
    r.legs[k]={hip,knee,ankle};
  }
  SpinMascots.add(r,{mat,mesh,orb,joint,skin,tip});
  const clones=new Map();
  r.root.traverse(m=>{
    if(!m.isMesh||m.parent===r.bat)return;
    r.parts.push(m);
    if(!clones.has(m.material)){
      const copy=m.material.clone();copy.transparent=true;
      clones.set(m.material,copy);r.mats.push(copy);
    }
    m.material=clones.get(m.material);
  });
  return r
}
// Scratch for the IK. v[6] holds the target of a chain and is never written by the IK itself.
const v=[0,1,2,3,4,5,6].map(()=>new T.Vector3()),q=new T.Quaternion(),B=new T.Quaternion(),Q=new T.Quaternion(),e=new T.Euler();
// Turn a joint so that its bone, which runs down local -y, points at a world position.
function aim(j,at){
  j.updateWorldMatrix(true,false);
  j.parent.getWorldQuaternion(q).invert();
  v[5].copy(at).sub(j.getWorldPosition(v[4])).normalize().applyQuaternion(q);
  j.quaternion.setFromUnitVectors(DOWN,v[5]);
}
// Lay the elbow between a joint and its target, bent toward the pole.
function ik(a,b,at,pole,l1,l2){
  a.updateWorldMatrix(true,false);a.getWorldPosition(v[0]);
  v[1].copy(at).sub(v[0]);const d=Math.min(l1+l2-.003,Math.max(Math.abs(l1-l2)+.003,v[1].length()));v[1].normalize();
  v[2].copy(pole).sub(v[0]);v[2].addScaledVector(v[1],-v[2].dot(v[1]));
  if(v[2].lengthSq()<1e-6)v[2].set(0,-1,0);v[2].normalize();
  const c=(l1*l1+d*d-l2*l2)/(2*l1*d),s=Math.sqrt(Math.max(0,1-c*c));
  v[3].copy(v[0]).addScaledVector(v[1],l1*c).addScaledVector(v[2],l1*s);
  aim(a,v[3]);aim(b,at);
}
function orient(j,world){j.parent.updateWorldMatrix(true,false);j.parent.getWorldQuaternion(q).invert();j.quaternion.copy(world).premultiply(q)}
// p: crouch, lunge, side, lean, twist (negative winds a right-hander back), hop, hand, free,
// bat [x,y,z] turn of the blade, step [right, left] foot offsets, look (a world point).
function apply(r,p){
  const full=!!r.hips;
  if(full){
    r.hips.position.set(p.side||0,.913-(p.crouch||0)+(p.hop||0),p.lunge||0);
    r.spine.rotation.set(-(p.lean||0),p.twist||0,0);
    r.chest.rotation.y=(p.twist||0)*.35;
  }
  r.root.updateWorldMatrix(true,false);
  r.root.getWorldQuaternion(Q);
  const len=r.len.arm;
  e.set(p.bat[0],p.bat[1],p.bat[2]);B.setFromEuler(e).premultiply(Q);
  v[6].set(p.hand[0],p.hand[1],p.hand[2]);r.root.localToWorld(v[6]);
  v[3].set(.9,-1.2,.5).applyQuaternion(Q).add(v[6]);
  ik(r.arms.r.sh,r.arms.r.el,v[6],v[3],len[0],len[1]);
  orient(r.arms.r.wr,B);
  if(full){
    v[6].set(p.free[0],p.free[1],p.free[2]);r.root.localToWorld(v[6]);
    v[3].set(-.9,-1.2,.5).applyQuaternion(Q).add(v[6]);
    ik(r.arms.l.sh,r.arms.l.el,v[6],v[3],len[0],len[1]);
    orient(r.arms.l.wr,Q);
    // The front foot steps in with a lunge and the back heel comes up when the leg runs out.
    const reach=r.len.leg[0]+r.len.leg[1]-.02;
    [[.17,.05,0,.75],[-.17,-.1,1,.2]].forEach(([fx,fz,i,share])=>{
      const st=(p.step||[0,0])[i]+(p.lunge||0)*share;
      const across=Math.hypot(fx-r.hips.position.x,fz+st-r.hips.position.z);
      const lift=Math.max(.05,r.hips.position.y-Math.sqrt(Math.max(0,reach*reach-across*across))+(p.hop||0)*.9);
      v[6].set(fx,lift,fz+st);r.root.localToWorld(v[6]);
      v[3].set(fx*1.5,.35,fz+st-.55);r.root.localToWorld(v[3]);
      const leg=r.legs[i?'l':'r'];ik(leg.hip,leg.knee,v[6],v[3],r.len.leg[0],r.len.leg[1]);
      orient(leg.ankle,Q);
    });
    if(p.look){
      r.neck.updateWorldMatrix(true,false);r.neck.getWorldQuaternion(q).invert();
      v[0].copy(p.look);r.neck.getWorldPosition(v[1]);v[0].sub(v[1]).applyQuaternion(q);
      const yaw=Math.atan2(-v[0].x,-v[0].z),pitch=Math.atan2(v[0].y,Math.hypot(v[0].x,v[0].z));
      r.head.rotation.set(Math.max(-.12,Math.min(.36,pitch*.44+.29)),Math.max(-.56,Math.min(.56,yaw*.65)),0,'YXZ');
    }
  }
}
// Key poses, in rig space. A stroke has a wind-up, a hit and a follow-through. At the hit the
// blade is laid on the ball: the hand sits at contact - blade, where blade [up, forward] is the
// grip-to-blade line of that stroke. dur is the sweep from the wind-up to the ball, and the
// sweep ends exactly on the predicted contact.
const READY={crouch:.12,lunge:0,lean:.25,twist:0,hop:0,hand:[.395,.98,-.315],free:[-.34,1.07,-.22],bat:[.16,pi-.32,.4]};
const full=p=>Object.assign({},READY,p);
const RAW={
 drive:{dur:.05,blade:[.07,.18],wind:{twist:-.4,lean:.12,hand:[.44,1.04,.12],bat:[.75,pi-.9,-.5]},hit:{lean:.42,bat:[.2,pi,0]},follow:{twist:.3,lean:.34,hand:[-.04,1.24,-.5],bat:[.1,pi+.5,-.2]}},
 loop:{dur:.055,blade:[.05,.19],wind:{twist:-.45,lean:.34,crouch:.07,hand:[.42,.7,.06],bat:[-.2,pi-.6,-.6]},hit:{lean:.4,bat:[-.15,pi,0]},follow:{twist:.36,lean:.1,hand:[-.16,1.64,-.4],bat:[-.1,pi+.9,-.3]}},
 chop:{dur:.055,blade:[.11,.15],wind:{twist:-.35,lean:.06,hand:[.46,1.5,.12],bat:[.3,pi-.5,.4]},hit:{lean:.36,bat:[.45,pi,0]},follow:{twist:.2,lean:.4,hand:[.26,.68,-.74],bat:[.7,pi+.4,-.2]}},
 smash:{dur:.075,blade:[.18,.06],wind:{twist:-.5,lean:-.1,crouch:.05,hand:[.36,1.82,.14],bat:[-.3,pi-.5,.5]},hit:{lean:.14,hop:.1,bat:[-.6,pi,0]},follow:{twist:.35,lean:.44,crouch:.1,hand:[-.06,1.0,-.62],bat:[-.9,pi+.6,-.3]}},
 drop:{dur:.045,blade:[.03,.19],wind:{twist:-.2,lean:.34,hand:[.28,1.06,-.26],bat:[.2,pi-.4,-.2]},hit:{lean:.5,bat:[.1,pi,0]},follow:{twist:.12,lean:.42,hand:[.2,1.0,-.56],bat:[.3,pi+.2,-.2]}},
 flick:{dur:.05,blade:[.03,.19],wind:{twist:-.3,lean:.4,crouch:.08,hand:[.36,.82,-.16],bat:[.1,pi-.5,-.5]},hit:{lean:.5,crouch:.06,bat:[0,pi,0]},follow:{twist:.2,lean:.3,hand:[.04,1.3,-.52],bat:[.2,pi+.6,-.2]}},
 lob:{dur:.055,blade:[.05,.19],wind:{twist:-.3,lean:.34,crouch:.06,hand:[.36,.78,-.1],bat:[0,pi-.5,-.5]},hit:{lean:.36,bat:[.3,pi,0]},follow:{twist:.25,lean:-.06,hand:[.02,1.8,-.3],bat:[.6,pi+.6,-.2]}},
 push:{dur:.04,blade:[.1,.16],wind:{lean:.16,hand:[.24,1.0,-.24],bat:[.4,pi-.35,-.25]},hit:{lean:.28,bat:[.25,pi,0]},follow:{lean:.2,hand:[.21,.98,-.27],bat:[.5,pi-.4,-.3]}},
 serve:{dur:.05,blade:[.06,.18],wind:{twist:-.3,lean:.12,hand:[.36,1.02,-.1],bat:[.8,pi-.7,-.4]},hit:{lean:.3,bat:[.3,pi-.1,0]},follow:{twist:.25,lean:.3,hand:[.06,1.28,-.52],bat:[.1,pi+.5,-.2]}}
};
const POSE={};for(const k in RAW){const s=RAW[k];POSE[k]={dur:s.dur,blade:s.blade,wind:full(s.wind),hit:full(s.hit),follow:full(s.follow)}}
const WIN=full({lean:-.08,twist:-.1,hop:.05,hand:[.3,1.92,-.1],free:[-.26,1.7,-.2],bat:[.3,pi-.9,-.6]});
const LOSE=full({crouch:.12,lean:.5,hand:[.24,.86,-.3],free:[-.24,.86,-.3],bat:[.6,pi,-.3]});
const KEYS=['crouch','lunge','lean','twist','hop'],VEC=['hand','free','bat'],ease=t=>t*t*(3-2*t);
function mix(a,b,t){
  const o={};
  for(const k of KEYS)o[k]=a[k]+(b[k]-a[k])*t;
  for(const k of VEC)o[k]=[0,1,2].map(j=>a[k][j]+(b[k][j]-a[k][j])*t);
  return o;
}
// A body line that puts the bat hand on a contact. The arm (.28 + .25) works best at .47, so
// the hips step in and the body crouches or leans only as far as the contact makes necessary.
function line(c,K){
  const gx=c[0]-.176,gy=c[1],gz=c[2];let best=null;
  for(const crouch of [0,.12,.24,.34])for(const lean of [.1,.3,.5,.7,.9]){
    const back=-.28*Math.sin(lean),dv=1.003-crouch+.28*Math.cos(lean)-gy,across=.5*.5-dv*dv;
    const lunge=Math.max(-.30,Math.min(.13,gz-back+Math.sqrt(Math.max(0,across-gx*gx))));
    const d=Math.hypot(gx,dv,back+lunge-gz),cost=Math.abs(d-.5)+.05*crouch+.03*lean;
    if(!best||cost<best.cost)best={crouch,lean,lunge,cost};
  }
  return best;
}
// The pose of player i. s is simulation state, m mirrors x and z when the near player is
// player 1, t is simulation time and dt the frame time, which runs the reaction once the
// simulation has stopped. a remembers the stroke the player is in the middle of.
function pose(a,s,i,me,t,dt,m=1){
  const p=s.p[i],near=i===me,b=s.ball,toss=s.phase==='toss'&&s.server===i;
  // A contact in rig space: across, up from the floor, forward (negative). Heights in the
  // simulation count from the table surface, which stands .76 above the floor. The near player
  // stands a bat's width left of their paddle, so the bat hovers under the cursor.
  const off=near?-.365:.32;
  const local=(x,y,z)=>near?[m*x-(m*p.x+off),y+.76,m*z-ROOT]:[m*(p.x-x)+off,y+.76,-ROOT-m*z];
  const done=s.phase==='point'||s.phase==='over';
  if(a.hit==null){a.hit=-10;a.swing=-10;a.pt=0}
  a.pt=done?a.pt+dt:0;
  if(!done){
    if(a.hit!==p.hit)for(const e of s.events)if(e.type==='hit'&&e.i===i&&e.at===p.hit){
      a.hit=p.hit;
      // On an edge contact the ball is off the bat's centre. Do not pull
      // the whole arm sideways to manufacture a visually perfect hit.
      const cx=p.feel?.at===p.hit?e.x-p.feel.mm*(i?-1:1)*.0007:e.x;
      a.c=local(cx,e.y,e.z);
      // A ball that arrived without a swing of this player's own was blocked or served.
      a.tech=e.kind||(s.rally===1?'serve':POSE[p.tech]?p.tech:'push');
      a.swing=p.hit-POSE[a.tech].dur;
    }
    if(p.swing>=0&&p.swing!==a.swing){a.swing=p.swing;a.tech=POSE[p.tech]?p.tech:'drive'}
  }
  const K=toss?POSE.serve:POSE[a.tech]||POSE.drive;
  const swing=toss?s.time-s.age:a.swing;
  const armed=swing>=0&&a.hit<swing,peak=swing+(Spin.LEAD[a.tech]||.1);
  const arrive=p.due&&p.due<=peak+.14?p.due:peak;
  const due=toss?(p.due||t+9):armed?arrive:a.hit>=swing&&swing>=0?a.hit:-9;
  const contact=c=>{
    const bat=K.hit.bat.slice();
    bat[1]-=p.slice*(i?-1:1)*.23;
    const blade=new T.Vector3(0,.155,0).applyEuler(new T.Euler(...bat));
    const hand=[c[0]-blade.x,c[1]-blade.y,c[2]-blade.z+.022];
    return {...K.hit,bat,...line(hand,K),hand}
  };
  // Before the ball is struck the contact is a forecast: a serve falls back to its toss
  // point, a rally ball is rolled on to the predicted contact.
  const forecast=()=>{
    if(toss)return local(b.x,.303,b.z);
    const mark=Spin.intercept(s,a.tech);
    if(mark)return local(p.x,mark.y,mark.z);
    const c={...b};for(let n=Math.min(100,Math.ceil((due-t)/Spin.DT));n>0;n--)Spin.advance(c,Spin.DT);
    return local(p.x,Math.max(.09,c.y),c.z);
  };
  const age=t-swing;
  let out;
  if(done)out=mix(READY,s.winner===i?WIN:s.winner===1-i?LOSE:READY,ease(Math.min(1,a.pt/.3)));
  else if(due<0)out=Object.assign({},READY,{crouch:READY.crouch+.006*Math.sin(t*2.1)});
  else{
    const struck=!toss&&a.hit>=swing&&swing>=0,hit=contact(struck?a.c||K.wind.hand:forecast());
    const wind=mix(READY,K.wind,ease(Math.min(1,age/.13))),follow=K.follow;
    if(t<due-K.dur)out=wind;
    else if(t<due)out=mix(wind,hit,ease((t-due+K.dur)/K.dur));
    else if(struck)out=t<due+.16?mix(hit,follow,ease((t-due)/.16)):mix(follow,READY,ease(Math.min(1,(t-due-.16)/.45)));
    else out=mix(hit,READY,ease(Math.min(1,(t-due)/.4)));
  }
  // The server holds the ball in the free hand until it is struck.
  if(s.server===i&&(s.phase==='ready'||toss)){
    const serveHand=local(b.x,Math.min(.29,b.y)-.062,b.z);
    const r=toss?Math.min(1,s.age*4):0;
    out.free=serveHand.map((x,j)=>x+(READY.free[j]-x)*r);
    out.crouch+=.024*(1-r);out.twist-=.68*(1-r);
    if(!toss){out.hand=[.50,.93,-.13];out.bat=[.32,pi-.25,.78]}
  }
  // Feet trail the movement and split into a step.
  const lag=Math.max(-.13,Math.min(.13,-p.dx*.04*(i?-1:1))),split=Math.min(.07,Math.abs(p.dx)*.02);
  out.step=[lag+split,lag-split];
  if(!done&&!toss&&s.phase==='live'&&(due<0||t-due>.24)){
    const run=Math.min(1,Math.abs(p.dx)*.43),phase=t*18+i*2;
    out.side=lag*.62;out.crouch+=.033*run*Math.cos(phase*2);
    out.step[0]+=.096*run*Math.sin(phase);out.step[1]-=.096*run*Math.sin(phase);
    out.twist+=.06*run*Math.sin(phase);
  }
  // Counterbalance the moving hand. Leave all contact targets unchanged.
  if(!done&&!toss&&s.phase==='live'){
    const reach=Math.min(1,Math.abs(out.hand[0]-.37)*2+Math.abs(out.hand[2]+.32));
    out.free=[out.free[0]-.105*reach,out.free[1]+reach*.075,out.free[2]+.17*reach];
  }
  out.look=new T.Vector3(m*b.x,b.y,m*b.z);
  if(s.phase==='ready'&&s.server!==i){
    out.look.set(0,.94,near?-4:4);
    out.lean=.1;out.free=[-.435,1.09,-.2];out.hand=[.423,1.07,-.265];
    out.bat=[.185,pi-.15,.53]
  }
  return out;
}
root.Rig={create,apply,pose,POSE,READY,ROOT};
})(window);
