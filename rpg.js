'use strict';
const RPG=(()=>{
const SLOTS={head:'투구',body:'갑옷',hands:'장갑',feet:'신발',ear:'귀걸이',neck:'목걸이',belt:'벨트',ring1:'반지 I',ring2:'반지 II'};
const statsText={power:'공격력',speed:'공격속도',cdr:'쿨타임 감소',hp:'최대 체력',armor:'받는 피해 감소',move:'이동속도'};
const pct=new Set(['speed','cdr','armor','move']);
const table=[
 ['head','철제 투구','hp','armor'],['body','순찰대 갑옷','armor','hp'],['hands','사냥꾼 장갑','speed','power'],['feet','재빠른 장화','move','hp'],
 ['ear','메아리 귀걸이','cdr','speed'],['neck','황혼 목걸이','power','cdr'],['belt','수호 벨트','hp','armor'],['ring','별빛 반지','power','speed'],['ring','회오리 반지','cdr','move']
];
const common=[
 {id:'step',name:'돌파 보법',level:2,cd:7,icon:'↝',desc:'짧게 이동해 포위에서 빠집니다. 피해 없음.'},
 {id:'focus',name:'전투 호흡',level:4,cd:13,icon:'✧',desc:'체력을 조금 회복합니다.'},
 {id:'mark',name:'균열 표식',level:7,cd:12,icon:'◇',desc:'주변 적의 이동을 잠시 늦춥니다. 피해 없음.'}
];
const branches={
 great:[
 {id:'g_edge',name:'반월 베기',level:3,cd:7,icon:'◒',desc:'전방에 넓게 베어 피해를 줍니다.'},
 {id:'g_break',name:'쐐기 베기',level:5,cd:9,icon:'◆',desc:'전방 좁은 각에 높은 피해를 줍니다.'},
 {id:'g_rare',name:'폭풍의 벽',rare:true,cd:16,icon:'✦',desc:'주변 적을 멀리 밀어내 퇴로를 만듭니다. 보스에겐 약합니다.'}],
 shield:[
 {id:'s_bash',name:'방패 밀치기',level:3,cd:7,icon:'⬟',desc:'정면의 적을 밀며 피해를 줍니다.'},
 {id:'s_ward',name:'굳건한 방벽',level:5,cd:12,icon:'⬢',desc:'잠깐 더 오래 정면 방어를 유지합니다.'},
 {id:'s_rare',name:'수호의 맹세',rare:true,cd:19,icon:'✦',desc:'주변 적을 늦추고 체력을 회복합니다. 피해 없음.'}],
 bow:[
 {id:'b_spread',name:'부채꼴 사격',level:3,cd:7,icon:'⋰',desc:'세 방향으로 연사해 가까운 무리를 정리합니다.'},
 {id:'b_burst',name:'정밀 사격',level:5,cd:9,icon:'⊙',desc:'일직선 첫 적에게 큰 피해를 줍니다.'},
 {id:'b_rare',name:'충격탄',rare:true,cd:16,icon:'✦',desc:'전방 무리를 뒤로 밀어냅니다. 단일 적에겐 약합니다.'}]
};
const SK=Object.fromEntries([...common,...Object.values(branches).flat()].map(x=>[x.id,x]));
const key='newgame.rift.gear-spells.v2';
const read=()=>{try{return JSON.parse(localStorage.getItem(key)||'null')}catch{return null}};
const valid=(a)=>a&&typeof a==='object'&&!Array.isArray(a);
const raw=read();
const owns=(a,k)=>Object.hasOwn(a,k);
const safeVal=(n,max)=>Number.isInteger(n)&&n>0&&n<=max;
let profile={gear:[],wear:{},books:{},learn:{},slots:{}};
if(valid(raw)){
 if(Array.isArray(raw.gear))profile.gear=raw.gear.filter(i=>valid(i)&&typeof i.uid==='string'&&i.uid.length<70&&Number.isInteger(i.type)&&i.type>=0&&i.type<table.length&&valid(i.options)&&Object.entries(i.options).length>=1&&Object.entries(i.options).length<=2&&Object.entries(i.options).every(([k,v])=>[table[i.type][2],table[i.type][3]].includes(k)&&safeVal(v,k==='hp'?25:15))).slice(0,100);
 for(const [slot,uid] of Object.entries(raw.wear||{}))if(owns(SLOTS,slot)&&profile.gear.some(i=>i.uid===uid&&fits(i,slot))&&!Object.values(profile.wear).includes(uid))profile.wear[slot]=uid;
 for(const k of Object.keys(branches)){
  const branch=branches[k],ids=new Set([...common,...branch].map(x=>x.id));profile.learn[k]=Array.isArray(raw.learn?.[k])?[...new Set(raw.learn[k].filter(i=>ids.has(i)))]:[];
  const rr=raw.slots?.[k];if(Array.isArray(rr))profile.slots[k]=Array.from({length:6},(_,i)=>rr[i]==='weapon'||profile.learn[k].includes(rr[i])?rr[i]:null).map((x,i,a)=>x&&a.indexOf(x)!==i?null:x);
  const b=branch.find(i=>i.rare).id;if(safeVal(raw.books?.[b],99))profile.books[b]=raw.books[b];
 }
}
const save=()=>{try{localStorage.setItem(key,JSON.stringify(profile))}catch{}};
const ownsHere=(id)=>id==='weapon'||(profile.learn[s.k]||[]).includes(id);
function fits(i,slot){const type=table[i.type][0];return type==='ring'?slot==='ring1'||slot==='ring2':type===slot;}
function equippedAt(slot){return profile.gear.find(i=>i.uid===profile.wear[slot])||null;}
function attrib(){const ans={power:0,speed:0,cdr:0,hp:0,armor:0,move:0};for(const slot of Object.keys(SLOTS)){const i=equippedAt(slot);if(i)for(const[k,v]of Object.entries(i.options))ans[k]+=v;}return ans;}
function slots(){return profile.slots[s.k] ||= ['weapon',null,null,null,null,null];}
function joined(options){return Object.entries(options).map(([k,v])=>statsText[k]+' +'+v+(pct.has(k)?'%':'')).join(' · ');}
function change(slot,i){
 if(!inCamp()||!owns(SLOTS,slot)||i&&!fits(i,slot))return;
 if(i){for(const k of Object.keys(SLOTS))if(profile.wear[k]===i.uid)delete profile.wear[k];profile.wear[slot]=i.uid;}else delete profile.wear[slot];
 const hp=s.p.hp;refreshGear();s.p.hp=Math.min(s.p.max,hp);save();
}
function basics(){return [...common,...branches[s.k]];}
function unlockLevel(){
 if(!s)return;
 const l=profile.learn[s.k] ||= [];
 for(const x of basics())if(x.level&&x.level<=s.lv&&!l.includes(x.id)){
  l.push(x.id);const q=slots(),i=q.indexOf(null);if(i>=0)q[i]=x.id;
  notice('스킬 습득: '+x.name+(i>=0?' · '+(i+1)+'번 슬롯':''));
 }
 save();
}
let count=0;
function drop(e){
 if(e.type==='boss')return;
 const rare=branches[s.k].find(i=>i.rare);
 if(Math.random()<(e.type==='elite'?.012:.0012)&&!ownsHere(rare.id))s.rpgDrops.push({x:e.x,y:e.y,book:rare.id});
 if(s.rpgDrops.length>20)return;
 if(e.type!=='elite'&&s.kills%8!==0&&Math.random()>.14)return;
 const empty=table.map((t,i)=>i).filter(i=>!Object.keys(SLOTS).some(slot=>equippedAt(slot)&&fits({type:i},slot)));
 const indices=empty.length&&Math.random()<.72?empty:table.map((t,i)=>i);
 const type=indices[Math.floor(Math.random()*indices.length)],t=table[type],roll=(k)=>k==='hp'?(e.type==='elite'?12:7)+Math.floor(Math.random()*8):(e.type==='elite'?5:3)+Math.floor(Math.random()*5);
 const options={[t[2]]:roll(t[2])};if(e.type==='elite'||Math.random()<.48)options[t[3]]=roll(t[3]);
 s.rpgDrops.push({x:e.x+15,y:e.y+6,gear:{uid:Date.now().toString(36)+'r'+(++count).toString(36),type,options}});
}
function pickup(){
 const p=s.p;
 s.rpgDrops=s.rpgDrops.filter(d=>{
  if(gap(p,d)>29)return true;
  if(d.book){
   if((profile.books[d.book]||0)>=99)return true;
   profile.books[d.book]=(profile.books[d.book]||0)+1;notice('레어 스킬북 획득: '+SK[d.book].name);save();return false;
  }
  if(profile.gear.length>=100)return true;
  profile.gear.unshift(d.gear);notice('획득: '+table[d.gear.type][1]);save();return false;
 });
}
function skillName(id){return id==='weapon'?(model[s.gear]?.skill||s.d.skill):SK[id]?.name||'빈 슬롯';}
function shorter(v){return v*(1-Math.min(.4,attrib().cdr/100));}
function crowd(radius,arc,push,slow){
 const p=s.p;for(const e of s.en)if(gap(p,e)<radius&&inArc(angle(p,e),p.a,arc)){
  e.slow=Math.max(e.slow,slow);if(e.type==='boss')continue;const [x,y]=norm(e.x-p.x,e.y-p.y);
  e.x=bound(e.x+x*push,16,map.w-16);e.y=bound(e.y+y*push,16,map.h-16);
 }
}
function fire(i){
 if(mode!=='run'||inCamp()||!s)return false;
 const p=s.p,id=slots()[i];if(!id||!ownsHere(id))return false;
 if(id==='weapon')return skill();
 const sk=SK[id];if(!sk||s.skillCD[id]>0)return false;
 s.skillCD[id]=shorter(sk.cd);const c=s.d.color,k=s.k;
 switch(id){
 case 'step':p.evade=.14;wave(p.x,p.y,p.a,34,1.1,'#b9e9ff');break;
 case 'focus':p.hp=Math.min(p.max,p.hp+Math.ceil(p.max*.11));wave(p.x,p.y,p.a,48,pi,'#98edc0');break;
 case 'mark':crowd(121,pi,0,2.8);wave(p.x,p.y,p.a,121,pi,'#ceb0ef');break;
 case 'g_edge':cut(118,1.78,36);break;
 case 'g_break':cut(143,.52,64);break;
 case 'g_rare':cut(118,pi,15);crowd(135,pi,82,.7);wave(p.x,p.y,p.a,143,pi,'#eb98d8');break;
 case 's_bash':cut(88,.99,27);crowd(92,.99,38,.35);break;
 case 's_ward':p.guard=Math.max(p.guard,1.25);wave(p.x,p.y,p.a,46,1.1,c);break;
 case 's_rare':p.hp=Math.min(p.max,p.hp+Math.ceil(p.max*.17));crowd(112,pi,0,2.1);wave(p.x,p.y,p.a,120,pi,'#e5c2ff');break;
 case 'b_spread':{const a=p.a;for(const d of [-.36,0,.36]){p.a=a+d;shot(20,1,250);}p.a=a;break;}
 case 'b_burst':shot(66,1,440);break;
 case 'b_rare':cut(123,.95,10);crowd(132,.95,75,1.2);audio.shot(true);wave(p.x,p.y,p.a,136,.96,'#edb7f8');break;
 default:return false;
 }
 notice(sk.name);return true;
}
function updateCD(dt){for(const id of Object.keys(s.skillCD))s.skillCD[id]=Math.max(0,s.skillCD[id]-dt);s.p.evade=Math.max(0,(s.p.evade||0)-dt);}
const colors=['#f2b39d','#b6ecdc','#e0c6fe','#ffc98a','#b1c8ff','#f5b8ed'];
function hud(){
 const q=slots();for(let i=0;i<6;i++){
   const b=$('slot'+(i+1)),id=q[i],p=s.p;
   const cd=id==='weapon'?(p.combo>0?0:p.cd):(s.skillCD[id]||0);
   const name=id==='weapon'?(p.combo>0?(model[s.gear]?.finish||'회전 베기'):skillName(id)):skillName(id);
   b.querySelector('strong').textContent=id?(SK[id]?.icon||'✷'):'·';
   b.querySelector('small').textContent=id?(cd>0?cd.toFixed(1)+'초':name):'빈 칸';
   b.disabled=!id||inCamp();b.setAttribute('aria-label',(i+1)+'번 '+name+(cd>0?' '+cd.toFixed(1)+'초':''));
   b.classList.toggle('ready',!!id&&cd<=0&&!inCamp());b.classList.toggle('rare',!!SK[id]?.rare);
 }
}
function addTabs(){
 const wrap=$('rpgTabs');wrap.hidden=false;
 const defs=[['무기·판매',()=>showCamp('gear')],['방어구·장신구',gearPage],['스킬·스킬북',spells]];
 wrap.replaceChildren(...defs.map(([name,f])=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=f;return b;}));
}
const close=()=>{playing();sync()};
function gearPage(){
 if(!inCamp())return;mode='bag';const opt=[['전투로 돌아가기','',close],['남는 방어구 판매','장착하지 않은 방어구와 장신구만 표시',sellPage]];
 for(const [sl,name] of Object.entries(SLOTS)){
  const i=equippedAt(sl),label=i?table[i.type][1]:'비어 있음';
  opt.push([name+' · '+label,i?joined(i.options):'눌러 장비를 확인',()=>chooseWear(sl)]);
 }
 prompt('안전지대 · '+bag.coins+'G','방어구와 장신구',joined(attrib())||'장비를 주워 원하는 부위에 장착하세요.',opt);addTabs();
}
function chooseWear(slot){
 if(!inCamp())return;const i=equippedAt(slot);
 const rows=[['부위 목록으로','',gearPage]];
 if(i)rows.push(['장착 해제','',()=>{change(slot,null);chooseWear(slot)}]);
 for(const g of profile.gear.filter(g=>fits(g,slot))){
  const other=Object.keys(SLOTS).find(k=>profile.wear[k]===g.uid);
  rows.push([table[g.type][1]+(other?' · '+SLOTS[other]+' 장착 중':''),joined(g.options),()=>{change(slot,g);chooseWear(slot)}]);
 }
 prompt('안전지대',SLOTS[slot]+' 장착',rows.length===1?'이 부위의 장비가 아직 없어요.':'같은 반지는 두 칸에 중복 장착할 수 없어요.',rows);addTabs();
}
function sellPage(){
 if(!inCamp())return;
 const rows=[['부위 목록으로','',gearPage]];
 for(const g of profile.gear.filter(g=>!Object.values(profile.wear).includes(g.uid))){
  const value=5+Object.values(g.options).reduce((a,b)=>a+b,0);
  rows.push(['판매 · '+table[g.type][1]+' '+value+'G',joined(g.options),()=>{if(!inCamp()||Object.values(profile.wear).includes(g.uid)||!profile.gear.some(i=>i.uid===g.uid))return;profile.gear=profile.gear.filter(i=>i.uid!==g.uid);bag.coins+=value;save();saveGear();sellPage();}]);
 }
 prompt('안전지대 · '+bag.coins+'G','방어구 상인',rows.length===1?'지금 팔 수 있는 방어구가 없어요.':'미장착 장비를 팝니다.',rows);addTabs();
}
function spells(){
 if(!inCamp())return;mode='bag';
 const q=slots(),rare=branches[s.k].find(x=>x.rare);
 const rows=[['전투로 돌아가기','',close]];
 if((profile.books[rare.id]||0)&&!ownsHere(rare.id))rows.push(['스킬북 사용 · '+rare.name,rare.desc,()=>{
   if(!inCamp()||!(profile.books[rare.id]>0)||ownsHere(rare.id))return;profile.books[rare.id]--;(profile.learn[s.k] ||= []).push(rare.id);save();spells();
 }]);
 for(let i=0;i<6;i++)rows.push([(i+1)+'번 · '+skillName(q[i]),'눌러서 배운 스킬을 등록',()=>chooseSkill(i)]);
 const locked=basics().filter(x=>!ownsHere(x.id));
 prompt('안전지대 · 스킬 설정','6개 스킬 슬롯',locked.map(x=>x.name+' '+(x.rare?'(레어 스킬북)':('Lv.'+x.level))).join(' · ')||'모든 스킬을 배웠어요.',rows);addTabs();
}
function chooseSkill(i){
 if(!inCamp())return;
 const put=id=>{if(!inCamp()||(id&&!ownsHere(id)))return;const q=slots();if(id){for(let j=0;j<6;j++)if(q[j]===id)q[j]=null;}q[i]=id;save();spells();};
 const rows=[['슬롯 목록으로','',spells],['슬롯 비우기','',()=>put(null)],['무기 스킬 · '+skillName('weapon'),'장착한 무기의 고유 스킬',()=>put('weapon')]];
 for(const t of basics().filter(x=>ownsHere(x.id)))rows.push([t.name,t.desc,()=>put(t.id)]);
 prompt('안전지대','슬롯 '+(i+1)+'에 등록','같은 스킬은 한 칸에만 등록됩니다.',rows);addTabs();
}
function drawLoot(){
 for(const d of s.rpgDrops){g.lineWidth=2;circle(d.x,d.y,13,d.book?'#8b55d067':'#37cbd33d',d.book?'#e7a7ff':'#7be0e1');g.fillStyle=d.book?'#f3b6ff':'#9efaf8';g.fillRect(d.x-6,d.y-7,12,12);g.fillStyle='#253149';g.fillRect(d.x+1,d.y-5,2,8);}
}
for(let i=0;i<6;i++)$('slot'+(i+1)).addEventListener('click',()=>fire(i));
return {attrib,drop,pickup,unlockLevel,hud,slots,fire,shorter,updateCD,addTabs,drawLoot};
})();

globalThis.rpgReady=true;
