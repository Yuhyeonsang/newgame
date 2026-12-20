'use strict';
const RPG=(()=>{
const SLOTS={head:'투구',body:'갑옷',hands:'장갑',feet:'신발',ear:'귀걸이',neck:'목걸이',belt:'벨트',ring1:'반지 I',ring2:'반지 II'};
const statsText={power:'공격력',speed:'공격속도',cdr:'쿨타임 감소',hp:'최대 체력',armor:'받는 피해 감소',move:'이동속도',steal:'생명력 흡수'};
const pct=new Set(['speed','cdr','armor','move','steal']);
// New entries are only ever appended: saved gear stores the table index in `type`. Index 9 is the early life-steal necklace
// (accessory, no level limit, first option line is always the steal option even at the common rank).
const table=[
 ['head','철제 투구','hp','armor'],['body','순찰대 갑옷','armor','hp'],['hands','사냥꾼 장갑','speed','power'],['feet','재빠른 장화','move','hp'],
 ['ear','메아리 귀걸이','cdr','speed'],['neck','황혼 목걸이','power','cdr'],['belt','수호 벨트','hp','armor'],['ring','별빛 반지','power','speed'],['ring','회오리 반지','cdr','move'],
 ['neck','핏빛 목걸이','steal','power']
];
const common=[
 {id:'step',name:'돌파 보법',level:2,cd:7,icon:'↝',desc:'짧게 이동해 포위에서 빠집니다. 피해 없음.'},
 {id:'focus',name:'전투 호흡',level:4,cd:13,icon:'✧',desc:'체력을 조금 회복합니다.'},
 {id:'mark',name:'균열 표식',level:7,cd:12,icon:'◇',desc:'주변 적의 이동을 잠시 늦춥니다. 피해 없음.'},
 // Elemental skills unlock from the saved CHARACTER level (hunts raise it); in-run combat level rarely passes 3.
 {id:'flame',name:'화염 강타',char:3,cd:8,icon:'♨',desc:'0.16초 뒤 앞쪽 한 지점이 폭발하고(최대 8마리), 그 자리에 불씨가 2.5초 남아 범위 안 적을 6번 태웁니다. 번개와 달리 지점을 노리는 기술입니다.'},
 {id:'bolt',name:'연쇄 번개',char:5,cd:10,icon:'↯',desc:'가까운 적 한 마리에 번개를 내리고 근처 적에게 최대 3번 튑니다(총 4마리). 벽 너머로는 튀지 않고 뒤로 갈수록 약해집니다.'}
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
const read=()=>{try{return JSON.parse(RiftStore.getItem(key)||'null')}catch{return null}};
const valid=(a)=>a&&typeof a==='object'&&!Array.isArray(a);

const owns=(a,k)=>Object.hasOwn(a,k);
const safeVal=(n,max)=>Number.isInteger(n)&&n>0&&n<=max;
let profile;
function reload(){
const raw=read();
profile={gear:[],wear:{},books:{},learn:{},slots:{}};
if(valid(raw)){
 if(Array.isArray(raw.gear))profile.gear=raw.gear.flatMap(i=>{
   if(!valid(i)||typeof i.uid!=='string'||i.uid.length>=70||!Number.isInteger(i.type)||i.type<0||i.type>=table.length)return [];
   const rank=Number.isInteger(i.rank)?i.rank:Object.keys(i.options||{}).length-1;
   if(!Hunt.validOptions(i.options,rank))return [];
   const req=i.type>=4?0:Number.isInteger(i.req)&&i.req>=1&&i.req<=99?i.req:1;
   const u=rank===2&&((i.type===4&&i.unique==='echo')||(i.type===7&&i.unique==='ember'))?i.unique:null;
   return [{...i,rank,req,unique:u}];
 }).slice(0,100);
 for(const [slot,uid] of Object.entries(raw.wear||{}))if(owns(SLOTS,slot)&&profile.gear.some(i=>i.uid===uid&&fits(i,slot)&&i.req<=Hunt.stat.lv)&&!Object.values(profile.wear).includes(uid))profile.wear[slot]=uid;
 for(const k of Object.keys(branches)){
  const branch=branches[k],ids=new Set([...common,...branch].map(x=>x.id));profile.learn[k]=Array.isArray(raw.learn?.[k])?[...new Set(raw.learn[k].filter(i=>ids.has(i)))]:[];
  const rr=raw.slots?.[k];if(Array.isArray(rr))profile.slots[k]=Array.from({length:6},(_,i)=>rr[i]==='weapon'||profile.learn[k].includes(rr[i])?rr[i]:null).map((x,i,a)=>x&&a.indexOf(x)!==i?null:x);
  const b=branch.find(i=>i.rare).id;if(safeVal(raw.books?.[b],99))profile.books[b]=raw.books[b];
 }
}
}
reload();
const save=()=>{try{RiftStore.setItem(key,JSON.stringify(profile))}catch{}};
const ownsHere=(id)=>id==='weapon'||(profile.learn[s.k]||[]).includes(id);
function fits(i,slot){const type=table[i.type][0];return type==='ring'?slot==='ring1'||slot==='ring2':type===slot;}
function equippedAt(slot){return profile.gear.find(i=>i.uid===profile.wear[slot])||null;}
function attrib(){const ans={power:0,speed:0,cdr:0,hp:0,armor:0,move:0,steal:0};for(const slot of Object.keys(SLOTS)){const i=equippedAt(slot);if(i){for(const[k,v]of Object.entries(i.options))ans[k]+=v;if(i.req>0)ans.armor+=1+Math.floor(i.req/5);}}if(s?.equipped?.options)for(const[k,v]of Object.entries(s.equipped.options))ans[k]+=v;return ans;}
function slots(){return profile.slots[s.k] ||= ['weapon',null,null,null,null,null];}
function joined(options){return Object.entries(options).map(([k,v])=>statsText[k]+' +'+v+(pct.has(k)?'%':'')).join(' · ');}
function change(slot,i){
 if(!inCamp()||!owns(SLOTS,slot)||i&&(!fits(i,slot)||i.req>Hunt.stat.lv))return;
 if(i){for(const k of Object.keys(SLOTS))if(profile.wear[k]===i.uid)delete profile.wear[k];profile.wear[slot]=i.uid;}else delete profile.wear[slot];
 const hp=s.p.hp;refreshGear();s.p.hp=Math.min(s.p.max,hp);save();
}
function basics(){return [...common,...branches[s.k]];}
function unlockLevel(){
 if(!s)return;
 const l=profile.learn[s.k] ||= [];
 for(const x of basics())if(((x.level&&x.level<=s.lv)||(x.char&&x.char<=Hunt.stat.lv))&&!l.includes(x.id)){
  l.push(x.id);const q=slots(),i=q.indexOf(null);if(i>=0)q[i]=x.id;
  notice('스킬 습득: '+x.name+(i>=0?' · '+(i+1)+'번 슬롯':''));
 }
 save();
}
let count=0;
const uniqueInfo={echo:'잔향 귀걸이',ember:'불씨 반지'};
const uniqueDesc={echo:'예고 공격을 피하면 3초 보호막. 11초마다 한 번.',ember:'적을 잡으면 그 자리에 작은 폭발. 5.5초마다 한 번.'};
function gearTitle(i){return '['+Hunt.rarity[i.rank].name+'] '+(uniqueInfo[i.unique]||table[i.type][1]);}
function gearDescription(i){return (i.req?'착용 Lv.'+i.req+' · 기본 피해 감소 '+(1+Math.floor(i.req/5))+'%':'레벨 제한 없음')+' · '+joined(i.options)+(i.unique?' · 고유: '+uniqueDesc[i.unique]:'');}
function hasUnique(u){return Object.values(profile.wear).some(id=>profile.gear.find(i=>i.uid===id)?.unique===u);}
function evadeReward(){if(!s||!hasUnique('echo')||s.t<(s.echoReady||0))return false;s.echoReady=s.t+11;s.echoShield=s.t+3;notice('잔향 귀걸이 · 보호막');wave(s.p.x,s.p.y,s.p.a,45,Math.PI,'#9fdaff');return true;}
function absorb(d){if(s.echoShield>s.t){s.echoShield=0;return Math.max(1,Math.round(d*.40));}return d;}
function killEffect(e){
 if(!hasUnique('ember')||s.t<(s.emberReady||0)||e.type==='boss')return;
 s.emberReady=s.t+5.5;s.ember={x:e.x,y:e.y};
}
function stepFx(){
 const z=s.ember;if(!z)return;s.ember=null;wave(z.x,z.y,0,64,Math.PI,'#ffb15f');
 for(const e of s.en)if(Math.hypot(e.x-z.x,e.y-z.y)<64)hit(e,14);
}
function drop(e){
 const h=s.hunt,at=e.type==='boss'?s.p:e;
 const rare=branches[s.k].find(i=>i.rare);
 if(e.type!=='boss'&&Math.random()<(e.type==='elite'?.012:.0012)&&!ownsHere(rare.id))s.rpgDrops.push({x:at.x,y:at.y,book:rare.id});
 const boss=e.type==='boss'&&!!h;
 if(e.type==='boss'&&!boss)return;
 if(!boss&&(s.rpgDrops.length>20||(e.type!=='elite'&&s.kills%8!==0&&Math.random()>.17)))return;
 const empty=table.map((t,i)=>i).filter(i=>!Object.keys(SLOTS).some(slot=>equippedAt(slot)&&fits({type:i},slot)));
 const m=h&&Hunt.maps[h.id], unique=boss&&Math.random()<(h.diff==='hard'?.044:.027)?m.unique:null;
 const indices=empty.length&&Math.random()<.72?empty:table.map((t,i)=>i);
 const type=unique?m.type:boss&&Math.random()<.45?m.type:indices[Math.floor(Math.random()*indices.length)],t=table[type];
 const req=type>=4?0:Hunt.levelFor(h),rank=unique?2:Hunt.rank(h,e.type),options=Hunt.roll(rank,req,[t[2],t[3]]);
 const gear={uid:Date.now().toString(36)+'r'+(++count).toString(36),type,options,req,rank,unique};
 s.rpgDrops.push({x:boss?at.x:at.x+15,y:boss?at.y:at.y+6,gear});
 if(boss&&unique){h.reward=gearTitle(gear);}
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
  profile.gear.unshift(d.gear);notice('획득: '+gearTitle(d.gear));save();return false;
 });
}
function skillName(id){return id==='weapon'?(model[s.gear]?.skill||s.d.skill):SK[id]?.name||'빈 슬롯';}
// Single source for cooldown-reduction math and wording. Raw sums may exceed the cap; only CDR_CAP% is ever applied.
const CDR_CAP=40;
const CDR_MSG='쿨타임 감소는 최대 '+CDR_CAP+'%까지만 적용돼요. 넘는 수치는 효과가 없어요.';
const cdrEff=raw=>Math.min(CDR_CAP,Math.max(0,Number(raw)||0));
// now = current raw aggregate; drop = raw values leaving the build (replaced piece, the same piece's old slot); add = incoming raw value
function cdrChange(now,drop,add){
 const rawBefore=now,rawAfter=now-(drop||[]).reduce((a,b)=>a+(b||0),0)+(add||0),before=cdrEff(rawBefore),after=cdrEff(rawAfter);
 return {rawBefore,rawAfter,before,after,delta:after-before,capped:rawBefore>CDR_CAP||rawAfter>CDR_CAP};
}
function cdrText(c){
 const d=c.delta?' ('+(c.delta>0?'+':'−')+Math.abs(c.delta)+'%p)':' (변화 없음)';
 return '쿨타임 감소 합계 '+c.rawBefore+'% → '+c.rawAfter+'% · 실제 적용 '+c.before+'% → '+c.after+'%'+d+(c.capped?' · '+CDR_MSG:'');
}
function cdrTotalText(raw){return '쿨타임 감소 합계 '+raw+'% · 실제 적용 '+cdrEff(raw)+'%'+(raw>CDR_CAP?' · '+CDR_MSG:'');}
function cdrLine(slot,g){
 const val=i=>i?.options?.cdr||0,cur=equippedAt(slot),now=attrib().cdr;
 if(cur&&cur.uid===g.uid)return now?cdrTotalText(now):null;
 const old=Object.keys(SLOTS).find(k=>profile.wear[k]===g.uid);
 const c=cdrChange(now,[val(cur),old&&old!==slot?val(g):0],val(g));
 return c.rawBefore||c.rawAfter?cdrText(c):null;
}
function shorter(v){return v*(1-cdrEff(attrib().cdr)/100);}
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
 case 'step':p.evade=k==='bow'?.09:.14;wave(p.x,p.y,p.a,34,1.1,'#b9e9ff');break;
 case 'focus':p.hp=Math.min(p.max,p.hp+Math.ceil(p.max*.11));wave(p.x,p.y,p.a,48,pi,'#98edc0');break;
 case 'mark':crowd(121,pi,0,2.8);wave(p.x,p.y,p.a,121,pi,'#ceb0ef');break;
 case 'flame':flameStrike();break;
 case 'bolt':if(!chainBolt()){s.skillCD[id]=.6;notice('연쇄 번개 · 사거리 안에 적이 없어요');return false;}break;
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
   const chain=id==='weapon'&&p.combo>0;
   b.classList.toggle('chain',chain);
   b.querySelector('strong').textContent=chain?(p.chain?'예약':p.combo.toFixed(1)):id?(SK[id]?.icon||'✷'):'·';
   b.querySelector('small').textContent=id?(cd>0?cd.toFixed(1)+'초':name):'빈 칸';
   b.disabled=!id||inCamp();b.setAttribute('aria-label',(i+1)+'번 '+name+(cd>0?' '+cd.toFixed(1)+'초':''));
   b.classList.toggle('ready',!!id&&cd<=0&&!inCamp());b.classList.toggle('rare',!!SK[id]?.rare);
 }
}
// Read-only snapshot for the icon inventory (inv.js). Nothing here mutates the profile.
function view(){
 return {slots:SLOTS,names:statsText,pct:[...pct],wear:{...profile.wear},
  gear:profile.gear.map(i=>({uid:i.uid,group:table[i.type][0],name:table[i.type][1],title:gearTitle(i),rank:i.rank,req:i.req,
   options:{...i.options},base:i.req>0?1+Math.floor(i.req/5):0,unique:i.unique||null,
   uniqueText:uniqueInfo[i.unique]?uniqueInfo[i.unique]+' — '+uniqueDesc[i.unique]:'',price:sellValue(i)}))};
}
// Camp-only actions. They repeat every safety check, so a stale button can never equip or sell out of camp.
function wear(slot,uid){
 const i=profile.gear.find(g=>g.uid===uid);if(!i||!inCamp()||!fits(i,slot)||i.req>Hunt.stat.lv)return false;
 change(slot,i);return profile.wear[slot]===uid;
}
function unwear(slot){if(!inCamp()||!profile.wear[slot])return false;change(slot,null);return !profile.wear[slot];}
function sell(uid){
 const i=profile.gear.find(g=>g.uid===uid);
 if(!i||!inCamp()||Object.values(profile.wear).includes(uid))return false;
 profile.gear=profile.gear.filter(g=>g.uid!==uid);bag.coins+=sellValue(i);save();saveGear();return true;
}
// Batch sale for the inventory. The whole batch is re-checked here (camp, owned, not worn, still the previewed price);
// any stale entry returns null and nothing at all is removed. The caller adds the coins.
function sellMany(uids,expectTotal){
 if(!inCamp()||!Array.isArray(uids)||!uids.length)return null;
 const ids=new Set(uids);if(ids.size!==uids.length)return null;
 const worn=new Set(Object.values(profile.wear));let total=0;
 for(const uid of ids){const i=profile.gear.find(g=>g.uid===uid);if(!i||worn.has(uid))return null;total+=sellValue(i);}
 if(expectTotal!==undefined&&expectTotal!==total)return null;
 profile.gear=profile.gear.filter(g=>!ids.has(g.uid));save();return total;
}
function addTabs(){
 const wrap=$('rpgTabs');wrap.hidden=false;
 const defs=[['장비 가방',()=>{$('dialog').hidden=true;Inv.open();}],['스킬·스킬북',spells]];
 wrap.replaceChildren(...defs.map(([name,f])=>{const b=document.createElement('button');b.type='button';b.textContent=name;b.onclick=f;return b;}));
}
const close=()=>{playing();sync()};
function gearPage(){
 if(!inCamp())return;mode='bag';const opt=[['전투로 돌아가기','',close],['남는 방어구 판매','장착하지 않은 방어구와 장신구만 표시',sellPage]];
 for(const [sl,name] of Object.entries(SLOTS)){
  const i=equippedAt(sl),label=i?gearTitle(i):'비어 있음';
  opt.push([name+' · '+label,i?gearDescription(i):'눌러 장비를 확인',()=>chooseWear(sl)]);
 }
 prompt('안전지대 · '+bag.coins+'G','방어구와 장신구',joined(attrib())||'장비를 주워 원하는 부위에 장착하세요.',opt);addTabs();
}
function chooseWear(slot){
 if(!inCamp())return;const i=equippedAt(slot);
 const rows=[['부위 목록으로','',gearPage]];
 if(i)rows.push(['장착 해제','',()=>{change(slot,null);chooseWear(slot)}]);
 for(const g of profile.gear.filter(g=>fits(g,slot))){
  const other=Object.keys(SLOTS).find(k=>profile.wear[k]===g.uid);
  const state=other===slot?'장착 중':other?SLOTS[other]+' 장착 중':g.req>Hunt.stat.lv?'Lv.'+g.req+' 필요':'가방';
  // first tap only opens the compare sheet; nothing is equipped or sold here
  rows.push([gearTitle(g)+' · '+state,gearDescription(g),()=>comparePage(slot,g)]);
 }
 prompt('안전지대',SLOTS[slot]+' · 장착 중 / 가방',rows.length===1?'이 부위의 장비가 아직 없어요.':'장비를 누르면 현재 장착과 비교해요. 같은 반지는 두 칸에 중복 장착할 수 없어요.',rows);addTabs();
}
// same-stat rows: flat values and % values stay in separate groups; no total score
function compareLines(cur,pick){
 const line=(k)=>{const a=cur?.options[k]||0,b=pick.options[k]||0,u=pct.has(k)?'%':'';
  if(a===b)return a?statsText[k]+' '+a+u+' 변화 없음':null;
  const d=b-a;return statsText[k]+' '+a+u+' → '+b+u+' ('+(d>0?'+':'')+d+u+')';};
 const ks=Object.keys(statsText),flat=ks.filter(k=>!pct.has(k)),per=ks.filter(k=>pct.has(k));
 const red=i=>i&&i.req>0?1+Math.floor(i.req/5):0,ra=red(cur),rb=red(pick);
 const out=[...flat.map(line).filter(Boolean),...per.map(line).filter(Boolean)];
 if(ra||rb)out.push('기본 피해 감소 '+ra+'% → '+rb+'%'+(ra===rb?' 변화 없음':' ('+(rb>ra?'+':'')+(rb-ra)+'%)'));
 return out;
}
function uniqueLine(i){return i?.unique?'고유: '+uniqueInfo[i.unique]+' — '+uniqueDesc[i.unique]:'고유 효과 없음';}
function comparePage(slot,g){
 if(!inCamp())return;const cur=equippedAt(slot);
 const worn=Object.keys(SLOTS).find(k=>profile.wear[k]===g.uid),here=cur?.uid===g.uid;
 const level=g.req>Hunt.stat.lv,fit=fits(g,slot);
 const cl=cdrLine(slot,g),lines=[...(here?['이미 이 부위에 장착 중이에요.']:compareLines(cur,g)),...(cl?[cl]:[])];
 const text=['현재 장착: '+(cur?gearTitle(cur):'비어 있음'),'선택 장비: '+gearTitle(g)+' · '+SLOTS[slot]+' · '+(g.req?'착용 Lv.'+g.req:'레벨 제한 없음'),
  ...lines,'— 고유 효과 —','현재: '+uniqueLine(cur),'선택: '+uniqueLine(g)].join('\n');
 const rows=[['비교 닫기','',()=>chooseWear(slot)]];
 if(!here){
  if(!fit)rows.push(['장착 불가 · 부위가 맞지 않아요','',()=>{}]);
  else if(level)rows.push(['장착 불가 · 캐릭터 Lv.'+g.req+' 필요','현재 Lv.'+Hunt.stat.lv,()=>notice('캐릭터 레벨 '+g.req+'부터 장착')]);
  else rows.push(['이 장비 장착',worn?SLOTS[worn]+'에서 옮겨 와요':'',()=>{change(slot,g);chooseWear(slot)}]);
  if(!worn)rows.push(['판매…','다음 화면에서 한 번 더 확인해요',()=>confirmSell(slot,g)]);
 }
 prompt('안전지대 · 장비 비교',SLOTS[slot],text,rows);addTabs();
}
function sellValue(g){return 5+Object.values(g.options).reduce((a,b)=>a+b,0);}
function confirmSell(slot,g){
 if(!inCamp())return;
 prompt('판매 확인',gearTitle(g),sellValue(g)+'G에 팔면 되돌릴 수 없어요.',[
  ['취소','',()=>slot?comparePage(slot,g):sellPage()],
  ['정말 판매 · '+sellValue(g)+'G','',()=>{
   const back=()=>slot?chooseWear(slot):sellPage();
   if(!inCamp()||Object.values(profile.wear).includes(g.uid)||!profile.gear.some(i=>i.uid===g.uid))return back();
   profile.gear=profile.gear.filter(i=>i.uid!==g.uid);bag.coins+=sellValue(g);save();saveGear();back();}]]);addTabs();
}
function sellPage(){
 if(!inCamp())return;
 const rows=[['부위 목록으로','',gearPage]];
 for(const g of profile.gear.filter(g=>!Object.values(profile.wear).includes(g.uid))){
  rows.push(['판매 · '+gearTitle(g)+' '+sellValue(g)+'G',gearDescription(g),()=>confirmSell(null,g)]);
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
 prompt('안전지대 · 스킬 설정','6개 스킬 슬롯',locked.map(x=>x.name+' '+(x.rare?'(레어 스킬북)':x.char?('캐릭터 Lv.'+x.char):('Lv.'+x.level))).join(' · ')||'모든 스킬을 배웠어요.',rows);addTabs();
}
function chooseSkill(i){
 if(!inCamp())return;
 const put=id=>{if(!inCamp()||(id&&!ownsHere(id)))return;const q=slots();if(id){for(let j=0;j<6;j++)if(q[j]===id)q[j]=null;}q[i]=id;save();spells();};
 const rows=[['슬롯 목록으로','',spells],['슬롯 비우기','',()=>put(null)],['무기 스킬 · '+skillName('weapon'),'장착한 무기의 고유 스킬',()=>put('weapon')]];
 for(const t of basics().filter(x=>ownsHere(x.id)))rows.push([t.name,t.desc,()=>put(t.id)]);
 prompt('안전지대','슬롯 '+(i+1)+'에 등록','같은 스킬은 한 칸에만 등록됩니다.',rows);addTabs();
}
function drawLoot(){
 for(const d of s.rpgDrops){g.lineWidth=2;circle(d.x,d.y,13,d.book?'#8b55d067':Hunt.rarity[d.gear.rank].color+'40',d.book?'#e7a7ff':Hunt.rarity[d.gear.rank].color);g.fillStyle=d.book?'#f3b6ff':Hunt.rarity[d.gear.rank].color;g.fillRect(d.x-6,d.y-7,12,12);g.fillStyle='#253149';g.fillRect(d.x+1,d.y-5,2,8);}
}
for(let i=0;i<6;i++){
 const b=$('slot'+(i+1));let skipClick=0;
 // Touch casts on pointerdown so a second finger works while the joystick finger is down.
 b.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch'||b.disabled)return;e.preventDefault();skipClick=Date.now()+800;fire(i);});
 // Drop only the click synthesized from that touch; keyboard (detail 0) and mouse clicks still fire.
 b.addEventListener('click',e=>{if(e?.detail>0&&skipClick>Date.now()){skipClick=0;return;}skipClick=0;fire(i);});
}
return {view,wear,unwear,sell,sellMany,spells,reload,equippedAt,gearTitle,get gearCount(){return profile.gear.length;},attrib,drop,pickup,unlockLevel,hud,slots,fire,shorter,cdrCap:CDR_CAP,cdrEff,cdrChange,cdrText,cdrTotalText,cdrLine,updateCD,addTabs,drawLoot,optionText:joined,evadeReward,absorb,killEffect,stepFx,compare:compareLines,uniqueText:u=>uniqueInfo[u]?uniqueInfo[u]+' — '+uniqueDesc[u]:''};
})();

globalThis.rpgReady=true;
