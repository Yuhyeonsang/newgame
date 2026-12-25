import {NODE_BY_ID,budgetForLevel,parseCanonical,resolve as resolveNodes} from './nodes.mjs?v=nodes025';
export const VERSION = '0.1.43-goblin';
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
/** Mirrors GfSkills.AllTargets: cap marker for every valid enemy in the area (균열참/낙성격/회류참/관통격 only). */
const ALL_TARGETS = -1;
const skill=(id,nameKo,kind,slot,level,cooldown,duration,events,mult,cap,radius,move,moveFrom,moveTo,walk,speed,role,lockGroup,descKo)=>
  freeze({id,nameKo,kind,slot,level,cooldown,duration,events:freeze(events),mult,cap,radius,move,moveFrom,moveTo,walk,speed,role,lockGroup,descKo});
export const SKILLS = freeze([
  skill('rift_cleave','균열참','greatsword',1,1,5,0.48,[0.33],0.75,ALL_TARGETS,1.9,2.6,0.08,0.32,0,0,'attack','','두 번 돌진: 각 돌진은 0.12초까지 1.3m, 0.5초 충전 시 2.6m · 놓을 때 이동 방향 또는 바라보는 방향으로 대검을 휘두르며 돌진해 지나가는 길 1.9m 범위 안의 모든 적을 0.75배로 벤다 · 첫 돌진이 끝나고 1.2초 안에 다시 누르면 누른 때부터 1.75초 안에 조준 후 놓아 두 번째 돌진 · 재사용 대기시간은 두 번째 돌진이 끝나거나 기회가 사라지면 시작'),
  skill('star_fall','낙성격','greatsword',2,3,10,0.78,[0.52],2.2,ALL_TARGETS,2.9,4,0.18,0.52,0,0,'attack','','0.12초까지 2m, 0.5초 충전 시 4m · 놓을 때 이동 방향 또는 바라보는 방향으로 도약 후 착지 지점 반경 2.9m 범위 안의 모든 적을 내려친다'),
  skill('whirl_cut','회류참','greatsword',3,5,12,1.2,[0.25,0.6,0.95],0.8,ALL_TARGETS,2.75,0,0,0,0.65,0,'attack','','65% 속도로 움직이며 반경 2.75m를 세 번 베어 매번 범위 안의 모든 적을 타격'),
  skill('break_shot','이탈사격','gun',1,1,8,0.48,[0.25,0.35],0.65,2,0,-2.2,0.05,0.22,0,30,'attack','gun_move','바라보는 반대쪽으로 2.2m 물러나며 앞으로 탄 2발 (각 2명 관통)'),
  skill('rapid_fire','속사','gun',2,3,6,0.65,[0.1,0.22,0.34,0.46],0.8,3,0,0,0,0,0,34,'attack','','바라보는 방향으로 빠르게 4발 연사 (각 3명 관통)'),
  skill('pierce_shot','관통격','gun',3,5,9,0.58,[0.27],2.2,ALL_TARGETS,0,0,0,0,0,40,'attack','','바라보는 방향으로 강한 탄 1발, 사거리 끝까지 관통 선 안의 모든 적 관통'),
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
// ---- Loot v2 reader (mirrors Assets/Scripts/Goblin/GfLootV2.cs; pure-reference/loot-v2.mjs) -------------
// Separate metadata: the v1 LOOT table above, parseToken and validMask stay exactly as published.
// `@2.<base36 number>.<s|g><grade>.<lines>`: grade = line count, lines sorted by key then value, at most two
// lines per key, every line inside its grade band, exact reformat, <= 40 chars. 0.1.24: new drops are v2 (issue:true).
// Instance numbers are one space (1..MAX_NUMBER) across both versions.
const V2_EDGES = freeze({a:freeze([3,6,9,12,15]),c:freeze([3,6,10,14,18]),d:freeze([30,46,61,81,101]),
  gun:freeze([20,30,40,50,61]),h:freeze([1,4,7,10,13]),l:freeze([4,7,10,13,16]),m:freeze([4,8,13,19,26])});
export const LOOT_V2 = freeze({version:2, issue:true, maxLength:40, maxPerKey:2, edges:V2_EDGES});
/** v2 option names (same meaning as the Unity HUD). v1 keeps LOOT.affixes nameKo exactly as published.
 * a: basic attack interval (-%); c: manual skill cooldown only (v2 auto special ignores c); m: auto special charge per hit. */
export const V2_LABELS = freeze({a:'기본 공격 간격',c:'스킬 쿨타임',m:'자동 특수 충전'});
/** Inclusive [lo,hi] raw band of a v2 key for a weapon kind and grade 1..4. */
export function bandV2(kind,grade,key){
  const e=V2_EDGES[key==='d' && kind==='gun'?'gun':key];
  return [e[grade-1],e[grade]-1];
}
const validV2=(number,kind,grade)=>Number.isInteger(number) && number>=1 && number<=MAX_NUMBER &&
  (kind==='greatsword'||kind==='gun') && Number.isInteger(grade) && grade>=1 && grade<=4;
const orderV2=(x,y)=>KEYS.indexOf(x.key)-KEYS.indexOf(y.key)||x.raw-y.raw;
/** Canonical v2 spelling of {number,kind,grade,lines}, or null when anything is illegal. */
export function formatV2(t){
  if(!t || !validV2(t.number,t.kind,t.grade) || !Array.isArray(t.lines) || t.lines.length!==t.grade) return null;
  let s='@2.'+t.number.toString(36)+'.'+(t.kind==='gun'?'g':'s')+t.grade+'.';
  const lines=[...t.lines].sort(orderV2);
  for(const [i,{key,raw}] of lines.entries()){
    if(typeof key!=='string'||key.length!==1||!KEYS.includes(key)||lines[i-2]?.key===key) return null;
    const [lo,hi]=bandV2(t.kind,t.grade,key);
    if(!Number.isInteger(raw)||raw<lo||raw>hi) return null;
    s+=key+raw;
  }
  return s.length<=LOOT_V2.maxLength?s:null;
}
const V2_SYNTAX=/^@2\.([1-9a-z][0-9a-z]{0,5})\.([sg])([1-4])\.((?:[acdhlm][1-9][0-9]{0,2})+)$/;
const sumsOf=lines=>{ const s={a:0,c:0,d:0,h:0,l:0,m:0}; for(const {key,raw} of lines) s[key]+=raw; return freeze(s); };
const looted=new Map();
/** '@3.' with at least three dots (v3 shape; mirrors GfManifest.IsV3Syntax). Legacy v1 tokens have exactly two dots. */
const isV3Syntax=text=>text.startsWith('@3.') && text.split('.').length>=4;
/**
 * Strict parse of a rolled instance of either version. Frozen {version,number,kind,grade,lines,sums[,token]}
 * (token = the exact v1 parseToken record for version 1), or null. sums are per-key raw totals (0 when absent).
 */
export function parseLoot(text){
  if(typeof text!=='string' || text.length>40 || text[0]!=='@') return null;
  if(looted.has(text)) return looted.get(text);
  let r=null;
  const m=V2_SYNTAX.exec(text);
  // 0.1.29: v3 shape ('@3.' + three or more dots) only through the strict v3 reader (never v1/v2).
  // A two-dot '@3.g1.d20h3' is the legacy v1 token with sequence number 3 and stays on the v1 path.
  if(isV3Syntax(text)) r=parseV3(text);
  else if(m){
    const lines=Array.from(m[4].matchAll(/([acdhlm])([0-9]+)/g),([,key,v])=>freeze({key,raw:Number(v)}));
    const t={version:2,number:parseInt(m[1],36),kind:m[2]==='s'?'greatsword':'gun',grade:Number(m[3]),lines:freeze(lines)};
    if(formatV2(t)===text) r=freeze({...t,sums:sumsOf(lines)});
  } else {
    const t=parseToken(text);
    if(t){
      const lines=freeze([...KEYS].filter(k=>t.values[k]!==undefined).map(key=>freeze({key,raw:t.values[key]})));
      r=freeze({version:1,number:t.number,kind:t.kind,grade:t.grade,lines,sums:sumsOf(lines),token:t});
    }
  }
  if(looted.size<4096) looted.set(text,r);
  return r;
}
/** v2-only parse (null for v1 and for anything illegal). */
export const parseV2 = text => { const r=parseLoot(text); return r?.version===2?r:null; };
/** True when every id parses and no instance number repeats, across both versions. */
export function uniqueNumbers(ids){
  const seen=new Set();
  for(const id of ids){
    const t=parseLoot(id);
    if(!t||seen.has(t.number)) return false;
    seen.add(t.number);
  }
  return true;
}
/**
 * A syntactically well-formed token of a newer table (version >= 3): `@<ver>.<base36>.<field>.<rest>`.
 * v1 tokens have two dots and v2 is version 2, so a legal or malformed v1/v2 token is never "newer".
 */
export const newerToken = id => typeof id==='string' && id.length<=40 &&
  /^@(?:[4-9]|[1-9][0-9]{1,2})\.[1-9a-z][0-9a-z]{0,5}\.[0-9a-z]+\.[0-9a-z.]*[0-9a-z]$/.test(id);
// ---- 0.1.29 loot v3 reader: randomized NONWEAPON gear (mirrors Assets/Scripts/Goblin/GfLootV3.cs) ----------------
// `@3.<base36 number>.<slot code><grade>.<lines>`, grade = line count, lines sorted by key (f,h,s) then raw, at most two
// per key, keys only from the slot pool, every line inside its band, exact reformat, <= 40 chars. Same number space and
// seq as v1/v2. 0.1.29: issue:false (reader only). 0.1.30: issue:true, new armor/accessories are v3 only (V3_DROP below).
const V3_EDGES = freeze({f:freeze([1,2,3,4,5]),hStrong:freeze([2,4,6,8,10]),hModest:freeze([1,3,5,7,9]),
  sStrong:freeze([1,3,5,7,9]),sModest:freeze([1,2,3,4,5])});
const V3_SLOTS = freeze({t:freeze({base:'torso_leather',pool:'fh'}),p:freeze({base:'pants_leather',pool:'fhs'}),
  b:freeze({base:'shoes_leather',pool:'hs'}),n:freeze({base:'necklace_fang',pool:'fh'}),
  e:freeze({base:'earring_green',pool:'fs'}),r:freeze({base:'ring_copper',pool:'hs'})});
export const KEYS_V3 = 'fhs';
export const LOOT_V3 = freeze({version:3, issue:true, maxLength:40, maxPerKey:2, keys:KEYS_V3, slots:V3_SLOTS, edges:V3_EDGES});
/** v3 option names (same as GfLootV3.Label). f flat defense, h max HP, s move speed %. */
export const V3_LABELS = freeze({f:'방어',h:'체력',s:'이동 속도'});
const v3Edges=(code,key)=>{
  const s=V3_SLOTS[code];
  if(!s||typeof key!=='string'||key.length!==1||!s.pool.includes(key)) return null;
  return key==='f'?V3_EDGES.f:key==='h'?(code==='t'||code==='n'?V3_EDGES.hStrong:V3_EDGES.hModest):code==='b'?V3_EDGES.sStrong:V3_EDGES.sModest;
};
/** Inclusive [lo,hi] raw band of a v3 key on a slot code and grade 1..4, or null when the key is not in the pool. */
export function bandV3(code,grade,key){
  const e=v3Edges(code,key);
  return e&&Number.isInteger(grade)&&grade>=1&&grade<=4?[e[grade-1],e[grade]-1]:null;
}
export const codeOfBase = base => Object.keys(V3_SLOTS).find(c=>V3_SLOTS[c].base===base);
const validV3=(number,code,grade)=>Number.isInteger(number) && number>=1 && number<=MAX_NUMBER &&
  Object.hasOwn(V3_SLOTS,code) && Number.isInteger(grade) && grade>=1 && grade<=4;
const orderV3=(x,y)=>KEYS_V3.indexOf(x.key)-KEYS_V3.indexOf(y.key)||x.raw-y.raw;
/** Canonical v3 spelling of {number,code,grade,lines}, or null when anything is illegal. */
export function formatV3(t){
  if(!t || !validV3(t.number,t.code,t.grade) || !Array.isArray(t.lines) || t.lines.length!==t.grade) return null;
  let s='@3.'+t.number.toString(36)+'.'+t.code+t.grade+'.';
  const lines=[...t.lines].sort(orderV3);
  for(const [i,{key,raw}] of lines.entries()){
    const band=bandV3(t.code,t.grade,key);
    if(!band||lines[i-2]?.key===key||!Number.isInteger(raw)||raw<band[0]||raw>band[1]) return null;
    s+=key+raw;
  }
  return s.length<=LOOT_V3.maxLength?s:null;
}
const V3_SYNTAX=/^@3\.([1-9a-z][0-9a-z]{0,5})\.([tpbner])([1-4])\.((?:[fhs][1-9][0-9]{0,2})+)$/;
const sumsV3=lines=>{ const s={f:0,h:0,s:0}; for(const {key,raw} of lines) s[key]+=raw; return freeze(s); };
/** Strict v3 parse: frozen {version:3,number,code,base,slot,grade,lines,sums} or null. No weapon kind. */
export function parseV3(text){
  if(typeof text!=='string' || text.length>LOOT_V3.maxLength) return null;
  const m=V3_SYNTAX.exec(text);
  if(!m) return null;
  const lines=freeze(Array.from(m[4].matchAll(/([fhs])([0-9]+)/g),([,key,v])=>freeze({key,raw:Number(v)})));
  const t={version:3,number:parseInt(m[1],36),code:m[2],grade:Number(m[3]),lines};
  if(formatV3(t)!==text) return null;
  const base=V3_SLOTS[t.code].base;
  return freeze({...t,base,slot:slotOfBase[base],sums:sumsV3(lines)});
}
/** v3 lines from a uint stream (shared mulberry). Used by commonV3/repeatV3 (0.1.30) and parity tests. */
export function generateV3(next,code,grade,number){
  if(typeof next!=='function' || !validV3(number,code,grade)) return null;
  let pool=V3_SLOTS[code].pool;
  const count={}, lines=[];
  for(let i=0;i<grade;i++){
    const key=pool[pickV2(next,pool.length)];
    count[key]=(count[key]??0)+1;
    if(count[key]>=LOOT_V3.maxPerKey) pool=pool.replace(key,'');
    const [lo,hi]=bandV3(code,grade,key);
    lines.push({key,raw:lo+pickV2(next,hi-lo+1)});
  }
  return {version:3,number,code,grade,lines:lines.sort(orderV3)};
}
// ---- 0.1.30 v3 writer (mirrors GfLootV3.Common/Repeat and manifest "lootV3") ------------------------------------------
// First copy of a missing base: the manifest creature drop chances + pity pick the base (Unity session RNG, unchanged);
// the grant is a FIRST_GRADE v3 of that base from the common domain keyed by (characterId, kill, base).
// Repeat: each actual kill (persisted kill counter) independently rolls repeatPpm/1e6, grade by weights/10000, slot
// uniform over all six codes. FNV-1a of 'domain|characterId|kill[|base]' + mulberry32: never the weapon stream().
export const V3_DROP = freeze({version:3, issue:true, repeatPpm:1200, repeatWeights:freeze([8000,1600,360,40]), firstGrade:1,
  codes:'tpbner', bases:freeze(['torso_leather','pants_leather','shoes_leather','necklace_fang','earring_green','ring_copper']),
  pools:freeze(['fh','fhs','hs','fh','fs','hs']), repeatDomain:'nightrift.loot.v3.repeat', commonDomain:'nightrift.loot.v3.common'});
const killOk=k=>Number.isSafeInteger(k)&&k>=1;
export const repeatSeedV3=(characterId,kill)=>fnv(V3_DROP.repeatDomain+'|'+characterId+'|'+kill);
export const commonSeedV3=(characterId,kill,base)=>fnv(V3_DROP.commonDomain+'|'+characterId+'|'+kill+'|'+base);
/** Grade-1 v3 token of `base` for the first copy of a missing base, or null. Mirrors GfLootV3.Common. */
export function commonV3(characterId,kill,base,number){
  const code=codeOfBase(base);
  if(typeof characterId!=='string'||!killOk(kill)||!code) return null;
  const t=generateV3(mulberry(commonSeedV3(characterId,kill,base)),code,V3_DROP.firstGrade,number);
  return t&&formatV3(t);
}
/** Independent repeat roll for persisted kill `kill`, or null on a miss. Mirrors GfLootV3.Repeat. */
export function repeatV3(characterId,kill,number){
  if(typeof characterId!=='string'||!killOk(kill)) return null;
  const next=mulberry(repeatSeedV3(characterId,kill));
  if(pickV2(next,1000000)>=V3_DROP.repeatPpm) return null;
  let g=pickV2(next,10000), grade=1;
  for(const w of V3_DROP.repeatWeights){ if((g-=w)<0) break; grade++; }
  const code=V3_DROP.codes[pickV2(next,V3_DROP.codes.length)];
  const t=generateV3(next,code,grade,number);
  return t&&formatV3(t);
}
// Unbiased uniform pick: drop the incomplete top uint bucket.
function pickV2(next,n){
  const limit=4294967296-4294967296%n;
  let r;
  do r=next(); while(r>=limit);
  return r%n;
}
/** v2 lines for an issued number from a uint stream. For tests and the future issuance path only. */
export function generateV2(next,kind,grade,number){
  if(!validV2(number,kind,grade)) return null;
  let pool=KEYS;
  const lines=[];
  for(let i=0;i<grade;i++){
    const key=pool[pickV2(next,pool.length)];
    if(lines.some(x=>x.key===key)) pool=pool.replace(key,'');
    const [lo,hi]=bandV2(kind,grade,key);
    lines.push({key,raw:lo+pickV2(next,hi-lo+1)});
  }
  return {version:2,number,kind,grade,lines:lines.sort(orderV2)};
}
/** v2 roll on the original stream (same drop and grade draws as roll()). Mirrors GfLootV2.Roll, which issues while issue is true. */
export function rollV2(characterId,n,kind,number){
  const next=stream(characterId,n);
  if(next()%1000000>=LOOT.dropPpm) return null;
  let g=next()%10000;
  const grade=LOOT.grades.find(x=>(g-=x.weight)<0).grade;
  const t=generateV2(next,kind,grade,number);
  return t && formatV2(t);
}
/** Gate model of the reference: caller counts lootCd down in tenths of active combat before each kill. */
export function killV2(characterId,kind,{rolls,seq,lootCd}){
  if(lootCd>0||rolls>=INT_MAX||!validV2(seq+1,kind,1)) return {rolls,seq,lootCd,token:null};
  const token=rollV2(characterId,rolls+1,kind,seq+1);
  return {rolls:rolls+1,seq:seq+(token?1:0),lootCd:token?LOOT.gateTenths:0,token};
}

export const isInstance = id => parseLoot(id)!==null;
const kindName = kind => kind==='gun'?'총':'대검';
/** Static item or rolled instance description, or undefined. */
export function info(id){
  if(typeof id!=='string') return undefined;
  if(Object.hasOwn(items,id)) return items[id];
  const r=parseLoot(id);
  if(!r) return undefined;
  // v3 nonweapon: exact base / slot / grade names; no weapon kind, so equip is class-free.
  if(r.version===3) return {id,name:LOOT.grades[r.grade-1].nameKo+' '+items[r.base].name+' #'+base36(r.number),slot:r.slot,
    base:r.base,rarity:'g'+r.grade,grade:r.grade,number:r.number,version:3,code:r.code};
  const t=r.version===1?r.token:r;
  const it={id,name:LOOT.grades[t.grade-1].nameKo+' '+kindName(t.kind)+' #'+base36(t.number),slot:'weapon',
    base:STARTER[t.kind],rarity:'g'+t.grade,grade:t.grade,number:t.number,kind:t.kind,token:t};
  if(r.version===2) it.version=2;
  return it;
}
export const known = id => info(id)!==undefined;
/** Weapon job of an id: rolled kind, or the base weapon of a static item. */
export const kindOf = id => { const it=info(id); return it?.kind ?? (it?.base==='gs_basic'?'greatsword':it?.base==='gun_basic'?'gun':undefined); };
export const slotOf = id => info(id)?.slot;
export const baseOf = id => info(id)?.base;
export const nameOf = id => info(id)?.name ?? '';
export const gradeName = id => RARITY[info(id)?.rarity] ?? '';
export const saleValue = id => { const t=parseLoot(id); return t?LOOT.grades[t.grade-1].sale:0; };
function displayValue(key,raw,delta=false){
  const v=key==='a'||key==='c'?-raw:raw;
  const n=Math.abs(v);
  const sign=v<0?'-':v>0&&(delta||key!=='l')?'+':'';
  return sign+(key==='d'?(n/100).toFixed(2):key==='h'?String(n):key==='l'?(n/10).toFixed(1)+'%':n+'%');
}

/**
 * One row per rolled line (v1: one per key, exactly as 0.1.22; v2: a key may repeat, each line ranked in its
 * own band). With a different rolled `equipped`, the summed per-key delta appears once, on the key's first row
 * (repeated rows carry '' so they render blank); keys only on the equipped item give a `lost` row.
 */
export function rolledOptions(id,equipped){
  const t=parseLoot(id);
  if(!t) return [];
  if(t.version===3) return rolledOptionsV3(t,id===equipped?null:parseV3(equipped));
  const prev=id===equipped?null:parseLoot(equipped);
  const rows=[];
  // v2 rows carry version:2 and the v2 label; v1 rows are byte-identical to 0.1.22 (no extra field).
  const named=(r,v)=>v===2?{...r,label:V2_LABELS[r.key]??r.label,version:2}:r;
  for(const {key,nameKo:label} of LOOT.affixes){
    const lines=t.lines.filter(x=>x.key===key), had=!!prev?.lines.some(x=>x.key===key);
    if(!lines.length && !had) continue;
    const delta=prev?displayValue(key,t.sums[key]-prev.sums[key],true):null;
    if(!lines.length){
      // Lost row: the line belongs to the equipped item, so it is named by the equipped item's version.
      rows.push(named({key,label,raw:null,value:'없음',rank:null,delta,lost:true},prev.version));
      continue;
    }
    lines.forEach(({raw},i)=>{
      let min,max;
      if(t.version===1){
        [min,max]=bounds(key,t.kind,t.grade);
        if(key==='c') min=Math.max(min,t.token.values.a);
      } else [min,max]=bandV2(t.kind,t.grade,key);
      const span=max-min, score=3*(raw-min);
      const rank=!span?'neutral':score<span?'low':score<2*span?'mid':'high';
      rows.push(named({key,label,raw,value:displayValue(key,raw),min,max,rank,delta:i===0?delta:prev?'':null},t.version));
    });
  }
  return rows;
}
const displayV3=(key,v,delta=false)=>(v<0?'-':v>0||!delta?'+':'')+Math.abs(v)+(key==='s'?'%':'');
/** v3 rows: one per line (repeats kept), each ranked in its own band; summed delta once per key vs an equipped v3. */
function rolledOptionsV3(t,prev){
  const rows=[];
  for(const key of KEYS_V3){
    const lines=t.lines.filter(x=>x.key===key), had=!!prev?.lines.some(x=>x.key===key);
    if(!lines.length && !had) continue;
    const label=V3_LABELS[key], delta=prev?displayV3(key,t.sums[key]-prev.sums[key],true):null;
    if(!lines.length){ rows.push({key,label,raw:null,value:'없음',rank:null,delta,lost:true,version:3}); continue; }
    const [min,max]=bandV3(t.code,t.grade,key);
    lines.forEach(({raw},i)=>{
      const span=max-min, score=3*(raw-min);
      const rank=!span?'neutral':score<span?'low':score<2*span?'mid':'high';
      rows.push({key,label,raw,value:displayV3(key,raw),min,max,rank,delta:i===0?delta:prev?'':null,version:3});
    });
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
  // Instances (either version): own job only, numbers issued (<= seq) and never shared across versions.
  const numbers=new Set();
  for (const id of [...result.bag,...result.storage]) {
    const t=parseLoot(id);
    if(!t) continue;
    // v3 nonweapon instances are class-free; v1/v2 weapons keep the own-job rule.
    check((t.version===3 || t.kind===result.job) && t.number<=result.seq && !numbers.has(t.number));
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
export function sell(c,id,locks){
  const price=saleValue(id);
  // 0.1.31: an existing enhancement lock (read-only here) blocks the sale; it never blocks transfer or equip.
  if(!price||c.equipped.includes(id)||saleCapped(c,id)||(Array.isArray(locks)&&locks.includes(id)))return 0;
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
export function bridgeAccepts(current,next,locks){
  const before=new Set([...current.bag,...current.storage]), after=new Set([...next.bag,...next.storage]);
  const removed=[...before].filter(id=>!after.has(id));
  if(removed.some(id=>!isInstance(id)))return false;
  // 0.1.31: a locked item (existing forestEnhance031 lock of this character) never leaves through the bridge.
  if(Array.isArray(locks)&&removed.some(id=>locks.includes(id)))return false;
  // A sold instance must already be unequipped in the last accepted save (no unequip+sell in one step).
  if(removed.some(id=>current.equipped.includes(id)))return false;
  const owed=removed.reduce((n,id)=>n+saleValue(id),0);
  if(current.gold>INT_MAX-owed)return false;
  if(next.level<current.level||next.kills<current.kills||(next.level===current.level&&next.xp<current.xp))return false;
  if(next.seq<current.seq||next.rolls<current.rolls||next.gold<current.gold)return false;
  if(next.gold-current.gold<owed)return false;
  const added=[...after].filter(id=>!before.has(id)&&isInstance(id));
  const addedV3=added.filter(id=>parseLoot(id).version===3);
  // 0.1.29: no v3 issuance (reader only). 0.1.30 (issue): new armor/accessories arrive only as v3, at most two per
  // actual kill (first copy + repeat); a static catalog item can no longer appear; weapons still need their own rolls.
  if(!LOOT_V3.issue && addedV3.length)return false;
  if(LOOT_V3.issue && [...after].some(id=>!before.has(id)&&!isInstance(id)))return false;
  for(const id of added){ const t=parseLoot(id); if(t.number<=current.seq||t.number>next.seq)return false; }
  if(addedV3.length>2*(next.kills-current.kills))return false;
  return added.length-addedV3.length<=next.rolls-current.rolls && added.length<=next.seq-current.seq;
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
    // 0.1.30: the published v3 drop table must equal V3_DROP (and GfLootV3).
    check(object(data.lootV3));
    const {note:v3note,...v3}=data.lootV3;
    check(JSON.stringify(v3)===JSON.stringify(V3_DROP));
    // 0.1.31: the published enhancement rules (reader, write:false, proposed 0.1.32 costs) must equal ENHANCE.
    check(object(data.enhance031));
    const {note:enhNote,...enh}=data.enhance031;
    check(JSON.stringify(enh)===JSON.stringify(ENHANCE));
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
    return {stats,drops,pity:Number.isInteger(data.dropRules.pityKills)?data.dropRules.pityKills:0,skills:SKILLS,lootV3:V3_DROP,
      enhance:ENHANCE,enhanceNote:String(enhNote??'')};
  }catch{return null}
}

/** Exact numbers of one item: base stats plus rolled values, with derived special/charge/leech. */
export function statsOf(id,catalog){
  if(!catalog)return null;
  const r=parseLoot(id);
  if(!r){
    const s=catalog.stats[id];
    return s?{...s,leech:s.lifesteal,charge:s.cooldown?LOOT.chargeBase:0,special:s.cooldown?LOOT.specialIntervals*s.cooldown:0}:null;
  }
  if(r.version===3){
    // Exact base numbers plus summed f (flat def), h (hp), s (move %); same as GfManifest.InstanceV3.
    const b=catalog.stats[r.base], s=r.sums;
    return {...b,rarity:'g'+r.grade,base:r.base,lifesteal:0,def:b.def+s.f,hp:b.hp+s.h,speed:b.speed+s.s,
      leech:0,charge:b.cooldown?LOOT.chargeBase:0,special:0};
  }
  if(r.version===2){
    // Summed lines. Auto special = 2 effective intervals; c is manual-only (loadout cdr), applied once.
    const b=catalog.stats[STARTER[r.kind]], s=r.sums, cooldown=b.cooldown*(100-s.a)/100;
    return {...b,rarity:'g'+r.grade,base:STARTER[r.kind],lifesteal:0,
      damage:b.damage+s.d/100, cooldown, hp:b.hp+s.h, leech:s.l/10,
      charge:LOOT.chargeBase*(100+s.m)/100, special:2*cooldown};
  }
  const t=r.token, b=catalog.stats[STARTER[t.kind]], v=k=>t.values[k]??0;
  return {...b,rarity:'g'+t.grade,base:STARTER[t.kind],lifesteal:0,
    damage:b.damage+v('d')/100, cooldown:b.cooldown*(100-v('a'))/100, hp:b.hp+v('h'), leech:v('l')/10,
    charge:LOOT.chargeBase*(100+v('m'))/100, special:LOOT.specialIntervals*b.cooldown*(100-v('c'))/100};
}
/** Effective character totals for a set of worn ids (same formulas as the Unity inventory). */
export function loadout(c,worn,catalog,ranks){
  const list=worn.map(id=>statsOf(id,catalog));
  if(list.some(s=>!s))return null;
  const wid=worn.find(id=>slotOf(id)==='weapon');
  const w=list[worn.findIndex(id=>slotOf(id)==='weapon')]??{damage:0,cooldown:0,special:0,charge:0,leech:0,range:0,knock:0};
  const cdr=skillCdr(parseLoot(wid)?.sums.c??0);
  const sum=k=>list.reduce((n,s)=>n+s[k],0);
  // 0.1.31 enhancement (reader): same grouping as Unity (weapon damage + (atk + bonus)); rank 0 / no ranks = exact old numbers.
  const e=enhanceBonus(worn,ranks,catalog);
  return {attack:w.damage+(sum('atk')+e.damage),interval:w.cooldown,rate:w.cooldown?1/w.cooldown:0,special:w.special,cdr,charge:w.charge,leech:Math.min(3,w.leech),
    hp:20+Math.min(50,c.level-1)+sum('hp')+e.hp,def:sum('def')+e.def,speed:sum('speed'),range:w.range,knock:w.knock};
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
// The node subtree is validated on every decode, whether or not the skill-preset subtree exists.
export function decode(doc){
  const state=decodeRoster(doc);
  validateNodes(state);
  validatePresets(state);
  validateEnhance(state);
  return state;
}
function validatePresets(state){
  if(!Object.hasOwn(state.hero,'forestSkills019'))return;
  try{
    const data=state.hero.forestSkills019;
    check(object(data)&&data.version===1&&Object.keys(data).length===2&&object(data.characters));
    check(Object.keys(data.characters).length<=3);
    for(const [id,entry] of Object.entries(data.characters)){
      check(idOk(id));
      validateEntry(entry,state.roster.characters.find(c=>c.characterId===id));
    }
  }catch{throw Error('invalid-presets')}
}

// ---- 0.1.25 passive nodes (hunt/PvE only) -------------------------------------------------------
// Optional sibling hero.forestNodes025 = {version:1,characters:{[characterId]:canonical}}. Missing subtree or
// entry = legacy baseline (no nodes). Only the raw canonical string is stored: never stats, totals or points.
// Older (0.1.24) clients ignore it and round-trip it untouched; a character they delete leaves an orphan entry.
export const NODES_KEY='forestNodes025';
/** Roster job -> nodes.mjs weapon (greatsword => sword). */
export const nodeWeapon=job=>job==='greatsword'?'sword':job==='gun'?'gun':null;
const nodeEntries=hero=>Object.hasOwn(hero,NODES_KEY)?hero[NODES_KEY].characters:null;
/** Saved raw canonical of one character, or undefined when absent (legacy baseline). */
export function nodeEntry(state,id){
  const entries=nodeEntries(state.hero);
  return entries&&Object.hasOwn(entries,id)?entries[id]:undefined;
}
/** Active character entry: exact canonical, own job, path legal, within floor(level/5) budget. */
export const nodesFit=(c,text)=>typeof text==='string'&&resolveNodes({weapon:nodeWeapon(c.job),level:c.level,mode:'pve',nodes:text}).ok;
/** Orphan (character deleted by an older client): readable only as a known single-class legal graph within the max budget; never used. */
function orphanFits(text){
  const ids=parseCanonical(text);
  if(ids===null||!ids.every(id=>Object.hasOwn(NODE_BY_ID,id)))return false;
  const weapon=ids.length?NODE_BY_ID[ids[0]].weapon:'sword';
  return resolveNodes({weapon,level:100,mode:'pve',nodes:text}).ok;
}
function validateNodes(state){
  if(!Object.hasOwn(state.hero,NODES_KEY))return;
  try{
    const data=state.hero[NODES_KEY];
    check(object(data)&&Object.keys(data).length===2&&data.version===1&&object(data.characters));
    check(Object.getPrototypeOf(data.characters)===Object.prototype);
    const list=Object.entries(data.characters);
    check(list.length<=3);
    for(const [id,text] of list){
      check(idOk(id)&&typeof text==='string');
      const c=state.roster.characters.find(c=>c.characterId===id);
      check(c?nodesFit(c,text):orphanFits(text));
    }
  }catch{throw Error('invalid-nodes')}
}
/** Drops entries of characters that are not in `roster`. Returns true when anything was removed. */
function pruneNodes(hero,roster){
  const entries=nodeEntries(hero);
  if(!entries)return false;
  const stale=Object.keys(entries).filter(id=>!roster.characters.some(c=>c.characterId===id));
  if(!stale.length)return false;
  const kept={};
  for(const [id,text] of Object.entries(entries))
    if(!stale.includes(id))Object.defineProperty(kept,id,{value:text,enumerable:true,configurable:true,writable:true});
  if(Object.keys(kept).length)hero[NODES_KEY]={version:1,characters:kept};
  else delete hero[NODES_KEY];
  return true;
}
/**
 * Compare-and-set of one character's node entry (lobby only). Conflict unless the live roster is exactly the
 * expected one, the character is still selected and its live entry still equals the expected entry. Other
 * characters' entries and every other hero field are taken from the live record. '[]' deletes the entry.
 */
export function saveNodes(doc,base,id,text){
  const live=decode(doc);
  if(live.migrated||live.revision<base.revision||live.roster.selectedId!==id||
     JSON.stringify(live.roster)!==JSON.stringify(base.roster)||nodeEntry(live,id)!==nodeEntry(base,id))
    throw Error('conflict');
  const c=live.roster.characters.find(c=>c.characterId===id);
  check(c&&nodesFit(c,text));
  const hero=live.hero;
  const pruned=pruneNodes(hero,live.roster);
  const before=nodeEntry(live,id);
  const after=text==='[]'?undefined:text;
  if(before===after&&!pruned)throw Error('unchanged');
  const entries={...nodeEntries(hero)};
  if(after===undefined)delete entries[id];
  else Object.defineProperty(entries,id,{value:after,enumerable:true,configurable:true,writable:true});
  if(Object.keys(entries).length)hero[NODES_KEY]={version:1,characters:entries};
  else delete hero[NODES_KEY];
  return envelope(doc,live,hero);
}
/**
 * Hunt launch payload for RiftForestNodes (Unity contract), computed from the saved state when the hunt is entered:
 * - no saved entry for this character (legacy baseline): the literal empty string '' (no JSON wrapper);
 * - a saved entry: '{"version":1,"nodes":<exact canonical>}', an explicit '[]' included;
 * - '{}' when anything does not check out. Never undefined, and never '' for an invalid state: the whole
 *   node subtree is re-validated here, so a malformed state handed in directly cannot pass as "no entry".
 */
export function nodesLaunch(state,c){
  try{
    check(object(state)&&object(state.hero)&&object(state.roster)&&Array.isArray(state.roster.characters));
    check(object(c)&&state.roster.characters.includes(c));
    validateNodes(state);
    check(budgetForLevel(c.level)>=0&&nodeWeapon(c.job));
    const text=nodeEntry(state,c.characterId);
    if(text===undefined)return '';
    check(nodesFit(c,text));
    return JSON.stringify({version:1,nodes:text});
  }catch{return '{}'}
}
// ---- 0.1.31 enhancement READER (writer is 0.1.32) ----------------------------------------------------------------
// Optional hero sibling forestEnhance031 = {version:1,characters:{[characterId]:{rev,stones,ranks:{[itemId]:1..3},locks:[itemId]}}}.
// 0.1.31 never creates a rank, lock or stone and never spends gold/stones (write:false); it only reads existing,
// validated records. Absent subtree or entry = exact +0 baseline. Ranks: weapon = catalog BASE weapon damage x the rank's
// cumulative percent (0.1.34 ENHANCE.weaponPct; 0.1.31-0.1.33 were +2% per rank; never rolled d, attack power or another stat); torso/legs/feet +1 max HP per rank, total capped at 6;
// jewelry never. PvE only (PvP is normalized and never receives it). Older 0.1.30 clients ignore the sibling, round-trip
// it untouched and do not honor locks; entries of items they sold or characters they deleted become stale/orphan:
// ignored by stats, pruned only on an explicit 0.1.31 roster write, and an orphan id is never inherited (enhance-orphan).
// Minimum rollback target for a save holding locks: 0.1.31 (0.1.30 would let a locked item be sold).
// ---- 0.1.33 RISK-ENHANCEMENT READER (foundation only: no risky roll, no destruction, no write of anything new) ----------
// The record may now be {version:2,characters:{...}} (same keys, same entry shape {rev,stones,ranks,locks}): a durable
// CLIENT fence for future risky state. version 1 stays exactly as 0.1.31/0.1.32 accepted it (weapon/torso/legs/feet 1..3,
// no jewelry; a higher rank or a jewelry rank makes a v1 record invalid). version 2 allows weapon 1..10, torso/legs/feet
// 1..3, neck/ears/ring 1..5 (ENHANCE.caps). 0.1.31/0.1.32 validators require version 1, so ANY v2 record (even the empty
// marker {version:2,characters:{}}) makes their decode and merge fail closed: that is the point of the fence. Once v2 is
// stored it is never downgraded or deleted by this client: the safe writer, merge and prune keep version 2 even when the
// last entry / item / character is gone (a v1 record keeps 0.1.31 behavior: deleted when empty). 0.1.33 never CREATES v2
// (absent / v1 stay absent / v1); only a future 0.1.34 risky writer may, atomically, before its first destructive attempt,
// with exact revision CAS and never-reused seq numbers, and never for legacy fixed / starter gear. This is NOT server
// enforcement: an old client that is not reloaded can still hold a v1 snapshot; only its next decode is fenced.
// Minimum rollback target for any v2 record: 0.1.33. Effects: weapon = catalog BASE damage x cumulative ENHANCE.weaponPct[rank]
// (0.1.34: +10/20/30/40/52/64/77/92/108/126% for ranks 1..10; 0.1.31-0.1.33 were linear +2% per rank, max +20%),
// armor +1 max HP per rank (total cap 6), jewelry +1 max HP per rank (separate total cap 10); PvE only.
// ---- 0.1.35 distinct low-stat jewelry (PvE only; replaces the 0.1.33/0.1.34 flat +1 HP per rank, cap 10) ---------------
// neck +2 max HP per rank; ears +1 defense and +1 max HP per rank; ring +(catalog BASE damage of the weapon in the same
// worn set / ringDiv) attack per rank (greatsword base 3 -> +0.2, gun base 2 -> +0.1333...; no weapon worn -> 0, never a
// fallback weapon) and +1 max HP per rank. Jewelry HP total capped at 15 (separate from the armor cap 6). Defense is not
// capped and feeds the 0.1.34 overflow. Weapon curve and armor unchanged. Rank 0 / no record = exact old numbers.
// ---- 0.1.35 RISK enhancement table (writer below; native stays a reader) ------------------------------------------------
// riskTable.weapon.odds[k] = [success,maintain,destroy] % for the target rank k+4 (current rank k+3, rolled weapons only,
// after the safe +3); riskTable.jewel.odds[k] = same for the target rank k+1 (rolled jewelry only). gold / stones = the
// direct cost of that attempt, charged on every outcome.
// 0.1.39 (native-matched, manifest enhance031 must equal this exactly): weapon targets +6..+10 harder and dearer
// ([60,25,15] [50,30,20] [40,30,30] [30,30,40] [25,30,45]; direct 600/900/1400/2200/3500G + 4/5/6/8/10 stones, all-in at
// the 80G shop 920/1300/1880/2840/4300G); +4/+5, safe, jewelry and armor unchanged. Same ids, ranks, v2 record, quote and
// exact-revision CAS (no new schema, no extra fence): existing +9/+10 ranks stay as they are. A fresh client quotes and
// verifies with this table; an old cached client still carries the 0.1.38 table and may quote cheaper against the latest
// roster (client-side rules only, no server enforcement is claimed). Lifetime from +3 (retry until success or destroy):
// P(reach +9) = 0.120466, P(reach +10) = 0.043024.
const ENH_ARMOR=freeze(['torso','legs','feet']), ENH_JEWEL=freeze(['neck','ears','ring']);
export const ENHANCE = freeze({version:1, key:'forestEnhance031', write:false, maxRank:3, weaponPct:freeze([0,10,20,30,40,52,64,77,92,108,126]), armorHp:1, armorCap:6,
  maxStones:9999, maxBytes:8192, slots:freeze(['weapon',...ENH_ARMOR]),
  proposal:freeze({weapon:freeze({gold:freeze([15,25,40]),stones:freeze([1,1,2])}),armor:freeze({gold:freeze([20,35,55]),stones:freeze([1,2,3])})}),
  records:freeze([1,2]), caps:freeze({weapon:10,torso:3,legs:3,feet:3,neck:5,ears:5,ring:5}),
  jewelHp:freeze({neck:2,ears:1,ring:1}), jewelDef:freeze({neck:0,ears:1,ring:0}), ringDiv:15, jewelCap:15,
  maxWrapper:8192, risk:true,
  riskTable:freeze({
    weapon:freeze({from:3,odds:freeze([[80,15,5],[75,18,7],[60,25,15],[50,30,20],[40,30,30],[30,30,40],[25,30,45]].map(freeze)),
      gold:freeze([120,260,600,900,1400,2200,3500]),stones:freeze([2,2,4,5,6,8,10])}),
    jewel:freeze({from:0,odds:freeze([[85,10,5],[75,15,10],[65,20,15],[55,25,20],[45,30,25]].map(freeze)),
      gold:freeze([90,135,210,320,500]),stones:freeze([1,2,2,3,4])})})});
export const ENH_KEY=ENHANCE.key;
const ENH_LIMIT=BAG_LIMIT+STORAGE_LIMIT;
const enhanceEntries=hero=>Object.hasOwn(hero,ENH_KEY)?hero[ENH_KEY].characters:null;
const plain=x=>object(x)&&Object.getPrototypeOf(x)===Object.prototype;
const safeKey=id=>typeof id==='string'&&!(id in Object.prototype);
/** Enhanceable slot of an item id (weapon / torso / legs / feet), else null. */
export const enhanceSlot=id=>ENHANCE.slots.includes(slotOf(id))?slotOf(id):null;
/** 0.1.33: slot that may carry a (read) rank, including jewelry: weapon / torso / legs / feet / neck / ears / ring, else null. */
export const rankSlot=id=>{const s=slotOf(id);return typeof s==='string'&&Object.hasOwn(ENHANCE.caps,s)?s:null};
/** Largest valid rank of an id in a record of the given version (v1: safe slots 1..3; v2: ENHANCE.caps), 0 = none. */
export const rankCap=(id,version)=>version===1?(enhanceSlot(id)?ENHANCE.maxRank:0):version===2&&rankSlot(id)?ENHANCE.caps[rankSlot(id)]:0;
/** Stored record version of a decoded state: 0 absent, 1 or 2. */
export const enhanceRecord=state=>Object.hasOwn(state.hero,ENH_KEY)?state.hero[ENH_KEY].version:0;
/** 0.1.34 cumulative weapon percent of a rank (= GfEnhance.WeaponPctOf): 0 outside 1..caps.weapon. */
export const weaponPctOf=rank=>Number.isInteger(rank)&&rank>=1&&rank<=ENHANCE.caps.weapon?ENHANCE.weaponPct[rank]:0;
/** Weapon bonus of a rank, from the catalog base damage only (same expression as GfEnhance.WeaponBonus): base x pct / 100. */
export const weaponBonus=(baseDamage,rank)=>weaponPctOf(rank)?baseDamage*weaponPctOf(rank)/100:0;
// ---- 0.1.34 PvE DEFENSE OVERFLOW (mirrors GfSkills.DefenseOverflow; Unity applies it, this page only explains it) ------
// raw = max(1, damage - defense) as before; overflow = max(0, defense - max(0, damage - 1)) is the defense that could not
// subtract anything more; bps = floor(5000 x overflow / (6 + overflow)) (always < 50%) of what is still taken AFTER the
// ordinary 수호태세 guard is prevented in the long run through a deterministic integer carry (whole points only, never
// more than taken, remainder < 10000). Never on a perfect parry, never in PvP, never saved (scene / respawn / equip reset).
// A contact fully absorbed is still a hit (normal 2.5 s immunity).
export const DEFENSE_OVERFLOW=freeze({scale:10000, half:5000, knee:6});
/** Overflow share in basis points (0..4999) of an incoming hit of `damage` against `defense`. */
export function defenseOverflowBps(damage,defense){
  const overflow=Math.max(0,defense-Math.max(0,damage-1));
  return Math.floor(DEFENSE_OVERFLOW.half*overflow/(DEFENSE_OVERFLOW.knee+overflow));
}
/** One hit: {carry, prevented} from the previous carry, points taken after defense / guard and the hit's bps. */
export function defenseOverflowStep(carry,taken,bps){
  if(taken<=0||bps<=0)return {carry,prevented:0};
  const acc=carry+taken*Math.min(bps,DEFENSE_OVERFLOW.half-1), prevented=Math.min(taken,Math.floor(acc/DEFENSE_OVERFLOW.scale));
  return {carry:acc-prevented*DEFENSE_OVERFLOW.scale,prevented};
}
function validateEnhance(state){
  if(!Object.hasOwn(state.hero,ENH_KEY))return;
  try{
    const data=state.hero[ENH_KEY];
    check(plain(data)&&Object.keys(data).length===2&&Object.hasOwn(data,'version')&&ENHANCE.records.includes(data.version)&&
      Object.hasOwn(data,'characters')&&plain(data.characters));
    check(JSON.stringify(data).length<=ENHANCE.maxBytes);
    const list=Object.entries(data.characters);
    check(list.length<=3);
    for(const [id,e] of list){
      check(idOk(id)&&safeKey(id)&&plain(e)&&Object.keys(e).length===4&&['rev','stones','ranks','locks'].every(k=>Object.hasOwn(e,k)));
      check(Number.isInteger(e.rev)&&e.rev>=1&&e.rev<=INT_MAX&&Number.isInteger(e.stones)&&e.stones>=0&&e.stones<=ENHANCE.maxStones);
      check(plain(e.ranks)&&Array.isArray(e.locks)&&e.locks.length<=ENH_LIMIT&&Object.keys(e.ranks).length<=ENH_LIMIT);
      check(e.locks.every(x=>typeof x==='string')&&new Set(e.locks).size===e.locks.length);
      const c=state.roster.characters.find(c=>c.characterId===id);
      const owned=c?new Set([...c.bag,...c.storage]):null;
      const numbers=c?new Set([...owned].map(x=>parseLoot(x)?.number).filter(n=>n!==undefined)):null;
      // Live character: owned, or an instance it really could have had and sold (issued number, own job, unused number).
      // A missing static (fixed gear never leaves) or an unissued / foreign / reused number is a forgery: fail closed.
      const fits=x=>{
        if(!safeKey(x)||!known(x))return false;
        if(!c||owned.has(x))return true;
        const t=parseLoot(x);
        return !!t&&t.number<=c.seq&&!numbers.has(t.number)&&(t.version===3||t.kind===c.job);
      };
      for(const [x,r] of Object.entries(e.ranks)) check(fits(x)&&Number.isInteger(r)&&r>=1&&r<=rankCap(x,data.version));
      check(e.locks.every(fits));
    }
  }catch{throw Error('invalid-enhance')}
}
/**
 * Read view of one character (state already decoded): only ranks/locks of items it owns now count; stale ones
 * (sold by an older client) are reported, never applied. Absent entry = {present:false,rev:0,stones:0,ranks:{},locks:[]}.
 */
export function enhanceView(state,c){
  const entries=enhanceEntries(state.hero);
  const e=entries&&Object.hasOwn(entries,c.characterId)?entries[c.characterId]:null;
  if(!e)return freeze({present:false,rev:0,stones:0,ranks:freeze({}),locks:freeze([]),stale:0});
  const owned=new Set([...c.bag,...c.storage]);
  const ranks=Object.fromEntries(Object.entries(e.ranks).filter(([x])=>owned.has(x)));
  const locks=e.locks.filter(x=>owned.has(x));
  const stale=Object.keys(e.ranks).length-Object.keys(ranks).length+e.locks.length-locks.length;
  return freeze({present:true,rev:e.rev,stones:e.stones,ranks:freeze(ranks),locks:freeze(locks),stale});
}
/** Rank 0..cap of an owned id in a view (0 when absent). */
export const rankOf=(view,id)=>view&&Object.hasOwn(view.ranks,id)?view.ranks[id]:0;
/** 0.1.35 ring attack of a rank (= GfEnhance.RingBonus): weapon base damage x rank / ringDiv, 0 outside 1..caps.ring. */
export const ringBonus=(weaponBase,rank)=>Number.isInteger(rank)&&rank>=1&&rank<=ENHANCE.caps.ring?weaponBase*rank/ENHANCE.ringDiv:0;
/** 0.1.35 uncapped max HP of one jewelry rank (neck 2 / ears 1 / ring 1 per rank); 0 for other slots. */
export const jewelHpOf=(slot,rank)=>ENH_JEWEL.includes(slot)&&Number.isInteger(rank)&&rank>=1&&rank<=ENHANCE.caps[slot]?rank*ENHANCE.jewelHp[slot]:0;
/** 0.1.35 defense of one jewelry rank (ears +1 per rank). */
export const jewelDefOf=(slot,rank)=>ENH_JEWEL.includes(slot)&&Number.isInteger(rank)&&rank>=1&&rank<=ENHANCE.caps[slot]?rank*ENHANCE.jewelDef[slot]:0;
/**
 * {damage,hp,def} added by the worn ranked items (rank 0 everywhere = exactly {damage:0,hp:0,def:0}); armor and jewelry
 * HP capped separately. damage = weapon curve + ring (from the base of the weapon IN `worn`, 0 when none is worn).
 */
export function enhanceBonus(worn,ranks,catalog){
  let damage=0,hp=0,jewel=0,def=0;
  if(!ranks)return {damage,hp,def};
  const wid=worn.find(id=>slotOf(id)==='weapon');
  for(const id of worn){
    const r=Object.hasOwn(ranks,id)?ranks[id]:0;
    if(!r)continue;
    const slot=rankSlot(id);
    if(slot==='weapon')damage+=weaponBonus(catalog.stats[baseOf(id)].damage,r);
    else if(ENH_ARMOR.includes(slot))hp+=r*ENHANCE.armorHp;
    else if(ENH_JEWEL.includes(slot)){
      jewel+=jewelHpOf(slot,r); def+=jewelDefOf(slot,r);
      if(slot==='ring'&&wid!==undefined)damage+=ringBonus(catalog.stats[baseOf(wid)].damage,r);
    }
  }
  return {damage,hp:Math.min(ENHANCE.armorCap,hp)+Math.min(ENHANCE.jewelCap,jewel),def};
}
/**
 * Drops deleted characters' entries and ranks/locks of items no longer owned (rev+1). Untouched when nothing is stale.
 * 0.1.33: the record version is kept; an emptied v2 record stays as the marker {version:2,characters:{}} (never deleted).
 */
function pruneEnhance(hero,roster){
  const entries=enhanceEntries(hero);
  if(!entries)return false;
  const version=hero[ENH_KEY].version;
  let changed=false;
  const kept={};
  for(const [id,e] of Object.entries(entries)){
    const c=roster.characters.find(c=>c.characterId===id);
    if(!c){changed=true;continue}
    const owned=new Set([...c.bag,...c.storage]);
    const ranks=Object.fromEntries(Object.entries(e.ranks).filter(([x])=>owned.has(x))), locks=e.locks.filter(x=>owned.has(x));
    const stale=Object.keys(ranks).length!==Object.keys(e.ranks).length||locks.length!==e.locks.length;
    if(stale&&e.rev<INT_MAX){changed=true;kept[id]={rev:e.rev+1,stones:e.stones,ranks,locks}}
    else kept[id]=e;
  }
  if(!changed)return false;
  if(Object.keys(kept).length||version===2)hero[ENH_KEY]={version,characters:kept};
  else delete hero[ENH_KEY];
  return true;
}
/**
 * Hunt launch payload for RiftForestEnhance (Unity), from the saved state when the hunt is entered:
 * '' = no entry (exact baseline); '{"version":1,"ranks":"id:r,...","locks":"id,..."}' with only owned items, ranks of
 * rankable slots, both sorted by id (ordinal); '{}' when anything does not check out (Unity rejects the load).
 * The wrapper is version 1 for both record versions (v2 only widens the rank bounds); at most ENHANCE.maxWrapper chars.
 */
export function enhanceLaunch(state,c){
  try{
    check(object(state)&&object(state.hero)&&object(state.roster)&&Array.isArray(state.roster.characters));
    check(object(c)&&state.roster.characters.includes(c));
    validateEnhance(state);
    const v=enhanceView(state,c);
    if(!v.present)return '';
    const order=(a,b)=>a<b?-1:a>b?1:0;
    const ranks=Object.keys(v.ranks).sort(order).map(x=>x+':'+v.ranks[x]).join(',');
    const text=JSON.stringify({version:1,ranks,locks:[...v.locks].sort(order).join(',')});
    check(text.length<=ENHANCE.maxWrapper);
    return text;
  }catch{return '{}'}
}
// ---- 0.1.32 static release: SAFE enhancement WRITER (lobby only) -------------------------------------------------
// VERSION and ENHANCE (write:false) stay exactly the 0.1.31 native/manifest agreement; the writer is a separate static
// flag. Weapon / torso / legs / feet +1..+3 only, 100% success, nothing is ever destroyed, jewelry never. Costs are the
// published ENHANCE.proposal; stones only from the in-game gold shop (ENH_SHOP, no real money, no drops). Every action
// is recomputed inside the transaction from the live record: the caller's quote must equal it exactly or nothing is
// written. Ranks/locks/stones go only into the existing forestEnhance031 entry ({rev,stones,ranks,locks}); gold is
// the roster character's own gold. Each action = exactly one debit / one rank / one rev.
// 0.1.33: unchanged writer (same prices, CAS, stone shop); a v2 record keeps version 2, absent / v1 never becomes v2;
// jewelry and rank 4+ are never quoted by 'up' (0.1.35: only by the separate 'risk' op below).
// 0.1.35 RISK writer (op 'risk'): rolled (instance) weapons +4..+10 after the safe +3, rolled jewelry +1..+5; never a
// starter / fixed (static) item, a locked item or an equipped item (unequip first). The caller draws ONE unbiased roll
// 0..99 (riskRoll, crypto.getRandomValues) after the explicit confirmations, outside the transaction; the immutable
// {quote, roll} is bound to the exact revision, enhancement rev, selected character, item, rank and cost, and the pure
// riskOutcome classifier gives the same result on every callback replay. Every outcome debits gold + stones atomically;
// success = rank+1, maintain = rank kept, destroy = the item leaves bag/storage and its rank only. Any risk write stores
// the record as version 2 (created if absent / v1, never downgraded): 0.1.31/0.1.32 fail closed on it, 0.1.33/0.1.34
// merge only at the exact revision, so a stale tab cannot resurrect a destroyed item. Client-side rules only (no paid
// currency, no server authority claim).
export const ENHANCE_RELEASE='0.1.39';
export const ENHANCE_ACTIONS=true;
export const ENH_RISK=true;
export const ENH_SHOP=freeze({price:80,packs:freeze([1,5])});
// 0.1.32 correction: independent lock/unlock writes are DISABLED. A free lock-only write changes only the
// forestEnhance031 sibling (not the roster), and a historical 0.1.31 merge pins roster equality, not the exact
// revision, so a stale 0.1.31 tab could still sell an item locked after it loaded. Existing saved locks stay as they
// are and keep blocking sales (031 reader / 032 merge guard); no client here creates or removes a lock.
export const ENH_LOCK_WRITES=false;
export const ENH_OPS=freeze(['buy','up','risk']);
/** Cost of the NEXT rank from `rank` (0..2): {gold,stones}; null at the cap or for a non-enhanceable slot. */
export function enhanceCost(id,rank){
  const slot=enhanceSlot(id);
  if(!slot||!Number.isInteger(rank)||rank<0||rank>=ENHANCE.maxRank)return null;
  const p=ENHANCE.proposal[slot==='weapon'?'weapon':'armor'];
  return {gold:p.gold[rank],stones:p.stones[rank]};
}
/** 0.1.35: 'weapon' | 'jewel' for a ROLLED (instance) weapon / jewelry id, else null (starter, fixed, armor, unknown). */
export const riskKind=id=>{
  if(!isInstance(id))return null;
  const s=rankSlot(id);
  return s==='weapon'?'weapon':ENH_JEWEL.includes(s)?'jewel':null;
};
/** Risk attempt from the current rank of a kind: {gold,stones,odds:[success,maintain,destroy],target} or null. */
export function riskCost(kind,rank){
  const t=ENHANCE.riskTable[kind], k=t?rank-t.from:-1;
  if(!t||!Number.isInteger(rank)||k<0||k>=t.odds.length)return null;
  return {gold:t.gold[k],stones:t.stones[k],odds:t.odds[k],target:rank+1};
}
/** Pure classifier of one roll 0..99 for an attempt from `rank`: 'success' | 'maintain' | 'destroy' (null when invalid). */
export function riskOutcome(kind,rank,roll){
  const c=riskCost(kind,rank);
  if(!c||!Number.isInteger(roll)||roll<0||roll>=100)return null;
  return roll<c.odds[0]?'success':roll<c.odds[0]+c.odds[1]?'maintain':'destroy';
}
/**
 * One unbiased roll 0..99 by rejection sampling over 32-bit words (limit = floor(2^32/100)*100). `fill` defaults to
 * crypto.getRandomValues; a seeded fill is only for tests. Never called inside a transaction callback.
 */
export function riskRoll(fill=a=>globalThis.crypto.getRandomValues(a)){
  const a=new Uint32Array(1), limit=4294967200;
  for(;;){fill(a);if(a[0]<limit)return a[0]%100}
}
const rawEntry=(state,id)=>{const all=enhanceEntries(state.hero);return all&&Object.hasOwn(all,id)?all[id]:null};
/**
 * Pure quote of one action for character c (must be the selected one) of a decoded state. Returns
 * {ok:true,quote} with a canonical, plain quote, or {ok:false,reason}. arg = item id (up/lock/unlock) or count (buy).
 */
export function enhanceQuote(state,c,op,arg){
  const no=reason=>({ok:false,reason});
  if(!ENHANCE_ACTIONS)return no('off');
  if(!object(state)||!object(state.roster)||state.migrated||!object(c)||state.roster.selectedId!==c.characterId||
     !state.roster.characters.includes(c))return no('character');
  if(op==='lock'||op==='unlock')return no('lock-off');
  if(!ENH_OPS.includes(op))return no('op');
  const e=rawEntry(state,c.characterId), rev=e?e.rev:0, stones=e?e.stones:0;
  if(rev>=INT_MAX)return no('rev');
  const base={op,id:c.characterId,revision:state.revision,rev,goldBefore:c.gold,stonesBefore:stones};
  if(op==='buy'){
    if(!ENH_SHOP.packs.includes(arg))return no('count');
    const gold=arg*ENH_SHOP.price;
    if(stones+arg>ENHANCE.maxStones)return no('stone-cap');
    if(c.gold<gold)return no('gold');
    return {ok:true,quote:{...base,item:'',count:arg,rank:0,gold,stones:0}};
  }
  if(typeof arg!=='string'||!safeKey(arg)||!known(arg)||!(c.bag.includes(arg)||c.storage.includes(arg)))return no('owned');
  // A locked owned item may still be upgraded (safe, non-destructive); its lock is carried over unchanged.
  const rank=e&&Object.hasOwn(e.ranks,arg)?e.ranks[arg]:0;
  if(op==='risk'){
    if(!ENH_RISK)return no('off');
    const kind=riskKind(arg);
    if(!kind)return no(rankSlot(arg)==='weapon'||ENH_JEWEL.includes(rankSlot(arg))?'fixed':'slot');
    if(c.equipped.includes(arg))return no('equipped');
    if(e&&e.locks.includes(arg))return no('locked');
    if(rank>=ENHANCE.caps[rankSlot(arg)])return no('cap');
    const cost=riskCost(kind,rank);
    if(!cost)return no('safe-first');
    if(c.gold<cost.gold)return no('gold');
    if(stones<cost.stones)return no('stones');
    return {ok:true,quote:{...base,item:arg,count:0,rank,gold:cost.gold,stones:cost.stones}};
  }
  if(!enhanceSlot(arg))return no('slot');
  const cost=enhanceCost(arg,rank);
  if(!cost)return no('cap');
  if(c.gold<cost.gold)return no('gold');
  if(stones<cost.stones)return no('stones');
  return {ok:true,quote:{...base,item:arg,count:0,rank,gold:cost.gold,stones:cost.stones}};
}
const QUOTE_KEYS=['op','id','revision','rev','goldBefore','stonesBefore','item','count','rank','gold','stones'];
/**
 * Transaction body (Firebase may replay it; pure: never mutates doc, base or quote). Conflict unless the live record
 * has exactly the quoted revision, roster and enhancement entry, the character is still selected and the recomputed
 * quote equals the given one field for field. Writes only that character's gold and its forestEnhance031 entry;
 * every other byte of the hero (unknown siblings, other entries, presets, nodes) is the live one.
 */
export function saveEnhancement(doc,base,quote,roll){
  const live=decode(doc);
  if(!ENHANCE_ACTIONS)throw Error('off');
  if(!plain(quote)||Object.keys(quote).length!==QUOTE_KEYS.length||!QUOTE_KEYS.every(k=>Object.hasOwn(quote,k)))throw Error('forged');
  // 0.1.35: a risk quote needs exactly one pre-drawn roll 0..99; buy / up never take one.
  if(quote.op==='risk'?!(Number.isInteger(roll)&&roll>=0&&roll<100):roll!==undefined)throw Error('forged');
  if(live.migrated||!object(base)||live.revision!==base.revision||quote.revision!==live.revision||
     JSON.stringify(live.roster)!==JSON.stringify(base.roster)||live.roster.selectedId!==quote.id||
     JSON.stringify(rawEntry(live,quote.id))!==JSON.stringify(rawEntry(base,quote.id)))
    throw Error('conflict');
  const c=live.roster.characters.find(c=>c.characterId===quote.id);
  const q=enhanceQuote(live,c,quote.op,quote.op==='buy'?quote.count:quote.item);
  if(!q.ok)throw Error(q.reason);
  if(QUOTE_KEYS.some(k=>q.quote[k]!==quote[k]))throw Error('forged');
  const hero=live.hero, old=rawEntry(live,c.characterId);
  check(Number.isSafeInteger(q.quote.gold)&&q.quote.gold>=0&&q.quote.gold<=c.gold);
  const ranks={}, put=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,configurable:true,writable:true});
  for(const [x,r] of Object.entries(old?old.ranks:{}))put(ranks,x,r);
  const locks=old?[...old.locks]:[];
  let stones=old?old.stones:0;
  const item=q.quote.item, outcome=q.quote.op==='risk'?riskOutcome(riskKind(item),q.quote.rank,roll):null;
  if(q.quote.op==='buy')stones+=q.quote.count;
  else if(q.quote.op==='up'){stones-=q.quote.stones;put(ranks,item,q.quote.rank+1)}
  else if(q.quote.op==='risk'){
    check(outcome);
    stones-=q.quote.stones;
    if(outcome==='success')put(ranks,item,q.quote.rank+1);
    else if(outcome==='destroy')delete ranks[item];
  }
  else throw Error('lock-off');
  check(JSON.stringify(locks)===JSON.stringify(old?old.locks:[]));
  check(Number.isInteger(stones)&&stones>=0&&stones<=ENHANCE.maxStones);
  const entries={};
  for(const [id,e] of Object.entries(enhanceEntries(hero)??{}))put(entries,id,e);
  put(entries,c.characterId,{rev:q.quote.rev+1,stones,ranks,locks});
  // absent -> 1 (as 0.1.32), 1 -> 1, 2 -> 2 for buy / up; any risk action -> 2 (durable marker). Never downgraded.
  const version=q.quote.op==='risk'?2:enhanceRecord(live)||1;
  hero[ENH_KEY]={version,characters:entries};
  const destroy=outcome==='destroy';
  if(q.quote.gold||destroy){
    // Only this character's stored gold (and, on destroy, the one bag / storage id) change; the rest is kept byte for byte.
    const raw=hero.forestRoster015, k=raw.characters.findIndex(x=>x?.characterId===c.characterId);
    check(k>=0&&raw.characters[k].gold===c.gold);
    const chars=raw.characters.slice(), next={...raw.characters[k],gold:c.gold-q.quote.gold};
    if(destroy){
      check(!next.equipped.includes(item));
      const from=next.bag.includes(item)?'bag':'storage';
      check(next[from].filter(x=>x===item).length===1);
      next[from]=next[from].filter(x=>x!==item);
    }
    chars[k]=next;
    hero.forestRoster015={...raw,characters:chars};
  }
  const result=envelope(doc,live,hero);
  const after=decode(result), a=after.roster.characters.find(x=>x.characterId===c.characterId);
  // Post-condition: exactly one debit, one rank/stone change (locks untouched), rev+1, nothing else in the roster;
  // destroy removes exactly that one owned, unequipped id and its rank (never another item, rank or lock).
  const expect={...c,gold:a.gold,bag:destroy?c.bag.filter(x=>x!==item):c.bag,storage:destroy?c.storage.filter(x=>x!==item):c.storage};
  const ae=rawEntry(after,c.characterId), keep=Object.entries(old?old.ranks:{}).filter(([x])=>x!==item);
  check(enhanceRecord(after)===version&&a.gold===c.gold-q.quote.gold&&JSON.stringify(a)===JSON.stringify(expect)&&
    after.roster.characters.length===live.roster.characters.length&&
    after.roster.characters.every((x,i)=>x===a||JSON.stringify(x)===JSON.stringify(live.roster.characters[i]))&&
    ae.rev===q.quote.rev+1&&JSON.stringify(ae.locks)===JSON.stringify(old?old.locks:[])&&
    keep.every(([x,r])=>ae.ranks[x]===r)&&
    (q.quote.op!=='risk'||(ae.stones===q.quote.stonesBefore-q.quote.stones&&
      (outcome==='success'?ae.ranks[item]===q.quote.rank+1:outcome==='maintain'?(ae.ranks[item]??0)===q.quote.rank:!Object.hasOwn(ae.ranks,item))&&
      Object.keys(ae.ranks).length===keep.length+(outcome==='destroy'||(outcome==='maintain'&&!q.quote.rank)?0:1)))&&
    Object.entries(enhanceEntries(after.hero)).every(([id,e])=>id===c.characterId||JSON.stringify(e)===JSON.stringify(rawEntry(live,id))));
  return result;
}
// ---- 0.1.36 static lobby release: bulk sale, free lock/unlock, unequip (native, manifest, bridge unchanged) --------
// UI_RELEASE labels the static lobby only (0.1.37: hunt selection with the optional deep challenge); BRIDGE / ENHANCE /
// ENHANCE_RELEASE stay the 0.1.35 agreement and VERSION is the 0.1.37 native (manifest = 0.1.35 except game.version), and
// enhanceQuote / saveEnhancement (buy / up / risk) are untouched. Both new writers are pure transaction bodies with exact
// CAS on the document revision, the decoded roster, the record version and the character's raw forestEnhance031 entry,
// and both ALWAYS leave the record as version 2 (created as {version:2,characters:{}} when absent, 1 -> 2, never
// downgraded). Old-client fence: 0.1.31 / 0.1.32 validators accept only version 1, so their next decode fails closed;
// 0.1.33 / 0.1.34 / 0.1.35 merge requires the exact revision on a v2 record (and re-checks live locks), and their
// saveEnhancement requires the exact revision always, so a stale tab can neither resurrect sold items nor sell / risk an
// item locked after it loaded. (Client-side rules only: a pre-0.1.31 client never knew locks; not server enforcement.)
// 0.1.38: label only (compact icon inventory and skill-registration UI); VERSION stays the 0.1.37 native.
// 0.1.39: VERSION = the 0.1.39 native (weapon basic-attack range data; display/guide read it from the manifest) and the
// harder weapon +6..+10 riskTable above; BRIDGE, ids, record versions and all 0.1.38 UI unchanged.
// 0.1.40: VERSION = the 0.1.40 native (growth PvP renderer; manifest unchanged except game.version).
// 0.1.41: VERSION = the 0.1.41 native (PvE BASE 균열참 two-dash chain: SKILLS rift row mult .75 / move 1.6 / text, equal to the
// manifest and GfSkills; growth PvP on the v2 cohort). No save field, record version or schema changed.
// 0.1.42: VERSION = the 0.1.42 native (approved 균열참: move 2.6 / radius 1.9 / duration .48 / event .33 / travel .08..32,
// press-reserved second dash; growth PvP on the v3 cohort). No save field, record version or schema changed.
export const UI_RELEASE='0.1.39';
export const LOCK_WRITES036=true;
export const BULK_SOURCES=freeze(['bag','storage']);
export const BULK_GRADES=freeze([1,2,3,4]);
const ordinal=(a,b)=>a<b?-1:a>b?1:0;
/** Canonical (table-ordered) copy of a non-empty duplicate-free selection, or null. */
const canonical=(list,all)=>Array.isArray(list)&&list.length&&list.length<=all.length&&new Set(list).size===list.length&&
  list.every(x=>all.includes(x))?all.filter(x=>list.includes(x)):null;
const selectedOk=(state,c)=>object(state)&&object(state.roster)&&!state.migrated&&object(c)&&
  state.roster.selectedId===c.characterId&&state.roster.characters.includes(c);
/**
 * Pure bulk-sale quote for the selected character: rolled instances only (static / fixed / starter gear never sells),
 * from the chosen sources (bag, storage) and grades (1..4), never equipped, never locked, never ranked (a ranked item
 * keeps its own explicit individual sale). Candidates sorted by source (bag, storage) then id (ordinal). Gold cap is
 * all-or-none. {ok:true,quote,skipped} | {ok:false,reason,skipped}.
 */
export function bulkQuote(state,c,sources,grades){
  const skipped={equipped:0,locked:0,ranked:0};
  const no=reason=>({ok:false,reason,skipped});
  if(!selectedOk(state,c))return no('character');
  const src=canonical(sources,BULK_SOURCES), gr=canonical(grades,BULK_GRADES);
  if(!src||!gr)return no('select');
  const e=rawEntry(state,c.characterId), locks=new Set(e?e.locks:[]), ranks=e?e.ranks:{};
  const items=[];
  for(const source of src)for(const id of [...c[source]].sort(ordinal)){
    const t=parseLoot(id);
    if(!t||!gr.includes(t.grade)||!saleValue(id))continue;
    if(c.equipped.includes(id))skipped.equipped++;
    else if(locks.has(id))skipped.locked++;
    else if(Object.hasOwn(ranks,id))skipped.ranked++;
    else items.push(id);
  }
  if(!items.length)return no('empty');
  const payout=items.reduce((n,id)=>n+saleValue(id),0);
  if(!Number.isSafeInteger(payout)||c.gold>INT_MAX-payout)return no('gold-cap');
  return {ok:true,skipped,quote:{op:'bulk',id:c.characterId,revision:state.revision,record:enhanceRecord(state),rev:e?e.rev:0,
    goldBefore:c.gold,sources:src,grades:gr,items,count:items.length,payout}};
}
const SALE_KEYS=['op','id','revision','record','rev','goldBefore','sources','grades','items','count','payout'];
const LOCK_KEYS=['op','id','revision','record','rev','item','locked'];
const shaped=(q,keys)=>plain(q)&&Object.keys(q).length===keys.length&&keys.every(k=>Object.hasOwn(q,k));
/** Shared exact CAS of the 0.1.36 writers. Returns the live decoded state and its selected character. */
function exactLive(doc,base,quote){
  const live=decode(doc);
  if(live.migrated||!object(base)||base.migrated||live.revision!==base.revision||quote.revision!==live.revision||
     JSON.stringify(live.roster)!==JSON.stringify(base.roster)||live.roster.selectedId!==quote.id||
     enhanceRecord(live)!==enhanceRecord(base)||quote.record!==enhanceRecord(live)||
     JSON.stringify(rawEntry(live,quote.id))!==JSON.stringify(rawEntry(base,quote.id)))
    throw Error('conflict');
  const c=live.roster.characters.find(x=>x.characterId===quote.id);
  check(c);
  return {live,c};
}
const putKey=(o,k,v)=>Object.defineProperty(o,k,{value:v,enumerable:true,configurable:true,writable:true});
const copyEntries=hero=>{const out={};for(const [id,e] of Object.entries(enhanceEntries(hero)??{}))putKey(out,id,e);return out};
/** Every hero sibling except the named ones, byte for byte equal between two decoded states. */
const siblingsKept=(a,b,except)=>{
  const keys=x=>Object.keys(x).filter(k=>!except.includes(k));
  return JSON.stringify(keys(a))===JSON.stringify(keys(b))&&keys(a).every(k=>JSON.stringify(a[k])===JSON.stringify(b[k]));
};
/**
 * Bulk-sale transaction body (pure; Firebase may replay it). Exact CAS, then the quote is recomputed from the live
 * record and must equal the given one field for field (same sources, grades, exact candidate ids, count, payout): the
 * list is never widened, shrunk or re-ordered. Atomically removes exactly those ids from that character's bag / storage
 * and pays the payout once. No rank or lock is removed (none of the candidates has one); every other entry, character
 * and hero sibling is the live one. The record is stored as version 2.
 */
export function saveBulkSale(doc,base,quote){
  if(!shaped(quote,SALE_KEYS)||quote.op!=='bulk'||!Array.isArray(quote.items)||!Array.isArray(quote.sources)||!Array.isArray(quote.grades))
    throw Error('forged');
  const {live,c}=exactLive(doc,base,quote);
  const q=bulkQuote(live,c,quote.sources,quote.grades);
  if(!q.ok)throw Error(q.reason);
  if(SALE_KEYS.some(k=>JSON.stringify(q.quote[k])!==JSON.stringify(quote[k])))throw Error('forged');
  const gone=new Set(q.quote.items), hero=live.hero, raw=hero.forestRoster015;
  const k=raw.characters.findIndex(x=>x?.characterId===c.characterId);
  check(k>=0&&raw.characters[k].gold===c.gold&&gone.size===q.quote.items.length);
  const rc=raw.characters[k], next={...rc,gold:c.gold+q.quote.payout,bag:rc.bag.filter(x=>!gone.has(x))};
  if(Object.hasOwn(rc,'storage'))next.storage=rc.storage.filter(x=>!gone.has(x));
  check(rc.bag.length-next.bag.length+(Object.hasOwn(rc,'storage')?rc.storage.length-next.storage.length:0)===gone.size);
  const chars=raw.characters.slice();
  chars[k]=next;
  hero.forestRoster015={...raw,characters:chars};
  const entries=copyEntries(hero);
  hero[ENH_KEY]={version:2,characters:entries};
  const result=envelope(doc,live,hero);
  const after=decode(result), a=after.roster.characters.find(x=>x.characterId===c.characterId);
  const expect={...c,gold:c.gold+q.quote.payout,bag:c.bag.filter(x=>!gone.has(x)),storage:c.storage.filter(x=>!gone.has(x))};
  check(JSON.stringify(a)===JSON.stringify(expect)&&after.roster.selectedId===live.roster.selectedId&&
    after.roster.characters.length===live.roster.characters.length&&
    after.roster.characters.every((x,i)=>x===a||JSON.stringify(x)===JSON.stringify(live.roster.characters[i]))&&
    enhanceRecord(after)===2&&JSON.stringify(enhanceEntries(after.hero))===JSON.stringify(enhanceEntries(decode(doc).hero)??{})&&
    siblingsKept(after.hero,decode(doc).hero,['forestRoster015',ENH_KEY]));
  return result;
}
/** Pure free lock / unlock quote of one owned ROLLED item of the selected character (equipped allowed). */
export function lockQuote(state,c,op,item){
  const no=reason=>({ok:false,reason});
  if(!LOCK_WRITES036)return no('lock-off');
  if(!selectedOk(state,c))return no('character');
  if(op!=='lock'&&op!=='unlock')return no('op');
  if(typeof item!=='string'||!safeKey(item)||!(c.bag.includes(item)||c.storage.includes(item)))return no('owned');
  if(!isInstance(item))return no('fixed');
  const e=rawEntry(state,c.characterId), locks=e?e.locks:[], rev=e?e.rev:0, locked=locks.includes(item);
  if(rev>=INT_MAX)return no('rev');
  if(op==='lock'?locked:!locked)return no('already');
  if(op==='lock'&&locks.length>=ENH_LIMIT)return no('lock-cap');
  return {ok:true,quote:{op,id:c.characterId,revision:state.revision,record:enhanceRecord(state),rev,item,locked}};
}
/**
 * Lock / unlock transaction body (pure, no fee, no fallback). Exact CAS + recomputed quote, then only that character's
 * entry changes: rev+1, the one id appended to / removed from locks; stones, ranks, gold and the roster are untouched.
 * The entry is created when absent and kept (with locks:[]) when the last lock is removed; the record is version 2.
 */
export function saveLock(doc,base,quote){
  if(!shaped(quote,LOCK_KEYS))throw Error('forged');
  const {live,c}=exactLive(doc,base,quote);
  const q=lockQuote(live,c,quote.op,quote.item);
  if(!q.ok)throw Error(q.reason);
  if(LOCK_KEYS.some(k=>q.quote[k]!==quote[k]))throw Error('forged');
  const hero=live.hero, old=rawEntry(live,c.characterId), item=q.quote.item;
  const ranks={};
  for(const [x,r] of Object.entries(old?old.ranks:{}))putKey(ranks,x,r);
  const before=old?old.locks:[];
  const locks=q.quote.op==='lock'?[...before,item]:before.filter(x=>x!==item);
  const entries=copyEntries(hero);
  putKey(entries,c.characterId,{rev:q.quote.rev+1,stones:old?old.stones:0,ranks,locks});
  hero[ENH_KEY]={version:2,characters:entries};
  const result=envelope(doc,live,hero);
  const after=decode(result), prior=decode(doc), ae=rawEntry(after,c.characterId);
  check(JSON.stringify(after.roster)===JSON.stringify(live.roster)&&enhanceRecord(after)===2&&
    ae.rev===q.quote.rev+1&&ae.stones===(old?old.stones:0)&&JSON.stringify(ae.ranks)===JSON.stringify(old?old.ranks:{})&&
    ae.locks.includes(item)===(q.quote.op==='lock')&&ae.locks.length===before.length+(q.quote.op==='lock'?1:-1)&&
    Object.entries(enhanceEntries(after.hero)).every(([id,e])=>id===c.characterId||JSON.stringify(e)===JSON.stringify(rawEntry(prior,id)))&&
    siblingsKept(after.hero,prior.hero,[ENH_KEY]));
  return result;
}
/**
 * How the worn `id` can be taken off (lobby, then the normal roster merge): 'slot' = a nonweapon simply leaves its slot;
 * 'starter' = a weapon is replaced by the owned class starter in the bag (never weaponless, nothing created or
 * destroyed); 'starter-storage' / 'starter-missing' = not possible now; null = not worn, or it already is the starter.
 */
export function unequipMode(c,id){
  if(!object(c)||!c.equipped.includes(id)||!c.bag.includes(id))return null;
  if(slotOf(id)!=='weapon')return 'slot';
  const starter=STARTER[c.job];
  if(id===starter)return null;
  return c.bag.includes(starter)?'starter':c.storage.includes(starter)?'starter-storage':'starter-missing';
}
/** Unequip (mutates c like equip): only the worn slot changes; bag, storage and every other slot stay. */
export function unequip(c,id){
  const mode=unequipMode(c,id);
  if(mode==='slot'){c.equipped=c.equipped.filter(x=>x!==id);return true}
  if(mode==='starter'){c.equipped=c.equipped.filter(x=>x!==id).concat(STARTER[c.job]);return true}
  return false;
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
  let characters;
  try{characters=raw.characters.map(c=>profile(c))}catch(e){throw newerOnly(raw)?Error('update-required'):e}
  const roster={schema:2,selectedId:raw.selectedId,characters,reset017:raw.reset017.map(e=>[...e])};
  return {hero,roster,revision,migrated:false};
}
/**
 * Read-only diagnosis of a rejected roster: true only when it holds a well-formed newer-version token and every
 * other listed id is readable here. Malformed or unknown ids keep the generic failure. Nothing is written.
 */
function newerOnly(raw){
  const ids=[];
  for(const c of raw.characters) if(object(c)) for(const k of ['bag','equipped','storage']) if(Array.isArray(c[k])) ids.push(...c[k]);
  return ids.some(newerToken) && ids.every(id=>known(id)||newerToken(id));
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
  // 0.1.33: with a v2 (risk-capable) record the roster write needs the exact revision it was computed from (a stale
  // tab never overwrites, even when the roster happens to look the same again).
  const record=enhanceRecord(live);
  if (record===2 && live.revision!==base.revision)
    throw Error('conflict');
  check(object(next) && next.schema===2 && JSON.stringify(next.reset017)===JSON.stringify(live.roster.reset017));
  guard?.(live.roster);
  // 0.1.32: a live lock of a kept character also holds inside the transaction (a stale tab cannot sell it).
  const liveEnh=enhanceEntries(live.hero);
  if(liveEnh)for(const n of next.characters){
    const was=live.roster.characters.find(c=>c.characterId===n.characterId);
    const e=was&&Object.hasOwn(liveEnh,was.characterId)?liveEnh[was.characterId]:null;
    if(e&&e.locks.some(x=>(was.bag.includes(x)||was.storage.includes(x))&&!n.bag.includes(x)&&!n.storage.includes(x)))
      throw Error('locked');
  }
  check(Number.isSafeInteger(live.revision+1));
  const updated={...live.hero,forestRoster015:next};
  const deleted=live.roster.characters.some(c=>!next.characters.some(n=>n.characterId===c.characterId));
  if(updated.forestSkills019 && deleted)
    prune(updated.forestSkills019.characters,next);
  // Nodes: a new character never inherits an orphan entry left by an older client's deletion.
  const nodes=nodeEntries(updated);
  if(nodes && next.characters.some(n=>Object.hasOwn(nodes,n.characterId)&&!live.roster.characters.some(c=>c.characterId===n.characterId)))
    throw Error('node-orphan');
  if(deleted)pruneNodes(updated,next);
  // 0.1.31 enhancement (reader): an orphan entry is never inherited by a new character; deleted characters' entries
  // and ranks/locks of items no longer owned are dropped on this explicit write. Never creates a rank or lock.
  const enh=enhanceEntries(updated);
  if(enh&&next.characters.some(n=>Object.hasOwn(enh,n.characterId)&&!live.roster.characters.some(c=>c.characterId===n.characterId)))
    throw Error('enhance-orphan');
  pruneEnhance(updated,next);
  const result=envelope(doc,live,updated);
  if(record===2)check(enhanceRecord(decode(result))===2);
  return result;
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

// ---- 0.1.37 optional Goblin Forest Deep Challenge (고블린 숲 심층) ---------------------------------------------------------
// An ephemeral launch choice, never saved: the launcher freezes it per hunt entry and answers it only through the separate
// RiftForestChallenge bridge (bridge 032 load / save / nodes / enhance and every save field unchanged; never PvP). Native
// (GfChallenge) reads it once at PvE init: '' (no bridge, pre-0.1.37 launcher) / 'ordinary' = the ordinary hunt, 'deep' =
// the challenge, anything else rejects the load. No hard level gate (recommendation only). Numbers mirror GfChallenge.
// 0.1.46 candidate: bosses come by run-local kills, never by time (ordinary / elite / veteran kills of this run only; no boss,
// no king summon, never the lifetime profile kills): captain at captainKills, king at cumulative kingKills after the captain.
export const HUNT_MODES=freeze(['ordinary','deep']);
export const DEEP=freeze({mode:'deep',recommendLevel:10,captainKills:1000,kingKills:2000,captainHp:220,kingHp:420,captainPct:12,kingPct:18});
/** Exact launch mode string, or null for anything else (never a silent downgrade to ordinary). */
export const huntMode=m=>typeof m==='string'&&HUNT_MODES.includes(m)?m:null;

// ---- 0.1.38 static lobby UI helpers (pure, read only) ------------------------------------------------------------------
// Display grouping, the quick loadout comparison of the selected-item sheet and the skill-registration draft edit. Nothing
// here reads or writes a save; every value comes from the existing functions (slotOf, loadout, skillsFor, validLayout).
export const INV_FILTERS=freeze(['all','weapon','armor','jewel']);
const INV_GROUP=freeze({weapon:'weapon',torso:'armor',legs:'armor',feet:'armor',neck:'jewel',ears:'jewel',ring:'jewel'});
/** 'weapon' | 'armor' | 'jewel' for a known item, else null. */
export const invGroup=id=>INV_GROUP[slotOf(id)]??null;
/** Same order, same ids; an unknown filter shows everything (never hides an owned item silently). */
export const filterItems=(list,f)=>!INV_FILTERS.includes(f)||f==='all'?[...list]:list.filter(id=>invGroup(id)===f);
// [key, lower-is-better] of the loadout fields the sheet compares (same fields as the lobby's full comparison table).
export const DELTA_KEYS=freeze([['attack',false],['rate',false],['interval',true],['special',true],['cdr',false],['charge',false],
  ['leech',false],['hp',false],['def',false],['speed',false],['range',false],['knock',false]]);
/**
 * Actual current loadout against the same loadout with `item` replacing whatever is worn in its slot (the exact pair the
 * lobby comparison table uses). null when the catalog or an item is unknown. Rows only where the value changes.
 */
export function loadoutDeltas(c,item,catalog,ranks){
  if(!catalog||!c||!Array.isArray(c.equipped)||!slotOf(item))return null;
  const slot=slotOf(item);
  const now=loadout(c,c.equipped,catalog,ranks), next=loadout(c,c.equipped.filter(id=>slotOf(id)!==slot).concat(item),catalog,ranks);
  if(!now||!next)return null;
  const rows=[];
  for(const [key,lower] of DELTA_KEYS){
    const d=Number((next[key]-now[key]).toFixed(3));
    if(d)rows.push(freeze({key,from:now[key],to:next[key],delta:d,better:(lower?-d:d)>0}));
  }
  return freeze({now,next,rows:freeze(rows)});
}
/** PvE: unlocked by level; PvP: the existing normalized practice set (every skill, no level gate). '0' = blank. */
export function skillAllowed(kind,mode,level,digit){
  if(digit==='0')return true;
  const s=skillsFor(kind)[Number(digit)-1];
  return !!s&&/^[1-4]$/.test(digit)&&(mode==='pvp'||s.level<=level);
}
/**
 * The 0.1.20 editor rule as a pure function: put `digit` ('0' = clear) into physical slot `index` of `layout` ('' = default
 * '1234'); the same skill anywhere else becomes blank (a move), and a skill no longer allowed becomes blank. Returns the new
 * 4-digit layout, or null when the digit is not allowed or the index is out of range (the draft stays unchanged).
 */
export function placeSkill(layout,index,digit,allowed){
  if(!Number.isInteger(index)||index<0||index>3||typeof digit!=='string'||!/^[0-4]$/.test(digit)||!allowed(digit))return null;
  if(!validLayout(layout))return null;
  const slots=[...(layout||'1234')].map(d=>d===digit||!allowed(d)?'0':d);
  slots[index]=digit;
  return slots.join('');
}
