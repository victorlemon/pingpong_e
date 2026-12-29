(function(){
'use strict';
const $=id=>document.getElementById(id);
const icon=id=>'<svg aria-hidden="true"><use href="#ic-'+id+'"/></svg>';
const button=(id,label,style='primary')=>'<button class="btn '+style+'" id="'+id+'">'+label+'</button>';
const escape=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const modal=$('modal'),can=$('arena'),content=$('content');
const store={read(k){try{return localStorage.getItem('spin.'+k)}catch{}},put(k,v){try{localStorage.setItem('spin.'+k,v)}catch{}}};
let report={};
let sound=store.read('sound')!=='off',audio,toastTimer,online=false;
let room=null,local=null,state=null,me=0,menu='',closeAction,lag=null,waiting=false,paused=false,started=false,lastEvent=0,level=Number(store.read('level'))||0;
// How wide the bat catches, either side of its middle. Casual play only; training is fixed.
// An unreadable or missing saved choice falls back to the middle width, not to level 0.
const catches=[Spin.FACE,Spin.CATCH,Spin.CATCH_MAX],catchNames=['标准','宽松','更大'];
const savedCatch=store.read('catch');
let catchLevel=savedCatch!==null&&savedCatch!==undefined&&catches[Number(savedCatch)]?Number(savedCatch):1;
// The width last sent to the engine; a change made while paused goes out on the next frame.
let sentFace=0;
let x=0,shownX=0,lastInput=-1,when=performance.now(),snapshotAt=when,simAt=when;
const touch=matchMedia('(pointer:coarse)').matches;
const levels=['入门','进阶','挑战'];
if(![0,1,2].includes(level))level=0;
function syncMenu(){
 for(let i=0;i<3;i++)$('lv'+i).setAttribute('aria-pressed',String(level===i));
}
for(let i=0;i<3;i++)$('lv'+i).onclick=()=>{level=i;store.put('level',i);syncMenu()};
syncMenu();
const pending=Network.check().then(ok=>{
 online=ok;$('directHost').hidden=!ok;$('connection').textContent=ok?'房间服务已连接':'好友直连模式';
 if(ok&&/^\d{6}$/.test(location.hash.slice(1)))joinCode(location.hash.slice(1))
});
function set(el,v){if(el.textContent!==v)el.textContent=v}
function popup(label,title,body,onclose,kind='panel'){
 closeAction=onclose;menu=kind;$('title').textContent=title;$('label').textContent=label;
 content.innerHTML=body+'<p id="error" class="warn" role="alert"></p>';
 $('close').hidden=false;
 if(!modal.open)modal.showModal();
 modal.scrollTop=0;
}
function hide(){if(modal.open)modal.close();menu='';closeAction=null;if(started)can.focus({preventScroll:true})}
function close(){let fn=closeAction;hide();fn?.()}
function err(t){if($('error'))$('error').textContent=t}
function toast(t){$('toast').textContent=t;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2100)}
$('close').onclick=close;
modal.oncancel=e=>{e.preventDefault();close()};
modal.onclick=e=>{if(e.target===modal&&$('close').hidden===false)close()};
async function copy(v,id){
 let ok=false;
 try{await navigator.clipboard.writeText(v);ok=true}catch{
   const a=document.createElement('textarea');a.style.position='fixed';a.style.opacity=0;modal.append(a);
   a.value=v;a.select();try{ok=document.execCommand('copy')}catch{}a.remove()
 }
 const b=$(id);if(!b)return;
 if(!ok)return err('请长按或选中文本手动复制');
 const old=b.innerHTML;b.textContent='已复制';setTimeout(()=>{if(b.isConnected)b.innerHTML=old},1600)
}

const audioScene=SpinSound;
let sudden=false,showTime=null,showEnded=false,invite=false;
for(const k of Object.keys(audioScene.gains)){
 const v=store.read('gain.'+k);
 if(v!=null&&Number.isFinite(+v))audioScene.level(k,+v);
}
audioScene.enable(sound);
function unlock(){
 if(!sound)return;
 try{
  if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();audioScene.init(audio)}
  if(audio.state==='suspended')audio.resume().catch(()=>{})
 }catch{}
}
function switchSound(flag){
 sound=flag;store.put('sound',flag?'on':'off');audioScene.enable(flag);soundIcon();unlock()
}
function mixing(back){
 const row=(key,name)=>'<label class="channel">'+name+'<input id="vol'+key+'" type="range" min="0" max="100" value="'+Math.round(audioScene.gains[key]*100)+'"><output id="pct'+key+'">'+Math.round(audioScene.gains[key]*100)+'%</output></label>';
 popup('SOUND CHECK','场边调音台',
  row('music','音乐')+row('court','击球')+row('fans','看台')+row('voice','角色')+
  '<p class="samplesTitle">点击试听，试听会打开声音</p><div class="sounds">'+
  ['击球声','欢呼声','肥嘟嘟','奶蛙','背景音乐'].map((v,i)=>'<button id="play'+i+'">▷ '+v+'</button>').join('')+'</div>'+
  button('doneMix','完成'),()=>{audioScene.stop();back?.()});
 for(const k of Object.keys(audioScene.gains)){
  const el=$('vol'+k);el.oninput=()=>{const v=Number(el.value);audioScene.level(k,v/100);store.put('gain.'+k,v/100);$('pct'+k).textContent=v+'%'};
 }
 ['court','fans','roo','frog','music'].forEach((k,i)=>$('play'+i).onclick=()=>{switchSound(true);audioScene.preview(k)});
 $('doneMix').onclick=close
}
$('mixing').onclick=()=>mixing();
function soundIcon(){
 $('sound').innerHTML=icon(sound?'vol':'off');
 $('sound').title=sound?'关闭音效':'开启音效';$('sound').setAttribute('aria-label',$('sound').title);
}
soundIcon();
$('sound').onclick=()=>{switchSound(!sound)};
document.addEventListener('pointerdown',unlock,{passive:true});
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
 catch{toast('此浏览器暂不支持网页全屏')}
};
document.addEventListener('fullscreenchange',()=>{
 $('full').innerHTML=icon(document.fullscreenElement?'min':'max');
 $('full').title=document.fullscreenElement?'退出全屏':'全屏';$('full').setAttribute('aria-label',$('full').title)
});
$('how').onclick=()=>help();
function help(back){
 popup('HOW TO PLAY','玩法说明',
 '<p><b>赛点挑战</b>　从 10 平开打，先领先两分获胜。每人发一球，平分后继续。</p>'+
 '<p><b>发球</b>　比分旁的黄点代表发球权。点击球台或按空格抛球，球拍会在球下降时击出。</p>'+
 '<p><b>站位</b>　鼠标移动或按 A / D 横移，短按微调。让白色三角对准球台近端的圆环。黄色圈是球的落台点。</p>'+
 '<p><b>回球</b>　辅助模式不挥拍时，只要来球落在球拍的接球范围内就会自动挡回，球台近端的那条亮带就是范围。想主动发力时，跟随节奏条，在白线进入绿色区域时按下鼠标左键或空格。</p>'+
 '<p><b>接球范围</b>　球拍左右各能接到多远的球。范围越大越容易接，定点训练固定为标准。</p>'+
 '<div id="catches" role="group" aria-label="接球范围">'+catches.map((c,i)=>'<button data-catch="'+i+'" class="'+(catchLevel===i?'selected':'')+'">'+catchNames[i]+' · '+Math.round(c*100)+' cm</button>').join('')+'</div>'+
 '<p><b>练时机</b>　挥拍越接近「正中拍心」，球越快、落点越深。「定点训练」每次来球都相同，并用节奏条和提示帮你练同一个球，那里每一球都要自己挥拍。</p>'+
 '<p><b>手机</b>　横滑走位，辅助模式可自动挡球。想发力时轻点球台或右侧「挥拍」按钮，也可一根手指移动、另一根同时点。</p>'+
 '<p><b>选招</b>　用数字 1–8 或下方按钮切换。高球选 4 扣杀，台内短球选 6 挑打。</p>'+
 '<p><b>控制旋转</b>　按住鼠标右键或手机挥拍按钮上拉、下切、横扫，松开出手。键盘按住 W / S 加上旋或下旋，Q / E 向左或右打侧旋，再按空格。</p>'+
 '<p><b>视角</b>　点相机或按 C 切换跟随和球拍视角。单人赛按 P 暂停或继续，可调整陪练难度。</p>'+
 '<p><b>计分</b>　先到 11 分且领先 2 分获胜。每 2 分换发，10 平后每分换发。发球擦网并正确落台时重发。</p>'+
 button('ok','知道了'),back);
 $('catches').onclick=e=>{
  const i=Number(e.target.dataset.catch);if(!catches[i])return;
  catchLevel=i;store.put('catch',i);
  for(const b of $('catches').children)b.classList.toggle('selected',Number(b.dataset.catch)===i);
 };
 $('ok').onclick=close
}
function clearShow(){
 showTime=null;showEnded=false;invite=false;audioScene.stop(true);$('podium').hidden=true;document.body.classList.remove('finale')
}
function home(){
 clearShow();
 const old=room;room=null;old?.close();local=null;state=null;started=false;paused=false;waiting=false;me=0;lastEvent=0;lag=null;
 input.release();x=shownX=0;hide();
 document.body.classList.remove('playing');$('play').hidden=true;$('home').hidden=false;
 if(location.hash)try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
}
function start(){
 clearShow();unlock();
 clearTimeout(toastTimer);$('toast').classList.remove('show');
 report={clean:0,speed:0,run:0,best:0};
 started=true;waiting=paused=false;lastEvent=0;x=shownX=0;lastInput=-1;input.reset();Court.reset();
 $('home').hidden=true;$('play').hidden=false;$('pause').hidden=!local;document.body.classList.add('playing');hide();
 $('board').classList.toggle('versus',!state?.drill);
 $('lhs').querySelector('span').textContent=state?.drill?'上台':SpinMascots.roster[me].name;
 $('rhs').querySelector('span').textContent=state?.drill?'失误':SpinMascots.roster[1-me].name;$('notice').hidden=true;
 Court.resize();if(Court.mode==='flat')toast('已启用轻量球拍视角');simAt=when=performance.now();can.focus({preventScroll:true})
}
function practice(){
 me=0;local=new Spin.Match(level);if(sudden){local.s.score=[10,10];local.ready()}state=local.s;state.assist=true;syncMenu();start()
}
$('practice').onclick=()=>{sudden=false;practice()};
$('deuce').onclick=()=>{sudden=true;practice()};
function drill(){
 sudden=false;me=0;local=new Spin.Match(-1,1,Math.random,true);state=local.s;start()
}
$('drill').onclick=drill;
function pause(){
 if(!local||state.phase==='over')return;
 paused=true;input.release();audioScene.stop();
 if(state.drill){
   popup('TRAINING','定点训练','<p class="center">本轮最高连中 '+report.best+' 球 · 正中拍心 '+report.clean+' 次</p><p>每次来球相同。先让白色三角对准青色圆环，再等白线进入绿色区域挥拍。试试只改变出手时间，比较落点。</p>'+button('continue','继续训练')+button('reset','清空记录','light')+'<div class="links"><button class="text" id="rules">玩法说明</button><button class="text" id="soundPanel">声音设置</button></div>',()=>{paused=false;simAt=when=performance.now()},'pause');
   $('soundPanel').onclick=()=>mixing(pause);$('rules').onclick=()=>help(pause);$('continue').onclick=close;$('reset').onclick=drill;
   return
 }
 popup('SINGLE MATCH','比赛暂停','<p>更换陪练难度会重新开局。</p><div id="levels">'+levels.map((s,i)=>'<button data-level="'+i+'" class="'+(level===i?'selected':'')+'">'+s+'</button>').join('')+'</div>'+button('continue','继续比赛')+button('reset','重新开局','light')+'<div class="links"><button class="text" id="rules">玩法说明</button><button class="text" id="soundPanel">声音设置</button></div>',()=>{paused=false;simAt=when=performance.now()},'pause');
 $('levels').onclick=e=>{if(e.target.dataset.level==null)return;let n=+e.target.dataset.level;if(n===level)return;level=n;store.put('level',level);practice()};
 $('soundPanel').onclick=()=>mixing(pause);$('rules').onclick=()=>help(pause);$('continue').onclick=close;$('reset').onclick=practice
}
$('pause').onclick=pause;
$('exit').onclick=()=>{
 if(local){input.release();audioScene.stop()}
 if(local)paused=true;
 popup('LEAVE MATCH','退出本局？','<p>'+(local?'本局进度不会保留。':'退出后将关闭双方的房间。联机对战期间比赛会继续进行。')+'</p>'+button('out','返回大厅')+button('stay','继续比赛','light'),()=>{paused=false;simAt=when=performance.now()});
 $('out').onclick=home;$('stay').onclick=close
};
function finishShow(){
 if(!state||state.phase!=='over'||showEnded)return;
 showEnded=true;$('podium').hidden=true;audioScene.stop();result(state)
}
$('skip').onclick=finishShow;
function podium(s){
 if(showEnded)return;
 if(showTime===null){
  showTime=performance.now();input.release();hide();
  document.body.classList.add('finale');$('podium').hidden=false;
  set($('champ'),SpinMascots.roster[s.winner].name+'  获胜');
 }
 if(performance.now()-showTime>5350)finishShow()
}
function result(s){
 popup('MATCH RESULT',s.winner===me?'你赢了！':'惜败一局',
 '<p class="result"><em>'+Number(s.score[me])+'</em> : '+Number(s.score[1-me])+'</p><p class="center">最长回合 '+Number(s.best)+' 拍</p><div class="summary"><div>最快球速<strong>'+report.speed+' <small>km/h</small></strong></div><div>正中拍心<strong>'+report.clean+'</strong></div><div>扣杀次数<strong>'+Number(s.smash[me])+'</strong></div><div>扣杀得分<strong>'+Number(s.ace[me])+'</strong></div></div>'+button('again','再来一局')+button('back','返回大厅','light'),home,'over');
 if(invite)$('again').textContent='对手已邀请再战';
 $('again').onclick=()=>{
  if(local)return practice();
  room?.send({type:'again'});$('again').disabled=true;$('again').textContent='等待对手同意…'
 };
 $('back').onclick=home
}
function getRoom(){
 const r=new Network.Room(d=>{
   if(room!==r)return;
   if(d.type==='error'||d.type==='left'){
     const msg=d.type==='left'?'对手已离开房间':d.message;
     home();popup('SPIN','连接已结束','<p>'+escape(msg)+'</p>'+button('dismiss','返回大厅'),home);$('dismiss').onclick=close
   }else if(d.type==='welcome'){
     me=d.side;if(me===0&&!started)lobby(d)
   }else if(d.type==='state'){
     me=r.side;
     if(!started||(state?.phase==='over'&&d.s.phase!=='over')){state=d.s;start()}
     waiting=false;state=d.s;snapshotAt=performance.now();
   }else if(d.type==='wait'){
     waiting=true;audioScene.stop();
     if(!started)err('连接中断，正在尝试恢复…')
   }else if(d.type==='latency'){lag=d.value}
   else if(d.type==='again'&&d.i!==me){invite=true;if($('again')&&!$('again').disabled)$('again').textContent='对手已邀请再战'}
 });
 room=r;return r
}
function lobby(d){
 let u=new URL(location.href);u.hash=d.code;
 if(d.lan)u.hostname=d.lan;
 popup('ONLINE  /  1V1','等待好友加入','<p>把房间号或邀请链接发给好友。</p><div class="number">'+escape(d.code)+'</div>'+button('copyLink',icon('copy')+'复制邀请链接')+button('copyCode','复制房间号','light')+'<p class="small">'+(d.loopback?'本机模式仅支持在同一台电脑上打开两个窗口。局域网对战请使用「启动游戏.cmd」。':d.lan?'同一局域网的好友可使用邀请链接。跨网络游玩可在大厅选择好友直连。':'好友在同一站点输入房间号即可加入。')+'</p><p class="small invite">'+escape(u.href)+'</p>',home,'lobby');
 $('copyLink').onclick=()=>copy(u.href,'copyLink');$('copyCode').onclick=()=>copy(d.code,'copyCode')
}
function joinCode(code=''){
 popup('ONLINE  /  1V1','加入房间','<p>输入好友分享的 6 位房间号。</p><input id="code" aria-label="房间号" type="text" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="6 位房间号">'+button('enter','加入房间')+'<button id="alt" class="text">使用好友直连邀请码</button>',home);
 const field=$('code');field.value=code;field.focus();
 field.oninput=()=>{field.value=field.value.replace(/\D/g,'');err('')};
 field.onkeydown=e=>{if(e.key==='Enter')$('enter').click()};
 $('enter').onclick=()=>{
   if(!/^\d{6}$/.test(field.value))return err('请输入 6 位数字');
   $('enter').disabled=true;$('enter').textContent='正在加入…';$('alt').hidden=true;getRoom().connect(field.value)
 };$('alt').onclick=()=>direct(false)
}
function direct(host){
 if(room){room.close();room=null}
 const r=getRoom();
 const msg='<p class="small">点对点连接会向对方透露网络地址。仅与信任的好友交换连接码，双方请保持页面打开。</p>';
 const box=(id,label)=>'<textarea id="'+id+'" aria-label="'+label+'" placeholder="'+label+'" autocomplete="off" spellcheck="false" maxlength="24000"></textarea>';
 if(host){
   popup('DIRECT  /  1V1','创建直连房间','<p>正在生成邀请，约需几秒…</p>'+msg,home);
   r.direct().then(code=>{
     if(room!==r||started)return;
     popup('DIRECT  /  1V1','邀请好友','<p>① 将邀请码发给好友。对方打开游戏，选择「加入房间」并粘贴。</p>'+box('invite','邀请码')+button('share','复制邀请码','light')+'<p>② 把好友发回的应答码粘贴到这里。</p>'+box('answer','粘贴应答码')+button('pair','连接并开局')+msg,home);
     $('invite').value=code;$('invite').readOnly=true;$('share').onclick=()=>copy(code,'share');
     $('pair').onclick=async()=>{
       try{await r.answer($('answer').value);if($('pair')){$('pair').disabled=true;$('pair').textContent='正在连接…';err('')}}
       catch{err('应答码无效，请粘贴好友发来的完整应答码')}
     }
   }).catch(e=>{if(room===r){$('content').querySelector('p').textContent='无法建立直连，请使用房间服务。';err(e.message)}})
 }else{
   popup('DIRECT  /  1V1','加入直连房间','<p>粘贴房主发来的 SPIN1 邀请码。</p>'+box('invite','粘贴邀请码')+button('make','生成应答码')+msg,home);
   $('make').onclick=async()=>{
     if(!$('invite').value.trim().startsWith('SPIN1-'))return err('请粘贴以 SPIN1- 开头的完整邀请码');
     $('make').disabled=true;$('make').textContent='正在生成…';
     try{
       const code=await r.direct($('invite').value);if(room!==r||started)return;
       popup('DIRECT  /  1V1','发回应答码','<p>将应答码发给房主。对方粘贴并确认后，会自动开始对战。</p>'+box('reply','应答码')+button('share','复制应答码')+msg,home);
       $('reply').value=code;$('reply').readOnly=true;$('share').onclick=()=>copy(code,'share')
     }catch{if(room===r){direct(false);err('邀请码无效或当前网络不支持直连')}}
   }
 }
}
$('create').onclick=async()=>{
 await pending;if(!online)return direct(true);
 popup('ONLINE  /  1V1','创建房间','<p>正在连接房间服务…</p>',home);getRoom().connect()
};
$('join').onclick=async()=>{await pending;online?joinCode():direct(false)};
$('directHost').onclick=()=>direct(true);
// Advance to the event timestamp before applying it. A pointer release must
// not take effect at the start of the previous animation frame.
function advanceLocal(now){
 if(!local||paused||waiting||now<=simAt)return;
 local.step(Math.min(.1,(now-simAt)/1000));simAt=now
}
function send(swing=false,spin=0,slice=0,power=.64,tech=''){
 if(!started||paused||waiting||!state||state.phase==='over')return;
 const now=performance.now();
 if(!local&&!swing&&now-lastInput<12)return;
 lastInput=now;
   const face=catches[catchLevel];
   const d=swing?{type:'input',x,swing,spin,slice,power,tech,rally:state.rally,face}:{type:'input',x,face};
   sentFace=face;
   if(local){advanceLocal(now);local.input(0,d)}else room?.send(d)
}
function camera(){
 if(Court.mode==='flat')return;
 Court.toggle();can.focus({preventScroll:true})
}
$('camera').onclick=camera;
const input=SpinControls.setup(can,{
 canPlay:()=>started&&!waiting&&!paused&&state?.phase!=='over',
 side:()=>me,state:()=>state,audio:unlock,pause,camera,
 move(pos){x=pos;send()},
 strike(spin,slice,power,tech){send(true,spin,slice,power,tech)}
});
window.addEventListener('pagehide',()=>{if(room?.tab)room.close()});

window.addEventListener('keydown',e=>{
 if(!e.repeat&&showTime!==null&&!showEnded&&['Space','Enter','Escape'].includes(e.code)){e.preventDefault();finishShow();return}
 if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
 if(!started&&!modal.open&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){Coast.choose(Coast.slot+(e.code==='ArrowRight'?1:-1));e.preventDefault()}
 if(!e.defaultPrevented&&paused&&menu==='pause'&&e.code==='KeyP'){e.preventDefault();close()}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)audioScene.stop();if(document.hidden&&local&&!paused&&!modal.open&&started)pause()});
window.addEventListener('resize',()=>{if(started)Court.resize()});
const place=(el,x,y)=>{el.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)'};
function coach(s){
 const p=s.p[me],dir=me?-1:1,incoming=s.phase==='live'&&s.hitter!==me&&!waiting;
 // Casual play asks only that the bat meets the ball; training also coaches the stroke.
 const casual=!!s.assist;
 const committed=p.swing>=0&&s.time-p.swing<=Spin.LEAD[p.tech]+.14;
 // A waiting bat blocks at the block plane, a stroke meets the ball at its own reach.
 const choice=input.selected();
 const block=casual&&Spin.intercept(s,'push');
 const tech=committed?p.tech:block?'push':Spin.intercept(s,choice)?choice:Spin.intercept(s,'flick')?'flick':choice;
 const goal=incoming&&Spin.intercept(s,tech);
 const mark=$('contact'),cursor=$('batMark'),meter=$('meter'),feel=$('feedback'),zone=$('batZone');
 const bat=local?p.x*dir:shownX;
 const display=s.phase==='live'||s.phase==='ready';
 // The width the engine is using for this player: the setting once it has reached the
 // authority, otherwise the casual default. Training is always the narrow width.
 const face=casual?Spin.clamp(p.face||Spin.CATCH,Spin.FACE,Spin.CATCH_MAX):Spin.FACE;
 cursor.hidden=!display||waiting;mark.hidden=meter.hidden=!goal;
 if(!casual)mark.style.width=mark.style.height='';
 meter.classList.toggle('plain',casual);
 // Casual play draws the catch width as a band under the bat marker. It lights up while
 // the incoming ball is going to land inside it.
 zone.hidden=!casual||!display||waiting;
 if(display){
   const [a,b]=Court.track(bat);
   // Pixels per metre along the guide line the markers sit on.
   const ppm=Court.track(1)[0]-Court.track(0)[0];
   place(cursor,a,b);
   if(!zone.hidden){
     const px=Math.max(14,2*face*ppm);
     place(zone,a,b);
     zone.style.width=Math.round(px)+'px';zone.style.height=Math.max(10,Math.round(px*.2))+'px';
   }
   // In casual play the ring is drawn the width that counts as well aimed.
   if(casual)mark.style.width=mark.style.height=Math.max(20,Math.round(2*face*.42*ppm))+'px';
 }
 // The band lights only while a ball is on its way to a spot inside it.
 zone.classList.toggle('on',!!(casual&&goal&&Math.abs(goal.x*dir-bat)<=face));
 if(goal){
   const error=goal.x*dir-bat,aligned=Math.abs(error)<=face*.42;
   const reachable=Math.abs(error)<=face;
   // Show the window at the expected arrival time on the authority.
   const eta=goal.at-state.time-(local?0:Spin.clamp((performance.now()-snapshotAt+(room?.host?0:lag||0))/1000,0,.15));
   const attack=Spin.intercept(s,choice);
   const gap=eta+(committed||!attack?0:attack.at-goal.at)-Spin.LEAD[committed?tech:choice],green=Math.abs(gap)<=Spin.SWEET;
   const [a,b]=Court.track(dir*goal.x);
   place(mark,a,b);
   mark.className=(aligned?'aligned ':'')+(green?'now':'');
   const act=committed;
   meter.className=(casual?'plain ':'')+(act?'armed':green&&reachable?'now':'');
   meter.style.setProperty('--progress',Spin.clamp((.32-gap)/.51*100,0,100)+'%');
   meter.style.setProperty('--zone',((.32-Spin.SWEET)/.51*100)+'%');
   meter.style.setProperty('--band',2*Spin.SWEET/.51*100+'%');
   // Casual play only says where to stand; the count-in belongs to training.
   let word='';
   if(act)word='已挥拍';
   else if(!reachable)word=error>0?'向右移 →':'← 向左移';
   else if(casual){
     if(s.rise?.[1]===0)word=choice==='flick'?(green?'挑打！':'准备挑打'):'短球 · 选 6 挑打';
     else if(s.rise?.[1]>=Spin.SMASH)word=choice==='smash'?(green?'扣杀！':'提前引拍'):'高球 · 选 4 扣杀';
     else if(gap<.26&&gap>-.08&&attack)word=green?'挥拍！':'准备发力';
     meter.classList.toggle('plain',!attack||gap>.32);
   }
   else if(s.rise?.[1]===0&&choice!=='flick'&&!attack)word=touch?'短球 · 选挑打':'短球 · 选 6 挑打';
   else if(s.rise?.[1]>=Spin.SMASH&&choice!=='smash'&&gap>.18)word=touch?'高球 · 选扣杀':'高球 · 选 4 扣杀';
   else if(!casual)word=green?'挥拍！':gap<0?'偏晚':gap<.20?'准备':s.rise?.[1]===0?'短球 · 等球':s.rise?.[1]>=Spin.SMASH?'高球 · 等球':'等球';
   set($('instruction'),touch?word.replace(/选 [46] /,'选'):word);
   // With nothing to say, the space above the dock goes back to the general tip.
   meter.hidden=!word;
 }
 const f=p.feel;
 // Casual play only celebrates a clean strike; coaching text belongs to training.
 feel.hidden=!f||(casual&&f.grade!=='clean')||!!goal||s.phase==='ready'||s.phase==='toss'||(!s.drill&&s.time-f.at>1.5);
 if(!feel.hidden){
   const timing=Math.abs(f.ms)<=Spin.SWEET*1000?'时机准':(f.ms>0?'早了 ':'晚了 ')+Math.abs(f.ms)+' ms';
   const pos=Math.abs(f.mm)<=face*.42*1000?'拍心':(f.mm>0?'拍偏左 ':'拍偏右 ')+Math.round(Math.abs(f.mm)/10)+' cm';
   feel.className=f.grade==='clean'?'clean':'';
   set(feel,f.grade==='miss'?f.hint:f.grade==='clean'?'正中拍心  ·  时机准':timing+'  ·  '+pos)
 }
}
function hud(s){
 set($('mine'),s.score[me]+'');set($('theirs'),s.score[1-me]+'');
 const drill=s.drill;coach(s);
 $('lhs').classList.toggle('serves',!drill&&s.server===me);$('rhs').classList.toggle('serves',!drill&&s.server!==me);
 const n=s.score[0]+s.score[1];
 set($('subboard'),drill?'定点训练  ·  '+(n?'上台率 '+Math.round(s.score[0]*100/n)+'% · 连中 '+report.run:'重复同一来球'):(local?(sudden?'赛点挑战 · ':'')+levels[level]+' · 辅助':room?.code?'房间 '+room.code:room?.tab?'同机对练':'好友直连')+(sudden&&local?'':'  ·  11 分制')+(!local&&lag!==null?'  ·  '+lag+' ms':''));
 const point=s.phase==='point';
 // When the point is ours the reason names what the opponent left undone; say it from
 // their side rather than quoting our own coaching.
 const theirs=s.hitter===me&&s.winner===me&&!drill;
 const reason=theirs?(s.reason.startsWith('短球')?'对方未接到短球':s.reason.startsWith('高球')?'对方没接住高球':'对方'+s.reason):s.reason;
 const text=waiting?'连接中断 · 等待重连':point?(s.winner<0||drill?reason:(s.winner===me?'你得分':'对方得分')+'  ·  '+reason):'';
 $('notice').hidden=!text;set($('notice'),text);
 let tip='';
 if(s.phase==='ready')tip=drill?(touch?'横滑对准圆环，绿区点挥拍':'对准圆环，绿区按空格'):(s.server===me?(touch?'轻点球台发球':'点击球台或按空格发球'):'等待对方发球');
 // The two balls a waiting bat cannot deal with: one that dies short, and one that
 // sails over it. Both are a prompt to choose a stroke and swing.
 const free=$('meter').hidden&&$('feedback').hidden;
 if(s.phase==='live'&&s.hitter!==me&&free&&s.rise){
   if(s.rise[1]>=Spin.SMASH)tip='高球机会 · 选 4 扣杀';
   else if(s.rise[1]===0)tip='台内短球 · 选 6 挑打';
 }
 if(s.phase==='live'&&s.hitter===me&&s.rally===1)tip=!s.assist?(touch?'横滑移动 · 绿区挥拍':'移动对准圆环 · 绿区按空格'):(touch?'横滑移动 · 想发力轻点挥拍':'移动对准来球 · 想发力按空格');

 const cue=!drill&&s.phase==='ready'&&Math.max(...s.score)>=10?(s.score[0]===s.score[1]?'平分':s.score[me]>s.score[1-me]?'你的局点':'对方局点'):'';
 $('cue').hidden=!cue;set($('cue'),cue);
 if(s.phase==='toss')tip='抛球中';
 if(point&&!drill&&s.winner>=0){
  const ace=s.kind==='smash'&&s.winner===s.hitter;
  if(ace||s.rally>=7)set($('notice'),(s.winner===me?'你':'对方')+(ace?'扣杀得分':'拿下 '+s.rally+' 拍对拉'))
 }
 set($('guide'),waiting||!free?'':touch?tip.replace(/选 [46] /,'选'):tip);
 set($('strike'),s.phase==='ready'&&s.server===me?'发球':'挥拍');
 set($('spin'),s.note&&s.hitter===me?s.note:s.shot?(s.hitter===me?'我方 · ':'对方 · ')+s.shot:'');set($('stats'),s.speed?s.speed+' km/h　·　'+s.rally+' 拍':'');
 if(s.phase==='over')podium(s)
}
function frame(t){
 requestAnimationFrame(frame);
 const elapsed=Math.max(0,(t-when)/1000),dt=Math.min(.05,elapsed);when=t;
 if(!started){if(!modal.open)Court.showcase(t/1000);return}
 if(paused||!state||showEnded)return;
 if(!waiting)input.update(dt,state,me);
 if(Math.abs(state.p[me].aim*(me?-1:1)-x)>.0001&&t-lastInput>14)send();
 if(catches[catchLevel]!==sentFace)send();
 advanceLocal(performance.now());
 if(!document.hidden&&!waiting&&state.phase!=='over')audioScene.music();
 let s=state;
 if(!local&&!waiting&&s.phase==='live'&&s.p[me].due!==0&&s.p[me].due-s.time>.065){
   const horizon=Math.min(.047,Math.max(0,(t-snapshotAt+(lag||0)*.38)/1000));
   const b={...s.ball};Spin.advance(b,horizon);
   if(b.y>=Spin.R)s={...s,ball:b,time:s.time+horizon}
 }
 shownX=Spin.moveX(shownX,x,dt);
 for(const e of s.events)if(e.n>lastEvent){
   if(e.type==='hit'&&e.i===me&&e.feel==='clean')report.clean++;
   if(e.type==='point'&&s.drill){report.run=e.i===me?report.run+1:0;report.best=Math.max(report.best,report.run)}
   if(!document.hidden&&s.time-e.at<.3)audioScene.event(e,s,me);lastEvent=e.n
 }
 if(s.hitter===me)report.speed=Math.max(report.speed,s.speed||0);
 Court.draw(s,me,local?null:shownX);
 hud(s)
}
requestAnimationFrame(frame)
})();

