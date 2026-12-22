export const VERSION = '0.1.16-goblin';
export const SLOTS = [['weapon','무기'],['torso','상의'],['legs','바지'],['feet','신발'],['neck','목걸이'],['ears','귀걸이'],['ring','반지']];
export const RARITY = {common:'일반',uncommon:'고급',rare:'희귀'};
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
  ...baseList.map(([id,name,slot])=>[id,freeze({id,name,slot,base:id,rarity:'common'})]),
  ...variantList.map(([id,base,name,rarity])=>[id,freeze({id,name,slot:slotOfBase[base],base,rarity})])
]));
export const baseIds = freeze(baseList.map(([id])=>id));
// id -> display name. Kept for older callers; includes variants.
export const gear = freeze(Object.fromEntries(Object.values(items).map(i=>[i.id,i.name])));
export const CATALOG_SIZE = Object.keys(items).length;
export const jobs = {greatsword:'대검 전사',gun:'총잡이'};
export const STARTER = freeze({greatsword:'gs_basic',gun:'gun_basic'});
export const validName = n => typeof n==='string' && /^[가-힣A-Za-z0-9]{2,12}$/.test(n);
const object = x => x && typeof x==='object' && !Array.isArray(x);
export const MAX_LEVEL = 10000;
// 0.1.16 curve. Always >= the 0.1.15 curve (40+10*(level-1)), so stored xp stays valid.
export const nextXp = level => 180 + 70*(Math.min(MAX_LEVEL,Math.max(1,level))-1);
export const slotOf = id => Object.hasOwn(items,id) ? items[id].slot : undefined;
export const baseOf = id => Object.hasOwn(items,id) ? items[id].base : undefined;
function check(ok) { if (!ok) throw Error('invalid'); }

export function profile(p, current=p) {
  check(object(p) && current && typeof p.characterId==='string' &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(p.characterId) && validName(p.name) &&
    Object.hasOwn(jobs,p.job) && typeof p.job==='string');
  const result = {};
  for (const key of ['characterId','name','job']) {
    check(p[key]===current[key]);
    result[key]=p[key];
  }
  for (const key of ['level','xp','kills','gold']) {
    check(Number.isInteger(p[key]) && p[key]>=(key==='level'?1:0) && p[key]<=2147483647);
    result[key]=p[key];
  }
  for (const key of ['bag','equipped','storage']) {
    const ids=key==='storage'&&!Object.hasOwn(p,key)?[]:p[key];
    check(Array.isArray(ids) && ids.length<=(key==='equipped'?SLOTS.length:CATALOG_SIZE) && new Set(ids).size===ids.length);
    for (const id of ids) check(typeof id==='string' && Object.hasOwn(items,id));
    result[key]=[...ids];
  }
  check(result.level<=MAX_LEVEL && result.xp<nextXp(result.level));
  check(result.equipped.every(id=>result.bag.includes(id)));
  // Every slot, including the weapon, holds at most one item (base or variant).
  const worn=result.equipped.map(slotOf);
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

export function transfer(c,id,deposit){
  const from=deposit?c.bag:c.storage,to=deposit?c.storage:c.bag;
  if(!Object.hasOwn(items,id)||c.equipped.includes(id)||!from.includes(id)||to.includes(id))return false;
  from.splice(from.indexOf(id),1);
  to.push(id);
  return true;
}

// Equip an owned bag item, replacing only the item in the same slot.
export function equip(c,id){
  if(!Object.hasOwn(items,id)||!c.bag.includes(id)||c.equipped.includes(id))return false;
  c.equipped=c.equipped.filter(x=>slotOf(x)!==slotOf(id)).concat(id);
  return true;
}

const STAT_KEYS = ['atk','def','hp','speed','damage','cooldown','range','knock','lifesteal'];
// Resolve the Unity manifest into per-id stats. Returns null unless it matches this catalog exactly.
export function resolveCatalog(data){
  try{
    check(object(data) && object(data.game) && data.game.version===VERSION && Array.isArray(data.gear) &&
      Array.isArray(data.variants) && Array.isArray(data.drops) && object(data.dropRules));
    check(data.gear.length===baseIds.length && data.gear.every((g,i)=>object(g) && g.id===baseIds[i] && g.slot===items[g.id].slot));
    check(data.variants.length===variantList.length);
    const stats={};
    const pick=src=>Object.fromEntries(STAT_KEYS.map(k=>{
      const v=src[k]===undefined?0:src[k];
      check(typeof v==='number' && Number.isFinite(v));
      return [k,v];
    }));
    for(const g of data.gear)stats[g.id]={...pick(g),rarity:'common',base:g.id,description:String(g.description??'')};
    for(const v of data.variants){
      check(object(v) && Object.hasOwn(items,v.id) && items[v.id].base===v.baseId && items[v.id].rarity===v.rarity && !stats[v.id]);
      check(Number.isInteger(v.minLevel) && typeof v.chance==='number' && v.chance>0 && v.chance<=.01);
      stats[v.id]={...pick(v),rarity:v.rarity,base:v.baseId,minLevel:v.minLevel,chance:v.chance,description:String(v.description??'')};
    }
    check(Object.keys(stats).length===CATALOG_SIZE);
    const drops=data.drops.filter(d=>object(d) && baseIds.includes(d.gear) && typeof d.chance==='number')
      .map(d=>({creature:String(d.creature),gear:d.gear,chance:d.chance}));
    return {stats,drops,pity:Number.isInteger(data.dropRules.pityKills)?data.dropRules.pityKills:0};
  }catch{return null}
}

export function decode(doc) {
  if (doc!==null) {
    check(object(doc) && doc.version===1 && Number.isSafeInteger(doc.revision) && doc.revision>0 &&
      Object.keys(doc).length===3 && object(doc.payload) && Object.keys(doc.payload).length);
    for (const [key,value] of Object.entries(doc.payload))
      check(['bag','gear','best','hero'].includes(key) && typeof value==='string' && value.length>1);
  }
  const hero=JSON.parse(doc?.payload.hero ?? '{}');
  check(object(hero));
  const roster=Object.hasOwn(hero,'forestRoster015') ? hero.forestRoster015 :
    {schema:1,selectedId:'',characters:[]};
  check(object(roster) && roster.schema===1 && Array.isArray(roster.characters) && roster.characters.length<=3);
  roster.characters=roster.characters.map(c=>profile(c));
  const ids=roster.characters.map(c=>c.characterId);
  check(new Set(ids).size===ids.length && (ids.length?ids.includes(roster.selectedId):roster.selectedId===''));
  return {hero,roster,revision:doc?.revision??0};
}

// Rebase unrelated legacy changes only. Firebase may replay this callback.
export function merge(doc,base,next) {
  const live=decode(doc);
  if (live.revision<base.revision || JSON.stringify(live.roster)!==JSON.stringify(base.roster))
    throw Error('conflict');
  check(Number.isSafeInteger(live.revision+1));
  const hero=JSON.stringify({...live.hero,forestRoster015:next});
  check(hero.length<=65536);
  const result={version:1,revision:live.revision+1,payload:{...doc?.payload,hero}};
  decode(result);
  return result;
}
