'use strict';
const $=id=>document.getElementById(id), cv=$('arena'),g=cv.getContext('2d'),pi=Math.PI,T=2*pi;
const kit={
 great:{name:'전사 · 대검',hp:110,spd:194,auto:0.83,skill:'파고들기',cd:4.8,color:'#ff9a80'},
 shield:{name:'전사 · 검방',hp:124,spd:174,auto:0.74,skill:'방패 올리기',cd:4.2,color:'#83debd'},
 bow:{name:'궁수',hp:91,spd:208,auto:0.53,skill:'관통 사격',cd:4.3,color:'#b9c7ff'}
};
const items={
 great:[['핏빛 대검','회전 베기 범위가 커집니다.','wide'],['재빠른 칼자루','기술 재사용이 24% 빨라집니다.','quick']],
 shield:[['수호 방패','막아낸 직후 회복량이 늘어납니다.','heal'],['성문 방패','막을 수 있는 정면 각도가 넓어집니다.','guard']],
 bow:[['장궁','기술 화살이 더 멀리 더 많은 적을 관통합니다.','pierce'],['서리 활시위','기술에 맞은 적이 잠시 느려집니다.','frost']]
};
let s=null, selected='great', size={w:0,h:0,d:1}, keys=new Set(), stick=null, last=performance.now(), mode='home', lastFocus=null;
let best={};try{best=JSON.parse(localStorage.getItem('newgame.rift.alpha.best')||'{}')||{}}catch{}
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
 const d=kit[k];return {k,d,dur,t:0,p:{x:670,y:510,hp:d.hp,max:d.hp,a:0,cd:0,auto:0,iframe:0,dash:0,guard:0,combo:0}, hits:[],fx:[],float:[],en:[],shots:[],xp:0,lv:1,target:11,kills:0,guardHits:0,combos:0,gear:null,drop:null,elite:false,boss:false,next:0.55,dam:1,rate:1,lootCount:0,items:null,toast:'',toastAt:0,rng:seed(dur===60?834:938), flash:0};
}
function choose(k){if(!kit[k])return;selected=k;document.querySelectorAll('[data-kit]').forEach(n=>n.setAttribute('aria-pressed',String(n.dataset.kit===k)))}
document.querySelectorAll('[data-kit]').forEach(n=>n.onclick=()=>choose(n.dataset.kit));
function playing(){mode='run';$('dialog').hidden=true;last=performance.now();keys.clear();stick=null;}
function start(dur){s=init(selected,dur);uiTime=0;$('home').hidden=true;$('hud').hidden=$('controls').hidden=$('keys').hidden=false;playing();notice(dur===60?'연습: 정예는 18초에 등장':'정예는 45초에 등장합니다');sync();}
$('start').onclick=()=>start(300);$('drill').onclick=()=>start(60);
function home(){mode='home';s=null;stick=null;keys.clear();$('home').hidden=false;$('dialog').hidden=$('hud').hidden=$('controls').hidden=$('keys').hidden=$('bossbar').hidden=true;$('toast').textContent='';focusEl($('start'));}
function prompt(label,title,body,choices){
 $('dlgLabel').textContent=label;$('dlgTitle').textContent=title;$('dlgText').textContent=body;
 const nodes=choices.map(([title,note,fn])=>{const b=document.createElement('button'),strong=document.createElement('strong');strong.textContent=title;b.append(strong);if(note){const sub=document.createElement('small');sub.textContent=note;b.append(sub);}b.onclick=fn;return b;});
 $('dlgButtons').replaceChildren(...nodes);$('dialog').hidden=false;keys.clear();stick=null;focusEl(nodes[0]);
}
function pause(){if(mode==='run'){mode='pause';lastFocus=document.activeElement;prompt('PAUSED','잠깐 멈춤','다시 시작할 때까지 전투 시간이 흐르지 않아요.',[['계속하기','',()=>{playing();focusEl(lastFocus)}],['무기 선택으로','현재 전투는 종료돼요.',home]]);}else if(mode==='pause'){playing();focusEl(lastFocus);}}
$('pause').onclick=pause;$('skill').onclick=()=>skill();$('skill').addEventListener('pointerdown',e=>e.preventDefault());
addEventListener('keydown',e=>{
 if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)&&mode==='run')e.preventDefault();
 if(e.code==='Escape'){e.preventDefault();if(!e.repeat)pause();return}
 if(mode!=='run')return;if(e.code==='Space'&&!e.repeat){skill();return}keys.add(e.code);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();stick=null;});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='run')pause();});
cv.addEventListener('pointerdown',e=>{if(mode!=='run'||stick)return;cv.setPointerCapture(e.pointerId);stick={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0};});
cv.addEventListener('pointermove',e=>{if(stick?.id===e.pointerId){stick.dx=e.clientX-stick.x;stick.dy=e.clientY-stick.y;}});
for(const e of ['pointercancel','pointerup','lostpointercapture'])cv.addEventListener(e,ev=>{if(stick?.id===ev.pointerId)stick=null;});
function notice(msg){s.toast=msg;s.toastAt=s.t+2.4;}
function wave(x,y,a,r,arc,color){s.fx.push({x,y,a,r,arc,color,ttl:.27,dur:.27});}
function number(x,y,text,color){if(s.float.length<75)s.float.push({x,y,text,color,t:.55});}
function hit(e,base,slow=0){if(e.hp<=0)return;const amt=Math.round(base*s.dam);e.hp-=amt;e.hit=.11;e.slow=Math.max(e.slow,slow);number(e.x,e.y-13,amt,'#ffe1ab');}
function cut(r,arc,damage){const p=s.p;wave(p.x,p.y,p.a,r,arc,s.d.color);for(const e of s.en)if(gap(p,e)<=r+e.r&&inArc(angle(p,e),p.a,arc))hit(e,damage);}
function arrow(power,pierce,range,slow=0){const p=s.p;s.shots.push({x:p.x,y:p.y,a:p.a,v:520,left:range,power,pierce,slow,hit:new Set()});}
function skill(){
 if(mode!=='run'||!s)return false;
 const p=s.p,k=s.k;if(k==='great'&&p.combo>0){
   p.combo=0;p.dash=0;s.combos++;cut(s.gear==='wide'?140:110,pi,42);notice('회전 베기');return true;
 }
 if(p.cd>0)return false;
 p.cd=s.d.cd*(s.gear==='quick'?.76:1);
 if(k==='great'){p.dash=.16;p.combo=.9;p.slashHit=new Set();cut(57,1.03,21);notice('한 번 더 누르면 회전 베기');}
 if(k==='shield'){p.guard=.66;notice('정면 공격을 막으면 회복');}
 if(k==='bow'){arrow(36,s.gear==='pierce'?10:6,s.gear==='pierce'?650:485,s.gear==='frost'?2.0:0);wave(p.x,p.y,p.a,52,.31,s.d.color);notice('관통 사격');}
 return true;
}
function spawn(type){
 const {p,rng}=s,a=rng()*T,d=270+rng()*100;
 const data={grunt:[35,66,11,9,'#d87887'],fast:[25,112,9,8,'#f6af75'],tank:[105,40,17,17,'#b185d8'],elite:[s.dur===60?210:320,70,23,20,'#e6bd7a'],boss:[s.dur===60?410:720,53,31,27,'#f085b9']}[type];
 const [hp,spd,r,damage,c]=data;
 let x=bound(p.x+Math.cos(a)*d,33,map.w-33), y=bound(p.y+Math.sin(a)*d,33,map.h-33);
 if(Math.hypot(x-p.x,y-p.y)<150){x=bound(p.x-Math.cos(a)*d,33,map.w-33);y=bound(p.y-Math.sin(a)*d,33,map.h-33);}
 s.en.push({type,x,y,hp,max:hp,spd,r,damage,c,wind:0,atk:0,slow:0,hit:0});
}
function damage(e){
 const p=s.p;if(p.iframe>0)return;
 if(p.guard>0&&inArc(angle(p,e),p.a,s.gear==='guard'?1.71:1.05)){
  const heal=s.gear==='heal'?14:8;p.hp=Math.min(p.max,p.hp+heal);p.iframe=.40;p.guard=0;s.guardHits++;hit(e,20);wave(p.x,p.y,p.a,70,1.1,'#9ff7c3');number(p.x,p.y-23,'막기 +'+heal,'#a6ffd6');return;
 }
 p.hp=Math.max(0,p.hp-e.damage);p.iframe=.58;s.flash=.18;number(p.x,p.y-23,'−'+e.damage,'#ff8899');
}
function loot(){
 if(s.drop===null)return;s.drop=null;mode='choose';
 prompt('장비 드랍','정예 전리품','한 가지를 장착하세요. 이번 전투에서 바로 적용됩니다.',items[s.k].map(([name,desc,id])=>[name,desc,()=>{s.gear=id;s.gearName=name;s.lootCount++;playing();notice(name+' 장착');sync()}]));
}
function level(){
 s.xp-=s.target;s.lv++;s.target=Math.ceil(s.target*1.46);mode='choose';
 prompt('레벨 '+s.lv,'이번 판의 성장 선택','하나를 고르면 전투가 이어집니다.',[
 ['날카로운 무기','모든 공격 피해 +15%',()=>{s.dam*=1.15;playing();notice('공격 피해 증가')}],
 ['튼튼한 몸','최대 체력 +16, 체력 +24',()=>{s.p.max+=16;s.p.hp=Math.min(s.p.max,s.p.hp+24);playing();notice('체력 증가')}],
 ['빠른 기본기','기본 공격 간격 12% 단축',()=>{s.rate*=.88;playing();notice('기본 공격 빨라짐')}]
 ]);
}
function end(win){
 mode='ended';s.win=win;
 const label=String(s.dur)+'-'+s.k, old=Number(best[label]||0);
 if(s.kills>old){best[label]=s.kills;try{localStorage.setItem('newgame.rift.alpha.best',JSON.stringify(best))}catch{}}
 prompt('전투 기록',win?'균열 봉인 성공':'쓰러졌습니다',s.d.name+' · 처치 '+s.kills+' · 레벨 '+s.lv+' · '+(s.gearName||'장비 미획득')+(s.k==='great'?' · 연계 '+s.combos+'회':s.k==='shield'?' · 방어 성공 '+s.guardHits+'회':'')+'. 최고 기록 '+Math.max(old,s.kills)+' 처치.',[
 ['같은 무기로 다시','',()=>start(s.dur)],['다른 무기 선택','',home]]);
}
function tick(dt){
 if(mode!=='run')return;
 const p=s.p; s.t+=dt; s.flash=Math.max(0,s.flash-dt);
 for(const k of ['cd','auto','iframe','combo','guard','dash'])p[k]=Math.max(0,p[k]-dt);
 let mx=Number(held('KeyD','ArrowRight'))-Number(held('KeyA','ArrowLeft')),my=Number(held('KeyS','ArrowDown'))-Number(held('KeyW','ArrowUp'));
 if(stick&&Math.hypot(stick.dx,stick.dy)>6){mx=stick.dx;my=stick.dy;}
 if(p.dash>0){mx=Math.cos(p.a);my=Math.sin(p.a);}
 const [dx,dy]=norm(mx,my);if((dx||dy)&&p.dash<=0&&p.guard<=0)p.a=Math.atan2(dy,dx);
 const v=p.dash>0?710:s.d.spd*(p.guard>0?.69:1);
 p.x=bound(p.x+dx*v*dt,17,map.w-17);p.y=bound(p.y+dy*v*dt,17,map.h-17);
 if(p.dash>0)for(const e of s.en)if(gap(p,e)<37+e.r&&!p.slashHit.has(e)){p.slashHit.add(e);hit(e,21);}
 if(!s.elite&&s.t>(s.dur===60?18:45)){s.elite=true;spawn('elite');notice('정예가 나타났습니다. 처치하고 장비를 주우세요.');}
 if(!s.boss&&s.t>s.dur-12){s.boss=true;spawn('boss');notice('균열의 파수꾼 등장');}
 if(s.t>=s.next&&s.en.length<85){const frac=s.t/s.dur;const r=s.rng();spawn(frac>.33&&r>.83?'tank':frac>.2&&r>.65?'fast':'grunt');s.next=s.t+Math.max(.28,1.48-frac*1.15);}
 if(p.auto<=0 && s.en.length){
  const near=s.en.reduce((a,e)=>!a||gap(p,e)<gap(p,a)?e:a,null);
  if(s.k==='bow'&&gap(p,near)<430){const a=p.a;p.a=angle(p,near);arrow(16,1,430);p.a=a;p.auto=s.d.auto*s.rate;}
  else if(s.k!=='bow'&&gap(p,near)<(s.k==='great'?78:63)){const a=p.a;if(!(dx||dy)&&p.guard<=0)p.a=angle(p,near);cut(s.k==='great'?76:61,s.k==='great'?1.33:1.12,s.k==='great'?26:21);if(p.guard>0)p.a=a;p.auto=s.d.auto*s.rate;}
 }
 for(const q of s.shots){
  const bx=q.x,by=q.y;q.x+=Math.cos(q.a)*q.v*dt;q.y+=Math.sin(q.a)*q.v*dt;q.left-=q.v*dt;
  for(const e of s.en)if(q.pierce>0&&!q.hit.has(e)&&e.hp>0&&Math.hypot(e.x-(q.x+bx)/2,e.y-(q.y+by)/2)<e.r+10){q.hit.add(e);q.pierce--;hit(e,q.power,q.slow);}
 }
 s.shots=s.shots.filter(q=>q.left>0&&q.pierce>0);
 for(let i=0;i<s.en.length;i++){
  const e=s.en[i];if(e.hp<=0)continue;
  e.hit=Math.max(0,e.hit-dt);e.atk=Math.max(0,e.atk-dt);e.slow=Math.max(0,e.slow-dt);
  let d=gap(p,e),strike=e.type==='boss'?100:e.r+18;
  if(e.wind>0){e.wind-=dt;if(e.wind<=0){if(d<strike+5)damage(e);e.atk=e.type==='boss'?1.6:.7;}}
  else if(d<strike&&e.atk<=0)e.wind=e.type==='boss'?.65:e.type==='elite'?.40:.25;
  else if(d>e.r+12){
   let [u,v]=norm(p.x-e.x,p.y-e.y),avoidX=0,avoidY=0;
   for(let j=0;j<s.en.length;j++){if(i===j)continue;const o=s.en[j];const x=e.x-o.x,y=e.y-o.y,h=Math.hypot(x,y),min=e.r+o.r;if(h>0&&h<min){avoidX+=x/h*(1-h/min);avoidY+=y/h*(1-h/min);}}
   [u,v]=norm(u+avoidX*.9,v+avoidY*.9);let speed=e.spd*(e.slow>0?.52:1);e.x+=u*speed*dt;e.y+=v*speed*dt;
  }
 }
 let defeated=false;
 s.en=s.en.filter(e=>{if(e.hp>0)return true;s.kills++;s.xp+=e.type==='boss'?8:e.type==='elite'?6:e.type==='tank'?3:1;if(e.type==='elite'){s.drop={x:e.x,y:e.y};notice('장비 드랍! 가까이 가면 장착할 수 있어요.');}if(e.type==='boss')defeated=true;return false;});
 s.fx=s.fx.filter(f=>(f.ttl-=dt)>0); s.float=s.float.filter(f=>{f.y-=20*dt;return(f.t-=dt)>0});
 if(p.hp<=0){sync();end(false);return;}
 if(defeated){sync();end(true);return;}
 if(s.drop&&gap(p,s.drop)<32){loot();return;}
 if(s.xp>=s.target){level();return;}
}
function sync(){
 if(!s)return;const p=s.p,sec=Math.max(0,Math.ceil(s.dur-s.t)),boss=s.en.find(e=>e.type==='boss');
 $('job').textContent=s.d.name+' · Lv.'+s.lv;$('hp').max=p.max;$('hp').value=p.hp;
 $('xp').max=s.target;$('xp').value=s.xp;
 $('time').textContent=sec?Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0'):'보스전';
 $('skillName').textContent=p.combo>0?'회전 베기':s.d.skill;
 $('skillState').textContent=p.combo>0?'지금 한 번 더!':p.cd>0?p.cd.toFixed(1)+'초':'사용 가능 · Space';
 $('skill').classList.toggle('ready',p.cd<=0||p.combo>0);$('bossbar').hidden=!boss;
 if(boss){$('bosshp').max=boss.max;$('bosshp').value=boss.hp;}
 $('toast').textContent=s.t<s.toastAt?s.toast:'';
}
const decor=(()=>{const r=seed(234);return Array.from({length:145},()=>[40+r()*1260,40+r()*940,2+r()*11,r()]);})();
function circle(x,y,r,fill,stroke){g.beginPath();g.arc(x,y,r,0,T);if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.stroke()}}
function cone(x,y,a,r,arc,fill,stroke){g.beginPath();g.moveTo(x,y);g.arc(x,y,r,a-arc,a+arc);g.closePath();if(fill){g.fillStyle=fill;g.fill()}if(stroke){g.strokeStyle=stroke;g.stroke()}}
function draw(){
 const {w,h,d}=size;if(!w||!h)return;g.setTransform(d,0,0,d,0,0);g.fillStyle='#10131e';g.fillRect(0,0,w,h);
 const p=s?.p||{x:670,y:510};const zoom=bound(Math.min(w/580,h/440),.60,1.42),ox=w/2-p.x*zoom,oy=h/2-p.y*zoom;
 g.translate(ox,oy);g.scale(zoom,zoom);
 g.fillStyle='#1c2631';g.fillRect(0,0,map.w,map.h);
 g.lineWidth=1;g.strokeStyle='#344151';g.beginPath();
 for(let x=20;x<map.w;x+=40){g.moveTo(x,0);g.lineTo(x,map.h)}
 for(let y=20;y<map.h;y+=40){g.moveTo(0,y);g.lineTo(map.w,y)}g.stroke();
 g.strokeStyle='#68565a';g.lineWidth=5;g.strokeRect(4,4,map.w-8,map.h-8);
 for(const [x,y,r,v] of decor){g.globalAlpha=.70;circle(x,y,r,v>.55?'#293946':'#25323f');if(v>.87)circle(x,y,Math.max(1,r*.38),'#4a3e54');}g.globalAlpha=1;
 for(let i=0;i<3;i++){circle(670,510,82+i*25,null,'#423953');}
 if(s){
  if(s.drop){const {x,y}=s.drop;g.lineWidth=2;circle(x,y,24,'#e3a22d31','#ffdc87');g.save();g.translate(x,y);g.rotate(pi/4);g.fillStyle='#ffdb80';g.fillRect(-8,-8,16,16);g.restore();}
  for(const e of s.en){
   if(e.wind>0){g.lineWidth=2;circle(e.x,e.y,e.type==='boss'?100:e.r+14,'#d55f6b28','#f48087');}
   circle(e.x,e.y+5,e.r+3,'#0a0d18aa');circle(e.x,e.y,e.r,e.hit>0?'#fff3d1':e.c,'#251e2f');g.lineWidth=2;
   const a=angle(e,p);g.strokeStyle='#3a283e';g.beginPath();g.moveTo(e.x+Math.cos(a)*e.r*.2,e.y+Math.sin(a)*e.r*.2);g.lineTo(e.x+Math.cos(a)*e.r*.78,e.y+Math.sin(a)*e.r*.78);g.stroke();
   if(e.type==='elite'){g.fillStyle='#46374b';g.fillRect(e.x-20,e.y-e.r-12,40,4);g.fillStyle='#fcda88';g.fillRect(e.x-20,e.y-e.r-12,40*bound(e.hp/e.max,0,1),4);}
  }
  for(const f of s.fx){g.globalAlpha=f.ttl/f.dur*.54;g.lineWidth=4;cone(f.x,f.y,f.a,f.r,f.arc,f.color,'#fff3d0');g.globalAlpha=1;}
  for(const q of s.shots){g.strokeStyle='#e5d7ff';g.lineWidth=q.power>20?4:2;g.beginPath();g.moveTo(q.x,q.y);g.lineTo(q.x-Math.cos(q.a)*16,q.y-Math.sin(q.a)*16);g.stroke();}
  if(p.guard>0){g.lineWidth=3;cone(p.x,p.y,p.a,30,s.gear==='guard'?1.71:1.05,'#91ffab61','#b6ffd8');}
  circle(p.x,p.y+5,15,'#0c0e1b');g.lineWidth=2;circle(p.x,p.y,13,p.iframe>0?'#fff0d4':s.d.color,p.combo>0?'#ffdf72':'#f8dcc2');
  g.strokeStyle='#fff2bf';g.lineWidth=3;g.beginPath();g.moveTo(p.x+Math.cos(p.a)*5,p.y+Math.sin(p.a)*5);g.lineTo(p.x+Math.cos(p.a)*21,p.y+Math.sin(p.a)*21);g.stroke();
  for(const f of s.float){g.globalAlpha=bound(f.t*3,0,1);g.fillStyle=f.color;g.font='bold 14px system-ui';g.textAlign='center';g.fillText(f.text,f.x,f.y);}
  g.globalAlpha=1;
 }
 g.setTransform(d,0,0,d,0,0);
 const rim=g.createRadialGradient(w/2,h/2,Math.min(w,h)*.21,w/2,h/2,Math.hypot(w,h)*.57);rim.addColorStop(0,'#12102200');rim.addColorStop(1,'#100a22af');g.fillStyle=rim;g.fillRect(0,0,w,h);
 if(s?.flash>0){g.strokeStyle='#a95071';g.lineWidth=5;g.strokeRect(2,2,w-4,h-4);}
 if(stick&&mode==='run'){g.lineWidth=2;circle(stick.x,stick.y,33,'#201d3a65','#c6a5d4');const [dx,dy]=norm(stick.dx,stick.dy);circle(stick.x+dx*24,stick.y+dy*24,11,'#f0c5e3');}
}
function frame(now){const dt=bound((now-last)/1000,0,.037);last=now;tick(dt);if(now-uiTime>75){if(s)sync();uiTime=now;}draw();requestAnimationFrame(frame);}
requestAnimationFrame(frame);
