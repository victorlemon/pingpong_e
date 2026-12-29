'use strict';
// Run the application loop, rig, camera, input and timing HUD without a display.
// DOM, drawing contexts and the GPU are replaced with small test doubles.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(__dirname+'/dist/'+f,'utf8');
const html=read('index.html');
function run(width,height,flat,phone){
 let now=0,render;
 const on={},nodes=new Map(),noop=()=>{};
 const ctx=new Proxy(()=>ctx,{get:()=>ctx});
 class Element{
  constructor(){
   this.children=[];this.style={setProperty(k,v){this[k]=v}};
   this.classList={add:noop,remove:noop,toggle:noop};
   this.dataset={};this.hidden=false
  }
  setAttribute(k,v){this[k]=v}
  setPointerCapture(){}
  appendChild(e){this.children.push(e)}
  focus(){}
  querySelector(){return this.sub||(this.sub=new Element)}
  getContext(k){return k==='2d'||!flat?ctx:null}
 }
 for(const [,name] of html.matchAll(/ id="([^"]+)"/g))nodes.set(name,new Element);
 const $=id=>nodes.get(id);
 const document={getElementById:$,createElement:()=>new Element,addEventListener:noop,querySelector:()=>null,body:new Element()};
 const T={...require('./dist/three.js'),WebGLRenderer:class{
   constructor(){this.shadowMap={}}
   setClearColor(){} setPixelRatio(){} setSize(){}
   render(scene,camera){scene.updateMatrixWorld();assert.ok(camera.position.toArray().every(Number.isFinite))}
 }};
 const env={localStorage:{getItem:k=>k==='spin.manual'?'on':null,setItem:()=>{}},console,Path2D:class{},THREE:T,document,location:{protocol:'file:',hash:''},innerWidth:width,innerHeight:height,devicePixelRatio:1,
   performance:{now:()=>now},requestAnimationFrame:f=>render=f,addEventListener:(k,f)=>{const last=on[k];on[k]=last?e=>{last(e);f(e)}:f},
   matchMedia:()=>({matches:phone}),setTimeout:noop,clearTimeout:noop};
 env.window=env;vm.createContext(env);
 for(const [,name] of html.matchAll(/<script src="([a-z]+.js)">/g)){
   if(name!=='three.js')vm.runInContext(read(name),env,{filename:name})
 }
 const frame=ms=>{now+=ms;render(now)};
 function key(code,down=true){on[down?'keydown':'keyup']({code,preventDefault(){this.defaultPrevented=true}})}
 const pointer=(name,x,y=300,id=1,node=$('arena'))=>node['onpointer'+name]({
   currentTarget:node,clientX:x,clientY:y,pointerType:phone?'touch':'mouse',pointerId:id,timeStamp:now,buttons:0,button:0
 });
 const roster=env.SpinMascots.roster;
 for(const i of [0,1]){
   const model=env.Rig.create({slot:i,own:i===0});
   assert.equal(roster[i].name,i?'奶蛙':'肥嘟嘟');
   assert.equal(model.body.name,roster[i].name);
   assert.equal(model.ears.length,i?0:2);
   assert.equal(!!model.tail,i===0);
   assert.equal(!!model.smile,i===1);
 }
 frame(40);
 key('ArrowRight');assert.equal(env.Coast.slot,1);
 key('ArrowLeft');assert.equal(env.Coast.slot,0);
 $('deuce').onclick();frame(10);
 assert.match($('subboard').textContent,/赛点挑战.*辅助/);
 $('practice').onclick();frame(10);
 assert.match($('subboard').textContent,/辅助/);
 now=0;
 $('drill').onclick();frame(10);
 assert.equal($('lhs').querySelector('span').textContent,'上台');
 assert.equal($('rhs').querySelector('span').textContent,'失误');
 assert.equal(env.Court.mode,flat?'flat':'player');
 if(!flat){
   for(const m of [true,false]){
     key('KeyC');key('KeyC',false);frame(10);assert.equal(env.Court.mode,m?'clear':'player');
     for(const x of [-.77,0,.4,.77]){
       const [a,b]=env.Court.track(x);
       assert.ok(Math.abs(env.Court.xAt(a)-x)<.0002);
       assert.ok(a>0&&a<width&&b>0&&b<height,[a,b,width,height].join(' '));
     }
   }
 }
 for(let i=0;i<55;i++)frame(17);
 assert.equal($('meter').hidden,false);
 assert.equal($('instruction').textContent,'向右移 →');
 const X=env.Court.track(.199)[0];
 if(phone){
   pointer('down',130);
   frame(45);pointer('move',130+Math.min(width*.344,height*.36)*.199);
 }else{
   key('KeyD');frame(33);key('KeyD',false);frame(20);
   assert.ok(parseFloat($('batMark').style.transform.split('(')[1])>env.Court.track(0)[0]);
   pointer('move',X)
 }
 while(now<1395)frame(Math.min(16,1395-now));
 assert.equal($('instruction').textContent,'挥拍！');
 if(phone){
   pointer('down',width-35,500,2,$('strike'));pointer('up',width-35,500,2,$('strike'));
   pointer('up',130+Math.min(width*.344,height*.36)*.199)
 }else if(flat){key('Space');key('Space',false)}
 else{pointer('down',X-180);pointer('up',X-180)}
 for(let i=0;i<10;i++)frame(17);
 assert.match($('feedback').textContent,/正中拍心/);
 for(let i=0;i<30;i++)frame(17);
 assert.equal($('mine').textContent,'1');assert.equal($('theirs').textContent,'0');
 assert.match($('subboard').textContent,/100%.*连中 1/);
 $('practice').onclick();frame(20);key('Space');key('Space',false);frame(20);
 assert.equal($('lhs').querySelector('span').textContent,'肥嘟嘟');
 assert.equal($('rhs').querySelector('span').textContent,'奶蛙');
 assert.equal($('guide').textContent,'抛球中');
 console.log('PASS simulated '+(phone?'touch':'desktop')+', '+(flat?'2D':'3D')+', '+width+'x'+height);
}
for(const flat of [true,false])for(const [w,h,t] of [[1280,720,false],[390,844,true],[844,390,true]])run(w,h,flat,t);
