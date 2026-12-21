export const gear = {
  gs_basic:'기본 대검', gun_basic:'기본 총', torso_leather:'가죽 상의',
  pants_leather:'가죽 바지', shoes_leather:'가죽 신발', necklace_fang:'송곳니 목걸이',
  earring_green:'초록 귀걸이', ring_copper:'구리 반지'
};
export const jobs = {greatsword:'대검 전사',gun:'총잡이'};
export const validName = n => typeof n==='string' && /^[가-힣A-Za-z0-9]{2,12}$/.test(n);
const object = x => x && typeof x==='object' && !Array.isArray(x);
export const nextXp = level => 40 + 10*(level-1);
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
    check(Array.isArray(ids) && ids.length<=8 && new Set(ids).size===ids.length);
    for (const id of ids) check(typeof id==='string' && Object.hasOwn(gear,id));
    result[key]=[...ids];
  }
  check(result.level<=10000 && result.xp<nextXp(result.level));
  check(result.equipped.every(id=>result.bag.includes(id)));
  check(!(result.equipped.includes('gun_basic') && result.equipped.includes('gs_basic')));
  check(Object.keys(p).every(k=>Object.hasOwn(result,k)));
  check(!result.storage.some(id=>result.bag.includes(id)));
  if(!result.equipped.some(id=>id==='gun_basic'||id==='gs_basic')){
    const starter=result.job==='gun'?'gun_basic':'gs_basic';
    result.storage=result.storage.filter(id=>id!==starter);
    if(!result.bag.includes(starter))result.bag.push(starter);
    result.equipped.push(starter);
  }
  return result;
}

export function transfer(c,id,deposit){
  const from=deposit?c.bag:c.storage,to=deposit?c.storage:c.bag;
  if(c.equipped.includes(id)||!from.includes(id)||to.includes(id))return false;
  from.splice(from.indexOf(id),1);
  to.push(id);
  return true;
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
