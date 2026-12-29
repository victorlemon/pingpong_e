const fs=require('fs'),path=require('path'),vm=require('vm');
const scope={console,THREE:require(path.join(__dirname,'dist/three.js')),document:{createElement(){return {getContext(){const p=new Proxy(()=>p,{get:()=>p});return p}}}}};
scope.window=scope;vm.createContext(scope);
for(let f of ['engine','mascot','rig'])vm.runInContext(fs.readFileSync(path.join(__dirname,'dist',f+'.js'),'utf8'),scope);
for(let i=0;i<2;i++){
const rig=scope.Rig.create({own:!i});
for(let tech of ['drive','loop','chop','smash','drop','lob','flick','push','serve']){
 let m=new scope.Spin.Match(-1,i),sg=i?-1:1;m.s.server=i;
 if(tech==='serve'){m.ready();m.input(i,{swing:true});}
 else{Object.assign(m.s,{time:1,phase:'live',hitter:1-i,rally:4,bounce:1});Object.assign(m.s.ball,{x:.03*sg,z:.94*sg,y:tech==='smash'?.49:.26,vy:.55,vz:3*sg});m.input(i,{swing:true,tech});}
 let a={},checked=false;
 for(let n=0;n<160;n++){
   m.step(scope.Spin.DT);const s=m.s;
   let p=scope.Rig.pose(a,s,i,0,s.time,scope.Spin.DT,1);
   rig.root.position.set(i?.32:-.365,-.76,sg*scope.Rig.ROOT);rig.root.rotation.y=i?Math.PI:0;
   scope.Rig.apply(rig,p);
   if(s.p[i].hit>=0){
    const v=new scope.THREE.Vector3();rig.bat.children[0].getWorldPosition(v);
    const delta=v.distanceTo(s.ball);console.log(i,tech,s.kind,Math.round(delta*1000)+' mm');
    checked=true;if(!isFinite(delta)||delta>.054||s.kind!==tech)process.exitCode=1;
    break
   }
 }
 if(!checked)throw Error('No contact: '+tech);
}
}
