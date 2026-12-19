'use strict';
const $=id=>document.getElementById(id), cv=$('arena'),g=cv.getContext('2d'),pi=Math.PI,T=2*pi;
const BUILD="rift-chapel18";
async function checkPreviewBuild(){
 if(typeof location==='undefined')return;
 const page=new URL(location.href);
 // Consume the one-hop marker even if the CDN returned stale HTML.
 if(page.searchParams.has('_rift')){
  page.searchParams.delete('_rift');
  history.replaceState(history.state,'',page.href);
  return;
 }
 const controller=new AbortController(),signal=controller.signal;
 const cancel=()=>controller.abort();
 const timer=setTimeout(cancel,3000);
 try{
  for(const event of ['pointerdown','keydown','click','pagehide'])
   addEventListener(event,cancel,{capture:true,signal});
  const manifest=new URL('build.json',page);
  manifest.searchParams.set('_',Date.now());
  const response=await fetch(manifest,{cache:'no-store',mode:'same-origin',redirect:'error',signal});
  if(!response.ok)return;
  const {build}=await response.json();
  const version=id=>typeof id==='string' && /^rift-[a-z]{1,16}([0-9]{2,4})$/.exec(id);
  const latest=version(build),current=version(BUILD);
  if(signal.aborted || !latest || !current || Number(latest[1])<=Number(current[1]))return;
  page.searchParams.set('v',build);
  page.searchParams.set('_rift',Date.now());
  location.replace(page.href);
 }finally{
  clearTimeout(timer);
  cancel();
 }
}
checkPreviewBuild().catch(()=>{}); // Offline or invalid manifest: keep the current page.
const audio=(()=>{
 let ctx,noise,muted=false,lastShot=-99;
 try{muted=localStorage.getItem('newgame.rift.audio')==='mute';}catch{}
 function unlock(){
   try{
    const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return;
    if(!ctx){ctx=new Audio();noise=ctx.createBuffer(1,Math.floor(ctx.sampleRate*.19),ctx.sampleRate);const a=noise.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;}
    if(!muted&&ctx.state==='suspended')ctx.resume().catch(()=>{});
   }catch{}
 }
 function shot(heavy){
   if(!ctx||muted||ctx.state!=='running')return;const t=ctx.currentTime;if(!heavy&&t-lastShot<.11)return;lastShot=t;
   function snap(delay,hz,end,peak,len){
    const at=t+delay,src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),g=ctx.createGain();
    src.buffer=noise;filter.type='bandpass';
    filter.frequency.setValueAtTime(hz,at);filter.frequency.exponentialRampToValueAtTime(end,at+len);
    g.gain.setValueAtTime(peak,at);g.gain.exponentialRampToValueAtTime(.001,at+len);
    src.connect(filter).connect(g).connect(ctx.destination);src.start(at);src.stop(at+len);
   }
   snap(0,heavy?4100:5600,heavy?720:1800,heavy?.25:.13,heavy?.065:.032);
   const kick=ctx.createOscillator(),body=ctx.createGain(),at=t+.003,len=heavy?.17:.055;
   kick.type=heavy?'triangle':'sine';
   kick.frequency.setValueAtTime(heavy?165:320,at);kick.frequency.exponentialRampToValueAtTime(heavy?48:112,at+len*.55);
   body.gain.setValueAtTime(heavy?.17:.09,at);body.gain.exponentialRampToValueAtTime(.001,at+len);
   kick.connect(body).connect(ctx.destination);kick.start(at);kick.stop(at+len);
   if(heavy){snap(.098,2600,1300,.078,.021);snap(.131,4800,2900,.052,.016);}
 }
 function render(){const el=$('audio');el.textContent=muted?'소리 끔':'소리 켬';el.setAttribute('aria-pressed',String(!muted));}
 function toggle(){muted=!muted;try{localStorage.setItem('newgame.rift.audio',muted?'mute':'on');}catch{}if(!muted){unlock();shot(true);}render();}
 let lastImpact=-99;
 function thud(heavy,round=false){
  if(!ctx||muted||ctx.state!=='running')return;const t=ctx.currentTime;if(t-lastImpact<.085)return;lastImpact=t;
  const o=ctx.createOscillator(),v=ctx.createGain();o.type=heavy?'triangle':'sine';
  o.frequency.setValueAtTime(round?940:heavy?178:230,t);o.frequency.exponentialRampToValueAtTime(round?510:heavy?67:110,t+(round?.027:.065));
  v.gain.setValueAtTime(round?.042:heavy?.18:.085,t);v.gain.exponentialRampToValueAtTime(.001,t+(round?.036:.086));o.connect(v).connect(ctx.destination);o.start(t);o.stop(t+.092);
 }
 return {unlock,shot,thud,toggle,render};
})();
const kit={
 great:{name:'전사 · 대검',hp:110,spd:194,auto:0.83,skill:'파고들기',cd:4.8,color:'#ff9a80'},
 shield:{name:'전사 · 검방',hp:124,spd:174,auto:0.74,skill:'방패 올리기',cd:4.2,color:'#83debd'},
 bow:{name:'총술사',hp:91,spd:201,auto:0.46,skill:'관통 사격',cd:4.3,color:'#b9c7ff'}
};
const items={
 great:[{id:'wide',name:'핏빛 대검',skill:'핏빛 돌진',finish:'핏빛 회전',desc:'더 넓은 회전 베기로 무리를 쓸어버립니다.',atk:[4,9],hp:[0,3]},
        {id:'quick',name:'번개 대검',skill:'번개 돌진',finish:'번개 가르기',desc:'재사용이 빠르고, 마무리가 전방으로 두 번 이어집니다.',atk:[2,6],hp:[1,5]}],
 shield:[{id:'heal',name:'수호 검방',skill:'치유 방벽',desc:'정면 방어에 성공하면 체력을 더 많이 회복합니다.',atk:[1,5],hp:[10,18]},
         {id:'guard',name:'성문 검방',skill:'성문 방패',desc:'더 넓은 각도를 막고 주변 적을 밀어냅니다.',atk:[2,6],hp:[6,12]}],
 bow:[{id:'pierce',name:'철갑 소총',skill:'철갑 관통탄',desc:'멀리 날아가는 철갑탄이 열 마리까지 관통합니다.',atk:[4,9],hp:[0,3]},
      {id:'frost',name:'서리 소총',skill:'서리 파열탄',desc:'관통탄에 맞은 적의 이동 속도를 잠시 늦춥니다.',atk:[2,7],hp:[3,8]}]
};
const model=Object.fromEntries(Object.entries(items).flatMap(([k,arr])=>arr.map(v=>[v.id,{...v,k}])));
const bagKey='newgame.rift.alpha.gear.v1';
let bag,best;
const camp={x:670,y:604,r:62};
const inCamp=()=>!!s&&Math.hypot(s.p.x-camp.x,s.p.y-camp.y)<=camp.r;
function reloadGear(){
 bag={list:[],eq:{},coins:0};
 best={};
 try{best=JSON.parse(RiftStore.getItem('newgame.rift.alpha.best')||'{}')||{}}catch{}
try {
 const raw=JSON.parse(RiftStore.getItem(bagKey)||'null');
 if(Number.isSafeInteger(raw?.coins)&&raw.coins>=0)bag.coins=raw.coins;
 if(Array.isArray(raw?.list)){
   bag.list=raw.list.filter(i=>typeof i?.uid==='string'&&Object.hasOwn(model,i.id)&&Number.isInteger(i.power)&&i.power>=model[i.id].atk[0]&&i.power<=model[i.id].atk[1]&&Number.isInteger(i.life)&&i.life>=model[i.id].hp[0]&&i.life<=model[i.id].hp[1]&&(i.rank==null||(Number.isInteger(i.req)&&i.req>=1&&i.req<=99&&Hunt.validOptions(i.options,i.rank)))).slice(0,40);
   for(const k of Object.keys(items))if(bag.list.some(i=>i.uid===raw.eq?.[k]&&model[i.id].k===k))bag.eq[k]=raw.eq[k];
 }
}catch{}
}
reloadGear();
function saveGear(){try{RiftStore.setItem(bagKey,JSON.stringify(bag))}catch{}}
function equipped(){return s?.equipped||null;}
function wornWeapon(k){
 return bag.list.find(i=>i.uid===bag.eq[k]&&(i.req||1)<=Hunt.stat.lv)||null;
}
function refreshGear(){
 const p=s.p, next=wornWeapon(s.k);
 const oldMax=p.max;s.equipped=next;p.max=s.d.hp+s.lifeBonus+(next?.life||0)+(globalThis.rpgReady?RPG.attrib().hp:0);
 p.hp=bound(p.hp+Math.max(0,p.max-oldMax),0,p.max);s.equipped=next;s.gear=next?.id||null;s.gearName=next?model[next.id].name+' · '+model[next.id].skill:null;
}
function rollDrop(e){
 const arr=items[s.k], t=arr[Math.floor(s.rng()*arr.length)];
 const roll=([l,h])=>l+Math.floor(s.rng()*(h-l+1));
 const req=Hunt.levelFor(s.hunt),rank=Hunt.rank(s.hunt,e.type);s.drops.push({x:e.x,y:e.y, item:{id:t.id,uid:Date.now().toString(36)+'-'+(++serial).toString(36),power:roll(t.atk),life:roll(t.hp),req,rank,options:Hunt.roll(rank,req,['power'])}});
}
let serial=0;
function grab(){
 const p=s.p;if(bag.list.length>=40)return;
 for(let i=s.drops.length-1;i>=0;i--){
  if(bag.list.length>=40)break;
  const drop=s.drops[i];if(gap(p,drop)>27)continue;
  s.drops.splice(i,1);bag.list.unshift(drop.item);s.lootCount++;saveGear();
  const x=drop.item;notice('획득: '+model[x.id].name+' · 공격 +'+x.power+' / 체력 +'+x.life);
 }
}
// The bag is an icon inventory (inv.js). Outside the safe camp it is read-only and combat time stays paused.
function inventory(){
 if(mode==='bag'){Inv.hide();playing();sync();return;}
 if(mode!=='run')return;
 mode='bag';keys.clear();stick=null;point=null;$('dialog').hidden=true;Inv.open();
}
function showCamp(page){
 const price=i=>8+i.power*2+i.life;
 const worn=i=>Object.values(bag.eq).includes(i.uid);
 const rows=(page==='sell'?bag.list.filter(i=>!worn(i)):bag.list.filter(i=>model[i.id].k===s.k)).map(i=>{
  const m=model[i.id],name=(i.rank!=null?'['+Hunt.rarity[i.rank].name+'] ':'')+m.name,stats=(i.rank==null?'공격 +'+i.power+' · 최대 체력 +'+i.life:'착용 Lv.'+i.req+' · 기본 공격 +'+i.power+' · 기본 체력 +'+i.life+' · '+RPG.optionText(i.options))+' · '+m.skill;
  if(page==='sell')return ['판매 · '+name+' · '+price(i)+'G',stats,()=>{
   if(!inCamp()||worn(i)||!bag.list.some(v=>v.uid===i.uid))return;
   bag.list=bag.list.filter(v=>v.uid!==i.uid);bag.coins+=price(i);saveGear();showCamp('sell');sync();
  }];
  const on=bag.eq[s.k]===i.uid;
  return [(on?'장착 중 · ':'장착 · ')+name,stats+' | '+m.desc+((i.req||1)>Hunt.stat.lv?' · 아직 장착 불가':''),()=>{
   if(!inCamp()||(i.req||1)>Hunt.stat.lv)return;const before=s.p.hp;bag.eq[s.k]=i.uid;refreshGear();
   s.p.hp=Math.min(s.p.max,before);saveGear();sync();showCamp('gear');
  }];
 });
 const nav=[['닫고 돌아가기','',()=>{playing();sync()}],page==='sell'?['장비 장착 보기','',()=>showCamp('gear')]:['장비 판매 보기','장착 중인 물건은 실수로 팔 수 없어요.',()=>showCamp('sell')]];
 prompt('안전지대 · '+bag.coins+'G · 가방 '+bag.list.length+'/40',page==='sell'?'상인에게 장비 판매':'장비 장착',
  (page==='sell'?(rows.length?'장착하지 않은 장비를 골라 팔 수 있어요.':'지금 팔 수 있는 장비가 없어요.'):(rows.length?'이번 직업의 장비만 표시돼요.':'현재 무기에 맞는 장비를 주우면 여기에 표시돼요.')),
  [...nav,...rows]);if(globalThis.rpgReady)RPG.addTabs();
}
let s=null, selected='great', size={w:0,h:0,d:1}, keys=new Set(), stick=null, point=null, projection=null, last=performance.now(), mode='home', lastFocus=null;
const held=(...a)=>a.some(k=>keys.has(k)), bound=(n,a,b)=>Math.min(b,Math.max(a,n));
const norm=(x,y)=>{const d=Math.hypot(x,y);return d>1e-7?[x/d,y/d]:[0,0]};
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const inArc=(a,b,width)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))<=width;
const map={w:1340,h:1020};let uiTime=0;
function focusEl(el){requestAnimationFrame(()=>el?.focus({preventScroll:true}));}
function fit(){const r=cv.getBoundingClientRect();size={w:r.width,h:r.height,d:Math.min(devicePixelRatio||1,2)};cv.width=Math.max(1,r.width*size.d);cv.height=Math.max(1,r.height*size.d);}
addEventListener('resize',fit);fit();
function seed(n){return ()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}
function init(k,dur){
 const d=kit[k];return {k,d,dur,hunt:Hunt.entry(dur),t:0,p:{x:670,y:510,vx:0,vy:0,walk:0,pose:0,hp:d.hp,max:d.hp,a:0,cd:0,auto:0,iframe:0,dash:0,guard:0,combo:0,px:670,py:510,run:0,lean:0,ha:0,settle:0,foot:0,stepN:0,kickT:0,kickS:0,kickA:0,wasMoving:false}, hits:[],fx:[],float:[],en:[],shots:[],dust:[],aimRng:seed(dur===60?4177:7311),forestOn:false,xp:0,lv:1,target:11,kills:0,guardHits:0,combos:0,gear:null,equipped:null,lifeBonus:0,drops:[],elite:false,boss:false,next:0.55,dam:1,rate:1,lootCount:0,items:null,toast:'',toastAt:0,rng:seed(dur===60?834:938), flash:0,skillCD:{},rpgDrops:[],sparks:[],wiggle:0,camX:670,camY:510,flames:[],bolts:[],leech:null,leeched:0,healFx:0,rest:0};
}
function choose(k){if(!kit[k])return;selected=k;document.querySelectorAll('[data-kit]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.kit===k)))}
document.querySelectorAll('[data-kit]').forEach(n=>n.onclick=()=>{choose(n.dataset.kit);showLobby('modes')});
function playing(){stepDebt=0;mode='run';$('dialog').hidden=true;$('inv').hidden=true;last=performance.now();keys.clear();stick=null;point=null;cv.focus({preventScroll:true});}
function start(dur){audio.unlock();s=init(selected,dur);Object.assign(map,Hunt.bounds(s.hunt));refreshGear();RPG.unlockLevel();uiTime=0;$('home').hidden=true;$('skillbar').hidden=false;$('hud').hidden=$('controls').hidden=$('keys').hidden=false;playing();notice(dur===60?'연습: 정예는 18초에 등장':Hunt.inspect(s.hunt)+' · 먼저 무리를 처치하세요');sync();}
$('start').onclick=()=>start(300);$('drill').onclick=()=>start(60);
const accounts=RiftStore;
function switchPlayer(page){
 Hunt.reload();reloadGear();RPG.reload();
 home();showLobby(page);
}
const screens=['entry','jobs','modes','soloMenu'];
function showLobby(page){
 for(const id of screens)$(id).hidden=id!==page;
 $('lobbyNav').hidden=page==='entry';
 $('back').textContent=page==='modes'?'뒤로 · 직업 변경':'뒤로';
 if(page==='modes')renderHub();
 $('back').onclick=()=>page==='jobs'?accounts.logout():showLobby(screens[screens.indexOf(page)-1]);
 focusEl(page==='jobs'?document.querySelectorAll('[data-kit]')[0]||$('back'):$(page==='entry'?'guest':page==='modes'?'solo':'start'));
}
function renderHub(){
 const k=selected,weapon=wornWeapon(k);
 $('modeTitle').textContent=kit[k].name+'  Lv.'+Hunt.stat.lv;
 $('hubPlayer').textContent=accounts.current===true?'게스트':'Google';
 $('hubGold').textContent=bag.coins.toLocaleString('ko-KR')+' 골드';
 const worn=slot=>{const item=RPG.equippedAt(slot);return item?RPG.gearTitle(item):'미장착'};
 const name=weapon?model[weapon.id].name:'기본 '+({great:'대검',shield:'검방',bow:'소총'})[k];
 $('loadout').textContent='무기 '+name+' · 갑옷 '+worn('body')+' · 투구 '+worn('head');
 const info=$('hubInfo');
 info.hidden=true;$('gearHelp').hidden=true;$('socialHelp').hidden=true;
 $('equipment').setAttribute('aria-expanded','false');
 $('gearHelp').textContent='무기 '+bag.list.length+'개 · 방어구와 장신구 '+RPG.gearCount+'개 · 사냥터 안전지대에서 장착';
 $('equipment').onclick=()=>{$('hubInfo').hidden=true;Inv.open();};
 $('social').setAttribute('aria-expanded','false');
 $('socialHelp').textContent='친구 · 파티 · PvP는 준비 중이라 지금은 사용할 수 없어요. 혼자 사냥은 그대로 즐길 수 있어요.';
 const panel=which=>{
  const open=info.hidden||$(which).hidden;
  $('gearHelp').hidden=which!=='gearHelp'||!open;$('socialHelp').hidden=which!=='socialHelp'||!open;
  info.hidden=!open;
  $('equipment').setAttribute('aria-expanded',String(open&&which==='gearHelp'));
  $('social').setAttribute('aria-expanded',String(open&&which==='socialHelp'));
 };
 $('social').onclick=()=>panel('socialHelp');
 const fallback=$('hubFallback');
 fallback.src=[...document.querySelectorAll('[data-kit]')].find(n=>n.dataset.kit===k).querySelector('img').src;
 fallback.hidden=false;
 Depth.portrait($('portrait'),k,weapon?.id,()=>{fallback.hidden=true});
}
// Fullscreen must run inside the click handler. If the API is missing or rejects,
// say so and point at the home-screen install path instead of pretending it worked.
const FS_GUIDE='주소창 없이 하려면 · Android Chrome: 메뉴 ⋮ → 앱 설치/홈 화면에 추가 · iOS Safari: 공유 → 홈 화면에 추가';
function fsState(){
 const doc=globalThis.document,on=!!doc?.fullscreenElement,btn=$('fullscreen');
 if(btn){btn.textContent=on?'전체 화면 종료':'전체 화면';btn.setAttribute('aria-pressed',String(on));}
 const g=$('fsGuide');if(g&&on){g.textContent=FS_GUIDE;g.removeAttribute?.('data-warn');}
}
function toggleFullscreen(){
 const doc=globalThis.document,root=doc?.documentElement;
 // visible aria-live text in the lobby footer; the title tooltip is hidden on phones
 const note=t=>{const g=$('fsGuide');if(g){g.textContent=t+' '+FS_GUIDE;g.setAttribute('data-warn','');}try{notice(t)}catch{}};
 try{
  if(doc?.fullscreenElement){const r=doc.exitFullscreen?.();r?.catch?.(()=>{});return;}
  if(!root?.requestFullscreen){note('이 브라우저는 전체 화면을 지원하지 않아요.');return;}
  const r=root.requestFullscreen({navigationUI:'hide'});
  r?.catch?.(()=>note('전체 화면이 거부됐어요.'));
 }catch{note('전체 화면을 열 수 없어요.');}
}
function bindLobby(){
 accounts.bind(switchPlayer);
 $('solo').onclick=()=>showLobby('soloMenu');
 $('logout').onclick=()=>accounts.logout();
 $('fullscreen').onclick=toggleFullscreen;
 for(const ev of ['fullscreenchange','webkitfullscreenchange'])globalThis.document?.addEventListener?.(ev,fsState);
 fsState();
 showLobby('entry');
}
function home(){mode='home';s=null;Object.assign(map,Hunt.bounds(null));Hunt.menu();stick=null;point=null;keys.clear();$('home').hidden=false;$('skillbar').hidden=true;$('dialog').hidden=$('inv').hidden=$('hud').hidden=$('controls').hidden=$('keys').hidden=$('bossbar').hidden=true;$('toast').textContent='';$('campHint').hidden=true;showLobby('jobs');}
function prompt(label,title,body,choices){
 $('dlgLabel').textContent=label;$('dlgTitle').textContent=title;$('dlgText').textContent=body;
 const nodes=choices.map(([title,note,fn])=>{const b=document.createElement('button'),strong=document.createElement('strong');strong.textContent=title;b.append(strong);if(note){const sub=document.createElement('small');sub.textContent=note;b.append(sub);}b.onclick=fn;return b;});
 $('rpgTabs').hidden=true;$('dlgButtons').replaceChildren(...nodes);$('dialog').hidden=false;keys.clear();stick=null;focusEl(nodes[0]);
}
function pause(){if(mode==='run'){mode='pause';lastFocus=document.activeElement;prompt('PAUSED','잠깐 멈춤','다시 시작할 때까지 전투 시간이 흐르지 않아요.',[['계속하기','',()=>{playing();focusEl(lastFocus)}],['무기 선택으로','현재 전투는 종료돼요.',home]]);}else if(mode==='pause'){playing();focusEl(lastFocus);}}
$('audio').onclick=audio.toggle;audio.render();$('pause').onclick=pause;$('bag').onclick=()=>inventory(false);$('skill').onclick=()=>skill();$('skill').addEventListener('pointerdown',e=>e.preventDefault());
const moveCodes=new Set(['KeyA','KeyD','KeyW','KeyS','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
function locCode(e){if(moveCodes.has(e.code))return e.code;return ({w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD','ㅈ':'KeyW','ㅁ':'KeyA','ㄴ':'KeyS','ㅇ':'KeyD'})[String(e.key).toLowerCase()]||e.code;}
addEventListener('keydown',e=>{
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','Digit1','Digit2','Digit3','Digit4','Digit5','Digit6'].includes(e.code)&&mode==='run')e.preventDefault();
 if(e.code==='Escape'){e.preventDefault();if(!e.repeat){if(mode==='bag')inventory(false);else if(!$('inv').hidden)Inv.close();else pause();}return}
 if(e.code==='KeyE'&&(mode==='run'||mode==='bag')){e.preventDefault();if(!e.repeat)inventory(false);return}
 if(mode!=='run')return;const mc=locCode(e);if(moveCodes.has(mc)&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();keys.add(mc);point=null;return;}if(!e.repeat&&e.code==='Space'){RPG.fire(0);return}if(!e.repeat&&/^Digit[1-6]$/.test(e.code)){RPG.fire(Number(e.code.at(-1))-1);return}keys.add(e.code);
});
addEventListener('keyup',e=>{keys.delete(locCode(e));keys.delete(e.code);});
addEventListener('blur',()=>{keys.clear();stick=null;point=null;});
document.addEventListener('visibilitychange',()=>{keys.clear();stick=null;point=null;last=performance.now();stepDebt=0;});
cv.addEventListener('pointerdown',e=>{if(mode!=='run'||stick||e.button>0)return;point=null;cv.focus({preventScroll:true});try{cv.setPointerCapture(e.pointerId);}catch{}stick={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,moved:false};});
cv.addEventListener('pointermove',e=>{if(stick?.id===e.pointerId){stick.dx=e.clientX-stick.x;stick.dy=e.clientY-stick.y;if(Math.hypot(stick.dx,stick.dy)>7)stick.moved=true;}});
cv.addEventListener('pointerup',e=>{if(stick?.id!==e.pointerId)return;if(!stick.moved&&projection&&mode==='run'){const l=cv.getBoundingClientRect();const xx=bound((e.clientX-l.left-projection.ox)/projection.zoom,17,map.w-17),yy=bound((e.clientY-l.top-projection.oy)/projection.yy,17,map.h-17);if(!Hunt.blocked(s.hunt,xx,yy,12))point={x:xx,y:yy,halt:0};}stick=null;});
for(const e of ['pointercancel','lostpointercapture'])cv.addEventListener(e,ev=>{if(stick?.id===ev.pointerId)stick=null;});
function notice(msg){s.toast=msg;s.toastAt=s.t+2.4;}
function wave(x,y,a,r,arc,color,spin=false){if(s.fx.length>=24)s.fx.shift();s.fx.push({spin,x,y,a,r,arc,color,ttl:.27,dur:.27});}
function number(x,y,text,color){if(s.float.length<75)s.float.push({x,y,text,color,t:.55});}
// Only HP the enemy actually had counts as damage dealt (no overkill), and only that feeds life steal.
function deal(e,amt){const dealt=Math.max(0,Math.min(amt,e.hp));e.hp-=amt;return dealt;}
function hit(e,base,slow=0){if(e.hp<=0)return;const amt=Math.round((base+(s.equipped?.power||0)+RPG.attrib().power)*s.dam);const dealt=deal(e,amt);e.hit=.12;e.slow=Math.max(e.slow,slow);impact(e,base>=33,amt);number(e.x,e.y-13,amt,'#ffe1ab');lifeSteal(dealt);}
// Life steal: worn total capped at 8%, heals max-HP-clamped whole points from damage actually dealt. A small token bucket
// (refills 2% max HP/s, holds 6%) keeps multi-hit spins, piercing volleys or running+firing from sustaining indefinitely.
const LEECH={cap:8,rate:.02,bank:.06};
function lifeSteal(dealt){
 const p=s.p,pct=Math.min(LEECH.cap,RPG.attrib().steal||0);
 if(pct<=0||!(dealt>0)||p.hp<=0||p.hp>=p.max||inCamp())return 0;
 const L=s.leech||(s.leech={acc:0,bank:p.max*LEECH.bank,at:s.t});
 L.bank=Math.min(p.max*LEECH.bank,L.bank+Math.max(0,s.t-L.at)*p.max*LEECH.rate);L.at=s.t;
 L.acc+=dealt*pct/100;
 const whole=Math.max(0,Math.min(Math.floor(L.acc),Math.floor(L.bank),p.max-p.hp));
 L.acc=Math.min(1,L.acc-whole); // carry at most one fractional point; a hit can never bank extra healing
 if(whole<=0)return 0;
 L.bank-=whole;p.hp+=whole;s.leeched+=whole;s.healFx=.4;
 number(p.x,p.y-40,'+'+whole+' 흡수','#8dffb0');
 return whole;
}
// Elemental damage scales gently with gear power (35%) and level, never from weapon-class multipliers.
function elemental(e,base,color='#ffb15f',leech=true){
 if(!e||e.hp<=0)return 0;
 const power=(s.equipped?.power||0)+RPG.attrib().power,amt=Math.max(1,Math.round((base+power*.35)*s.dam));
 const dealt=deal(e,amt);e.hit=.14;number(e.x,e.y-13,amt,color);
 if(s.sparks.length<70)for(let i=0;i<3;i++)s.sparks.push({x:e.x,y:e.y-5,vx:(i-1)*52,vy:-34-i*9,t:.2,c:color});
 if(leech)lifeSteal(dealt);
 return dealt;
}
function impact(e,strong,amt){if(s.k!=='bow')audio.thud(strong);const a=angle(s.p,e), n=strong?7:3; if(strong){s.wiggle=Math.max(s.wiggle,.10);}for(let i=0;i<n&&s.sparks.length<74;i++){const side=(i/(n-1)-.5)*1.95, speed=(strong?100:46)+30*(i%3);s.sparks.push({x:e.x,y:e.y-5,vx:Math.cos(a+side)*speed,vy:Math.sin(a+side)*speed,t:.18+i*.012,c:({great:'#ffb07c',shield:'#70ffdf',bow:'#fff597'})[s.k]});}}
// Visual-only follow-through: a short lunge toward the swing (or recoil away from a shot). Never moves the hitbox.
function kick(a,amount){const p=s.p;p.kickA=a;p.kickS=amount;p.kickT=.14;}
function puff(x,y,n,a,spread=1.1){
 if(reducedFx.matches)return;
 for(let i=0;i<n&&s.dust.length<22;i++){const d=a+(i/Math.max(1,n-1)-.5)*spread*(n>1?1:0),sp=14+8*i;s.dust.push({x,y,vx:Math.cos(d)*sp,vy:Math.sin(d)*sp*.6,r:3+i%2,t:.26,dur:.26});}
}
function cut(r,arc,damage,spin=false){const p=s.p;p.pose=.20;kick(p.a,spin||damage>=40?1.5:1);wave(p.x,p.y,p.a,r,arc,s.d.color,spin);for(const e of s.en)if(gap(p,e)<=r+e.r&&inArc(angle(p,e),p.a,arc))hit(e,damage);}
// Resting at the safe camp: slow, only while no living enemy is near the circle. Combat time stays stopped there.
function campRest(dt){
 const p=s.p;if(p.hp>=p.max||p.hp<=0||s.en.some(e=>e.hp>0&&gap(e,camp)<camp.r+90))return;
 s.rest+=p.max*.02*dt;const whole=Math.floor(s.rest);
 if(whole>=1){s.rest-=whole;p.hp=Math.min(p.max,p.hp+whole);s.healFx=.4;}
}
// ---- elemental skills (called from rpg.js fire) ---------------------------------------------------------------
// Flame strike: a point-blank, delayed ground blast with a lingering burn zone. Lightning: instant targeting, chain hops.
// Fixed internal maxima: 3 zones, 8 blast targets, 6 burn targets per tick, 4 bolt targets, 3 bolts alive.
const FLAME={reach:68,r:70,wind:.16,dmg:34,cap:8,life:2.5,every:.4,ticks:6,tick:6,tickCap:6,zoneR:62,zones:3};
const BOLT={range:300,jump:150,hops:3,dmg:[30,22,16,12],gap:.075,cap:3};
function flameStrike(){
 const p=s.p;let x=p.x+Math.cos(p.a)*FLAME.reach,y=p.y+Math.sin(p.a)*FLAME.reach;
 if(wallBetween(p.x,p.y,x,y)||Hunt.blocked(s.hunt,x,y,8)){x=p.x+Math.cos(p.a)*26;y=p.y+Math.sin(p.a)*26;}
 x=bound(x,20,map.w-20);y=bound(y,20,map.h-20);
 p.pose=.2;kick(p.a,1.4);
 while(s.flames.length>=FLAME.zones)s.flames.shift();
 s.flames.push({x,y,phase:'wind',at:s.t+FLAME.wind,end:0,next:0});
}
function chainBolt(){
 const p=s.p;let first=null,near=BOLT.range;
 for(const e of s.en){if(e.hp<=0)continue;const d=gap(p,e);if(d<near&&!wallBetween(p.x,p.y,e.x,e.y)){first=e;near=d;}}
 if(!first)return false;
 const chain=[first],seen=new Set(chain);
 while(chain.length<=BOLT.hops){
  const last=chain.at(-1);let next=null,best=BOLT.jump;
  for(const e of s.en){if(e.hp<=0||seen.has(e))continue;const d=gap(last,e);if(d<best&&!wallBetween(last.x,last.y,e.x,e.y)){next=e;best=d;}}
  if(!next)break;chain.push(next);seen.add(next);
 }
 if(p.guard<=0)p.a=angle(p,first);
 p.pose=.2;kick(angle(p,first),1);
 while(s.bolts.length>=BOLT.cap)s.bolts.shift();
 s.bolts.push({ox:p.x,oy:p.y-26,seed:Math.floor(s.t*997)%97,ttl:.5,hops:chain.map((e,i)=>({e,x:e.x,y:e.y,at:s.t+i*BOLT.gap,done:false,dmg:BOLT.dmg[i]}))});
 return true;
}
function stepElements(dt){
 for(const z of s.flames){
  if(z.phase==='wind'){
   if(s.t<z.at)continue;
   z.phase='burn';z.end=s.t+FLAME.life;z.next=s.t+FLAME.every;z.n=0;
   const hits=s.en.filter(e=>e.hp>0&&gap(e,z)<=FLAME.r+e.r).sort((a,b)=>gap(a,z)-gap(b,z)).slice(0,FLAME.cap);
   for(const e of hits)elemental(e,FLAME.dmg,'#ffb15f');
   if(hits.length)s.wiggle=Math.max(s.wiggle,.08);
   wave(z.x,z.y,0,FLAME.r,pi,'#ff9248');audio.thud(true);
  }else if(z.n<FLAME.ticks&&s.t>=z.next){
   z.next+=FLAME.every;z.n++;
   const hits=s.en.filter(e=>e.hp>0&&gap(e,z)<=FLAME.zoneR+e.r).sort((a,b)=>gap(a,z)-gap(b,z)).slice(0,FLAME.tickCap);
   for(const e of hits){elemental(e,FLAME.tick,'#ff8a4a',false);e.burnT=.3;}
  }
 }
 s.flames=s.flames.filter(z=>z.phase==='wind'||s.t<z.end);
 for(const b of s.bolts){
  for(const h of b.hops){
   if(h.done||s.t<h.at)continue;h.done=true;
   if(h.e.hp>0){h.x=h.e.x;h.y=h.e.y;elemental(h.e,h.dmg,'#a8e6ff');audio.thud(false,true);}
  }
  b.ttl-=dt;
 }
 s.bolts=s.bolts.filter(b=>b.ttl>0);
}
// Intersect the segment's [0,1] interval with both axes of each hunt block.
function wallBetween(x,y,X,Y){
 if(!s.hunt)return false;
 const dx=X-x,dy=Y-y;
 for(const [a,b,w,h] of Hunt.maps[s.hunt.id].blocks){
  let lo=0,hi=1;
  if(dx){
   const u=(a-x)/dx,v=(a+w-x)/dx;
   lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
  }else if(x<a||x>a+w)continue;
  if(dy){
   const u=(b-y)/dy,v=(b+h-y)/dy;
   lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
  }else if(y<b||y>b+h)continue;
  if(lo<=hi)return true;
 }
 return false;
}
// Gunfire is a physical, non-homing bullet. It leaves the muzzle along `aim` (fixed at launch), has a finite
// range/life and only ever hits what its own traveled segment touches, using enemies' CURRENT positions.
const GUN_RANGE=430,GUN_SPREAD=.13;
function shot(power,pierce,range,slow=0,aim=s.p.a){const p=s.p,heavy=power>20;if(heavy||!(p.recoilUntil>s.t)){
  p.pose=heavy?.18:.11;p.shotAngle=aim;
  if(heavy)p.recoilUntil=s.t+.18;
 }const muzzle=heavy?26:18,mx=p.x+Math.cos(aim)*muzzle,my=p.y+Math.sin(aim)*muzzle,v=heavy?720:650;
 // A muzzle behind cover (or past a thin wall) produces no bullet: the shot is spent on the wall.
 if(!wallBetween(p.x,p.y,mx,my))s.shots.push({x:mx,y:my,a:aim,v,left:range,range,ttl:range/v+.1,power,pierce,slow,hit:new Set()});
 kick(aim,heavy?-1.3:-.7);
 wave(mx,my,aim,heavy?23:18,heavy?.38:.26,heavy?'#fff6a3':'#fff2c2');audio.shot(heavy);}
// Nearest living enemy in range with a clear line; ties keep the earlier spawn.
function gunTarget(){
 const p=s.p;let best=null,near=GUN_RANGE;
 for(const e of s.en){
  if(e.hp<=0)continue;const d=gap(p,e);
  if(d>=near||wallBetween(p.x,p.y,e.x,e.y))continue;
  best=e;near=d;
 }
 return best;
}
// Auto-fire accuracy: exact when standing or barely moving (intentional aim); moving widens the random spread,
// most when running away from the target, least when closing in. Manual skills stay exact (they aim along p.a).
function gunSpread(a){
 const p=s.p,sq=Depth.squash,sp=Math.hypot(p.vx,p.vy*sq);
 const m=bound((sp/s.d.spd-.2)/.8,0,1);if(m<=0)return 0;
 const [dx,dy]=norm(Math.cos(a),Math.sin(a)*sq),dot=(p.vx*dx+p.vy*sq*dy)/sp;
 return GUN_SPREAD*m*(.7-.3*dot);
}
// Segment vs circle against enemies' current positions, ordered by where along the segment they are touched.
function sweep(q,bx,by){
 const dx=q.x-bx,dy=q.y-by,len=dx*dx+dy*dy,out=[];
 for(const e of s.en){
  if(e.hp<=0||q.hit.has(e))continue;
  const t=len>0?bound(((e.x-bx)*dx+(e.y-by)*dy)/len,0,1):0,rx=bx+dx*t-e.x,ry=by+dy*t-e.y,r=e.r+10;
  if(rx*rx+ry*ry<=r*r)out.push({e,t});
 }
 return out.sort((a,b)=>a.t-b.t);
}
function stepShots(dt){
 for(const q of s.shots){
  const bx=q.x,by=q.y,step=Math.min(q.v*dt,q.left);
  q.x+=Math.cos(q.a)*step;q.y+=Math.sin(q.a)*step;q.left-=step;q.ttl-=dt;
  if(q.x<-30||q.y<-30||q.x>map.w+30||q.y>map.h+30){q.left=0;continue;}
  if(wallBetween(bx,by,q.x,q.y)){q.left=0;continue;}
  for(const {e,t} of sweep(q,bx,by)){
   if(q.pierce<=0)break;
   if(wallBetween(bx+(q.x-bx)*t,by+(q.y-by)*t,e.x,e.y))continue;
   q.hit.add(e);q.pierce--;hit(e,q.power,q.slow);audio.thud(false,true);if(q.power>20)wave(e.x,e.y,q.a,14,pi,'#fff7bb');
  }
 }
 s.shots=s.shots.filter(q=>q.left>0&&q.ttl>0&&q.pierce>0);
}
function skill(){
 if(mode!=='run'||!s||inCamp())return false;
 const p=s.p,k=s.k;
 if((p.cd<=0||p.combo>0)&&!p.dash&&!p.guard&&!p.evade){
  const [x,y]=manualAxis();
  if(x||y)p.a=Math.atan2(y/Depth.squash,x);
 }
 if(k==='great'&&p.combo>0){
   if(p.dash>.025){p.chain=true;notice('연계 예약');return true;}p.chain=false;p.combo=0;p.dash=0;s.combos++;if(s.gear==='quick'){cut(125,.92,31);p.echo=.14;}else cut(s.gear==='wide'?154:110,pi,42,true);notice(model[s.gear]?.finish||'회전 베기');return true;
 }
 if(p.cd>0)return false;
 p.cd=RPG.shorter(s.d.cd*(s.gear==='quick'?.76:1));
 if(k==='great'){puff(p.x,p.y+2,3,p.a+pi,1.2);p.dash=.16;p.chain=false;p.combo=.92;p.slashHit=new Set();cut(57,1.03,21);notice('한 번 더 누르면 회전 베기');}
 if(k==='shield'){p.guard=.66;wave(p.x,p.y,p.a,46,1.05,'#73ffdd');notice('정면 공격을 막으면 회복');}
 if(k==='bow'){shot(36,s.gear==='pierce'?10:6,s.gear==='pierce'?650:485,s.gear==='frost'?2.0:0);notice('관통 사격');}
 return true;
}
function spawnWave(){
 const h=s.hunt,hard=h?.diff==='hard',goal=h?Hunt.goal(h):0;
 const frac=h?Math.min(1,s.kills/goal):s.t/s.dur;
 const cap=h?Math.min(hard?15:11,goal-s.kills+3):68;
 const count=h?(hard?6:5):1;
 const heading=h?s.rng()*T:0;
 for(let i=0;i<count&&s.en.length<cap;i++){
  const roll=s.rng();
  const tank={mine:.26,crypt:.17}[h?.id]||0;
  const fast={mist:.68,crypt:.14,mine:.18}[h?.id]??.40;
  const type=roll<tank?'tank':roll<tank+fast?'fast':'grunt';
  spawn(type,h?heading+(i-(count-1)/2)*(h.id==='crypt'?.29:.21):null);
 }
 s.next=s.t+(h?1.25-frac*.45:Math.max(.28,1.48-frac*1.15));
}
function spawn(type,heading=null){
 const {p,rng}=s,a=heading??rng()*T,d=heading===null?270+rng()*100:290;
 const data={grunt:[s.hunt?17:35,66,11,9,'#d87887'],fast:[s.hunt?13:25,112,9,8,'#f6af75'],tank:[s.hunt?55:105,40,17,17,'#b185d8'],elite:[s.dur===60?210:320,70,23,20,'#e6bd7a'],boss:[s.dur===60?410:720,53,31,27,'#f085b9']}[type];
 const [baseHP,baseSpd,r,basedamage,c]=data;const hard=s.hunt?.diff==='hard', hp=Math.round(baseHP*(s.hunt?.id==='mine'&&type==='tank'?1.12:1)*(hard?1.16:1)),spd=baseSpd*(hard?1.07:1),damage=Math.round(basedamage*(hard?1.15:1));
 let x=bound(p.x+Math.cos(a)*d,33,map.w-33), y=bound(p.y+Math.sin(a)*d,33,map.h-33);
 if(Math.hypot(x-p.x,y-p.y)<150){x=bound(p.x-Math.cos(a)*d,33,map.w-33);y=bound(p.y-Math.sin(a)*d,33,map.h-33);}
 if(Hunt.blocked(s.hunt,x,y,r)){x=bound(p.x-Math.cos(a)*d,33,map.w-33);y=bound(p.y-Math.sin(a)*d,33,map.h-33);if(Hunt.blocked(s.hunt,x,y,r)){x=670;y=a<Math.PI?56:960;}}
 if(s.hunt){
  for(let i=1;Math.hypot(x-p.x,y-p.y)<190||Math.hypot(x-camp.x,y-camp.y)<camp.r+95||Hunt.blocked(s.hunt,x,y,r)||s.en.some(e=>Math.hypot(x-e.x,y-e.y)<56);i++){
   if(i>24)return;
   x=bound(p.x+Math.cos(a+i*T/24)*d,33,map.w-33);
   y=bound(p.y+Math.sin(a+i*T/24)*d,33,map.h-33);
  }
 }
 s.en.push({type,x,y,hp,max:hp,spd,r,damage,c,wind:0,atk:0,slow:0,hit:0});
}
function damage(e){
 const p=s.p;if(p.iframe>0||p.evade>0||inCamp())return;
 if(p.guard>0&&inArc(angle(p,e),p.a,s.gear==='guard'?1.71:1.05)){
  const heal=s.gear==='heal'?14:8;p.hp=Math.min(p.max,p.hp+heal);p.iframe=.40;p.guard=0;s.guardHits++;if(e.hp>0){
   p.pose=.18;wave(p.x,p.y,angle(p,e),gap(p,e),.17,'#fff9b8');
   hit(e,20);notice('정면 막기 · 반격!');
  }if(s.gear==='guard'){for(const o of s.en)if(gap(p,o)<77&&inArc(angle(p,o),p.a,1.71)){const [u,v]=norm(o.x-p.x,o.y-p.y);o.x=bound(o.x+u*31,15,map.w-15);o.y=bound(o.y+v*31,15,map.h-15);o.slow=.5;}}wave(p.x,p.y,p.a,70,1.1,'#9ff7c3');number(p.x,p.y-58,'막기 +'+heal,'#a6ffd6');return;
 }
 const taken=RPG.absorb(Math.max(1,Math.round(e.damage*(1-Math.min(.35,RPG.attrib().armor/100)))));p.hp=Math.max(0,p.hp-taken);p.iframe=.58;s.flash=.18;number(p.x,p.y-23,'−'+taken,'#ff8899');
}
function level(){
 s.xp-=s.target;s.lv++;s.target=Math.ceil(s.target*1.46);s.dam*=1.07;s.lifeBonus+=2;s.p.max+=2;s.p.hp=Math.min(s.p.max,s.p.hp+7);
 notice('레벨 '+s.lv+' · 공격력과 체력이 올랐습니다');RPG.unlockLevel();
}
function end(win){
 mode='ended';s.win=win;
 if(win)Hunt.clear(s.hunt);const label=(s.hunt?s.hunt.id+'-'+s.hunt.diff:String(s.dur))+'-'+s.k, old=Number(best[label]||0);
 if(s.kills>old){best[label]=s.kills;try{RiftStore.setItem('newgame.rift.alpha.best',JSON.stringify(best))}catch{}}
 prompt('전투 기록',win?'균열 봉인 성공':'쓰러졌습니다',Hunt.inspect(s.hunt)+' · 캐릭터 Lv.'+Hunt.stat.lv+' · '+(s.hunt?.reward?s.hunt.reward+' 드랍! · ':'')+s.d.name+' · 처치 '+s.kills+' · 레벨 '+s.lv+' · '+(s.gearName||'장비 미획득')+(s.k==='great'?' · 연계 '+s.combos+'회':s.k==='shield'?' · 방어 성공 '+s.guardHits+'회':'')+(s.leeched>0?' · 흡혈 회복 '+s.leeched:'')+'. 최고 기록 '+Math.max(old,s.kills)+' 처치.',[
 ['같은 사냥터 다시',s.hunt?Hunt.inspect(s.hunt):'60초 연습',()=>start(s.dur)],['다른 무기 선택','',home]]);
}
function manualAxis(){
 if(stick&&Math.hypot(stick.dx,stick.dy)>7)return [stick.dx,stick.dy];
 return [Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')),
         Number(held('KeyS','ArrowDown'))-Number(held('KeyW','ArrowUp'))];
}
// Presentation only (never read by combat): travel-driven run blend, lean, footfalls, settle-on-stop,
// a smoothed heading marker and ground dust. Reduced motion keeps only the static shadow and heading.
function feel(dt,travel){
 const p=s.p,calm=reducedFx.matches,top=s.d.spd*1.2;
 const ease=rate=>1-Math.exp(-dt*rate),goal=bound(travel/dt/top,0,1.25);
 p.run+=(goal-p.run)*ease(goal>p.run?16:10);
 p.lean+=(bound(p.vx/top,-1,1)-p.lean)*ease(13);
 const turn=Math.atan2(Math.sin(p.a-p.ha),Math.cos(p.a-p.ha));
 p.ha=calm?p.a:p.ha+turn*ease(20);
 p.foot=Math.max(0,p.foot-dt);p.settle=Math.max(0,p.settle-dt);p.kickT=Math.max(0,p.kickT-dt);
 const n=Math.floor(p.walk/(s.forestOn?3:pi));
 if(n!==p.stepN){p.stepN=n;if(p.moving&&p.run>.3){p.foot=.11;puff(p.x+(n%2?-5:5),p.y+2,1,p.a+pi);}}
 if(p.wasMoving&&!p.moving&&p.run>.45){p.settle=.2;puff(p.x,p.y+2,2,p.a+pi,1.6);}
 p.wasMoving=p.moving;
 if(s.dust.length)s.dust=s.dust.filter(d=>{d.x+=d.vx*dt;d.y+=d.vy*dt;return(d.t-=dt)>0;});
}
function tick(dt){
 if(mode!=='run')return;
 const p=s.p,wasSafe=inCamp();
 p.px=p.x;p.py=p.y;s.healFx=Math.max(0,s.healFx-dt);
 let [mx,my]=manualAxis();
 const v=s.d.spd*(p.guard>0?.69:1)*(1+Math.min(.2,RPG.attrib().move/100));
 let analog=1, click=null;
 if(stick){const d=Math.hypot(stick.dx,stick.dy);if(d>7){analog=bound(d/28,.25,1);}}
 else if(point&&!mx&&!my){const px=point.x-p.x,py=(point.y-p.y)*Depth.squash;const d=Math.hypot(px,py);
   if(d<3.5){point=null; p.vx=p.vy=0;}else{mx=px;my=py;click=d;}
 }
 const impulse=p.dash>0?710:p.evade>0?640:0;
 let [dx,dy]=norm(mx,my);
 if(impulse){p.vx=Math.cos(p.a)*impulse;p.vy=Math.sin(p.a)*impulse;}
 else {
  const speed=click===null?v*analog:Math.min(v,click/dt);
  const aimY=dy/Depth.squash;
  if(dx||dy){if(p.guard<=0)p.a=Math.atan2(aimY,dx);}
  const mix=dx||dy?1:1-Math.exp(-dt*110);
  p.vx+=(dx*speed-p.vx)*mix;p.vy+=(aimY*speed-p.vy)*mix;
  if(Math.abs(p.vx)<.65)p.vx=0;if(Math.abs(p.vy)<.65)p.vy=0;
 }
 let sx=p.vx*dt,sy=p.vy*dt;
 if(!impulse&&click!==null){const d=Math.hypot(sx,sy*Depth.squash);if(d>click){sx=dx*click;sy=dy*click/Depth.squash;}}
 const xx=bound(p.x+sx,17,map.w-17), yy=bound(p.y+sy,17,map.h-17);
 const oldX=p.x,oldY=p.y;
 if(!Hunt.blocked(s.hunt,xx,p.y,12))p.x=xx;else p.vx=0;
 if(!Hunt.blocked(s.hunt,p.x,yy,12))p.y=yy;else p.vy=0;
 const travel=Math.hypot(p.x-oldX,(p.y-oldY)*Depth.squash);
 p.moving=travel>.04;p.walk+=travel*.085;p.pose=Math.max(0,p.pose-dt);feel(dt,travel);
 if(point){if(travel<.1){point.halt+=dt;if(point.halt>.23)point=null;}else point.halt=0;}
 if(inCamp()){if(!wasSafe){p.dash=0;p.chain=false;p.combo=0;p.guard=0;p.echo=0;p.evade=0;notice('안전지대 · 가방에서 장비 장착 및 판매');}campRest(dt);return;}
 s.t+=dt;s.flash=Math.max(0,s.flash-dt);RPG.updateCD(dt);for(const k of ['cd','auto','iframe','combo','guard','dash'])p[k]=Math.max(0,p[k]-dt);
 if(p.chain&&p.dash<=.025&&p.combo>0)skill();RPG.stepFx();
 if(p.echo>0){p.echo-=dt;if(p.echo<=0)cut(120,.86,26);}
 if(p.dash>0)for(const e of s.en)if(gap(p,e)<37+e.r&&!p.slashHit.has(e)){p.slashHit.add(e);hit(e,21);}
 if(s.hunt)Hunt.step(s.hunt,dt);
 if(!s.hunt&&!s.elite&&s.t>(s.dur===60?18:45)){s.elite=true;spawn('elite');notice('정예가 나타났습니다. 처치하고 장비를 주우세요.');}
 if(!s.hunt&&!s.boss&&s.t>s.dur-12){s.boss=true;spawn('boss');notice('균열의 파수꾼 등장');}
 if(s.t>=s.next&&s.en.length<68&&(!s.hunt||s.hunt.phase==='hunt'))spawnWave();
 if(p.auto<=0 && s.en.length){
  const near=s.k==='bow'?gunTarget():s.en.reduce((a,e)=>a&&gap(p,e)>=gap(p,a)?a:e,null);
  if(s.k==='bow'&&near){
   // Aim once at the target's current position (no lead, no tracking afterwards), then apply movement spread.
   const base=angle(p,near),aim=base+(s.aimRng()*2-1)*gunSpread(base);
   shot(16,1,GUN_RANGE,0,aim);p.auto=s.d.auto*s.rate/(1+Math.min(.7,RPG.attrib().speed/100));
  }
  else if(s.k!=='bow'&&gap(p,near)<(s.k==='great'?78:63)){const a=p.a;if(!(dx||dy)&&p.guard<=0)p.a=angle(p,near);cut(s.k==='great'?76:61,s.k==='great'?1.33:1.12,s.k==='great'?26:21);if(p.guard>0)p.a=a;p.auto=s.d.auto*s.rate/(1+Math.min(.7,RPG.attrib().speed/100));}
 }
 stepShots(dt);stepElements(dt);
 for(let i=0;i<s.en.length;i++){
  const e=s.en[i];if(e.hp<=0)continue;
  e.hit=Math.max(0,e.hit-dt);e.atk=Math.max(0,e.atk-dt);e.slow=Math.max(0,e.slow-dt);
  let d=gap(p,e),strike=e.type==='boss'?100:e.r+18;
  if(e.wind>0){e.wind-=dt;if(e.wind<=0){if(d<strike+5)damage(e);else if(e.type==='elite'||e.type==='boss')RPG.evadeReward();e.atk=e.type==='boss'?1.6:.7;}}
  else if(d<strike&&e.atk<=0)e.wind=e.type==='boss'?.65:e.type==='elite'?.40:.25;
  else if(d>e.r+12){
   let [u,v]=norm(p.x-e.x,p.y-e.y),avoidX=0,avoidY=0;
   for(let j=0;j<s.en.length;j++){if(i===j)continue;const o=s.en[j];const x=e.x-o.x,y=e.y-o.y,h=Math.hypot(x,y),min=e.r+o.r;if(h>0&&h<min){avoidX+=x/h*(1-h/min);avoidY+=y/h*(1-h/min);}}
   [u,v]=norm(u+avoidX*.9,v+avoidY*.9);let speed=e.spd*(e.slow>0?.52:1);const mx=e.x+u*speed*dt,my=e.y+v*speed*dt;if(!Hunt.blocked(s.hunt,mx,e.y,e.r*.72))e.x=mx;else if(!Hunt.blocked(s.hunt,e.x,e.y+speed*dt*(v>=0?1:-1),e.r*.72))e.y+=speed*dt*(v>=0?1:-1);if(!Hunt.blocked(s.hunt,e.x,my,e.r*.72))e.y=my;
  }
 }
 let defeated=false;
 s.en=s.en.filter(e=>{if(e.hp>0)return true;s.kills++;Hunt.addXp(e.type,s.hunt);RPG.drop(e);RPG.killEffect(e);if(s.hunt&&e.type==='elite')s.hunt.eliteDown=true;s.xp+=e.type==='boss'?8:e.type==='elite'?6:(e.type==='tank'?3:1)/(s.hunt?3:1);if(e.type==='elite'||(e.type!=='boss'&&s.rng()<(s.hunt?.04:.12)&&s.drops.length<15)){rollDrop(e);if(e.type==='elite')notice('정예 장비 드랍! 가까이 가서 주우세요.');}if(e.type==='boss')defeated=true;return false;});
 s.fx=s.fx.filter(f=>(f.ttl-=dt)>0); s.float=s.float.filter(f=>{f.y-=20*dt;return(f.t-=dt)>0});
 if(p.hp<=0){sync();end(false);return;}
 if(defeated){grab();RPG.pickup();sync();end(true);return;}
 grab();RPG.pickup();
 if(s.xp>=s.target){level();return;}
 s.sparks=s.sparks.filter(f=>{f.x+=f.vx*dt;f.y+=f.vy*dt;return(f.t-=dt)>0;});
}
function sync(){
 if(!s)return;const p=s.p,sec=Math.max(0,Math.ceil(s.dur-s.t)),boss=s.en.find(e=>e.type==='boss');
 $('job').textContent=s.d.name+' · 캐릭터 Lv.'+Hunt.stat.lv;$('gearLabel').textContent=s.gearName||(s.d.skill+' · 기본 장비');$('bag').textContent=(inCamp()?'장비·판매':'가방')+' '+bag.list.length;$('campHint').hidden=false;$('campHint').textContent=inCamp()?'안전지대 · 전투 시간 정지':'안전지대: 시작 지점 아래 푸른 원';$('hp').max=p.max;$('hp').value=p.hp;
 $('hpText').textContent='HP '+p.hp+'/'+p.max;
 $('hp').setAttribute('aria-valuetext',p.hp+' / '+p.max);
 $('xp').max=s.target;$('xp').value=s.xp;
 $('time').textContent=inCamp()?'안전지대':s.hunt?Hunt.progress(s.hunt,s.kills):sec?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'보스전';
 $('skillName').textContent=p.combo>0?(model[s.gear]?.finish||'회전 베기'):(model[s.gear]?.skill||s.d.skill);
 $('skillState').textContent=p.combo>0?(p.chain?'연계 예약':'한 번 더 · '+p.combo.toFixed(1)+'초'):p.cd>0?p.cd.toFixed(1)+'초':'사용 가능 · Space';
 $('skill').classList.toggle('ready',p.cd<=0||p.combo>0);$('bossbar').hidden=!boss;
 if(boss){$('bossName').textContent=s.hunt?Hunt.maps[s.hunt.id].boss:'균열의 파수꾼';$('bosshp').max=boss.max;$('bosshp').value=boss.hp;}
 $('toast').textContent=s.t<s.toastAt?s.toast:'';if(globalThis.rpgReady)RPG.hud();
}
const art=Object.fromEntries(["floor_1","floor_2","floor_3","floor_4","floor_5","chest_full_open_anim_f0","column_wall","knight_m_idle_anim_f0","knight_m_run_anim_f0","knight_m_run_anim_f2","knight_f_idle_anim_f0","knight_f_run_anim_f0","knight_f_run_anim_f2","elf_m_idle_anim_f0","elf_m_run_anim_f0","elf_m_run_anim_f2","skelet_idle_anim_f0","skelet_run_anim_f0","skelet_run_anim_f2","goblin_idle_anim_f0","goblin_run_anim_f0","goblin_run_anim_f2","ogre_idle_anim_f0","ogre_run_anim_f0","ogre_run_anim_f2","big_demon_idle_anim_f0","big_demon_run_anim_f0","big_demon_run_anim_f2"].map(k=>{const v=new Image();v.src='art/'+k+'.png?v='+BUILD;return [k,v];}));
const ready=k=>art[k]?.complete&&art[k].naturalWidth>0;
function tile(k,x,y,w,h=w,flip=false){if(!ready(k))return false;const im=art[k];if(flip){g.save();g.translate(x+w,y);g.scale(-1,1);g.drawImage(im,0,0,w,h);g.restore();}else g.drawImage(im,x,y,w,h);return true;}
const heroSprites={great:'knight_m',shield:'knight_f',bow:'elf_m'};
const mobSprites={grunt:'skelet',fast:'goblin',tank:'ogre',elite:'ogre',boss:'big_demon'};
function actor(base,x,y,w,moving,flip,phase){
 const k=base+(moving?'_run_anim_f'+(Math.floor(phase*10)%2?'2':'0'):'_idle_anim_f0');
 const im=art[k]; if(!ready(k))return false;const h=w*im.naturalHeight/im.naturalWidth;
 return tile(k,x-w/2,y-h+10,w,h,flip);
}
function circle(x,y,r,fill,stroke){g.beginPath();g.arc(x,y,r,0,T);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.stroke()}}
function cone(x,y,a,r,arc,fill,stroke){g.beginPath();g.moveTo(x,y);g.arc(x,y,r,a-arc,a+arc);g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.stroke()}}
const reducedFx=matchMedia('(prefers-reduced-motion: reduce)');
// Fixed 8 ms simulation steps leave a sub-step remainder every frame; draw the hero (and camera) at the
// interpolated position between the previous and latest step so 60/90/120 Hz screens move evenly.
function draw(dt){
 const p=s?.p;let hx,hy;
 if(p&&mode==='run'&&Math.abs(p.x-p.px)<30&&Math.abs(p.y-p.py)<30){
  const a=bound(stepDebt/.008,0,1);hx=p.x;hy=p.y;p.x=p.px+(hx-p.px)*a;p.y=p.py+(hy-p.py)*a;
 }
 try{paint(dt)}finally{if(hx!==undefined){p.x=hx;p.y=hy;}}
}
// Composite the offscreen three.js hero into the 2D arena. The frame is rendered at on-screen size (zoom*dpr) with a
// top-down-compatible orthographic camera whose ground squash equals Depth.squash, so feet land exactly on (p.x,p.y).
function hero3d(p,dpr,ox,oy,zoom,yy,chapel){
 const H=globalThis.Hero3D,style=chapel?'chapel':undefined;
 if(!H||typeof H.frame!=='function'||!H.ready(s.k,style))return false;
 try{
  const f=H.frame({k:s.k,a:s.k==='bow'&&p.pose>0?(p.shotAngle??p.a):(p.ha??p.a),p,zoom,dpr,calm:reducedFx.matches,time:performance.now()/1000,
   head:!!RPG.equippedAt('head'),body:!!RPG.equippedAt('body'),gear:s.gear,style});
  if(!f)return false;
  Depth.footShadow(p,chapel?13:19,true);
  const hurt=p.iframe>0&&Math.floor(performance.now()/62)%2===0;
  g.save();
  try{g.setTransform(dpr,0,0,dpr,0,0);if(hurt)g.globalAlpha=.65;g.drawImage(f.canvas,ox+p.x*zoom+f.dx,oy+p.y*yy+f.dy,f.w,f.h);}
  finally{g.restore();}
  return true;
 }catch(e){try{H.fail?.(e)}catch{}return false;}
}
// 폐성당 only: draw a non-boss enemy from baked 3D frames (same camera/projection as hero3d). Returns the figure height in
// world-y units (for the HP bar) or 0 so the caller draws the old sprite instead (no WebGL, boss, bake not ready).
function mob3d(e,a,dpr,ox,oy,zoom,yy){
 const H=globalThis.Hero3D;
 if(e.type==='boss'||!H||typeof H.enemy!=='function')return 0;
 try{
  const wind=e.wind>0,f=H.enemy({kind:e.type,a,moving:!wind,wind,phase:s.t*6+e.x*.012,zoom,dpr,calm:reducedFx.matches});
  if(!f)return 0;
  const sx=ox+e.x*zoom,sy=oy+e.y*yy;
  g.save();
  try{
   g.setTransform(dpr,0,0,dpr,0,0);
   if(e.hit>0&&'filter' in g)g.filter='brightness(1.9)';
   g.drawImage(f.canvas,sx+f.dx,sy+f.dy,f.w,f.h);
   g.filter='none';
   if(wind){g.fillStyle='#ff382e';g.font='bold 15px system-ui';g.textAlign='center';g.fillText('!',sx,sy-f.top-4);}
  }finally{g.restore();}
  return f.top/yy;
 }catch(err){return 0;}
}
function drawElements(){
 const calm=reducedFx.matches;
 for(const z of s.flames){
  if(z.phase==='wind'){
   const f=bound(1-(z.at-s.t)/FLAME.wind,0,1);g.globalAlpha=.3+.4*f;g.lineWidth=2;circle(z.x,z.y,FLAME.r*(.45+.55*f),'#ff8a3d26','#ffb36a');g.globalAlpha=1;continue;
  }
  const left=bound((z.end-s.t)/FLAME.life,0,1),r=FLAME.zoneR;
  const gr=g.createRadialGradient(z.x,z.y,2,z.x,z.y,r);gr.addColorStop(0,'rgba(255,160,50,'+(.14+.26*left).toFixed(2)+')');gr.addColorStop(1,'rgba(190,40,15,0)');
  g.fillStyle=gr;g.beginPath();g.arc(z.x,z.y,r,0,T);g.fill();
  g.globalAlpha=.35+.45*left;g.lineWidth=2;g.setLineDash([5,5]);circle(z.x,z.y,r,null,'#ff9d4d');g.setLineDash([]);
  for(let i=0;i<8;i++){
   const a=i*2.39+z.x*.01,d=(i*17%r)*.9,flick=calm?1:.5+.5*Math.sin(s.t*9+i*1.7);
   g.globalAlpha=left*flick;g.fillStyle=i%2?'#ffd27a':'#ff7a3d';g.fillRect(z.x+Math.cos(a)*d-1.5,z.y+Math.sin(a)*d*.8-(calm?0:(s.t*14+i*5)%9)-1.5,3,3);
  }
  g.globalAlpha=1;
 }
 for(const b of s.bolts){
  const a=bound(b.ttl/.5,0,1);let px=b.ox,py=b.oy,jag=0;
  g.lineCap='round';g.lineJoin='round';
  for(const h of b.hops){
   if(s.t<h.at-.01)break;
   const tx=h.e.hp>0?h.e.x:h.x,ty=(h.e.hp>0?h.e.y:h.y)-10;
   for(const [w,c] of [[7,'#58c8ff55'],[2.2,'#f2fcff']]){
    g.globalAlpha=Math.min(1,a*1.6);g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(px,py);
    for(let i=1;i<=4;i++){
     const u=i/4,nx=-(ty-py),ny=tx-px,len=Math.hypot(nx,ny)||1,off=i<4&&!calm?(((b.seed+jag*13+i*29)%9)-4)*2.4:0;
     g.lineTo(px+(tx-px)*u+nx/len*off,py+(ty-py)*u+ny/len*off);
    }
    g.stroke();
   }
   g.globalAlpha=a;circle(tx,ty,9*a+3,'#c9efff88',null);
   px=tx;py=ty;jag++;
  }
  g.globalAlpha=1;g.lineCap='butt';g.lineJoin='miter';
 }
}
function paint(dt){
 const {w,h,d}=size;if(!w||!h)return;g.setTransform(d,0,0,d,0,0);g.fillStyle='#10131e';g.fillRect(0,0,w,h);
 const p=s?.p||{x:670,y:510};if(s){const smooth=1-Math.exp(-dt*14);s.camX+=(p.x-s.camX)*smooth;s.camY+=(p.y-s.camY)*smooth;s.wiggle=Math.max(0,s.wiggle-dt);}
 const tremor=!reducedFx.matches&&s?.wiggle>0?Math.sin(s.wiggle*180)*s.wiggle*21:0;const zoom=bound(Math.min(w/580,h/440),.60,1.46),ox=w/2-(s?.camX??p.x)*zoom+tremor,yy=zoom*Depth.squash,oy=h/2-(s?.camY??p.y)*yy;projection={ox,oy,zoom,yy};
 g.translate(ox,oy);g.scale(zoom,yy);g.imageSmoothingEnabled=false;
 const chapel=s?.hunt?.id==='chapel',forest=chapel&&Depth.forestReady();if(s)s.forestOn=!!forest;
 if(chapel){const H=globalThis.Hero3D;H?.beginFrame?.();H?.warm?.({zoom,dpr:d});}
 g.drawImage(Depth.ground(forest?'forest':s?(s.hunt?.id||'drill'):'chapel'),0,0,map.w,map.h);
 if(s){
  if(!forest)Hunt.paint(s.hunt);
  Hunt.hazard(s.hunt);RPG.drawLoot();
  if(point){g.lineWidth=2;circle(point.x,point.y,9,'#82ddda25','#c4e9e8b8');circle(point.x,point.y,2,'#c4e9e8');}
  for(const {x,y,item} of s.drops){g.lineWidth=2;const col=Hunt.rarity[item.rank??0].color;circle(x,y,18,col+'35',col);if(!tile('chest_full_open_anim_f0',x-12,y-18,24)){g.fillStyle='#ffdb80';g.fillRect(x-5,y-5,10,10);}}
  for(const e of [...s.en].sort((a,b)=>a.y-b.y)){
   if(e.wind>0){g.lineWidth=2;circle(e.x,e.y,e.type==='boss'?100:e.r+(forest?18:14),'#d55f6b28','#f48087');}
   const a=angle(e,p);
   if(e.hit>0)circle(e.x,e.y,e.r+5,'#ffba8b62');
   const top=chapel?mob3d(e,a,d,ox,oy,zoom,yy):0; // baked 3D enemy (its own soft shadow is part of the frame)
   if(!top){
    if(!forest)Depth.shadow(e.x,e.y,e.r,s.hunt?.id);
    if(forest)Depth.pixel(e,a);
    else Depth.rig(e.x,e.y,e.type,s.t+e.x*.012,e.wind<=0,a,e.hit>0,e.wind>0?.5:0);
   }
   const barY=top?e.y-top-7:e.y-(forest?62:e.r+12);
   if(e.type==='elite'&&(Math.abs(e.x-p.x)>60||barY<p.y-64||barY>p.y+12)){g.fillStyle='#46374b';g.fillRect(e.x-20,barY,40,4);g.fillStyle='#fcda88';g.fillRect(e.x-20,barY,40*bound(e.hp/e.max,0,1),4);}
   else if(top&&e.type!=='elite'&&e.hp<e.max){g.fillStyle='#2c2335';g.fillRect(e.x-14,barY,28,3);g.fillStyle='#e58a8a';g.fillRect(e.x-14,barY,28*bound(e.hp/e.max,0,1),3);}
  }
  for(const f of s.fx){const a=f.ttl/f.dur;if(f.spin){
    // Damage resolves immediately across the full disk. Fade its rim under the sweeping edge.
    g.globalAlpha=a*.6;g.lineWidth=2;circle(f.x,f.y,f.r,null,f.color);
    const tip=f.a+(1-a)*T;
    g.globalAlpha=a;g.strokeStyle='#ffedbd';g.lineWidth=6;
    g.beginPath();g.arc(f.x,f.y,f.r,tip-1.9,tip);g.stroke();g.globalAlpha=1;continue;
   }
   if(!reducedFx.matches){
    g.globalAlpha=a*.85;g.strokeStyle=s.d.color;g.lineWidth=2;
    if(s.k==='shield'){
     for(let j=-2;j<=2;j++){
      const mid=f.a+j*f.arc*.4;
      g.beginPath();g.arc(f.x,f.y,f.r*(1.1-.24*a),mid-f.arc*.16,mid+f.arc*.16);g.stroke();
     }
    }else if(s.k==='great'){
     const edge=f.a+f.arc*(1-2*a);
     g.beginPath();g.arc(f.x,f.y,f.r*.88,edge-.56*f.arc,edge);g.stroke();
    }
   }
   g.globalAlpha=a*.13;cone(f.x,f.y,f.a,f.r,f.arc,f.color);g.globalAlpha=a*.87;g.lineWidth=3;g.beginPath();g.arc(f.x,f.y,f.r*(.74+.26*(1-a)),f.a-f.arc,f.a+f.arc);g.strokeStyle=f.color;g.stroke();g.globalAlpha=1;}
  drawElements();
  for(const a of s.sparks){g.globalAlpha=Math.min(1,a.t*6);g.strokeStyle=a.c;g.lineWidth=2.5;g.beginPath();g.moveTo(a.x,a.y);g.lineTo(a.x-a.vx*.055,a.y-a.vy*.055);g.stroke();}g.globalAlpha=1;
  // Every bullet is drawn where it physically is: bright head plus a tail that only covers distance already flown.
  g.lineCap='round';
  for(const q of s.shots){
   const heavy=q.power>20,len=Math.min(heavy?84:32,Math.max(6,q.range-q.left)),ca=Math.cos(q.a),sa=Math.sin(q.a);
   if(heavy&&!reducedFx.matches){
    g.save();g.translate(q.x,q.y);g.rotate(q.a);g.fillStyle='#fff597';
    for(let i=12;i<len;i+=18)g.fillRect(-i,-1,9,2);
    g.restore();
   }
   g.strokeStyle=heavy?'#ff9839aa':'#ffe9a870';g.lineWidth=heavy?6:4;g.beginPath();g.moveTo(q.x-ca*len,q.y-sa*len);g.lineTo(q.x,q.y);g.stroke();
   g.strokeStyle=heavy?'#ffe7a0':'#fffbe2';g.lineWidth=heavy?2.6:1.8;g.beginPath();g.moveTo(q.x-ca*len*.55,q.y-sa*len*.55);g.lineTo(q.x,q.y);g.stroke();
   circle(q.x,q.y,heavy?3.4:2.4,'#ffffff');
  }
  g.lineCap='butt';
  // Modest-accuracy cue: while a gunner moves, two faint lines show how wide auto fire can scatter.
  if(s.k==='bow'&&mode==='run'&&!inCamp()){
   const tg=gunTarget();
   if(tg){const a=angle(p,tg),sp=gunSpread(a);if(sp>.02){g.globalAlpha=.3;g.strokeStyle='#fff2a8';g.lineWidth=1.5;for(const o of [-sp,sp]){g.beginPath();g.moveTo(p.x+Math.cos(a+o)*26,p.y+Math.sin(a+o)*26);g.lineTo(p.x+Math.cos(a+o)*190,p.y+Math.sin(a+o)*190);g.stroke();}g.globalAlpha=1;}}
  }
  if(p.guard>0){g.lineWidth=3;cone(p.x,p.y,p.a,30,s.gear==='guard'?1.71:1.05,'#91ffab61','#b6ffd8');}
  for(const d of s.dust){const f=d.t/d.dur;g.globalAlpha=f*.42;circle(d.x,d.y,d.r*(1+(1-f)*1.1),'#d3d8e8');}
  g.globalAlpha=1;Depth.heading(p,s.d.color);
  g.lineWidth=2;if(s.echoShield>s.t)circle(p.x,p.y,23,'#a6e8ff1d','#a6e8ff');if(p.combo>0){
   g.strokeStyle=p.chain?'#fff':'#ffdf72';g.lineWidth=3;g.beginPath();
   g.arc(p.x,p.y+5,23,-pi/2,T*p.combo/.92-pi/2);g.stroke();
  }
  if(s.healFx>0){const f=1-s.healFx/.4;g.globalAlpha=(1-f)*.8;g.lineWidth=2.5;circle(p.x,p.y,16+f*22,'#7dffa622','#8dffb0');g.globalAlpha=1;}
  // Real 3D hero (hero3d.mjs) on every map; if WebGL or the models are unavailable the previous 2D hero is drawn.
  if(!hero3d(p,d,ox,oy,zoom,yy,chapel)){if(forest)Depth.pixel(p,s.k==='bow'&&p.pose>0?(p.shotAngle??p.a):p.a,s.k);else Depth.hero(p,s.k);}
  for(const f of s.float){g.globalAlpha=bound(f.t*3,0,1);g.fillStyle=f.color;g.font='bold 14px system-ui';g.textAlign='center';g.fillText(f.text,f.x,f.y);}
  g.globalAlpha=1;
 }
 g.setTransform(d,0,0,d,0,0);
 if(!forest){const rim=g.createRadialGradient(w/2,h/2,Math.min(w,h)*.21,w/2,h/2,Math.hypot(w,h)*.57);rim.addColorStop(0,'#12102200');rim.addColorStop(1,'#100a22af');g.fillStyle=rim;g.fillRect(0,0,w,h);}
 if(s?.flash>0){g.strokeStyle='#a95071';g.lineWidth=5;g.strokeRect(2,2,w-4,h-4);}
 // visible neutral state on touch screens: a faint ring where the left thumb can start
 if(!stick&&mode==='run'&&matchMedia('(pointer:coarse)').matches){g.lineWidth=2;circle(Math.max(64,w*.14),h-Math.max(110,h*.2),33,'#201d3a38','#c6a5d46a');circle(Math.max(64,w*.14),h-Math.max(110,h*.2),11,'#f0c5e355');}
 if(stick&&mode==='run'){g.lineWidth=2;circle(stick.x,stick.y,33,'#201d3a65','#c6a5d4');const [dx,dy]=norm(stick.dx,stick.dy);circle(stick.x+dx*24,stick.y+dy*24,11,'#f0c5e3');}
}
let stepDebt=0;
function stopOnError(e){mode='error';keys.clear();stick=null;point=null;console.error('Rift '+BUILD,e);const box=$('runtimeError');box.hidden=false;box.querySelector('small').textContent=String(e?.message||e||'Unknown error').slice(0,180);}
function frame(now){const dt=bound((now-last)/1000,0,.05);last=now;
 try{
  if(mode==='run'&&!document.hidden){stepDebt+=dt;while(stepDebt>=.008&&mode==='run'){tick(.008);stepDebt-=.008;}}else stepDebt=0;
  if(now-uiTime>75){if(s)sync();uiTime=now;}
  if(!document.hidden)draw(dt);
 }catch(error){stopOnError(error);return;}
 requestAnimationFrame(frame);
}
function boot(){
 if(typeof Hunt.goal!=='function'||typeof Depth.hero!=='function'||!globalThis.rpgReady||!globalThis.invReady)throw Error('Incomplete build: '+BUILD);
 Hunt.bind();bindLobby();$('build').textContent=BUILD;$('retry').onclick=()=>location.reload();requestAnimationFrame(frame);
}
addEventListener('DOMContentLoaded',()=>{try{boot()}catch(e){$('retry').onclick=()=>location.reload();stopOnError(e);}});
