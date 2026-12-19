'use strict';
const Hunt=(()=>{
 const maps={
  mist:{name:'안개 숲길',boss:'안개 사냥꾼',elite:'숲의 추적자',loot:'잔향 귀걸이',unique:'echo',type:4,goal:16,accent:'#83efba',hint:'질주하는 망령 · 순환 산책로',w:1760,h:1280,
   // original footprints first (tests and spawns rely on them), then the east grove and southern marsh
   blocks:[[450,440,84,140],[806,440,84,140],[1420,330,70,70],[1560,560,80,80],[1440,800,70,70],[1650,300,56,56],[300,1120,90,80],[720,1160,100,70],[1120,1110,80,80],[1300,1190,120,50]]},
  crypt:{name:'폐허 묘지',boss:'묘지의 집행자',elite:'석관 수호자',loot:'불씨 반지',unique:'ember',type:7,goal:18,accent:'#efafff',hint:'골렘 호위대 · 무너진 기둥 사이로 유인',w:1640,h:1300,
   blocks:[[482,302,68,68],[764,352,64,64],[360,500,72,72],[912,480,70,70],[532,670,64,64],[798,736,72,72],[1400,300,90,50],[1400,520,90,50],[1400,740,90,50],[1530,420,60,110],[330,1100,100,60],[700,1130,120,70],[1050,1090,90,90],[1300,1120,140,60]]},
  chapel:{name:'폐성당',boss:'낙인의 사제',elite:'방패 정예',loot:'잔향 귀걸이',unique:'echo',type:4,goal:12,accent:'#a9b5fe',shade:'#31346749',hint:'빠른 망령 · 정예의 넓은 파동',w:1700,h:1300,
   blocks:[[365,365,52,156],[920,365,52,156],[365,685,52,132],[920,685,52,132],[1440,380,56,150],[1440,690,56,150],[1560,540,76,120],[440,1130,150,52],[1060,1130,150,52],[1600,1100,60,100]]},
  mine:{name:'폐광',boss:'용광로 파수꾼',elite:'광산 감시자',loot:'불씨 반지',unique:'ember',type:7,goal:14,accent:'#f3b86e',shade:'#6c38223b',hint:'단단한 골렘 · 바닥의 폭발 예고',w:1720,h:1250,
   blocks:[[269,288,156,46],[878,288,156,46],[269,707,156,46],[878,707,156,46],[1420,300,140,50],[1420,720,140,50],[1590,500,70,110],[250,1100,160,50],[650,1080,90,110],[1000,1110,170,50],[1450,1120,120,50]]}
 };
 // Playable size. Practice (no hunt) keeps the original 1340x1020 field.
 const drill={w:1340,h:1020};
 function bounds(h){const m=h&&maps[h.id];return m?{w:m.w,h:m.h}:{...drill};}
 const modes={normal:'보통',hard:'어려움'};
 const rarity=[{name:'일반',color:'#d0d7e4'},{name:'희귀',color:'#8bd7b5'},{name:'레어',color:'#cba2fa'},{name:'전설',color:'#ffc47a'}];
 // 'steal' = life steal %, deliberately small: single option cap 4, and the game caps the worn total at 8.
 const keys=['power','hp','speed','cdr','armor','move','steal'];
 const cap=k=>k==='hp'?40:k==='steal'?4:18;
 const db='newgame.rift.hunt.character.v1',owned=(a,k)=>Object.hasOwn(a,k);
 const stat={lv:1,xp:0,clears:{}};
 function reload(){
 Object.assign(stat,{lv:1,xp:0,clears:{}});
 try{const save=JSON.parse((globalThis.RiftStore||localStorage).getItem(db)||'null');if(Number.isInteger(save?.lv)&&save.lv>=1&&save.lv<=99){stat.lv=save.lv;stat.xp=Number.isInteger(save.xp)&&save.xp>=0&&save.xp<2000?save.xp:0;for(const id of Object.keys(maps).flatMap(site=>Object.keys(modes).map(d=>site+'-'+d)))if(Number.isSafeInteger(save.clears?.[id])&&save.clears[id]>=0)stat.clears[id]=save.clears[id];}}catch{}
 }
 reload();
 function save(){try{(globalThis.RiftStore||localStorage).setItem(db,JSON.stringify(stat));}catch{}}
 const need=()=>38+(stat.lv-1)*8;let site='chapel',difficulty='normal';
 const regions={sanctum:{name:'성역',sites:['chapel','crypt']},wild:{name:'야생 · 광산',sites:['mist','mine']}};
 const regionOf=id=>Object.keys(regions).find(r=>regions[r].sites.includes(id));
 // last choice is a UI preference only: separate local key, never part of the synced hero save
 const lastKey='newgame.rift.hunt.last.v1';
 try{const l=JSON.parse(localStorage.getItem(lastKey)||'null');if(owned(maps,l?.site)&&owned(modes,l?.diff)){site=l.site;difficulty=l.diff;}}catch{}
 function remember(){try{localStorage.setItem(lastKey,JSON.stringify({site,diff:difficulty}));}catch{}}
 const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
 // everything below comes from the live map table and rpg unique table, nothing is invented
 function detail(id,diff){
  const m=maps[id],r=rarity[2],cleared=stat.clears[id+'-'+diff]||0,hard=diff==='hard';
  // RPG is a lexical const (not on globalThis), so probe it with typeof
  const unique=(typeof RPG!=='undefined'&&RPG?.uniqueText?.(m.unique))||m.loot;
  const sources=Object.values(maps).filter(o=>o.unique===m.unique).map(o=>o.name).join(' · ');
  return '<h3>'+esc(m.name)+' · '+modes[diff]+(hard?'':' <small>기본</small>')+'</h3>'
   +'<span>보스 <b>'+esc(m.boss)+'</b> · 정예 '+esc(m.elite)+'</span>'
   +'<span>패턴 '+esc(m.hint)+(hard?' · 보스전 중 바닥 장판이 추가됨':'')+'</span>'
   +'<span><i class="tag" style="color:'+r.color+'">'+r.name+'</i>'+esc(m.loot)+' · 획득처: '+esc(sources)+' 보스 처치 시에만 (보스 외 몬스터는 떨어뜨리지 않음)</span>'
   +'<small>고유 효과: '+esc(unique)+'</small>'
   +'<small>'+(hard?'어려움은 보스의 상위 등급 장비 확률이 더 높아요':'보통과 어려움 모두 같은 고유 장비가 나올 수 있어요')+' · 확률은 보장되지 않아요</small>'
   +'<small>클리어 '+cleared+'회 · 처치 목표 '+(m.goal*3+(hard?12:0))+'마리</small>';
 }
 function menu(){
  const reg=regionOf(site);
  for(const b of document.querySelectorAll('[data-region]'))b.setAttribute('aria-pressed',String(b.dataset.region===reg));
  for(const b of document.querySelectorAll('[data-map]')){b.setAttribute('aria-pressed',String(b.dataset.map===site));b.hidden=regionOf(b.dataset.map)!==reg;}
  for(const b of document.querySelectorAll('[data-diff]'))b.setAttribute('aria-pressed',String(b.dataset.diff===difficulty));
  const m=maps[site];document.getElementById('huntSummary').textContent=m.hint+' · '+m.boss+' · 레어: '+m.loot+' · '+modes[difficulty];
  const d=document.getElementById('huntDetail');if(d)d.innerHTML=detail(site,difficulty);
  document.getElementById('character').textContent='캐릭터 Lv.'+stat.lv+' · 경험치 '+stat.xp+'/'+need();
 }
 function bind(){
  for(const b of document.querySelectorAll('[data-region]'))b.onclick=()=>{if(regionOf(site)!==b.dataset.region){site=regions[b.dataset.region].sites[0];remember();}menu()};
  for(const b of document.querySelectorAll('[data-map]'))b.onclick=()=>{site=b.dataset.map;remember();menu()};
  for(const b of document.querySelectorAll('[data-diff]'))b.onclick=()=>{difficulty=b.dataset.diff;remember();menu()};
  menu();
 }
 function entry(dur){return dur===60?null:{id:site,diff:difficulty,phase:'hunt',time:0,zone:null,step:0,eliteDown:false,reward:null};}
 function goal(h){return maps[h.id].goal*3+(h.diff==='hard'?12:0);}
 function addXp(type,h){if(stat.lv>=99)return;
  const gain={grunt:1,fast:1,tank:2,elite:14,boss:34}[type]||0;
  if(!h){return;}stat.xp+=gain+(h.diff==='hard'&&gain>2?Math.ceil(gain*.25):0);
  while(stat.lv<99&&stat.xp>=need()){stat.xp-=need();stat.lv++;notice('캐릭터 레벨 '+stat.lv+' 달성');}save();
 }
 function clear(h){if(!h)return;const k=h.id+'-'+h.diff;stat.clears[k]=(stat.clears[k]||0)+1;save();menu();}
 function levelFor(h){
   if(!h)return 1;
   const target=stat.lv+(h.id==='mine'?2:1)+(h.diff==='hard'?3:0);
   return [1,4,7,10,13,16,20,24,30,40,50,60,70,80,90].filter(n=>n<=target).at(-1)||1;
 }
 function rank(h,type,rng=Math.random){
  const x=rng();
  if(type==='boss')return x<(h?.diff==='hard'?.045:.016)?3:x<(h?.diff==='hard'?.26:.15)?2:x<.78?1:0;
  if(type==='elite')return x<(h?.diff==='hard'?.012:.004)?3:x<(h?.diff==='hard'?.14:.08)?2:x<.59?1:0;
  return x<.002?3:x<.026?2:x<.22?1:0;
 }
 function roll(r,il,preferences=[],rng=Math.random){
  const rankN=Math.max(0,Math.min(3,r|0)),pool=[...new Set([...preferences,...keys])],options={};
  for(let i=0;i<=rankN;i++){
   const index=i===0&&preferences.length?0:Math.floor(rng()*pool.length),k=pool.splice(index,1)[0];
   const min=k==='hp'?6:k==='steal'?1:2,spread=k==='hp'?11:k==='steal'?2:6;
   options[k]=Math.min(cap(k),min+Math.floor(rng()*spread)+Math.floor(il/(k==='hp'?3:k==='steal'?40:9)));
  }return options;
 }
 function validOptions(o,r){return o&&Number.isInteger(r)&&r>=0&&r<=3&&Object.keys(o).length===r+1&&Object.entries(o).every(([k,v])=>keys.includes(k)&&Number.isInteger(v)&&v>=1&&v<=cap(k));}
 function inspect(h){return h?maps[h.id].name+' · '+modes[h.diff]:'연습 구역';}
 function progress(h,kills){
  if(!h)return null;
  if(h.phase==='hunt')return '무리 '+Math.min(goal(h),kills)+' / '+goal(h);
  if(h.phase==='elite')return maps[h.id].elite+' 처치';
  return maps[h.id].boss;
 }
 function step(h,dt){
  if(!h)return false;const p=s.p;
  if(h.phase==='hunt'&&s.kills>=goal(h)){h.phase='elite';s.elite=true;spawn('elite');notice(maps[h.id].elite+' 등장');}
  else if(h.phase==='elite'&&h.eliteDown){h.phase='boss';s.boss=true;h.time=s.t+3.1;spawn('boss');notice(maps[h.id].boss+' 등장');}
  if(h.diff==='hard'&&h.phase!=='hunt'){
   if(h.zone&&s.t>=h.zone.at){
    const z=h.zone;h.zone=null;
    if(Math.hypot(p.x-z.x,p.y-z.y)<=z.r)damage({x:z.x,y:z.y,damage:h.id==='mine'?18:15});
    else if(z.marked)RPG.evadeReward();
    wave(z.x,z.y,0,z.r,Math.PI,maps[h.id].accent);
   }
   if(!h.zone&&s.t>=h.time){h.time=s.t+(h.id==='mine'?4.1:5.2);const r=h.id==='mine'?67:91;
    const x=h.id==='mine'?bound(p.x+Math.cos(p.a)*22,20,map.w-20):p.x,y=h.id==='mine'?bound(p.y+Math.sin(p.a)*22,20,map.h-20):p.y;
    h.zone={x,y,r,at:s.t+(h.id==='mine'?.84:1.12),marked:true};
   }
  }
  return true;
 }
 function blocked(h,x,y,r){
   if(!h)return false;
   for(const [ax,ay,w,height] of maps[h.id].blocks){const dx=x-Math.max(ax,Math.min(x,ax+w)),dy=y-Math.max(ay,Math.min(y,ay+height));if(dx*dx+dy*dy<r*r)return true;}
   return false;
 }
 function paint(h){
  if(!h)return;for(const [x,y,w,height] of maps[h.id].blocks){
   Depth.block(x,y,w,height,h.id);
   if(h.id==='crypt'){
    g.fillStyle='#957899';g.fillRect(x,y-25,w,9);
    for(let i=0;i<4;i++){g.fillStyle=i%2?'#574363':'#bc9cba';g.fillRect(x+i*15,y-25-i%3*5,13,12);}
   }
  }
 }
 function hazard(h){if(!h?.zone)return;const z=h.zone,fade=bound(1-(z.at-s.t)/1.14,0,1);g.lineWidth=3;circle(z.x,z.y,z.r,h.id==='mine'?'#ff765547':'#d881ff36',maps[h.id].accent);circle(z.x,z.y,Math.max(3,z.r*fade),null,maps[h.id].accent+'ab');}
 return {reload,regions,regionOf,detail,bounds,maps,modes,rarity,keys,stat,need,menu,bind,entry,goal,clear,addXp,levelFor,rank,roll,validOptions,inspect,progress,step,blocked,paint,hazard};
})();
