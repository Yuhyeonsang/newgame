export const VERSION = '0.1.22-goblin';
export const BRIDGE = '032-goblin';
export const SLOTS = [['weapon','무기'],['torso','상의'],['legs','바지'],['feet','신발'],['neck','목걸이'],['ears','귀걸이'],['ring','반지']];
// Static catalog labels. Rolled instances use their own grade names (일반/희귀/레어/전설) and colors,
// so the old fixed options read as 고정 고급/고정 희귀 and never collide with a rolled 희귀.
export const RARITY = {common:'기본',uncommon:'고정 고급',rare:'고정 희귀',g1:'일반',g2:'희귀',g3:'레어',g4:'전설'};
// The 8 canonical base ids are frozen. Variants reuse their base art and slot.
const baseList = [
  ['gs_basic','기본 대검','weapon'], ['gun_basic','기본 총','weapon'], ['torso_leather','가죽 상의','torso'],
  ['pants_leather','가죽 바지','legs'], ['shoes_leather','가죽 신발','feet'], ['necklace_fang','송곳니 목걸이','neck'],
  ['earring_green','초록 귀걸이','ears'], ['ring_copper','구리 반지','ring']
];
const variantList = [
  ['gs_basic_leech1','gs_basic','흡혈 대검 1%','uncommon'], ['gs_basic_heavy','gs_basic','묵직한 대검','uncommon'],
  ['gs_basic_leech3','gs_basic','흡혈 대검 3%','rare'], ['gun_basic_leech1','gun_basic','흡혈 총 1%','uncommon'],
  ['gun_basic_rapid','gun_basic','속사 총','uncommon'], ['gun_basic_leech3','gun_basic','흡혈 총 3%','rare'],
  ['torso_leather_guard','torso_leather','수호 가죽 상의','uncommon'], ['pants_leather_swift','pants_leather','날쌘 가죽 바지','uncommon'],
  ['shoes_leather_sturdy','shoes_leather','튼튼한 가죽 신발','uncommon'], ['necklace_fang_vital','necklace_fang','생기 송곳니 목걸이','uncommon'],
  ['earring_green_keen','earring_green','예리한 초록 귀걸이','uncommon'], ['ring_copper_guard','ring_copper','수호 구리 반지','rare']
];
const freeze = Object.freeze;
const slotOfBase = Object.fromEntries(baseList.map(([id,,slot])=>[id,slot]));
export const items = freeze(Object.fromEntries([
  ...baseList.map(([id,name,slot])=>[id,freeze({id,name,slot,base:id,rarity:'common',grade:0})]),
  ...variantList.map(([id,base,name,rarity])=>[id,freeze({id,name,slot:slotOfBase[base],base,rarity,grade:0})])
]));
export const baseIds = freeze(baseList.map(([id])=>id));
// id -> display name. Kept for older callers; static catalog only.
export const gear = freeze(Object.fromEntries(Object.values(items).map(i=>[i.id,i.name])));
export const CATALOG_SIZE = Object.keys(items).length;
export const jobs = {greatsword:'대검 전사',gun:'총잡이'};
export const STARTER = freeze({greatsword:'gs_basic',gun:'gun_basic'});
const object = x => x && typeof x==='object' && !Array.isArray(x);
function check(ok) { if (!ok) throw Error('invalid'); }

// ---- Names -------------------------------------------------------------------------------------
// Saved names keep the 0.1.16 rule (2-12) so legacy characters load unchanged.
export const validName = n => typeof n==='string' && /^[가-힣A-Za-z0-9]{2,12}$/.test(n);
// New characters: the raw input itself must match. Nothing is trimmed or normalized away.
export const RESERVED = freeze(['운영자']);
export const validNewName = n => typeof n==='string' && /^[가-힣A-Za-z0-9]{2,8}$/.test(n) && !RESERVED.some(r=>n.includes(r));
export const foldName = n => n.replace(/[A-Z]/g,c=>c.toLowerCase());
/** Account-local (guest: this browser) duplicate check, ASCII case-insensitive. Not a global nickname check. */
export const nameTaken = (roster,name) => roster.characters.some(c=>foldName(c.name)===foldName(name));

// ---- Levels ------------------------------------------------------------------------------------
export const MAX_LEVEL = 100;
// 0.1.17 curve. Totals to reach L10/L50/L100: 27180 / 1907080 / 14978205.
export const nextXp = level => { const l=Math.min(MAX_LEVEL,Math.max(1,level))-1; return 1600+100*l+45*l*l; };
// 0.1.16 rules, used only to validate a schema 1 roster before its one-time migration.
export const LEGACY_MAX_LEVEL = 10000;
export const legacyNextXp = level => 180 + 70*(Math.min(LEGACY_MAX_LEVEL,Math.max(1,level))-1);

// ---- Rolled weapon instances (mirrors Assets/Scripts/Goblin/GfLoot.cs and manifest.loot) --------
const band = (smin,smax,gmin,gmax)=>freeze({smin:freeze(smin),smax:freeze(smax),gmin:freeze(gmin),gmax:freeze(gmax)});
export const LOOT = freeze({
  tableVersion:1, dropPpm:3000, gateTenths:100, bagLimit:32, storageLimit:64, chargeBase:100, chargeCost:300, specialIntervals:2,
  grades:freeze([
    freeze({grade:1,nameKo:'일반',weight:8000,affixes:2,sale:30,color:'d5dde8'}),
    freeze({grade:2,nameKo:'희귀',weight:1600,affixes:3,sale:90,color:'4fd08a'}),
    freeze({grade:3,nameKo:'레어',weight:360,affixes:4,sale:300,color:'4a9cff'}),
    freeze({grade:4,nameKo:'전설',weight:40,affixes:5,sale:1200,color:'ffb238'})]),
  affixes:freeze([
    freeze({key:'a',nameKo:'기본 공격 간격',scale:1,...band([5,6,8,10],[9,11,13,15],[5,6,8,10],[9,11,13,15])}),
    freeze({key:'c',nameKo:'특수/스킬 쿨다운',scale:1,...band([10,13,18,25],[20,25,30,35],[10,13,18,25],[20,25,30,35])}),
    freeze({key:'d',nameKo:'공격력',scale:100,...band([30,40,55,70],[55,70,85,100],[20,25,35,45],[35,45,55,60])}),
    freeze({key:'h',nameKo:'체력',scale:1,...band([3,4,5,7],[5,7,8,10],[3,4,5,7],[5,7,8,10])}),
    freeze({key:'l',nameKo:'흡혈',scale:10,...band([10,12,16,22],[16,20,25,30],[10,12,16,22],[16,20,25,30])}),
    freeze({key:'m',nameKo:'마나 충전',scale:1,...band([20,25,35,45],[35,45,55,60],[20,25,35,45],[35,45,55,60])})])
});
export const KEYS = 'acdhlm';

// ---- 0.1.19 first-wave active skills (mirrors Assets/Scripts/Goblin/GfSkills.cs and manifest.skills) -----------
// Display only: the launcher never runs or saves skills. Unlocks are by character level; the class follows the
// actually worn weapon. Cooldowns use the same rolled c (특수/스킬 쿨다운) reduction as the special.
const skill=(id,nameKo,kind,slot,level,cooldown,duration,events,mult,cap,radius,move,moveFrom,moveTo,walk,speed,role,lockGroup,descKo)=>
  freeze({id,nameKo,kind,slot,level,cooldown,duration,events:freeze(events),mult,cap,radius,move,moveFrom,moveTo,walk,speed,role,lockGroup,descKo});
export const SKILLS = freeze([
  skill('rift_cleave','균열참','greatsword',1,1,5,0.38,[0.21],1.5,4,1.15,2.6,0.08,0.2,0,0,'attack','','0.12초까지 1.3m, 0.5초 충전 시 2.6m · 놓을 때 이동 방향 또는 바라보는 방향으로 돌진하며 지나간 길에서 1.15m 안의 적 최대 4명을 벤다'),
  skill('star_fall','낙성격','greatsword',2,3,10,0.78,[0.52],2.2,6,2.2,4,0.18,0.52,0,0,'attack','','0.12초까지 2m, 0.5초 충전 시 4m · 놓을 때 이동 방향 또는 바라보는 방향으로 도약 후 착지 지점 반경 2.2m 적 최대 6명을 내려친다'),
  skill('whirl_cut','회류참','greatsword',3,5,12,1.2,[0.25,0.6,0.95],0.8,5,2.1,0,0,0,0.65,0,'attack','','65% 속도로 움직이며 반경 2.1m를 세 번 베어 매번 최대 5명을 타격'),
  skill('break_shot','이탈사격','gun',1,1,8,0.48,[0.25,0.35],0.65,1,0,-2.2,0.05,0.22,0,30,'attack','gun_move','바라보는 반대쪽으로 2.2m 물러나며 앞으로 탄 2발 (각 1명 명중)'),
  skill('rapid_fire','속사','gun',2,3,6,0.65,[0.1,0.22,0.34,0.46],0.8,2,0,0,0,0,0,34,'attack','','바라보는 방향으로 빠르게 4발 연사 (각 2명 관통)'),
  skill('pierce_shot','관통격','gun',3,5,9,0.58,[0.27],2.2,5,0,0,0,0,0,40,'attack','','바라보는 방향으로 강한 탄 1발, 사거리 끝까지 5명 관통'),
  skill('guard_stance','수호태세','greatsword',4,1,7,0.62,[],0,0,0,0,0,0,0,0,'guard','','바라보는 방향으로 0.62초 막기: 받는 피해 절반(최소 1) · 첫 0.18초에 정면 근접 공격 1회 무효 → 0.9초 안에 다시 눌러 반격'),
  skill('emergency_roll','긴급 회피','gun',4,1,10,0.42,[],0,0,0,2.4,0.02,0.22,0,0,'dodge','gun_move','이동 방향(멈춰 있으면 바라보는 방향)으로 2.4m 미끄러지기 · 공격·무적 없음 · 이탈사격과 이동 잠금 공유')]);
/** Manual counter of a perfect 수호태세 (no own cooldown, one per perfect guard). Mirrors GfSkills.Riposte. */
export const RIPOSTE = freeze({id:'guard_riposte',nameKo:'반격',mult:1.6,cap:3,radius:1.9,contact:0.15,window:0.9,perfect:0.18,guard:0.62,reduction:0.5});
export const MOBILITY_LOCK = 1.5;
export const SKILL_KEYS = freeze(['Q / 1','R / 2','F / 3','G / 4']);
/** Same bounded band as the special: absent = 0, never above 35. */
export const skillCdr = c => Math.max(0,Math.min(35,Number.isFinite(c)?c:0));
export const skillCooldown = (seconds,c) => seconds*(100-skillCdr(c))/100;
export const skillsFor = kind => SKILLS.filter(s=>s.kind===kind).sort((a,b)=>a.slot-b.slot);
export const MAX_NUMBER = 1000000000;
export const BAG_LIMIT = LOOT.bagLimit, STORAGE_LIMIT = LOOT.storageLimit;
const bit = k => 1<<KEYS.indexOf(k);
// Exact affix-set constraints (same as GfLoot.ValidMask). a shortens the basic attack interval, c the special cooldown,
// m adds charge per attack. With the 2-interval base cooldown, c only matters when m and a are both present, and m
// with a is capped by the cooldown unless c is present:  c => m && a,  m && a => c,  and c >= a.
// Result: 일반 (2) never has c nor m+a; 희귀 (3) has c only as exactly {a,c,m}; 레어 (4) with c is {a,c,m}+one of d/h/l;
// 전설 (5) is always {a,c,m}+two of d/h/l. Broadening this would allow affixes that change nothing.
export const validMask = mask => {
  const a=!!(mask&1), c=!!(mask&2), m=!!(mask&32);
  return !(c && !(m && a)) && !(m && a && !c);
};
const bits = m => { let n=0; for(;m;m&=m-1)n++; return n; };
export const masks = count => { const list=[]; for(let m=1;m<64;m++) if(bits(m)===count && validMask(m)) list.push(m); return list; };
export const fnv = text => { let h=2166136261; for(let i=0;i<text.length;i++){ h^=text.charCodeAt(i); h=Math.imul(h,16777619)>>>0; } return h>>>0; };
export function mulberry(seed){
  let a=seed|0;
  return ()=>{
    a=(a+0x6D2B79F5)|0;
    let t=Math.imul(a^(a>>>15),1|a);
    t=(t+Math.imul(t^(t>>>7),61|t))^t;
    return (t^(t>>>14))>>>0;
  };
}
export const stream = (characterId,roll) => mulberry((fnv(characterId)^Math.imul(roll>>>0,0x9E3779B1))>>>0);
const DIGITS='0123456789abcdefghijklmnopqrstuvwxyz';
export const base36 = n => Number.isSafeInteger(n) && n>0 ? n.toString(36) : null;
const bounds = (key,kind,grade) => {
  const a=LOOT.affixes[KEYS.indexOf(key)], sword=kind==='greatsword';
  return [(sword?a.smin:a.gmin)[grade-1],(sword?a.smax:a.gmax)[grade-1]];
};
export function formatToken(t){
  let s='@'+base36(t.number)+'.'+(t.kind==='greatsword'?'s':'g')+t.grade+'.';
  for(const k of KEYS) if(t.mask&bit(k)) s+=k+t.values[k];
  return s;
}
/** Roll number `roll` (1-based, persisted). Same inputs, same token, in C# and JS. Null on a miss. */
export function roll(characterId,n,job,number){
  if(job!=='greatsword' && job!=='gun') return null;
  const rng=stream(characterId,n);
  if(rng()%1000000>=LOOT.dropPpm) return null;
  const g=rng()%10000;
  let grade=1, acc=0;
  for(let i=0;i<4;i++){ acc+=LOOT.grades[i].weight; if(g<acc){grade=i+1;break;} }
  const list=masks(grade+1);
  const mask=list[rng()%list.length];
  const values={};
  for(const k of KEYS){
    if(!(mask&bit(k))) continue;
    let [lo,hi]=bounds(k,job,grade);
    if(k==='c' && values.a!==undefined) lo=Math.max(lo,values.a);
    values[k]=lo+rng()%(hi-lo+1);
  }
  return formatToken({number,grade,mask,kind:job,values});
}
const parsed=new Map();
/** Strict canonical parse. Null unless `text` is the one spelling of a legal instance. */
export function parseToken(text){
  if(typeof text!=='string' || text.length>40 || text[0]!=='@') return null;
  if(parsed.has(text)) return parsed.get(text);
  const m=/^@([1-9a-z][0-9a-z]{0,5})\.([sg])([1-4])\.((?:[a-z][1-9][0-9]{0,2})+)$/.exec(text);
  let t=null;
  if(m){
    const number=parseInt(m[1],36), kind=m[2]==='s'?'greatsword':'gun', grade=Number(m[3]);
    const values={}; let mask=0, last=-1, ok=number>=1 && number<=MAX_NUMBER;
    for(const [,k,v] of m[4].matchAll(/([a-z])([0-9]+)/g)){
      const i=KEYS.indexOf(k);
      if(i<=last){ok=false;break}
      last=i; mask|=1<<i; values[k]=Number(v);
    }
    if(ok && bits(mask)===grade+1 && validMask(mask)){
      for(const k of KEYS){
        if(!(mask&bit(k))) continue;
        let [lo,hi]=bounds(k,kind,grade);
        if(k==='c' && values.a!==undefined) lo=Math.max(lo,values.a);
        if(values[k]<lo || values[k]>hi) ok=false;
      }
      const v=freeze({number,grade,mask,kind,values:freeze(values)});
      if(ok && formatToken(v)===text) t=v;
    }
  }
  if(parsed.size<4096) parsed.set(text,t);
  return t;
}
export const isInstance = id => parseToken(id)!==null;
const kindName = kind => kind==='gun'?'총':'대검';
/** Static item or rolled instance description, or undefined. */
export function info(id){
  if(typeof id!=='string') return undefined;
  if(Object.hasOwn(items,id)) return items[id];
  const t=parseToken(id);
  if(!t) return undefined;
  return {id,name:LOOT.grades[t.grade-1].nameKo+' '+kindName(t.kind)+' #'+base36(t.number),slot:'weapon',
    base:STARTER[t.kind],rarity:'g'+t.grade,grade:t.grade,number:t.number,kind:t.kind,token:t};
}
export const known = id => info(id)!==undefined;
/** Weapon job of an id: rolled kind, or the base weapon of a static item. */
export const kindOf = id => { const it=info(id); return it?.kind ?? (it?.base==='gs_basic'?'greatsword':it?.base==='gun_basic'?'gun':undefined); };
export const slotOf = id => info(id)?.slot;
export const baseOf = id => info(id)?.base;
export const nameOf = id => info(id)?.name ?? '';
export const gradeName = id => RARITY[info(id)?.rarity] ?? '';
export const saleValue = id => { const t=parseToken(id); return t?LOOT.grades[t.grade-1].sale:0; };
function displayValue(key,raw,delta=false){
  const v=key==='a'||key==='c'?-raw:raw;
  const n=Math.abs(v);
  const sign=v<0?'-':v>0&&(delta||key!=='l')?'+':'';
  return sign+(key==='d'?(n/100).toFixed(2):key==='h'?String(n):key==='l'?(n/10).toFixed(1)+'%':n+'%');
}

export function rolledOptions(id,equipped){
  const t=parseToken(id);
  if(!t) return [];
  const prev=id===equipped?null:parseToken(equipped);
  const rows=[];
  for(const {key,nameKo:label} of LOOT.affixes){
    const raw=t.values[key], old=prev?.values[key];
    if(raw===undefined && old===undefined) continue;
    const change=(raw??0)-(old??0);
    const delta=prev?displayValue(key,change,true):null;
    if(raw===undefined){
      rows.push({key,label,raw:null,value:'없음',rank:null,delta,lost:true});
      continue;
    }
    let [min,max]=bounds(key,t.kind,t.grade);
    if(key==='c') min=Math.max(min,t.values.a);
    const span=max-min, score=3*(raw-min);
    const rank=!span?'neutral':score<span?'low':score<2*span?'mid':'high';
    rows.push({key,label,raw,value:displayValue(key,raw),min,max,rank,delta});
  }
  return rows;
}
export function optionText(id){
  return rolledOptions(id).map(row=>row.label+' '+row.value).join(' · ');
}

// ---- Profiles ----------------------------------------------------------------------------------
const INT_MAX=2147483647;
const idOk = id => typeof id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);

/** 0.1.16 profile rules, exactly as deployed. Only for reading a schema 1 roster. */
export function legacyProfile(p) {
  check(object(p) && idOk(p.characterId) && validName(p.name) && Object.hasOwn(jobs,p.job) && typeof p.job==='string');
  const result = {characterId:p.characterId,name:p.name,job:p.job};
  for (const key of ['level','xp','kills','gold']) {
    check(Number.isInteger(p[key]) && p[key]>=(key==='level'?1:0) && p[key]<=INT_MAX);
    result[key]=p[key];
  }
  for (const key of ['bag','equipped','storage']) {
    const ids=key==='storage'&&!Object.hasOwn(p,key)?[]:p[key];
    check(Array.isArray(ids) && ids.length<=(key==='equipped'?SLOTS.length:CATALOG_SIZE) && new Set(ids).size===ids.length);
    for (const id of ids) check(typeof id==='string' && Object.hasOwn(items,id));
    result[key]=[...ids];
  }
  check(result.level<=LEGACY_MAX_LEVEL && result.xp<legacyNextXp(result.level));
  check(result.equipped.every(id=>result.bag.includes(id)));
  const worn=result.equipped.map(id=>items[id].slot);
  check(new Set(worn).size===worn.length);
  check(Object.keys(p).every(k=>Object.hasOwn(result,k)));
  check(!result.storage.some(id=>result.bag.includes(id)));
  if(!worn.includes('weapon')){
    const starter=STARTER[result.job];
    result.storage=result.storage.filter(id=>id!==starter);
    if(!result.bag.includes(starter))result.bag.push(starter);
    result.equipped.push(starter);
  }
  return result;
}

/** 0.1.17 profile rules. Same checks as ForestProfile.Parse. Output key order matches Unity's export. */
export function profile(p, current=p) {
  check(object(p) && current && idOk(p.characterId) && validName(p.name) &&
    Object.hasOwn(jobs,p.job) && typeof p.job==='string');
  const result = {};
  for (const key of ['characterId','name','job']) {
    check(p[key]===current[key]);
    result[key]=p[key];
  }
  for (const key of ['level','xp','kills','gold']) {
    check(Number.isInteger(p[key]) && p[key]>=(key==='level'?1:0) && p[key]<=INT_MAX);
    result[key]=p[key];
  }
  const limit={bag:BAG_LIMIT,equipped:SLOTS.length,storage:STORAGE_LIMIT};
  for (const key of ['bag','equipped','storage']) {
    const ids=key==='storage'&&!Object.hasOwn(p,key)?[]:p[key];
    check(Array.isArray(ids) && ids.length<=limit[key] && new Set(ids).size===ids.length);
    for (const id of ids) check(known(id));
    result[key]=[...ids];
  }
  for (const key of ['seq','rolls','lootCd']) {
    const v=Object.hasOwn(p,key)?p[key]:0;
    check(Number.isInteger(v) && v>=0 && v<=(key==='seq'?MAX_NUMBER:key==='lootCd'?LOOT.gateTenths:INT_MAX));
    result[key]=v;
  }
  check(result.level<=MAX_LEVEL && result.xp<nextXp(result.level));
  check(result.equipped.every(id=>result.bag.includes(id)));
  // Every slot, including the weapon, holds at most one item (base, variant or instance).
  const worn=result.equipped.map(slotOf);
  check(new Set(worn).size===worn.length);
  check(Object.keys(p).every(k=>Object.hasOwn(result,k)));
  check(!result.storage.some(id=>result.bag.includes(id)));
  // Instances: own job only, numbers issued (<= seq) and never shared.
  const numbers=new Set();
  for (const id of [...result.bag,...result.storage]) {
    const t=parseToken(id);
    if(!t) continue;
    check(t.kind===result.job && t.number<=result.seq && !numbers.has(t.number));
    numbers.add(t.number);
  }
  if(!worn.includes('weapon')){
    const starter=STARTER[result.job];
    if(result.bag.includes(starter) || result.bag.length<BAG_LIMIT){
      result.storage=result.storage.filter(id=>id!==starter);
      if(!result.bag.includes(starter))result.bag.push(starter);
      result.equipped.push(starter);
    } else {
      // Full bag: wear an owned weapon of the same job instead of adding one (same as ForestProfile.Parse).
      const own=result.bag.find(id=>slotOf(id)==='weapon' && kindOf(id)===result.job);
      check(own!==undefined);
      result.equipped.push(own);
    }
  }
  return result;
}

export function transfer(c,id,deposit){
  const from=deposit?c.bag:c.storage,to=deposit?c.storage:c.bag;
  if(!known(id)||c.equipped.includes(id)||!from.includes(id)||to.includes(id)||to.length>=(deposit?STORAGE_LIMIT:BAG_LIMIT))return false;
  from.splice(from.indexOf(id),1);
  to.push(id);
  return true;
}

// Equip an owned bag item, replacing only the item in the same slot.
export function equip(c,id){
  const it=info(id);
  if(!it||!c.bag.includes(id)||c.equipped.includes(id)||(it.kind&&it.kind!==c.job))return false;
  c.equipped=c.equipped.filter(x=>slotOf(x)!==it.slot).concat(id);
  return true;
}

/** True when selling would push gold past the int cap. Checked before anything is removed. */
export const saleCapped = (c,id) => c.gold>INT_MAX-saleValue(id);
/** Explicit sale of an unequipped rolled instance. Static catalog items can never be sold. */
export function sell(c,id){
  const price=saleValue(id);
  if(!price||c.equipped.includes(id)||saleCapped(c,id))return 0;
  const list=c.bag.includes(id)?c.bag:c.storage.includes(id)?c.storage:null;
  if(!list)return 0;
  list.splice(list.indexOf(id),1);
  c.gold=Math.min(INT_MAX,c.gold+price);
  return price;
}

/**
 * Save bridge guard (Unity -> launcher). Static items can never disappear; an instance may only disappear
 * when gold rose by at least its sale value. Progress, seq and rolls never go back; new instances carry
 * numbers above the previous seq and there are never more of them than new rolls.
 */
export function bridgeAccepts(current,next){
  const before=new Set([...current.bag,...current.storage]), after=new Set([...next.bag,...next.storage]);
  const removed=[...before].filter(id=>!after.has(id));
  if(removed.some(id=>!isInstance(id)))return false;
  // A sold instance must already be unequipped in the last accepted save (no unequip+sell in one step).
  if(removed.some(id=>current.equipped.includes(id)))return false;
  const owed=removed.reduce((n,id)=>n+saleValue(id),0);
  if(current.gold>INT_MAX-owed)return false;
  if(next.level<current.level||next.kills<current.kills||(next.level===current.level&&next.xp<current.xp))return false;
  if(next.seq<current.seq||next.rolls<current.rolls||next.gold<current.gold)return false;
  if(next.gold-current.gold<owed)return false;
  const added=[...after].filter(id=>!before.has(id)&&isInstance(id));
  for(const id of added){ const t=parseToken(id); if(t.number<=current.seq||t.number>next.seq)return false; }
  return added.length<=next.rolls-current.rolls && added.length<=next.seq-current.seq;
}

// ---- Stats for display -------------------------------------------------------------------------
const STAT_KEYS = ['atk','def','hp','speed','damage','cooldown','range','knock','lifesteal'];
// Resolve the Unity manifest into per-id stats. Returns null unless it matches this catalog exactly.
export function resolveCatalog(data){
  try{
    check(object(data) && object(data.game) && data.game.version===VERSION && Array.isArray(data.gear) &&
      Array.isArray(data.variants) && Array.isArray(data.drops) && object(data.dropRules) && object(data.loot));
    check(data.gear.length===baseIds.length && data.gear.every((g,i)=>object(g) && g.id===baseIds[i] && g.slot===items[g.id].slot));
    check(data.variants.length===variantList.length);
    // The manifest loot table must equal the rules compiled into this page (and into Unity).
    const {note,...rules}=data.loot;
    check(JSON.stringify(rules)===JSON.stringify(LOOT));
    // 0.1.19: the published skill table must equal the one compiled into this page and into Unity.
    check(Array.isArray(data.skills) && JSON.stringify(data.skills)===JSON.stringify(SKILLS));
    const stats={};
    const pick=src=>Object.fromEntries(STAT_KEYS.map(k=>{
      const v=src[k]===undefined?0:src[k];
      check(typeof v==='number' && Number.isFinite(v));
      return [k,v];
    }));
    for(const g of data.gear)stats[g.id]={...pick(g),rarity:'common',base:g.id,description:String(g.description??'')};
    for(const v of data.variants){
      check(object(v) && Object.hasOwn(items,v.id) && items[v.id].base===v.baseId && items[v.id].rarity===v.rarity && !stats[v.id]);
      const retired=items[v.id].slot==='weapon';
      check(Number.isInteger(v.minLevel) && typeof v.chance==='number' && (retired?v.chance===0:v.chance>0) && v.chance<=.01);
      stats[v.id]={...pick(v),rarity:v.rarity,base:v.baseId,minLevel:v.minLevel,chance:v.chance,retired,description:String(v.description??'')};
    }
    check(Object.keys(stats).length===CATALOG_SIZE);
    const drops=data.drops.filter(d=>object(d) && baseIds.includes(d.gear) && items[d.gear].slot!=='weapon' && typeof d.chance==='number')
      .map(d=>({creature:String(d.creature),gear:d.gear,chance:d.chance}));
    return {stats,drops,pity:Number.isInteger(data.dropRules.pityKills)?data.dropRules.pityKills:0,skills:SKILLS};
  }catch{return null}
}

/** Exact numbers of one item: base stats plus rolled values, with derived special/charge/leech. */
export function statsOf(id,catalog){
  if(!catalog)return null;
  const t=parseToken(id);
  if(!t){
    const s=catalog.stats[id];
    return s?{...s,leech:s.lifesteal,charge:s.cooldown?LOOT.chargeBase:0,special:s.cooldown?LOOT.specialIntervals*s.cooldown:0}:null;
  }
  const b=catalog.stats[STARTER[t.kind]], v=k=>t.values[k]??0;
  return {...b,rarity:'g'+t.grade,base:STARTER[t.kind],lifesteal:0,
    damage:b.damage+v('d')/100, cooldown:b.cooldown*(100-v('a'))/100, hp:b.hp+v('h'), leech:v('l')/10,
    charge:LOOT.chargeBase*(100+v('m'))/100, special:LOOT.specialIntervals*b.cooldown*(100-v('c'))/100};
}
/** Effective character totals for a set of worn ids (same formulas as the Unity inventory). */
export function loadout(c,worn,catalog){
  const list=worn.map(id=>statsOf(id,catalog));
  if(list.some(s=>!s))return null;
  const wid=worn.find(id=>slotOf(id)==='weapon');
  const w=list[worn.findIndex(id=>slotOf(id)==='weapon')]??{damage:0,cooldown:0,special:0,charge:0,leech:0,range:0,knock:0};
  const cdr=skillCdr(parseToken(wid)?.values?.c??0);
  const sum=k=>list.reduce((n,s)=>n+s[k],0);
  return {attack:w.damage+sum('atk'),interval:w.cooldown,rate:w.cooldown?1/w.cooldown:0,special:w.special,cdr,charge:w.charge,leech:Math.min(3,w.leech),
    hp:20+Math.min(50,c.level-1)+sum('hp'),def:sum('def'),speed:sum('speed'),range:w.range,knock:w.knock};
}

// ---- Roster codec ------------------------------------------------------------------------------
const emptyRoster = () => ({schema:2,selectedId:'',characters:[],reset017:[]});

/** One-time 0.1.17 reset: every legacy character to Lv.1/0 xp, original [id,level,xp] kept in reset017. */
export function migrateRoster(r){
  return {schema:2,selectedId:r.selectedId,
    characters:r.characters.map(c=>({characterId:c.characterId,name:c.name,job:c.job,level:1,xp:0,kills:c.kills,gold:c.gold,
      bag:[...c.bag],equipped:[...c.equipped],storage:[...c.storage],seq:0,rolls:0,lootCd:0})),
    reset017:r.characters.map(c=>[c.characterId,c.level,c.xp])};
}

export const layoutKeys=freeze(['pveSword','pveGun','pvpSword','pvpGun']);
export function validLayout(value){
  return value==='' || (typeof value==='string' && /^[0-4]{4}$/.test(value) &&
    new Set(value.replaceAll('0','')).size===value.replaceAll('0','').length);
}
function validateEntry(entry,c){
  check(object(entry));
  for(const [key,value] of Object.entries(entry)){
    check(layoutKeys.includes(key) && validLayout(value));
    if(c && key.startsWith('pve')){
      const table=skillsFor(key==='pveGun'?'gun':'greatsword');
      for(const digit of value) check(digit==='0'||table[digit-1].level<=c.level);
    }
  }
}
export function decode(doc){
  const state=decodeRoster(doc);
  if(!Object.hasOwn(state.hero,'forestSkills019'))return state;
  try{
    const data=state.hero.forestSkills019;
    check(object(data)&&data.version===1&&Object.keys(data).length===2&&object(data.characters));
    check(Object.keys(data.characters).length<=3);
    for(const [id,entry] of Object.entries(data.characters)){
      check(idOk(id));
      validateEntry(entry,state.roster.characters.find(c=>c.characterId===id));
    }
  }catch{throw Error('invalid-presets')}
  return state;
}
export function snapshot(state,id){
  const entries=state.hero.forestSkills019?.characters;
  const entry=entries&&Object.hasOwn(entries,id)?entries[id]:{};
  return Object.freeze(Object.fromEntries(layoutKeys.map(k=>[k,entry[k]??''])));
}
// ---- 1대1 연습 (PvP) lobby request --------------------------------------------------------------
// The only data a PvP frame ever receives: no name, uid, profile, token, stats or character id.
export const PVP_OPS = freeze(['quick','create','join']);
const PVP_PARTS = freeze({pants:1,shoes:2,armor:4});
/** Raw room code exactly as typed: 6 uppercase ASCII letters/digits. No trimming or case folding. */
export const validRoomCode = code => typeof code==='string' && /^[A-HJ-NP-Z2-9]{8}$/.test(code);
const pvpSlots = s => typeof s==='string' && /^[0-4]{4}$/.test(s) && validLayout(s);
/** Exact shape check of a PvP config: {op,code (join only),kind,mask,slots}, nothing else. */
export function validPvpConfig(c){
  if(!object(c) || !PVP_OPS.includes(c.op)) return false;
  const keys=c.op==='join'?['op','code','kind','mask','slots']:['op','kind','mask','slots'];
  const own=Object.keys(c);
  return own.length===keys.length && keys.every(k=>Object.hasOwn(c,k)) &&
    (c.op!=='join' || validRoomCode(c.code)) && (c.kind==='sword' || c.kind==='gun') &&
    Number.isInteger(c.mask) && c.mask>=0 && c.mask<=7 && pvpSlots(c.slots);
}
/**
 * art = visibleArt(c.equipped,c.job) ({weapon:'gs'|'gun',parts:['pants'|'shoes'|'armor',...]}),
 * layouts = snapshot(base,selectedId). Omitted ('') PvP layout = '1234'; an explicit '0000' is kept.
 * Returns a frozen minimal config, or null when anything is off.
 */
export function pvpRequest(op,art,layouts,code){
  if(!PVP_OPS.includes(op) || !object(art) || !Array.isArray(art.parts) || !object(layouts)) return null;
  const kind=art.weapon==='gun'?'gun':art.weapon==='gs'?'sword':null;
  if(!kind || !art.parts.every(p=>Object.hasOwn(PVP_PARTS,p))) return null;
  const mask=art.parts.reduce((m,p)=>m|PVP_PARTS[p],0);
  const raw=layouts[kind==='gun'?'pvpGun':'pvpSword'];
  const slots=raw===undefined||raw===''?'1234':raw;
  if(!pvpSlots(slots)) return null;
  const config=op==='join'?{op,code,kind,mask,slots}:code===undefined?{op,kind,mask,slots}:null;
  return config && validPvpConfig(config) ? freeze(config) : null;
}

export function echoedProfile(p,current,frozen){
  const clean={...p};
  for(const k of layoutKeys){
    check(Object.hasOwn(clean,k)&&clean[k]===frozen[k]);
    delete clean[k];
  }
  return profile(clean,current);
}
function decodeRoster(doc) {
  if (doc!==null) {
    check(object(doc) && doc.version===1 && Number.isSafeInteger(doc.revision) && doc.revision>0 &&
      Object.keys(doc).length===3 && object(doc.payload) && Object.keys(doc.payload).length);
    for (const [key,value] of Object.entries(doc.payload))
      check(['bag','gear','best','hero'].includes(key) && typeof value==='string' && value.length>1);
  }
  const hero=JSON.parse(doc?.payload.hero ?? '{}');
  check(object(hero));
  const revision=doc?.revision??0;
  if(!Object.hasOwn(hero,'forestRoster015')) return {hero,roster:emptyRoster(),revision,migrated:false};
  const raw=hero.forestRoster015;
  check(object(raw) && Array.isArray(raw.characters) && raw.characters.length<=3 && typeof raw.selectedId==='string');
  const ids=raw.characters.map(c=>c?.characterId);
  check(new Set(ids).size===ids.length && (ids.length?ids.includes(raw.selectedId):raw.selectedId===''));
  if(raw.schema===1){
    check(Object.keys(raw).every(k=>['schema','selectedId','characters'].includes(k)));
    const legacy={schema:1,selectedId:raw.selectedId,characters:raw.characters.map(c=>legacyProfile(c))};
    const roster=migrateRoster(legacy);
    roster.characters=roster.characters.map(c=>profile(c));
    // `source` pins the exact stored schema 1 roster this migration was computed from.
    return {hero,roster,revision,migrated:true,source:JSON.stringify(raw)};
  }
  check(raw.schema===2 && Object.keys(raw).length===4 && Array.isArray(raw.reset017) && raw.reset017.length<=3);
  const backup=new Set();
  for(const entry of raw.reset017){
    check(Array.isArray(entry) && entry.length===3 && idOk(entry[0]) && !backup.has(entry[0]) &&
      Number.isInteger(entry[1]) && entry[1]>=1 && entry[1]<=LEGACY_MAX_LEVEL &&
      Number.isInteger(entry[2]) && entry[2]>=0 && entry[2]<legacyNextXp(entry[1]));
    backup.add(entry[0]);
  }
  const roster={schema:2,selectedId:raw.selectedId,characters:raw.characters.map(c=>profile(c)),
    reset017:raw.reset017.map(e=>[...e])};
  return {hero,roster,revision,migrated:false};
}

/**
 * Compare-and-set on the decoded roster. Firebase may replay this callback.
 * `base` is what this tab last read (a schema 1 roster decodes to its deterministic migration, so a
 * migration write only succeeds while the stored roster is still the one that was migrated).
 * The reset017 backup is immutable. `guard(liveRoster)` runs inside the transaction.
 */
export function merge(doc,base,next,guard) {
  const live=decode(doc);
  if (live.revision<base.revision || JSON.stringify(live.roster)!==JSON.stringify(base.roster))
    throw Error('conflict');
  // A migration write needs the very same raw schema 1 roster and revision it was computed from.
  // Anything else (another tab migrated or played first) is a conflict: reload, never reset twice.
  if (base.migrated && (live.revision!==base.revision || live.source!==base.source))
    throw Error('conflict');
  check(object(next) && next.schema===2 && JSON.stringify(next.reset017)===JSON.stringify(live.roster.reset017));
  guard?.(live.roster);
  check(Number.isSafeInteger(live.revision+1));
  const updated={...live.hero,forestRoster015:next};
  if(updated.forestSkills019 && live.roster.characters.some(c=>!next.characters.some(n=>n.characterId===c.characterId)))
    prune(updated.forestSkills019.characters,next);
  return envelope(doc,live,updated);
}
function prune(entries,roster){
  for(const id of Object.keys(entries))
    if(!roster.characters.some(c=>c.characterId===id))delete entries[id];
}
export function savePresets(doc,base,id,entry){
  const live=decode(doc);
  if(live.migrated || live.revision<base.revision || live.roster.selectedId!==id ||
     JSON.stringify(live.roster)!==JSON.stringify(base.roster) ||
     JSON.stringify(live.hero.forestSkills019)!==JSON.stringify(base.hero.forestSkills019))
    throw Error('conflict');
  const c=live.roster.characters.find(c=>c.characterId===id);
  check(c);
  validateEntry(entry,c);
  const entries=live.hero.forestSkills019?.characters??{};
  prune(entries,live.roster);
  const fields=Object.entries(entry).filter(([,v])=>v!=='');
  if(fields.length)Object.defineProperty(entries,id,{value:Object.fromEntries(fields),enumerable:true,configurable:true});
  else delete entries[id];
  if(Object.keys(entries).length)live.hero.forestSkills019={version:1,characters:entries};
  else delete live.hero.forestSkills019;
  return envelope(doc,live,live.hero);
}
function envelope(doc,live,updated){
  check(Number.isSafeInteger(live.revision+1));
  const hero=JSON.stringify(updated);
  check(hero.length<=65536);
  const result={version:1,revision:live.revision+1,payload:{...doc?.payload,hero}};
  check(!decode(result).migrated);
  return result;
}
