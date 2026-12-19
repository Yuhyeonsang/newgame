'use strict';
const Hunt=(()=>{
 const maps={
  chapel:{name:'폐성당',boss:'낙인의 사제',elite:'방패 정예',loot:'잔향 귀걸이',unique:'echo',type:4,goal:12,accent:'#a9b5fe',shade:'#31346749',hint:'빠른 망령 · 정예의 넓은 파동',blocks:[[365,365,52,156],[920,365,52,156],[365,685,52,132],[920,685,52,132]]},
  mine:{name:'폐광',boss:'용광로 파수꾼',elite:'광산 감시자',loot:'불씨 반지',unique:'ember',type:7,goal:14,accent:'#f3b86e',shade:'#6c38223b',hint:'단단한 골렘 · 바닥의 폭발 예고',blocks:[[269,288,156,46],[878,288,156,46],[269,707,156,46],[878,707,156,46]]}
 };
 const modes={normal:'보통',hard:'어려움'};
 const rarity=[{name:'일반',color:'#d0d7e4'},{name:'희귀',color:'#8bd7b5'},{name:'레어',color:'#cba2fa'},{name:'전설',color:'#ffc47a'}];
 const keys=['power','hp','speed','cdr','armor','move'];
 const db='newgame.rift.hunt.character.v1',owned=(a,k)=>Object.hasOwn(a,k);
 const stat={lv:1,xp:0,clears:{}};
 try{const save=JSON.parse(localStorage.getItem(db)||'null');if(Number.isInteger(save?.lv)&&save.lv>=1&&save.lv<=99){stat.lv=save.lv;stat.xp=Number.isInteger(save.xp)&&save.xp>=0&&save.xp<2000?save.xp:0;for(const id of ['chapel-normal','chapel-hard','mine-normal','mine-hard'])if(Number.isSafeInteger(save.clears?.[id])&&save.clears[id]>=0)stat.clears[id]=save.clears[id];}}catch{}
 function save(){try{localStorage.setItem(db,JSON.stringify(stat));}catch{}}
 const need=()=>38+(stat.lv-1)*8;let site='chapel',difficulty='normal';
 function menu(){
  for(const b of document.querySelectorAll('[data-map]'))b.setAttribute('aria-pressed',String(b.dataset.map===site));
  for(const b of document.querySelectorAll('[data-diff]'))b.setAttribute('aria-pressed',String(b.dataset.diff===difficulty));
  const m=maps[site];document.getElementById('huntSummary').textContent=m.hint+' · 맵 전용 레어: '+m.loot+' · '+modes[difficulty];
  document.getElementById('character').textContent='캐릭터 Lv.'+stat.lv+' · 경험치 '+stat.xp+'/'+need();
 }
 function bind(){for(const b of document.querySelectorAll('[data-map]'))b.onclick=()=>{site=b.dataset.map;menu()};for(const b of document.querySelectorAll('[data-diff]'))b.onclick=()=>{difficulty=b.dataset.diff;menu()};menu();}
 function entry(dur){return dur===60?null:{id:site,diff:difficulty,phase:'hunt',time:0,zone:null,step:0,eliteDown:false,reward:null};}
 function goal(h){return maps[h.id].goal+(h.diff==='hard'?4:0);}
 function addXp(type,h){if(stat.lv>=99)return;
  const gain={grunt:3,fast:4,tank:6,elite:14,boss:34}[type]||0;
  if(!h){return;}stat.xp+=gain+(h.diff==='hard'?Math.ceil(gain*.25):0);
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
   const min=k==='hp'?6:k==='power'?2:2,spread=k==='hp'?11:6;
   options[k]=Math.min(k==='hp'?40:18,min+Math.floor(rng()*spread)+Math.floor(il/(k==='hp'?3:9)));
  }return options;
 }
 function validOptions(o,r){return o&&Number.isInteger(r)&&r>=0&&r<=3&&Object.keys(o).length===r+1&&Object.entries(o).every(([k,v])=>keys.includes(k)&&Number.isInteger(v)&&v>=1&&v<=(k==='hp'?40:18));}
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
  if(!h)return;const m=maps[h.id];g.fillStyle=m.shade;g.fillRect(0,0,map.w,map.h);
  for(const [x,y,w,height] of m.blocks){g.fillStyle='#100b19';g.fillRect(x-3,y+6,w+8,height+5);g.fillStyle=h.id==='mine'?'#42312c':'#2e3044';g.fillRect(x,y,w,height);g.strokeStyle=m.accent+'8a';g.lineWidth=2;g.strokeRect(x,y,w,height);
   for(let k=5;k<Math.max(w,height)-12;k+=23){if(w>height)tile('column_wall',x+k,y+5,22);else tile('column_wall',x+13,y+k,24);}
  }
  const pts=h.id==='mine'?[[334,326],[958,326],[334,746],[958,746]]:[[390,390],[945,390],[390,718],[945,718]];
  for(const [x,y] of pts){const grad=g.createRadialGradient(x,y,1,x,y,132);grad.addColorStop(0,m.accent+'4c');grad.addColorStop(1,m.accent+'00');circle(x,y,132,grad);circle(x,y,5,m.accent);}
 }
 function hazard(h){if(!h?.zone)return;const z=h.zone,fade=bound(1-(z.at-s.t)/1.14,0,1);g.lineWidth=3;circle(z.x,z.y,z.r,h.id==='mine'?'#ff765547':'#d881ff36',maps[h.id].accent);circle(z.x,z.y,Math.max(3,z.r*fade),null,maps[h.id].accent+'ab');}
 return {maps,modes,rarity,keys,stat,need,menu,bind,entry,clear,addXp,levelFor,rank,roll,validOptions,inspect,progress,step,blocked,paint,hazard};
})();
