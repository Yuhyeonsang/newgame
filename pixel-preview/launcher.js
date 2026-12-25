import {connect} from './auth.js?v=cache068-response068';
import {snapshot,echoedProfile,savePresets,transfer,equip,sell,profile,decode,merge,items,SLOTS,RARITY,LOOT,LOOT_V2,baseOf,slotOf,info,nameOf,gradeName,rolledOptions,saleValue,V3_DROP,V3_LABELS,isInstance,statsOf,loadout,bridgeAccepts,saleCapped,resolveCatalog,jobs,validNewName,nameTaken,nextXp,BAG_LIMIT,STORAGE_LIMIT,BRIDGE,SKILLS,SKILL_KEYS,RIPOSTE,MOBILITY_LOCK,skillsFor,skillCooldown,pvpRequest,validRoomCode,validPvpConfig,saveNodes,nodesLaunch,nodeEntry,nodeWeapon,ENHANCE,enhanceView,enhanceLaunch,enhanceSlot,rankSlot,rankOf,weaponBonus,weaponPctOf,defenseOverflowBps,ENHANCE_RELEASE,ENHANCE_ACTIONS,ENH_SHOP,enhanceQuote,enhanceCost,saveEnhancement,ENH_RISK,riskKind,riskCost,riskOutcome,riskRoll,ringBonus,jewelHpOf,jewelDefOf,VERSION,STARTER,UI_RELEASE,LOCK_WRITES036,BULK_SOURCES,BULK_GRADES,bulkQuote,saveBulkSale,lockQuote,saveLock,unequip,unequipMode,HUNT_MODES,DEEP,huntMode,layoutKeys,INV_FILTERS,filterItems,loadoutDeltas,skillAllowed,placeSkill} from './forest.js?v=cache068-response068';
import * as FX from './forest.js?v=cache068-response068';
import {createGrowthLobby,socialModel} from './pvp-growth/lobby.mjs?v=cache068-response068';
import {expectedGrowth,messageFor} from './pvp-growth/protocol.mjs?v=cache068-response068';
import {createR1Lobby} from './pvp-growth-r1/lobby.mjs?v=r1-048';
import {createR2Lobby,createResumer} from './pvp-growth-r2/lobby.mjs?v=r2-055';
import {growthMode,rankedTicketFetch,createRankBoard} from './pvp-ranking.mjs?v=rank068';
import {NODES,CAPS,BUDGET_MAX,POINTS_PER_LEVELS,budgetForLevel,parseCanonical,serializeCanonical,computeModifiers,resolve as resolveNodes} from './nodes.mjs?v=nodes025';

const $=id=>document.getElementById(id);
const key='nightRift.guest.forestRoster015';
// frameMode: 'pve' (hunt) or 'pvp' (1대1 연습). pvpConfig exists only while a matching pvp frame is attached.
let auth, session, frame, frameMode=null, pvpConfig=null, page='login', job='greatsword', ready=false, notice='';
// 0.1.40 growth (C1): frameMode 'growth'. `growth` = {config, grant, characterId, revision} exists only while a growth frame is
// attached; the one-shot grant (opaque ticket) lives only in this module closure. Production stays disabled (GROWTH_ENABLED).
let growth=null, growthNotice='', growthLast=null, growthFailed=false;
// 0.1.48 r1 (owner-input replay) explicit test opt-in: only index.html?growth=r1 (optional &diag=1). Default = the unchanged v3 lobby.
// r1 uses the SAME lobby/ticket flow (Firebase token, flush + exact re-read) re-targeted to /growth/r1/ticket; never both.
// 0.1.67: no growth= query = r2 with RANKED quick (ranked-ticket); create / join / resume = the unchanged r2 ticket.
// Explicit ?growth=r1 / ?growth=v3 (any other growth=) = old compatibility lobbies, unranked (pvp-ranking.mjs growthMode).
const GROWTH_MODE=growthMode(location.search);
const GROWTH_R1=Object.freeze({r1:GROWTH_MODE.cohort==='r1',diag:GROWTH_MODE.diag});
const GROWTH_R2=Object.freeze({r2:GROWTH_MODE.cohort==='r2',diag:GROWTH_MODE.diag});
const growthLobby=GROWTH_R2.r2?createR2Lobby({fetch:rankedTicketFetch((u,i)=>fetch(u,i))}):GROWTH_R1.r1?createR1Lobby({fetch:(u,i)=>fetch(u,i)}):createGrowthLobby({fetch:(u,i)=>fetch(u,i)});
// Public leaderboard (no credentials); fetched on social entry, after a growth match and by the manual refresh button.
// Rank updates patch ONLY the .pvp-rank section (never a full social render: that would wipe room-code input etc.).
function patchRank(){
  if(page!=='social'||frame||!active(session))return;
  const el=document.querySelector('.pvp-rank');if(!el)return;
  const hadFocus=el.contains(document.activeElement);
  el.outerHTML=rankBoard.html();
  if(hadFocus){const b=document.getElementById('rankRefresh');if(b&&!b.disabled)b.focus()}
}
const rankBoard=createRankBoard({fetch:(u,i)=>fetch(u,i),onChange:patchRank});
const growthResumer=GROWTH_R2.r2?createResumer({fetch:(u,i)=>fetch(u,i)}):null;
const growthCohort=()=>GROWTH_R2.r2?'r2':GROWTH_R1.r1?'r1':'v3';
const selected=s=>s?.roster?.characters.find(c=>c.characterId===s.roster.selectedId);
const active=s=>s && s===session && (!s.uid || auth?.uid()===s.uid);
const guestRead=()=>JSON.parse(localStorage.getItem(key)??'null');
const button=(id,label,primary=false)=>`<button id="${id}" class="${primary?'primary':''}">${label}</button>`;

let focusItem, catalog, inStorage=false, selling=null, nameCheck=null, creating=false;
fetch('./unity-0.1.43-goblin-ticksync064/guide_manifest.json').then(r=>r.json()).then(data=>{
  catalog=resolveCatalog(data)||undefined;
}).catch(()=>{}).finally(()=>{if(page==='info'||page==='forest')render()});

const esc=s=>String(s).replace(/[&<>"']/g,ch=>'&#'+ch.charCodeAt(0)+';');
const slotLabel=Object.fromEntries(SLOTS);
const slotIcon={weapon:'gs_basic',torso:'torso_leather',legs:'pants_leather',feet:'shoes_leather',neck:'necklace_fang',ears:'earring_green',ring:'ring_copper'};
const iconPaths={
  gs_basic:'<path fill="#c6ebff" d="M12 1h3v4L7 13 3 9z"/><path fill="#fff" d="M13 2h1v1L6 11H5z"/><path fill="#ffb846" d="M2 7h2l5 5v2H7l-2-2-3 3H1v-2l3-3H2z"/>',
  gun_basic:'<path fill="#aec7de" d="M1 3h14v5H6v3H3V7H1z"/><path fill="#62455b" d="M3 6h12v2H9v3H5V9h2V8H3z"/><path fill="#ffa457" d="M3 7h4l-2 7H1zM11 3h2v3h-2z"/>',
  torso_leather:'<path fill="#a95739" d="M5 1h2v2h2V1h2v2h3v4h-2v8H4V7H2V3h3z"/><path fill="#f59b58" d="M2 3h3v2H2zM11 3h3v2h-3zM5 4h2v2h2V4h2v3H9v2H7V7H5z"/><path fill="#522c39" d="M4 10h8v3H4z"/><path fill="#ffd760" d="M7 10h2v3H7z"/>',
  pants_leather:'<path fill="#866288" d="M3 2h10v12H9V8H7v6H3z"/><path fill="#cfa5a1" d="M3 5h2v7H3zM9 7h2v5H9z"/><path fill="#faad56" d="M3 2h10v2H3z"/>',
  shoes_leather:'<path fill="#c37446" d="M2 2h5v6h2v4H1V8h1zM9 4h5v6h1v4H8v-4h1z"/><path fill="#ffd284" d="M2 2h5v2H2zM9 4h5v2H9zM1 9h3v2H1zM8 11h4v2H8z"/>',
  necklace_fang:'<path fill="#eda749" d="M1 2h2v5h2v2h6V7h2V2h2v6h-2v2H3V8H1z"/><path fill="#fff1cd" d="M5 8h6v3H9v2H7v2H6z"/>',
  earring_green:'<path fill="#ffc357" d="M5 1h6v2H5zM5 3h2v4H5zM9 3h2v4H9z"/><path fill="#2dde98" d="M6 6h4v2h2v5h-2v2H6v-2H4V8h2z"/><path fill="#bfffee" d="M6 8h2v4H6z"/>',
  ring_copper:'<path fill="#ed8945" d="M4 4h8v2H4zM2 6h3v6H2zM11 6h3v6h-3zM4 12h8v2H4z"/><path fill="#ffda78" d="M5 1h6v5H5z"/><path fill="#ff735c" d="M7 2h2v3H7z"/>',
  coin:'<path fill="#e68c27" d="M4 2h8v2h2v8h-2v2H4v-2H2V4h2z"/><path fill="#ffe66b" d="M4 4h8v8H4z"/><path fill="#f69a31" d="M7 5h2v6H7z"/>',
  people:'<path fill="#79bce8" d="M10 4h4v5h-4zM9 10h6v4H9z"/><path fill="#ffe2a4" d="M3 2h6v6H3zM1 9h10v5H1z"/>',
  home:'<path fill="#ffe3ad" d="M3 7h10v7H9v-4H7v4H3z"/><path fill="#ea7958" d="M1 7l7-6 7 6v2L8 4 1 9z"/>'
};
// Variants reuse the base icon.
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 16 16">'+(Object.hasOwn(iconPaths,id)?iconPaths[id]:iconPaths[baseOf(id)]??'')+'</svg>';
// 0.1.38 original code-native pixel icons (no emoji, no borrowed art): lock marker and one distinct icon per skill.
const lockIcon='<svg class="lk" aria-hidden="true" viewBox="0 0 16 16"><path fill="#d9a54a" d="M5 2h6v1h1v4h-2V4H6v3H4V3h1z"/><path fill="#ffd77e" d="M3 7h10v8H3z"/><path fill="#5a3a22" d="M7 9h2v4H7z"/></svg>';
const skillIconPaths={
  rift_cleave:'<path fill="#6c4ae0" d="M2 12h2v-2h2V8h2V6h2V4h2V2h2v3h-2v2h-2v2H8v2H6v2H4v2H2z"/><path fill="#efe8ff" d="M12 1h3v2h-1v1h-1v1h-1V3h-1V2h1z"/><path fill="#b9a6ff" d="M4 6h1v1H4zM8 12h1v1H8zM11 9h1v1h-1z"/><path fill="#ffd27a" d="M1 14h3v1H1z"/>',
  star_fall:'<path fill="#ffe27a" d="M7 1h2v2h2v2H9v2H7V5H5V3h2z"/><path fill="#ffb84d" d="M7 7h2v3H7z"/><path fill="#fff6c8" d="M7 3h2v2H7z"/><path fill="#ff7a4d" d="M2 12h2v-1h2v1h4v-1h2v1h2v3H2z"/><path fill="#ffd27a" d="M5 13h6v1H5zM1 10h1v1H1zM14 10h1v1h-1z"/>',
  whirl_cut:'<path fill="#8fe3ff" d="M5 2h5v2H5zM2 5h2v5H2zM12 6h2v5h-2zM6 12h5v2H6z"/><path fill="#ffffff" d="M10 2h2v2h-2zM2 10h2v2H2zM12 4h2v2h-2zM4 12h2v2H4z"/><path fill="#3f7fa6" d="M7 7h2v2H7z"/>',
  guard_stance:'<path fill="#b77a32" d="M3 2h10v7h-1v2h-1v1h-1v1H9v1H7v-1H6v-1H5v-1H4V9H3z"/><path fill="#ffe2a0" d="M5 4h6v5h-1v1H9v1H7v-1H6V9H5z"/><path fill="#b77a32" d="M7 5h2v5H7z"/>',
  break_shot:'<path fill="#9fd0ff" d="M1 8h1V7h1V6h1v2h4v1H4v2H3v-1H2V9H1z"/><path fill="#ffc957" d="M9 3h4v2H9zM9 11h4v2H9z"/><path fill="#ffffff" d="M13 3h2v2h-2zM13 11h2v2h-2z"/>',
  rapid_fire:'<path fill="#ffc957" d="M2 2h4v2H2zM4 6h4v2H4zM6 10h4v2H6zM8 13h4v2H8z"/><path fill="#ffffff" d="M6 2h2v2H6zM8 6h2v2H8zM10 10h2v2h-2zM12 13h2v2h-2z"/><path fill="#7fc8ff" d="M0 3h1v1H0zM2 7h1v1H2zM4 11h1v1H4z"/>',
  pierce_shot:'<path fill="#7ad7ff" d="M1 7h10v2H1z"/><path fill="#ffffff" d="M11 5h1v1h1v1h2v2h-2v1h-1v1h-1z"/><path fill="#2f7fbf" d="M4 3h1v10H4zM7 3h1v10H7z"/>',
  emergency_roll:'<path fill="#8affc9" d="M3 9h2v2H3zM2 6h2v3H2zM4 4h2v2H4zM6 3h5v2H6z"/><path fill="#d8fff0" d="M11 4h2v1h2v2h-1v2h-1v1h-1V8h-1V6h-1V5h1z"/><path fill="#4b7f6c" d="M1 13h14v2H1z"/>'};
const skillIcon=id=>'<svg aria-hidden="true" viewBox="0 0 16 16">'+(skillIconPaths[id]??'')+'</svg>';

const num=v=>String(Number(Number(v).toFixed(3)));
// Effective totals for the whole loadout: current gear against the same gear with the selected item worn.
const effRows=[['attack','공격(피해+공격력)'],['rate','초당 기본 공격'],['interval','기본 공격 간격(초)',true],['special','특수 쿨다운(초)',true],
  ['cdr','특수/스킬 쿨다운 감소%'],['charge','충전/공격'],
  ['leech','흡혈%'],['hp','최대 체력'],['def','방어'],['speed','이동 속도%'],['range','사거리'],['knock','넉백']];
// When either side's weapon is v2: 'special' is the actual auto special cooldown (v1 includes c, v2 ignores c) and
// 'cdr' is the manual skill cooldown only. Pure v1/static comparisons keep the published labels.
const effLabelsV2={special:'자동 특수 쿨다운(초, 실제)',cdr:'스킬 쿨타임 감소%(수동 스킬만)'};
// 0.1.34 PvE defense overflow (forest.js defenseOverflowBps = Unity GfSkills.DefenseOverflow): extra long-run reduction of
// a 1- or 2-damage hit by this defense (whole points through a carry; never on a parry, never in PvP).
const bpsPct=bps=>num(bps/100)+'%';
const overflowText=def=>'피해1 '+bpsPct(defenseOverflowBps(1,def))+' · 피해2 '+bpsPct(defenseOverflowBps(2,def));
function compareRows(c,item){
  if(!catalog)return '';
  const slot=slotOf(item);
  const ranks=enhFor(c)?.ranks;
  const a=loadout(c,c.equipped,catalog,ranks),b=loadout(c,c.equipped.filter(id=>slotOf(id)!==slot).concat(item),catalog,ranks);
  if(!a||!b)return '';
  const v2=c.equipped.concat(item).some(id=>slotOf(id)==='weapon'&&info(id)?.version===2);
  return effRows.map(([key,label0,lower])=>{
    const label=v2&&effLabelsV2[key]||label0;
    const x=a[key],y=b[key];
    if(!x&&!y)return '';
    const d=Number((y-x).toFixed(3));
    const better=(lower?-d:d)>0;
    return '<tr><th scope="row">'+label+'</th><td>'+num(x)+'</td><td>'+num(y)+'</td><td>'+
      (d?'<em class="'+(better?'up':'down')+'">'+(d>0?'+':'')+num(d)+'</em>':'=')+'</td></tr>';
  }).join('')+(a.def||b.def?'<tr><th scope="row">초과 방어 추가 경감(사냥)</th><td>'+overflowText(a.def)+'</td><td>'+overflowText(b.def)+'</td><td>'+
    (a.def===b.def?'=':'')+'</td></tr>':'');
}
// Exact base numbers of the item's base, separate from rolled values.
function baseLine(item){
  const s=catalog&&statsOf(baseOf(item),catalog);
  if(!s)return '';
  const it=items[baseOf(item)];
  return '<p class="base">기본 '+esc(it.name)+': '+(it.slot==='weapon'?
    '피해 '+num(s.damage)+' · 간격 '+num(s.cooldown)+'초 · 특수 쿨 '+num(s.special)+'초 · 충전 '+s.charge+' · 사거리 '+num(s.range)+' · 넉백 '+num(s.knock):
    '공격 '+s.atk+' · 방어 '+s.def+' · 체력 '+s.hp+' · 이속 '+s.speed+'%')+'</p>';
}
const rarityClass=id=>'r-'+(info(id)?.rarity??'common');
// 0.1.31: existing enhancement rank of the rendered character (read only; nothing here creates or spends).
let enhNow=null;
const enhFor=c=>session?.base&&c?enhanceView(session.base,c):null;
const rankText=id=>{const r=rankOf(enhNow,id);return r?' +'+r:''};
const displayName=id=>(isInstance(id)?nameOf(id).replace(/ #[0-9a-z]+$/i,''):nameOf(id))+rankText(id);
const nameSpan=id=>'<span class="name-'+rarityClass(id)+'">'+esc(displayName(id))+'</span>';
const tierText={low:'하',mid:'중',high:'상',neutral:'동일'};
function optionSummary(item,current){
  const rows=rolledOptions(item,current);
  const comparison=rows[0].delta!==null;
  return `<section class="rolls" aria-label="선택 ${info(item)?.version===3?'장비':'무기'} 옵션" aria-live="polite">
    <div>같은 등급 내 수치 평가${comparison?'<span>장착 대비</span>':''}</div>
    ${rows.map(r=>`<div class="roll" data-key="${r.key}" data-rank="${r.rank??'lost'}">
      <span>${optLabel(r)}</span><b>${r.value}</b>
      <span class="tier">${r.lost?'제외':tierText[r.rank]}</span>
      ${comparison?`<span class="roll-delta">${r.delta}</span>`:''}</div>`).join('')}${comparison&&mixedVersions(item,current)?
    '<div>v1/v2 비교 · 쿨타임 차이는 스킬 쿨타임 기준입니다. v2 옵션은 자동 특수에 적용되지 않으며, 자동 특수 쿨다운의 실제 변화는 아래 전체 능력치 표에 있습니다.</div>':''}
  </section>`;
}
// Only for one v1 and one v2 weapon: legacy v1/v1 comparisons render exactly as 0.1.22.
const mixedVersions=(a,b)=>(info(a)?.version===2)!==(info(b)?.version===2);
// Compact list: the item's own rolled options only (no equipped deltas, no absent/lost rows).
// Fixed-option statics show their existing label; plain base items show no option line.
// v1 keeps the published '공격 간격' shortening; v2 rows show their own label (기본 공격 간격 / 스킬 쿨타임 / 자동 특수 충전).
const optLabel=r=>r.version===2?r.label:r.key==='a'?'공격 간격':r.label;
function ownOptions(id){
  if(isInstance(id))return rolledOptions(id).filter(r=>!r.lost&&r.raw!==null).map(r=>
    '<span class="opt" data-key="'+r.key+'" data-rank="'+r.rank+'"><span class="opt-k">'+esc(optLabel(r))+'</span> <b>'+esc(r.value)+'</b>'+
    '<span class="sr"> '+tierText[r.rank]+'</span></span>').join('');
  return info(id)?.rarity!=='common'?'<span class="opt fixed">고정 옵션</span>':'';
}
// 0.1.32 SAFE enhancement writer (lobby only). One pending quote at a time; every purchase / upgrade
// needs its own explicit confirmation; a stale quote is never retried or re-spent.
let enhPending=null, enhShop=false, enhMsg='', enhConflict=false;
const enhReason={gold:'금화 부족',stones:'강화석 부족',cap:'최대 단계입니다',slot:'이 부위는 위험 강화 대상이 아닙니다',
  fixed:'기본·고정 옵션 장비는 위험 강화할 수 없습니다 (무작위 장비만)',equipped:'장착 중인 장비는 위험 강화할 수 없습니다 · 먼저 장착을 해제하세요',
  locked:'잠긴 장비는 위험 강화할 수 없습니다','safe-first':'먼저 안전 강화로 +'+ENHANCE.maxRank+'까지 올리세요',
  'stone-cap':'강화석 보유 한도 '+ENHANCE.maxStones+'개',owned:'보유 중인 장비가 아닙니다','lock-off':'잠금 기능 준비 중',rev:'강화 기록 한도',count:'구매 수량 오류',op:'알 수 없는 동작',
  character:'선택한 캐릭터가 바뀌었습니다',off:'강화 기능이 꺼져 있습니다',forged:'확인한 내용과 기록이 달라 실행하지 않았습니다 (소모 없음)',
  conflict:'다른 창에서 기록이 바뀌어 실행하지 않았습니다 (소모 없음) · 최신 기록을 다시 읽어 주세요.',
  weblocks:'이 브라우저에서 안전 잠금(Web Locks)을 쓸 수 없어 게스트 강화를 막았습니다 (소모 없음).',
  'invalid-enhance':'강화 기록 형식을 확인할 수 없어 중단했습니다 (기존 기록 유지).'};
const reasonOf=r=>enhReason[r]||'실행하지 못했습니다 · 기존 기록은 그대로입니다.';
// 0.1.34: weapon = cumulative percent of the base (not per rank); armor as 0.1.33. 0.1.35: distinct jewelry (neck HP,
// ears defense + HP, ring attack from the worn weapon's base + HP), cumulative values of the rank, jewelry HP cap separate.
const wornWeaponBase=c=>{const w=c?.equipped.find(id=>slotOf(id)==='weapon');return w&&catalog?catalog.stats[baseOf(w)]?.damage:undefined};
function enhEffect(item,rank,c){
  const slot=rankSlot(item), base=slot==='weapon'&&catalog?catalog.stats[baseOf(item)]?.damage:undefined;
  if(slot==='weapon')return '기본 무기 피해 누적 +'+weaponPctOf(rank)+'%'+(base!==undefined?' (+'+num(weaponBonus(base,rank))+')':'');
  if(enhanceSlot(item))return '최대 체력 +'+(rank*ENHANCE.armorHp)+' (방어구 합계 최대 +'+ENHANCE.armorCap+')';
  const cap=' (장신구 체력 합계 최대 +'+ENHANCE.jewelCap+', 방어구와 별도)';
  if(slot==='neck')return '누적 최대 체력 +'+jewelHpOf(slot,rank)+' (단계당 +'+ENHANCE.jewelHp.neck+')'+cap;
  if(slot==='ears')return '누적 방어 +'+jewelDefOf(slot,rank)+' · 최대 체력 +'+jewelHpOf(slot,rank)+' (단계당 방어 +1·체력 +1)'+cap;
  const wb=wornWeaponBase(c);
  return '누적 공격 '+(wb===undefined?'+0 (무기 미장착)':'+'+num(ringBonus(wb,rank))+' (장착 무기 기본 피해 '+num(wb)+' × '+rank+' ÷ '+ENHANCE.ringDiv+')')+
    ' · 최대 체력 +'+jewelHpOf(slot,rank)+cap;
}
// Actual equipped loadout (PvE) before/after the pending rank; an unequipped item changes nothing until worn.
function enhLoadout(c,item,view,rank){
  if(!catalog)return '<span>능력치 정보를 불러오는 중입니다.</span>';
  if(!c.equipped.includes(item))return '<span>장착 중이 아니라 현재 장착 능력치는 그대로입니다 (장착하면 적용).</span>';
  const after={...view.ranks,[item]:rank};
  const a=loadout(c,c.equipped,catalog,view.ranks), b=loadout(c,c.equipped,catalog,after);
  if(!a||!b)return '';
  return '<span>실제 장착 기준 · 공격 '+num(a.attack)+' → '+num(b.attack)+' · 최대 체력 '+num(a.hp)+' → '+num(b.hp)+' · 방어 '+a.def+' → '+b.def+
    (a.hp===b.hp&&enhanceSlot(item)!=='weapon'?' (체력 합계 한도)':'')+'</span>';
}
// 0.1.35 risk attempt text: item + rank, exact odds, direct cost, destruction warning (rank 0 jewelry: +0 -> +1).
function riskText(c,q){
  const rc=riskCost(riskKind(q.item),q.rank), [s,m,d]=rc.odds;
  return '<b>'+esc(displayName(q.item))+'</b> 위험 강화 +'+q.rank+' → +'+(q.rank+1)+'<br>성공 '+s+'% (+'+(q.rank+1)+') · 유지 '+m+'% (+'+q.rank+' 그대로) · <b>파괴 '+d+'%</b>'+
    '<br>비용 금화 '+q.gold+'G · 강화석 '+q.stones+'개 (결과와 관계없이 소모) · 금화 '+q.goldBefore+' → '+(q.goldBefore-q.gold)+' · 강화석 '+q.stonesBefore+' → '+(q.stonesBefore-q.stones)+
    '<br><b>파괴되면 이 장비가 가방·창고에서 영구히 사라집니다 (되돌릴 수 없음).</b><br>성공 시 '+esc(enhEffect(q.item,q.rank+1,c));
}
const rareRisk=id=>['g3','g4'].includes(info(id)?.rarity);
function enhConfirm(c,view){
  const p=enhPending, q=p?.quote;
  if(!q)return '';
  const name=esc(displayName(q.item||''));
  if(q.op==='risk'){
    // Rare / legend: a second, separate confirmation (different button) after the first one.
    const second=p.stage===2;
    return '<div class="enh-confirm" role="alertdialog" aria-labelledby="enh-q"><p id="enh-q">'+riskText(c,q)+
      (second?'<br><b>'+esc(gradeName(q.item))+' 등급 장비입니다 · 정말 진행할까요? (두 번째 확인)</b>':'')+'</p><div class="row">'+
      (second?button('enhNo','취소')+button('enhYes2','최종 확정 · 파괴 '+riskCost(riskKind(q.item),q.rank).odds[2]+'% 감수',true):
        button('enhYes',(rareRisk(q.item)?'1차 확인 · ':'위험 강화 확정 · ')+q.gold+'G·강화석 '+q.stones,true)+button('enhNo','취소'))+'</div></div>';
  }
  const text=q.op==='buy'?'강화석 '+q.count+'개 구매 · 금화 '+q.goldBefore+' → '+(q.goldBefore-q.gold)+' · 강화석 '+q.stonesBefore+' → '+(q.stonesBefore+q.count):
    '<b>'+name+'</b> +'+q.rank+' → +'+(q.rank+1)+' · 금화 '+q.goldBefore+' → '+(q.goldBefore-q.gold)+' · 강화석 '+q.stonesBefore+' → '+(q.stonesBefore-q.stones)+
      '<br>'+esc(enhEffect(q.item,q.rank+1,c))+' · 성공 100% · 하락·파괴 없음<br>'+enhLoadout(c,q.item,view,q.rank+1);
  return '<div class="enh-confirm" role="alertdialog" aria-labelledby="enh-q"><p id="enh-q">'+text+'</p><div class="row">'+
    button('enhYes',q.op==='buy'?'구매 확정 '+q.gold+'G':'강화 확정 '+q.gold+'G',true)+button('enhNo','취소')+'</div></div>';
}
// Selected item: rank, next stat and cost, upgrade + lock toggle (or the pending confirmation of this item).
function enhanceLine(c,item,view,locked){
  const slot=enhanceSlot(item), rs=rankSlot(item), r=rankOf(view,item), base=c&&selected(session?.base);
  let html='<div class="enh" data-rank="'+r+'"'+(locked?' data-locked="1"':'')+'><p>';
  // Existing ranks of every slot are shown; weapon / armor +1..+3 = safe writer (0.1.32); 0.1.35 risk writer = rolled
  // weapons +4..+10 and rolled jewelry +1..+5 (not starter / fixed / locked / equipped).
  const kind=riskKind(item), rc=kind&&ENH_RISK?riskCost(kind,r):null;
  if(!rs)html+='강화 대상이 아닙니다';
  else{
    const cost=slot?enhanceCost(item,r):null;
    html+='강화 +'+r+(r?' · '+esc(enhEffect(item,r,c)):'')+(cost?'<br>다음 +'+(r+1)+': '+esc(enhEffect(item,r+1,c))+' · '+cost.gold+'G·강화석 '+cost.stones+' · 성공 100%':
      rc?'<br>위험 강화 +'+(r+1)+': '+esc(enhEffect(item,r+1,c))+'<br>성공 '+rc.odds[0]+'% · 유지 '+rc.odds[1]+'% · 파괴 '+rc.odds[2]+'% · '+rc.gold+'G·강화석 '+rc.stones:
      r>=ENHANCE.caps[rs]?'<br>최대 +'+ENHANCE.caps[rs]:
      '<br>'+(slot!=='weapon'&&slot?'':'기본·고정 옵션 장비는 위험 강화 불가 (무작위 장비만)')+(slot?(slot==='weapon'?' · ':'')+'안전 강화 최대 +'+ENHANCE.maxRank:''));
  }
  html+=(locked?'<br>잠금 · 판매 불가':'')+'</p>';
  if(enhPending?.quote.item===item)return html+enhConfirm(c,view)+'</div>';
  const btns=[];
  // 0.1.38: an equip / unequip / move / sale not yet committed (or failed): never quote from the stale s.base.
  if(base&&(slot&&r<ENHANCE.maxRank||rc)&&baseStale(session))btns.push(staleButton(session));
  else if(slot&&base&&r<ENHANCE.maxRank){
    const q=enhanceQuote(session.base,base,'up',item);
    btns.push(q.ok?button('enhUp','강화 +'+(r+1)+' · '+q.quote.gold+'G·강화석 '+q.quote.stones):
      '<button disabled aria-label="강화 불가: '+esc(reasonOf(q.reason))+'">'+esc(reasonOf(q.reason))+'</button>');
  }
  else if(rc&&base){
    const q=enhanceQuote(session.base,base,'risk',item);
    btns.push(q.ok?button('enhRisk','위험 강화 +'+(r+1)+' · 파괴 '+rc.odds[2]+'% · '+q.quote.gold+'G·강화석 '+q.quote.stones):
      '<button disabled aria-label="위험 강화 불가: '+esc(reasonOf(q.reason))+'">'+esc(reasonOf(q.reason))+'</button>');
  }
  // 0.1.36: free lock / unlock of an owned rolled item (exact-revision CAS, v2 fence; saveLock). Static gear never sells.
  // 0.1.38: the #lockToggle button itself sits in the sheet's pinned action row (lockButton); the state line stays here.
  if(LOCK_WRITES036&&isInstance(item)&&base)
    html+='<p id="lock-state" class="lock-state" data-locked="'+(locked?1:0)+'">'+(locked?lockIcon+'잠금 중 · 판매·일괄 판매·위험 강화 불가 · 안전 강화·보관·장착 가능':
      '잠금 안 됨 · 잠그면 판매·위험 강화에서 보호')+'</p>';
  return html+(btns.length?'<div class="row">'+btns.join('')+'</div>':'')+'</div>';
}
const baseStale=s=>!!s&&(s.dirty||!!s.writing||JSON.stringify(s.roster)!==JSON.stringify(s.base?.roster));
const staleButton=s=>{const t=s.error?'저장 실패 · 저장 후 강화 확인':'저장 중 · 완료 후 강화 확인';
  return '<button id="enhWait" disabled aria-label="강화 확인 대기: '+esc(t)+'">'+esc(t)+'</button>'};
const lockButton=(c,item,locked)=>LOCK_WRITES036&&isInstance(item)&&c&&selected(session?.base)?
  '<button id="lockToggle" aria-pressed="'+locked+'" aria-label="'+(locked?'잠금 해제 (무료)':'잠금 (무료) · 판매·일괄 판매·위험 강화에서 보호')+'">'+lockIcon+(locked?'잠금 해제':'잠금')+'</button>':'';
function enhShopPanel(c,view){
  const stones=view?.stones??0, base=selected(session.base);
  const buy=n=>{const q=enhanceQuote(session.base,base,'buy',n);
    return q.ok?button('enhBuy'+n,n+'개 · '+n*ENH_SHOP.price+'G'):'<button disabled aria-label="'+n+'개 구매 불가: '+esc(reasonOf(q.reason))+'">'+n+'개 · '+esc(reasonOf(q.reason))+'</button>'};
  const e=ENHANCE, p=e.proposal, cost=x=>x.gold.map((g,i)=>'+'+(i+1)+' '+g+'G·'+x.stones[i]+'개').join(' / ');
  return '<section id="enh-shop" class="enh-shop" aria-label="강화석 상점"><p><b>강화석 상점</b> · 금화 '+c.gold+' · 강화석 '+stones+'개 · 개당 '+ENH_SHOP.price+'G (게임 금화만)</p>'+
    (enhPending?.quote.op==='buy'?enhConfirm(c,view):'<div class="row">'+ENH_SHOP.packs.map(buy).join('')+'</div>')+
    '<p class="rarity">안전 강화: 무기 '+cost(p.weapon)+' · 상의·바지·신발 '+cost(p.armor)+' · 성공 100%, 하락·파괴 없음 · 최대 +'+e.maxRank+
    ' · 위험 강화(무작위 무기 +4~+'+e.caps.weapon+', 무작위 장신구 +1~+'+e.caps.neck+')는 장비를 선택해 확률·비용 확인 · 사냥에만 적용, 1대1 연습은 일반 능력치</p></section>';
}
// ---- 0.1.36 shop page: the real stone shop (enhShopPanel, same 80G quote/confirm), links into the real enhancement
// sheet, and a separate bulk-sale panel (bulkQuote preview -> explicit confirm(s) -> saveBulkSale). Nothing duplicated.
let bulkSrc=['bag'], bulkGr=[1], bulkPending=null, bulkMsg='', bulkConflict=false;
const gradeLabel=g=>LOOT.grades[g-1].nameKo;
const bulkReason={empty:'선택한 조건에 판매할 장비가 없습니다.',select:'판매할 위치와 등급을 하나 이상 고르세요.',
  'gold-cap':'판매하면 금화 한도를 넘습니다 · 전부 판매하지 않았습니다 (부분 판매 없음).',character:'선택한 캐릭터가 바뀌었습니다.',
  forged:'미리보기와 현재 기록이 달라 판매하지 않았습니다 (변경 없음) · 다시 미리보기 해 주세요.',
  conflict:'다른 창에서 기록이 바뀌어 판매하지 않았습니다 (변경 없음) · 최신 기록을 다시 읽어 주세요.',
  weblocks:'이 브라우저에서 안전 잠금(Web Locks)을 쓸 수 없어 게스트 일괄 판매를 막았습니다 (변경 없음).'};
const skippedText=k=>'제외: 장착 '+k.equipped+' · 잠금 '+k.locked+' · 강화됨 '+k.ranked+' (강화된 장비는 개별 판매만) · 기본·고정 옵션 장비는 판매 대상 아님';
function bulkPanel(c){
  const p=bulkPending, q=p?.quote;
  const toggle=(id,label,on)=>'<button id="'+id+'" class="chip" aria-pressed="'+on+'"'+(p?' disabled':'')+'>'+label+'</button>';
  let html='<section id="bulk-sale" class="bulk" aria-labelledby="bulk-title"><h3 id="bulk-title">일괄 판매</h3>'+
    '<p class="rarity">기본: 가방의 '+gradeLabel(1)+' 등급만 · 창고와 높은 등급은 직접 골라야 포함됩니다 · 장착·잠금·강화된 장비와 기본·고정 옵션 장비는 항상 제외</p>'+
    '<div class="chips" role="group" aria-label="판매 위치">'+toggle('bulk-src-bag','가방',bulkSrc.includes('bag'))+toggle('bulk-src-storage','창고',bulkSrc.includes('storage'))+'</div>'+
    '<div class="chips" role="group" aria-label="판매 등급">'+BULK_GRADES.map(g=>toggle('bulk-g'+g,'<span class="rar r-g'+g+'">'+gradeLabel(g)+'</span> '+LOOT.grades[g-1].sale+'G',bulkGr.includes(g))).join('')+'</div>';
  if(bulkMsg)html+='<p class="enh-msg" role="status">'+esc(bulkMsg)+(bulkConflict?button('bulkReload','최신 기록 다시 읽기'):'')+'</p>';
  if(!q)return html+'<div class="row">'+button('bulkPreview','판매 목록 미리보기',true)+'</div></section>';
  const rare=q.items.filter(id=>(info(id)?.grade??0)>=3);
  const where=id=>c.storage.includes(id)?'창고':'가방';
  html+='<div id="bulk-preview" class="enh-confirm" role="alertdialog" aria-labelledby="bulk-sum"><p id="bulk-sum"><b>'+q.count+'개 판매 · +'+q.payout+'G</b> · 금화 '+q.goldBefore+' → '+(q.goldBefore+q.payout)+
    '<br>위치 '+q.sources.map(x=>x==='bag'?'가방':'창고').join('·')+' · 등급 '+q.grades.map(gradeLabel).join('·')+'<br>'+esc(skippedText(p.skipped))+'</p>'+
    '<ol id="bulk-list" class="bulk-list" aria-label="판매될 장비 '+q.count+'개" tabindex="0">'+q.items.map(id=>'<li data-id="'+esc(id)+'">'+nameSpan(id)+
      ' <small class="rar '+rarityClass(id)+'">'+esc(gradeName(id))+'</small> <small>'+where(id)+'</small> <b>+'+saleValue(id)+'G</b></li>').join('')+'</ol>';
  if(p.stage===2)html+='<p class="bulk-warn" role="alert"><b>두 번째 확인 · 레어·전설 '+rare.length+'개가 포함되어 있습니다:</b> '+rare.map(id=>esc(displayName(id))).join(', ')+
    '<br>판매하면 되돌릴 수 없습니다.</p><div class="row">'+button('bulkNo','취소 · 판매 안 함')+button('bulkYes2','최종 판매 확정 · '+q.count+'개 +'+q.payout+'G',true)+'</div>';
  else html+='<div class="row">'+button('bulkYes',(rare.length?'1차 확인 (레어·전설 포함) · ':'판매 확정 · ')+q.count+'개 +'+q.payout+'G',true)+button('bulkNo','취소')+'</div>';
  return html+'</div></section>';
}
function shopPage(c){
  const view=enhFor(c), all=[...c.bag,...c.storage].filter(id=>rankSlot(id));
  const order=id=>(c.equipped.includes(id)?0:c.bag.includes(id)?1:2);
  all.sort((a,b)=>order(a)-order(b)||rankOf(view,b)-rankOf(view,a));
  const rows=all.map(id=>{
    const lk=view?.locks.includes(id), w=c.equipped.includes(id)?'장착':c.bag.includes(id)?'가방':'창고';
    return '<button class="enh-link '+rarityClass(id)+'" data-goenh="'+esc(id)+'">'+icon(id)+'<span>'+nameSpan(id)+' <small class="rar '+rarityClass(id)+'">'+esc(gradeName(id))+'</small>'+
      '<small> '+w+(lk?' · 잠금':'')+'</small></span><small class="go">강화 ›</small></button>';
  }).join('');
  return '<h2>상점 · 강화</h2>'+
    (enhMsg?'<p class="enh-msg" role="status">'+esc(enhMsg)+(enhConflict?button('enhReload','최신 기록 다시 읽기'):'')+'</p>':'')+
    enhShopPanel(c,view)+
    '<section class="enh-pick" aria-labelledby="enh-pick-title"><h3 id="enh-pick-title">장비 강화 · 잠금</h3>'+
    '<p class="rarity">장비를 고르면 가방·창고의 실제 강화 화면이 열립니다 (안전 강화·위험 강화 확인, 잠금 전환).</p>'+
    (rows?'<div class="enh-links" role="list">'+rows+'</div>':'<p>강화할 수 있는 장비가 없습니다.</p>')+'</section>'+
    bulkPanel(c);
}
// ---- 0.1.36 drawer (☰): grouped navigation; legacy ids stay on the visible lobby / nav buttons, the drawer uses dr-*.
let drawerOpen=false, drawerNav=null, drawerPopSkip=false;
const DRAWER=[['홈·캐릭터',[['dr-home','home','로비 (홈)'],['dr-switch','people','캐릭터 선택']]],
  ['장비',[['dr-info','torso_leather','장비·가방'],['dr-storage','home','창고']]],
  ['성장',[['dr-skills','gs_basic','스킬 배치'],['dr-nodes','ring_copper','특성']]],
  ['상점',[['dr-shop','coin','상점·강화·일괄 판매']]],
  ['모험',[['dr-hunt','gs_basic','사냥터'],['dr-social','people','친구·1대1 연습']]]];
const DRAWER_TO={'dr-home':'lobby','dr-switch':'select','dr-info':'info','dr-storage':'storage','dr-skills':'skills','dr-nodes':'nodes',
  'dr-shop':'shop','dr-hunt':'maps','dr-social':'social'};
const drawerCurrent=()=>page==='info'?(inStorage?'dr-storage':'dr-info'):page==='forest'?'dr-hunt':
  Object.keys(DRAWER_TO).find(k=>DRAWER_TO[k]===page);
function drawerHtml(){
  const cur=drawerCurrent();
  return '<div id="drawer" class="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title"'+(drawerOpen?'':' hidden')+'>'+
    '<button id="drawerScrim" class="drawer-scrim" tabindex="-1" aria-label="메뉴 닫기"></button>'+
    '<div class="drawer-panel"><div class="drawer-head"><strong id="drawer-title">메뉴</strong><button id="drawerClose" aria-label="메뉴 닫기">✕</button></div>'+
    DRAWER.map(([title,list])=>'<div class="drawer-group" role="group" aria-label="'+title+'"><small aria-hidden="true">'+title+'</small>'+
      list.map(([id,ic,label])=>'<button id="'+id+'"'+(id===cur?' aria-current="page"':'')+'>'+icon(ic)+'<span>'+label+'</span></button>').join('')+'</div>').join('')+
    '<small class="drawer-ver">로비 '+UI_RELEASE+' · 사냥 엔진 '+esc(VERSION)+'</small></div></div>';
}
function applyDrawer(){
  const d=$('drawer');
  if(!d)return;
  d.hidden=!drawerOpen;
  for(const el of document.querySelectorAll('article .scene,.game .profile,.game .content,.game nav'))el.inert=drawerOpen;
  $('menu')?.setAttribute('aria-expanded',String(drawerOpen));
}
const drawerFocusables=()=>[...document.querySelectorAll('#drawer .drawer-panel button:not([disabled])')];
function openDrawer(){
  if(drawerOpen||!$('drawer'))return;
  drawerOpen=true;
  history.pushState({...history.state,drawer:true},'');
  applyDrawer();
  ($(drawerCurrent())??drawerFocusables()[0])?.focus();
}
function closeDrawer(){
  if(!drawerOpen)return;
  drawerOpen=false;applyDrawer();
  if(history.state?.drawer){drawerPopSkip=true;history.back()}
  $('menu')?.focus();
}
// Navigation from the drawer: pop its own history entry first, then go (popstate below runs `go`).
function drawerGo(target){
  drawerOpen=false;applyDrawer();
  if(history.state?.drawer){drawerNav=target;history.back()}
  else void go(target);
}
async function go(next){
  const s=session;
  if(!active(s)||!s.roster||frame||saving)return;
  if(next==='skills'||next==='nodes'){
    if(page===next)return;
    saving=true;
    try{if(!await flush(s)||!active(s)||frame)return}finally{saving=false}
    render(next);return;
  }
  if(next==='storage'||next==='info'){
    if(page!=='info')render('info');
    inStorage=next==='storage';focusItem=null;detailOpen=false;detailKey=null;enhPending=null;
    render();return;
  }
  render(next);
}
// 상세보기 state: collapsed by default; kept only while the same item stays selected in the same tab.
let detailOpen=false, detailKey=null;
// 0.1.38 compact icon inventory: 7 equipped slots on top, filter chips, square icon grid (rarity border, +rank, equipped /
// locked markers; names only in aria-label / title), and a compact lower sheet: head, own options, quick loadout deltas,
// enhancement, pinned actions. 상세보기 (#details) alone expands the full comparison.
let invFilter='all';
const FILTER_LABEL={all:'전체',weapon:'무기',armor:'방어구',jewel:'장신구'};
// Short labels of the quick deltas (same keys as effRows; v2 weapons: 'special' = actual auto special, 'cdr' = manual skill only).
const quickLabel={attack:'공격',rate:'초당 공격',interval:'공격 간격',special:'특수 쿨',cdr:'스킬 쿨감%',charge:'충전',leech:'흡혈%',hp:'체력',def:'방어',speed:'이속%',range:'사거리',knock:'넉백'};
const quickLabelV2={special:'자동 특수 쿨',cdr:'스킬 쿨감%'};
const itemLabel=(c,id,view,where)=>{
  const r=rankOf(view,id), lk=!!view?.locks.includes(id);
  return slotLabel[slotOf(id)]+' · '+(isInstance(id)?nameOf(id).replace(/ #[0-9a-z]+$/i,''):nameOf(id))+(r?' +'+r:'')+' · '+gradeName(id)+
    (c.equipped.includes(id)?' · 장착 중':'')+(lk?' · 잠금':'')+(where?' · '+where:'');
};
function quickDeltas(c,item,current,worn){
  if(worn)return '<p class="quick none">장착 중 · 현재 능력치에 반영되어 있습니다</p>';
  if(!catalog)return '<p class="quick none">능력치 정보를 불러오는 중입니다</p>';
  const d=loadoutDeltas(c,item,catalog,enhFor(c)?.ranks);
  if(!d)return '';
  const v2=c.equipped.concat(item).some(id=>slotOf(id)==='weapon'&&info(id)?.version===2);
  const head='<span class="quick-h">'+(current?esc(displayName(current))+' 대신 장착 시':'빈 칸에 장착 시')+'</span>';
  if(!d.rows.length)return '<p class="quick" aria-label="장착 시 변화">'+head+'<span class="q">능력치 변화 없음</span></p>';
  return '<p class="quick" aria-label="장착 시 전체 능력치 변화">'+head+d.rows.map(r=>{
    const label=v2&&quickLabelV2[r.key]||quickLabel[r.key];
    return '<span class="q '+(r.better?'up':'down')+'">'+esc(label)+' <b>'+(r.delta>0?'+':'−')+num(Math.abs(r.delta))+'</b><span class="sr"> ('+num(r.from)+' → '+num(r.to)+', '+(r.better?'좋아짐':'나빠짐')+')</span></span>';
  }).join('')+'</p>';
}
function inventory(c){
  const all=inStorage?c.storage:c.bag;
  if(!all.includes(focusItem))focusItem=null;
  const list=filterItems(all,invFilter);
  const item=focusItem, owned=!!item, worn=owned&&c.equipped.includes(item);
  const key=owned?(inStorage?'s|':'b|')+item:null;
  if(key!==detailKey){detailOpen=false;detailKey=key}
  const slot=owned?slotOf(item):null, current=slot?c.equipped.find(id=>slotOf(id)===slot):undefined;
  const view=enhFor(c), locked=owned&&!!view?.locks.includes(item);
  // Only truly equipped items fill a slot. The slot the selected item would replace is outlined (.vs).
  const cells=SLOTS.map(([k,label])=>{
    const id=c.equipped.find(x=>slotOf(x)===k);
    if(!id)return '<button disabled class="slot empty'+(slot===k?' vs':'')+'" aria-label="'+label+' 비어 있음" title="'+label+' 비어 있음">'+icon(slotIcon[k])+'<span>'+label+'</span></button>';
    const r=rankOf(view,id), lab=itemLabel(c,id,view);
    return '<button data-item="'+esc(id)+'" class="slot worn '+rarityClass(id)+(slot===k&&id!==item?' vs':'')+'" aria-pressed="'+(id===item)+'" aria-label="'+esc(lab)+'" title="'+esc(lab)+'">'+
      icon(id)+(r?'<b class="rk">+'+r+'</b>':'')+(view?.locks.includes(id)?lockIcon:'')+'<span>'+label+'</span></button>';
  });
  const tiles=list.map(id=>{
    const on=c.equipped.includes(id), lk=!!view?.locks.includes(id), r=rankOf(view,id), lab=itemLabel(c,id,view,inStorage?'창고':'가방');
    return '<button data-item="'+esc(id)+'" aria-pressed="'+(id===item)+'" class="tile '+rarityClass(id)+(on?' worn':'')+(lk?' locked':'')+'" aria-label="'+esc(lab)+'" title="'+esc(lab)+'">'+
      icon(id)+(r?'<b class="rk">+'+r+'</b>':'')+(lk?lockIcon:'')+(on?'<small class="eq">장착</small>':'')+'</button>';
  });
  const price=owned?saleValue(item):0, confirm=selling===item;
  const sale=!price||worn?'':locked?'<button disabled>판매 불가 · 잠금</button>':saleCapped(c,item)?'<button disabled>금화 한도</button>':
    '<button id="sell" class="'+(confirm?'primary':'')+'" aria-label="'+(confirm?'판매 확정 · '+price+' 골드 받기':'판매 '+price+' 골드 (한 번 더 눌러 확정)')+'">'+(confirm?'판매 확정 +'+price+'G':'판매 '+price+'G')+'</button>';
  const roomBag=c.bag.length<BAG_LIMIT, roomStore=c.storage.length<STORAGE_LIMIT;
  // 0.1.36 unequip: a nonweapon leaves its slot; a weapon only switches to the owned class starter (never weaponless).
  const um=worn?unequipMode(c,item):null, starterName=nameOf(STARTER[c.job]);
  const off=um==='slot'?button('unequip','장착 해제'):um==='starter'?'<button id="unequip" aria-label="'+esc(starterName)+'으로 교체 (무기 해제)">'+esc(starterName)+'으로 교체</button>':
    um==='starter-storage'?'<button disabled>'+esc(starterName)+' 창고에 있음</button>':
    um==='starter-missing'?'<button disabled>'+esc(starterName)+' 없음</button>':'';
  const lockBtn=owned?lockButton(c,item,locked):'';
  const actions=inStorage?(roomBag?button('move','가방으로',true):'<button disabled>가방 가득</button>')+sale+lockBtn:
    worn?off+lockBtn:
    button('equip',current?'교체':'장착',true)+(roomStore?button('move','창고로'):'<button disabled>창고 가득</button>')+sale+lockBtn;
  const note=worn?'<small class="act-note">장착 중 · 보관·판매하려면 먼저 해제</small>':
    owned&&um==='starter-storage'?'<small class="act-note">'+esc(starterName)+'을 가방으로 찾은 뒤 교체할 수 있습니다</small>':'';
  const empty=!all.length?'<div class="detail inv-empty">'+(inStorage?'창고가 비어 있습니다.<br>가방에서 미장착 장비를 골라 맡기세요.':'가방이 비어 있습니다.')+'</div>':
    !list.length?'<div class="detail inv-empty">'+FILTER_LABEL[invFilter]+' 장비가 없습니다.</div>':'';
  let sheet='';
  if(owned){
    let more='';
    if(detailOpen){
      const rows=compareRows(c,item);
      const where=worn?'장착 중':inStorage?'창고 보관 중 · 가방으로 찾은 뒤 장착할 수 있습니다':'가방 · 미장착';
      const info2=catalog?.stats[baseOf(item)]?.description;
      const options=isInstance(item)?(current&&current!==item?optionSummary(item,current):''):
        items[item].rarity!=='common'?'<p class="opts">고정 옵션 장비 · 더 이상 나오지 않지만 보유분은 그대로</p>':'';
      more='<p class="state">'+where+'</p>'+options+(info2?'<p class="desc">'+esc(info2)+'</p>':'')+baseLine(item)+
        '<p class="vs">현재 <b>'+(current?nameSpan(current):'빈칸')+'</b> → 선택 <b>'+nameSpan(item)+'</b> · 전체 능력치 비교</p>'+
        (rows?'<table class="cmp"><thead><tr><th scope="col">능력치</th><th scope="col">현재</th><th scope="col">선택 시</th><th scope="col">차이</th></tr></thead><tbody>'+
          rows+'</tbody></table>':'<p class="values">능력치 정보를 불러올 수 없습니다.</p>');
    }
    const opts=ownOptions(item);
    sheet='<section id="item-sheet" class="pack inv-sheet'+(detailOpen?' open':'')+'" aria-labelledby="sheet-title"><div class="detail">'+
      '<div class="sheet-head"><strong id="sheet-title"><span class="sheet-ic '+rarityClass(item)+'">'+icon(item)+'</span><span class="sheet-slot">'+esc(slotLabel[slot])+' · </span>'+nameSpan(item)+
      ' <small class="rar '+rarityClass(item)+'">'+esc(gradeName(item))+'</small>'+(worn?' <small class="badge">장착</small>':'')+(locked?lockIcon+'<span class="sr">잠금</span>':'')+
      '<span class="sr"> · 선택한 장비</span></strong>'+
      '<button id="details" class="more-toggle" aria-expanded="'+detailOpen+'" aria-controls="item-more">'+(detailOpen?'상세 닫기':'상세보기')+'</button>'+
      '<button id="sheetClose" class="sheet-close" aria-label="선택 닫기">✕</button></div>'+
      '<div class="sheet-body">'+(opts?'<div class="sheet-opts" aria-label="추가 옵션">'+opts+'</div>':'')+quickDeltas(c,item,current,worn)+enhanceLine(c,item,view,locked)+
      '<div id="item-more" class="more" role="region" aria-label="상세 비교" tabindex="0"'+(detailOpen?'':' hidden')+'>'+more+'</div></div>'+
      '<div class="row sheet-actions">'+actions+note+'</div></div></section>';
  }
  const counts=Object.fromEntries(INV_FILTERS.map(f=>[f,filterItems(all,f).length]));
  return `<div class="inv-body"><div class="rack" role="group" aria-label="장착 장비">${cells.join('')}</div><div class="pack">
    <div class="row inv-tabs"><button id="bag" aria-pressed="${!inStorage}">가방 ${c.bag.length}/${BAG_LIMIT}</button>
    <button id="storage" aria-pressed="${inStorage}">창고 ${c.storage.length}/${STORAGE_LIMIT}</button>
    ${ENHANCE_ACTIONS?`<button id="enhShop" aria-expanded="${enhShop}" aria-controls="enh-shop">강화석 ${view?.stones??0}</button>`:''}</div>
    <div class="chips inv-filter" role="group" aria-label="장비 분류">${INV_FILTERS.map(f=>`<button id="inv-f-${f}" class="chip" aria-pressed="${invFilter===f}">${FILTER_LABEL[f]} <small>${counts[f]}</small></button>`).join('')}</div>
    ${enhMsg?`<p class="enh-msg" role="status">${esc(enhMsg)}${enhConflict?button('enhReload','최신 기록 다시 읽기'):''}</p>`:''}
    ${ENHANCE_ACTIONS&&enhShop?enhShopPanel(c,view):''}
    ${list.length?`<div class="grid icons" role="group" aria-label="${inStorage?'창고':'가방'} 장비 ${list.length}개${invFilter==='all'?'':' · '+FILTER_LABEL[invFilter]}">${tiles.join('')}</div>`:''}${empty}
    </div></div>${sheet}`;
}

const pct=v=>(Math.round(v*10000)/100)+'%';
const dropFallback={goblin_melee:['torso_leather','pants_leather','shoes_leather'],
  goblin_archer:['shoes_leather','necklace_fang'],goblin_mage:['earring_green','ring_copper','necklace_fang']};
function forestDrops(c){
  const monsters=[['goblin_melee','melee','전사'],['goblin_archer','archer','궁수'],['goblin_mage','mage','마법사']];
  const rows=monsters.map(([cid,art,title])=>{
    const list=catalog?catalog.drops.filter(d=>d.creature===cid).map(d=>esc(nameOf(d.gear))+' '+pct(d.chance)):
      dropFallback[cid].map(id=>esc(nameOf(id)));
    return `<div class="drop"><img alt="" src="art/goblin_${art}_south_idle.png"><div>고블린 ${title}<p>${list.join(' · ')}</p></div></div>`;
  }).join('');
  // 0.1.24: new drops are v2 (option lines = grade, 1/2/3/4). Already acquired v1 weapons keep 2/3/4/5.
  const grades=LOOT.grades.map(g=>'<span class="rar r-g'+g.grade+'">'+g.nameKo+'</span> '+pct(g.weight/10000)+' · 옵션 '+(LOOT_V2.issue?g.grade:g.affixes)+'개').join(' / ')+
    (LOOT_V2.issue?'<br>이전에 얻은 무기는 옵션 '+LOOT.grades.map(g=>g.affixes).join('/')+'개 그대로 유지':'');
  const kind=c?.job==='gun'?'총':'대검';
  // 0.1.30: armor/accessories are randomized v3 (no fixed drops, no fixed-option variants). Numbers from V3_DROP.
  const v3=V3_DROP, w=v3.repeatWeights.reduce((n,x)=>n+x,0);
  const v3grades=LOOT.grades.map((g,i)=>'<span class="rar r-g'+g.grade+'">'+g.nameKo+'</span> '+pct(v3.repeatWeights[i]/w)+' · 옵션 '+g.grade+'개').join(' / ');
  const v3opts=Object.values(V3_LABELS).join('·');
  return '<b>무기 · '+esc(kind)+' 전용 무작위 장비</b>'+
    '<p class="rarity">전투 10초 이후 처치마다 '+pct(LOOT.dropPpm/1e6)+' · 획득하면 다시 10초 · 실패해도 대기 없음 · 직업 무기만</p>'+
    '<p class="rarity">'+grades+'</p>'+
    '<p class="rarity">가방 '+BAG_LIMIT+' · 창고 '+STORAGE_LIMIT+' · 가방이 차면 창고로, 둘 다 차면 장비 획득이 멈춥니다(버리지 않음). 기본 무기·고정 옵션 장비는 더 이상 나오지 않고 보유분은 그대로입니다.</p>'+
    '<b>방어구·장신구 · 모든 직업 공용 무작위 장비</b>'+
    '<p class="rarity">아직 없는 부위의 첫 장비: 몬스터별 확률로 <span class="rar r-g1">'+LOOT.grades[v3.firstGrade-1].nameKo+'</span> 무작위 장비 (옵션 '+v3.firstGrade+'개)</p>'+rows+
    '<p class="rarity">'+(catalog?.pity?catalog.pity+'번 연속 실패하면 아직 없는 부위 1개 보장 · ':'')+
    '같은 부위의 기본·고정 옵션·무작위 장비 중 하나라도 있으면 첫 장비는 다시 나오지 않습니다 · 해당 몬스터 부위를 모두 모은 뒤에는 보장 대신 소량 금화</p>'+
    '<p class="rarity">추가 무작위 장비: 처치마다 '+pct(v3.repeatPpm/1e6)+' · 6개 부위 중 무작위 · 옵션('+esc(v3opts)+') 개수 = 등급</p>'+
    '<p class="rarity">'+v3grades+'</p>'+enhanceGuide();
}
// Published ENHANCE (manifest enhance031) + the unchanged 0.1.32 safe writer + the 0.1.35 risk writer (lobby 가방·창고).
// The guide states only what is real: exact odds and direct costs from ENHANCE.riskTable.
function enhanceGuide(){
  const e=ENHANCE, p=e.proposal, cost=x=>x.gold.map((g,i)=>'+'+(i+1)+' '+g+'G·강화석 '+x.stones[i]).join(' / ');
  const risk=t=>t.odds.map((o,i)=>'+'+(t.from+i+1)+' '+o.join('/')+'% '+t.gold[i]+'G·'+t.stones[i]+'개').join(' · ');
  return '<b>장비 강화 · '+esc(ENHANCE_RELEASE)+(ENHANCE_ACTIONS?' (가방·창고에서 강화)':' (읽기 전용)')+'</b>'+
    '<p class="rarity">안전 강화: 성공 100% · 하락·파괴 없음 · 무기·방어구 최대 +'+e.maxRank+' · 1대1 연습에는 적용되지 않음</p>'+
    '<p class="rarity">위험 강화(성공/유지/파괴, 결과와 관계없이 비용 소모, 파괴 시 장비 영구 소멸 · 무작위 장비만, 장착·잠금·기본·고정 옵션 장비 불가): 무작위 무기 '+risk(e.riskTable.weapon)+
    ' / 무작위 장신구 '+risk(e.riskTable.jewel)+'</p>'+
    '<p class="rarity">무기: 기본 무기 피해 누적 '+e.weaponPct.slice(1).map((v,i)=>'+'+(i+1)+' '+v+'%').join(' / ')+' (단계별 합산이 아닌 해당 단계의 총량, 한도 +'+e.caps.weapon+') · 상의·바지·신발: 단계마다 최대 체력 +'+e.armorHp+
    ' (각 +'+e.caps.torso+', 합계 최대 +'+e.armorCap+')</p><p class="rarity">장신구(각 +'+e.caps.neck+', 단계마다 누적): 목걸이 최대 체력 +'+e.jewelHp.neck+' · 귀걸이 방어 +'+e.jewelDef.ears+'·최대 체력 +'+e.jewelHp.ears+
    ' · 반지 공격 +장착 무기 기본 피해÷'+e.ringDiv+'(대검 +'+num(ringBonus(3,1))+', 총 +'+num(ringBonus(2,1))+')·최대 체력 +'+e.jewelHp.ring+' · 장신구 체력 합계 최대 +'+e.jewelCap+' (방어구와 별도)</p>'+
    '<p class="rarity">안전 강화 비용 무기 '+cost(p.weapon)+' · 방어구 '+cost(p.armor)+' · 강화석은 가방의 강화석 상점에서 금화 '+ENH_SHOP.price+'G에 구매 (드롭 없음)</p>'+
    '<p class="rarity">초과 방어(사냥 전용): 방어가 받는 피해보다 높아 더 깎을 수 없는 부분이 추가 경감으로 바뀜 · 예: 방어 4 → 피해1 '+bpsPct(defenseOverflowBps(1,4))+' · 피해2 '+bpsPct(defenseOverflowBps(2,4))+
    ' (항상 50% 미만, 수호태세 후 적용, 완벽 막기·1대1 연습 제외, 완전히 막아도 피격 무적 시간은 그대로)</p>';
}

// 0.1.20 skills guide: from the compiled SKILLS table (equal to the Unity manifest), for the actually worn weapon.
function forestSkills(c){
  const weapon=c?.equipped?.find(id=>slotOf(id)==='weapon');
  const kind=weapon?(baseOf(weapon)==='gun_basic'?'gun':'greatsword'):(c?.job==='gun'?'gun':'greatsword');
  const cdr=(catalog&&c&&loadout(c,c.equipped,catalog)?.cdr)||0;
  const level=c?.level??1;
  const layout=snapshot(session.base,c.characterId)[kind==='gun'?'pveGun':'pveSword']||'1234';
  const rows=skillsFor(kind).map(s=>{
    const open=level>=s.level, cd=skillCooldown(s.cooldown,cdr);
    const hits=s.role==='guard'?'막기 '+num(s.duration)+'초 · 받는 피해 절반(최소 1) · 첫 '+num(RIPOSTE.perfect)+'초 정면 근접 1회 무효 → '+
        num(RIPOSTE.window)+'초 안에 다시 누르면 반격 '+num(RIPOSTE.mult)+'배 최대 '+RIPOSTE.cap+'명 (자동 반격·추가 무적 없음)':
      s.role==='dodge'?num(s.move)+'m 회피 · 공격·무적 없음 · 이동 스킬 사용 후 '+num(MOBILITY_LOCK)+'초 이동 잠금 공유':
      s.kind==='gun'?(s.events.length>1?s.events.length+'발 × ':'')+'피해 '+num(s.mult)+'배 · 탄마다 '+s.cap+'명':
      (s.events.length>1?s.events.length+'회 × ':'')+'피해 '+num(s.mult)+'배 · 최대 '+s.cap+'명';
    return '<p class="rarity"><b>['+(SKILL_KEYS[layout.indexOf(String(s.slot))]||'미배치')+'] '+esc(s.nameKo)+'</b> · Lv.'+s.level+' '+(open?'사용 가능':'잠김')+
      ' · 쿨다운 '+num(cd)+'초'+(cdr?' (기본 '+num(s.cooldown)+'초, -'+cdr+'%)':'')+' · '+hits+'<br>'+esc(s.descKo)+'</p>';
  }).join('');
  return '<b>스킬 · '+(kind==='gun'?'총':'대검')+' · 사냥(PvE) (장착 무기 기준 · 레벨 '+level+')</b>'+
    '<p class="rarity">공격 스킬은 레벨 1·3·5, 방어 스킬은 레벨 1에 습득 · 휴대폰은 왼쪽 아래 큰 4번 버튼과 그 위·오른쪽 스킬 버튼, PC는 Q R F G 또는 1 2 3 4 · 균열참·낙성격은 짧게 눌러 가까이, 0.5초 이상 눌러 최대 거리까지 충전합니다. 놓는 순간 이동 방향으로, 정지 중에는 바라보는 방향으로 발동합니다 · '+
    '이탈사격·속사·관통격은 누르는 동안 고정 조준선으로 방향만 맞추고 놓을 때 발사합니다 (충전·위력 증가 없음, 오래 눌러도 자동 발사 없음) · '+
    '안전지대에서는 사용 불가 · 시전 중과 끝난 뒤 0.35초는 기본 공격과 다른 스킬이 멈춤</p>'+rows+
    '<p class="rarity">피해 = (무기 피해 + 공격) × 배율 · 흡혈·처치 보상은 기본 공격과 같음 · '+(weapon&&info(weapon)?.version===2?
      '스킬 쿨타임 옵션(v2 무기)은 스킬에만 적용되고 자동 특수 쿨다운에는 적용되지 않음 · ':'특수/스킬 쿨다운 옵션은 특수 공격과 스킬 모두에 같은 비율로 적용 · ')+
    '청록 막대(자동 특수 충전)는 기존 특수 공격 전용이며 스킬은 충전을 쓰지 않습니다 · 무기 종류를 바꾸면 그 무기의 스킬로 바뀌고 쿨다운은 이어집니다</p>'+
    '<p class="rarity">위 범위·인원·피해는 사냥(PvE) 기준입니다 · 1대1 연습(PvP)은 서버의 정규화된 연습 수치로 판정하므로 같지 않습니다</p>';
}

// 0.1.38 skill registration: four fixed slot cards (Q R F G; G = the large fourth slot), a learned-skill icon grid and the
// selected skill's actual data. Tap a skill then a slot to place it (the same skill elsewhere becomes blank = a move), or tap
// a slot to inspect it, then a skill to replace it / 비우기 to clear it. Draft only: nothing is written until 배치 저장.
// Same persisted entry ({pveSword,pveGun,pvpSword,pvpGun}, '' = default '1234'), same savePresets CAS, same lock rule.
let draft, mode, weaponTab, physical=null, pickSkill=null, expected, saving=false;
const presetKey=()=>mode+weaponTab;
const presetKind=()=>weaponTab==='Sword'?'greatsword':'gun';
const presetSkills=()=>skillsFor(presetKind());
const SLOT_KEY=['Q','R','F','G'];
const roleLabel={attack:'공격',guard:'방어',dodge:'회피'};
// Actual numbers of the compiled SKILLS table (PvE), short rows only.
function skillFacts(s){
  if(s.role==='guard')return [['막기',num(s.duration)+'초'],['받는 피해','절반 (최소 1)'],['완벽 막기','첫 '+num(RIPOSTE.perfect)+'초 정면 근접 1회 무효'],
    ['반격',num(RIPOSTE.window)+'초 안에 다시 · '+num(RIPOSTE.mult)+'배 최대 '+RIPOSTE.cap+'명']];
  if(s.role==='dodge')return [['회피 거리',num(s.move)+'m'],['효과','공격·무적 없음'],['이동 잠금',num(MOBILITY_LOCK)+'초 (이탈사격과 공유)']];
  const f=[];
  if(s.radius)f.push(['범위','반경 '+num(s.radius)+'m']);
  if(s.move>0)f.push(['돌진·도약','최대 '+num(s.move)+'m (충전)']);
  if(s.move<0)f.push(['후퇴',num(-s.move)+'m']);
  if(s.walk)f.push(['이동','시전 중 속도 '+num(s.walk*100)+'%']);
  f.push(['타격',(s.events.length>1?s.events.length+(s.kind==='gun'?'발':'회')+' × ':'')+'피해 '+num(s.mult)+'배']);
  f.push(['대상',s.cap===-1?(s.kind==='gun'?'선 안의 모든 적 관통':'범위 안 모든 적'):s.kind==='gun'?'탄마다 '+s.cap+'명 관통':'최대 '+s.cap+'명']);
  return f;
}
function skillDetail(c,s,layout,ok){
  const where=layout.indexOf(String(s.slot)), worn=c.equipped.find(id=>slotOf(id)==='weapon');
  const wornKind=worn?(baseOf(worn)==='gun_basic'?'gun':'greatsword'):c.job==='gun'?'gun':'greatsword';
  const cdr=mode==='pve'&&wornKind===s.kind&&catalog?(loadout(c,c.equipped,catalog)?.cdr||0):0;
  const locked=mode==='pve'&&s.level>c.level;
  const rows=[['역할',roleLabel[s.role]],['쿨다운',num(skillCooldown(s.cooldown,cdr))+'초'+(cdr?' (기본 '+num(s.cooldown)+'초 · 무기 -'+cdr+'%)':'')],
    ['습득',mode==='pvp'?'연습 기본 (레벨 무관)':'Lv.'+s.level+(locked?' · 잠김 (현재 Lv.'+c.level+')':' · 사용 가능')],
    ['등록',where>=0?SLOT_KEY[where]+' 슬롯':'미등록'],...skillFacts(s)];
  return '<section id="skill-detail" class="skill-detail" aria-labelledby="skill-detail-title" aria-live="polite"><div class="sd-head"><span class="sk-ic">'+skillIcon(s.id)+'</span>'+
    '<h3 id="skill-detail-title">'+esc(s.nameKo)+'</h3><small class="role role-'+s.role+'">'+roleLabel[s.role]+'</small></div>'+
    '<dl>'+rows.map(([k,v])=>'<div><dt>'+esc(k)+'</dt><dd>'+esc(v)+'</dd></div>').join('')+'</dl>'+
    '<p class="sd-desc">'+esc(s.descKo)+'</p>'+(mode==='pvp'?'<p class="sd-note">수치는 사냥(PvE) 기준 · 1대1 연습은 서버의 정규화된 수치로 판정</p>':'')+
    (!ok(String(s.slot))?'<p class="sd-note">Lv.'+s.level+'에 습득 · 사냥(PvE)에는 아직 배치할 수 없습니다</p>':'')+'</section>';
}
function presetMenu(c){
  const list=presetSkills(), key=presetKey(), layout=draft[key]||'1234';
  const ok=d=>skillAllowed(presetKind(),mode,c.level,d);
  const saved=snapshot(expected,c.characterId), changed=layoutKeys.some(k=>draft[k]!==saved[k]);
  const tab=(id,label,on)=>'<button id="'+id+'" aria-pressed="'+on+'">'+label+'</button>';
  const cards=[...layout].map((d,i)=>{
    const a=list[d-1], locked=a&&mode==='pve'&&a.level>c.level, on=physical===i;
    const lab=SLOT_KEY[i]+' / '+(i+1)+' 슬롯'+(i===3?' (큰 버튼)':'')+': '+(a?a.nameKo+(locked?' · 잠김':''):'빈칸')+(on?' · 선택됨':'')+(pickSkill?' · 눌러서 여기에 배치':'');
    return '<button id="slot'+i+'" class="sk-slot'+(i===3?' big':'')+(a?'':' blank')+(pickSkill?' target':'')+'" aria-pressed="'+on+'" aria-label="'+esc(lab)+'" title="'+esc(lab)+'">'+
      '<b class="key">'+SLOT_KEY[i]+'</b>'+(a?skillIcon(a.id):'<span class="sk-none" aria-hidden="true"></span>')+
      '<small>'+(a?esc(a.nameKo):'빈칸')+(locked?' · 잠김':'')+'</small></button>';
  }).join('');
  const grid=list.map(a=>{
    const d=String(a.slot), allowed=ok(d), at=layout.indexOf(d);
    const lab=a.nameKo+' · '+roleLabel[a.role]+' · '+(mode==='pvp'?'연습 기본':'Lv.'+a.level+(allowed?' 습득':' 잠김'))+(at>=0?' · '+SLOT_KEY[at]+' 슬롯에 등록':' · 미등록');
    return '<button id="set'+d+'" class="sk-tile'+(allowed?'':' locked')+'" aria-pressed="'+(pickSkill===d)+'" aria-label="'+esc(lab)+'" title="'+esc(lab)+'">'+
      skillIcon(a.id)+(at>=0?'<b class="at">'+SLOT_KEY[at]+'</b>':'')+(allowed?'':lockIcon)+
      '<small>'+esc(a.nameKo)+'</small><small class="lv">'+(mode==='pvp'?'연습':allowed?roleLabel[a.role]:'Lv.'+a.level)+'</small></button>';
  }).join('');
  const inspect=pickSkill?list[pickSkill-1]:physical!==null&&layout[physical]!=='0'?list[layout[physical]-1]:null;
  const hint=pickSkill?(ok(pickSkill)?esc(list[pickSkill-1].nameKo)+' 선택 · 넣을 슬롯(Q R F G)을 누르세요':'잠긴 스킬 · 사냥(PvE)에는 배치할 수 없습니다'):
    physical!==null?SLOT_KEY[physical]+' 슬롯 선택 · 넣을 스킬을 누르거나 비우세요':'스킬을 누른 뒤 넣을 슬롯을 누르세요 · 슬롯을 누르면 등록된 스킬을 봅니다';
  return '<h2>스킬 배치 · Lv.'+c.level+'</h2>'+
    '<div class="pair sk-tabs">'+tab('pve','PvE 사냥',mode==='pve')+tab('pvp','PvP 연습',mode==='pvp')+
    tab('Sword','대검',weaponTab==='Sword')+tab('Gun','총',weaponTab==='Gun')+'</div>'+
    (mode==='pvp'?'<small class="sk-mode">1대1 연습용 · 레벨 제한 없음 · 저장한 배치가 소셜 › 1대1 연습에 적용</small>':
      '<small class="sk-mode">사냥용 · 잠긴 스킬은 습득 레벨부터 배치 · 기본 배치의 잠긴 스킬은 편집 시 빈칸</small>')+
    '<div class="sk-bar"><div class="sk-slots" role="group" aria-label="등록 슬롯 Q R F G">'+cards+'</div>'+
    '<p class="sk-hint" role="status">'+hint+(changed?' · <em>저장 전 변경 있음</em>':'')+'</p></div>'+
    '<div class="sk-grid" role="group" aria-label="'+(weaponTab==='Sword'?'대검':'총')+' 스킬">'+grid+'</div>'+
    (inspect?skillDetail(c,inspect,layout,ok):'')+
    '<div class="sk-actions">'+
      '<button id="set0"'+(physical===null||layout[physical]==='0'?' disabled':'')+'>'+(physical===null?'슬롯 비우기':SLOT_KEY[physical]+' 슬롯 비우기')+'</button>'+
      button('defaults','이 탭 기본 배치')+
      '<button id="skillsCancel"'+(changed?'':' disabled')+'>변경 취소</button>'+
      '<button id="saveSkills" class="primary"'+(changed?'':' disabled')+'>'+(changed?'배치 저장':'저장됨')+'</button></div>';
}
async function editSkills(s,id){
  const key=presetKey(), c=selected(s);
  const ok=d=>skillAllowed(presetKind(),mode,c.level,d);
  const place=(i,d)=>{const next=placeSkill(draft[key],i,d,ok);if(next!==null)draft[key]=next};
  if(id==='pve'||id==='pvp'){mode=id;pickSkill=null;physical=null}
  else if(id==='Gun'||id==='Sword'){weaponTab=id;pickSkill=null;physical=null}
  else if(/^slot[0-3]$/.test(id)){
    const i=Number(id.at(-1));
    if(pickSkill&&ok(pickSkill)){place(i,pickSkill);pickSkill=null;physical=i}
    else{pickSkill=null;physical=physical===i?null:i}
  }
  else if(/^set[1-4]$/.test(id)){
    const d=id.at(-1);
    if(physical!==null&&ok(d))place(physical,d);
    else{physical=null;pickSkill=pickSkill===d?null:d}
  }
  else if(id==='set0'){if(physical===null)return;place(physical,'0')}
  else if(id==='defaults'){draft[key]='';pickSkill=null;physical=null}
  else if(id==='skillsCancel'){draft={...snapshot(expected,c.characterId)};pickSkill=null;physical=null}
  else if(id==='saveSkills'){
    saving=true;
    try{
      if(!await flush(s)||!active(s))return;
      if(!await commit(s,s.roster,null,{expected,id:c.characterId,entry:{...draft}}))return;
      if(!active(s))return;
      notice='스킬 배치를 저장했습니다.';
      if(page==='skills')render('lobby');
    }finally{saving=false;if(active(s))status()}
    return;
  }else return;
  skillsRender(id);
}
function skillsRender(id){
  const top=document.querySelector('.content')?.scrollTop;
  render();
  const ct=document.querySelector('.content');
  if(ct&&top!=null)ct.scrollTop=top;
  const el=id&&$(id);
  (el&&!el.disabled?el:$('slot0'))?.focus?.({preventScroll:true});
}

// ---- 0.1.25 특성 (passive nodes): lobby-only draft, saved only by the explicit button --------------------
const skillName=id=>SKILLS.find(s=>s.id===id).nameKo;
const BRANCHES={sword:[['destruction','파괴'],['frenzy','광폭'],['ward','수호']],gun:[['burst','연사'],['pierce','관통'],['survival','생존']]};
// [label, unit]: % = percent of that skill's own damage/value, flat = flat points, %p = percentage points, cd = cooldown -%.
const NODE_STATS={
  riftDamage:[skillName('rift_cleave')+' 피해','%'], leapDamage:[skillName('star_fall')+' 피해','%'],
  whirlDamage:[skillName('whirl_cut')+' 피해','%'], riftTravel:[skillName('rift_cleave')+' 돌진 거리','%','이동 거리만 · 타격 범위·쿨다운 그대로'],
  hpFlat:['최대 체력','flat','합계 최대 +'+CAPS.hpFlat], blockPP:[skillName('guard_stance')+' 받는 피해 감소','%p','기본 50%에 더함'],
  riposteDamage:[RIPOSTE.nameKo+' 피해','%'], rapidDamage:[skillName('rapid_fire')+' 피해','%'],
  breakDamage:[skillName('break_shot')+' 피해','%'], pierceDamage:[skillName('pierce_shot')+' 피해','%'],
  rollCooldownReduction:[skillName('emergency_roll')+' 쿨다운','cd']};
const statValue=(unit,n)=>unit==='flat'?'+'+n:unit==='%p'?'+'+n+'%p':unit==='cd'?'-'+n+'%':'+'+n+'%';
const effectText=([stat,n])=>{const [label,unit,note]=NODE_STATS[stat];return label+' '+statValue(unit,n)+(note?' ('+note+')':'')};
const NODE_SCOPE='사냥 전용 · 다음 사냥부터 · PvP 미적용';
let nodeDraft, nodeExpected, nodeMsg='', nodeConfirm=false, nodeConflict=false, nodeBranch=null;
// Visual layout of the shared graph (nodes.mjs GRAPH): rows top to bottom; the link under row i names what row i+1 needs.
const NODE_ROWS=[['A'],['B','C'],['D'],['E'],['F']];
const NODE_LINKS=['A 필요','A + (B 또는 C) 필요','A·B·C·D 모두 필요','A~E 모두 필요'];
const savedNodes=(state,c)=>parseCanonical(nodeEntry(state,c.characterId)??'[]')??[];
const nodeCheck=(c,ids)=>resolveNodes({weapon:nodeWeapon(c.job),level:c.level,mode:'pve',nodes:serializeCanonical(ids)});
const sameSet=(a,b)=>a.size===b.size&&[...a].every(x=>b.has(x));
const letterOf=id=>id.slice(-1);
function nodeReason(c,n,draft,budget,spent){
  if(draft.has(n.id)){
    const rest=[...draft].filter(x=>x!==n.id);
    if(nodeCheck(c,rest).ok)return '';
    const need=rest.filter(x=>{
      const m=NODES.find(m=>m.id===x);
      return m.requires.includes(n.id)||(m.requiresAnyOf.includes(n.id)&&!m.requiresAnyOf.some(r=>r!==n.id&&draft.has(r)));
    });
    return '해제하려면 먼저 '+need.map(letterOf).join(', ')+' 해제';
  }
  if(nodeCheck(c,[...draft,n.id]).ok)return '';
  const miss=n.requires.filter(r=>!draft.has(r)).map(letterOf);
  const any=n.requiresAnyOf.length&&!n.requiresAnyOf.some(r=>draft.has(r))?n.requiresAnyOf.map(letterOf).join(' 또는 '):'';
  if(miss.length||any)return '필요: '+miss.join(', ')+(any?(miss.length?' + ':'')+'('+any+')':'');
  if(!budget)return '레벨 '+POINTS_PER_LEVELS+'부터 포인트 획득';
  return '포인트 부족 · 필요 '+n.cost+' / 남음 '+Math.max(0,budget-spent);
}
function nodesMenu(c){
  const weapon=nodeWeapon(c.job), budget=budgetForLevel(c.level), saved=new Set(savedNodes(nodeExpected,c));
  const draft=nodeDraft, check=nodeCheck(c,[...draft]), spent=check.ok?check.spent:[...draft].reduce((n,id)=>n+NODES.find(m=>m.id===id).cost,0);
  const changed=!sameSet(draft,saved);
  const branchOf=b=>NODES.filter(n=>n.weapon===weapon&&n.branch===b);
  const cur=BRANCHES[weapon].some(([b])=>b===nodeBranch)?nodeBranch:BRANCHES[weapon][0][0];
  // One tab per branch; every branch's draft lives in the single nodeDraft set, so switching tabs never drops picks.
  const tabs='<div class="node-tabs" role="tablist" aria-label="특성 계열">'+BRANCHES[weapon].map(([branch,title])=>{
    const list=branchOf(branch), on=branch===cur;
    const used=list.filter(n=>draft.has(n.id)).reduce((s,n)=>s+n.cost,0);
    const pending=list.some(n=>draft.has(n.id)!==saved.has(n.id));
    return '<button id="nodeTab-'+branch+'" class="node-tab" role="tab" aria-selected="'+on+'" aria-controls="nodePanel" tabindex="'+(on?0:-1)+'">'+
      title+' <small>'+used+'/'+list.reduce((s,n)=>s+n.cost,0)+'P'+(pending?' · 저장 전':'')+'</small></button>';
  }).join('')+'</div>';
  const list=branchOf(cur), byLetter=Object.fromEntries(list.map(n=>[n.letter,n]));
  const nodeButton=n=>{
    const on=draft.has(n.id), reason=nodeReason(c,n,draft,budget,spent);
    const pre=n.requires.map(letterOf).join(', ')+(n.requiresAnyOf.length?' + ('+n.requiresAnyOf.map(letterOf).join(' 또는 ')+')':'');
    const state=on?(saved.has(n.id)?'선택됨':'선택됨 · 저장 전'):saved.has(n.id)?'해제 예정 · 저장 전':reason?'잠김':'선택 가능';
    return '<button id="node-'+n.id+'" class="node'+(n.letter==='F'?' major':'')+'" aria-pressed="'+on+'"'+(reason?' disabled':'')+' aria-describedby="nr-'+n.id+'">'+
      '<span class="node-head"><b>'+n.letter+(n.letter==='F'?' · 핵심':'')+'</b><span>비용 '+n.cost+'P</span><span class="node-state">'+state+'</span></span>'+
      '<span class="node-fx">'+n.effects.map(effectText).map(esc).join('<br>')+'</span>'+
      '<small id="nr-'+n.id+'">'+(pre?'선행: '+pre:'선행 없음')+(reason?' · '+esc(reason):'')+'</small></button>';
  };
  // Connector under each row: decorative (each node's 선행 text carries the same rule), lit once the draft meets it.
  const met=n=>n.requires.every(r=>draft.has(r))&&(!n.requiresAnyOf.length||n.requiresAnyOf.some(r=>draft.has(r)));
  const cards='<section id="nodePanel" class="node-branch" role="tabpanel" aria-labelledby="nodeTab-'+cur+'">'+
    NODE_ROWS.map((row,i)=>'<div class="node-row'+(row.length>1?' pair':'')+'">'+row.map(l=>nodeButton(byLetter[l])).join('')+'</div>'+
      (i<NODE_LINKS.length?'<span class="node-link'+(met(byLetter[NODE_ROWS[i+1][0]])?' met':'')+'" aria-hidden="true">↓ '+NODE_LINKS[i]+'</span>':'')).join('')+
    '</section>';
  const totals=check.ok?computeModifiers(check.nodes):[];
  const remove=saved.size&&!changed;
  return '<h2>특성 · '+jobs[c.job]+' · Lv.'+c.level+'</h2>'+
    '<strong class="node-scope">'+NODE_SCOPE+'</strong>'+
    '<p class="node-budget" aria-live="polite">사용 <b>'+spent+'</b> / 예산 <b>'+budget+'</b>P · 남음 <b>'+Math.max(0,budget-spent)+'</b>P'+
      (changed?' · <em>저장 전 변경 있음</em>':'')+'</p>'+
    '<small class="node-rule">'+POINTS_PER_LEVELS+'레벨마다 1포인트 (최대 '+BUDGET_MAX+') · 나열된 스킬·능력치에만 적용 · 전체 피해 증가 없음</small>'+
    (nodeMsg?'<p class="node-msg" role="alert">'+esc(nodeMsg)+'</p>':'')+
    (nodeConflict?button('nodesReload','최신 기록 다시 읽기'):'')+
    tabs+cards+
    '<div class="node-actions">'+
      (changed?button('nodesSave','저장 · '+NODE_SCOPE,true)+button('nodesRevert','저장 전 변경 취소'):'<span>저장된 특성과 같습니다.</span>')+
      (remove&&!nodeConfirm?button('nodesReset','전체 초기화 (무료)'):'')+
      (remove&&nodeConfirm?'<span role="alert">저장된 특성 '+saved.size+'개를 모두 해제하고 바로 저장합니다.</span>'+
        button('nodesResetConfirm','초기화 확정 · 무료',true)+button('nodesResetCancel','취소'):'')+
    '</div>'+
    '<div class="node-sum"><b>적용 합계 (사냥)</b>'+(totals.length?totals.map(t=>'<span>'+esc(effectText(t))+'</span>').join(''):'<span>없음</span>')+'</div>'+
    '<span>저장 전 변경은 사냥에 쓰이지 않습니다 · 사냥 중에는 바꿀 수 없습니다.</span>';
}
// keepBranch: after a save/respec/reload the open tab stays; a fresh page entry starts on the first branch.
function nodesEnter(s,keepBranch){
  nodeExpected=s.base;
  nodeDraft=new Set(savedNodes(nodeExpected,selected(s)));
  nodeMsg='';nodeConfirm=false;nodeConflict=false;
  const list=BRANCHES[nodeWeapon(selected(s).job)];
  if(!keepBranch||!list.some(([b])=>b===nodeBranch))nodeBranch=list[0][0];
}
async function nodesWrite(s,c,text){
  saving=true;
  try{
    if(!await flush(s)||!active(s))return;
    const job={expected:nodeExpected,id:c.characterId,text};
    const ok=await commit(s,s.roster,null,null,job);
    if(!active(s))return;
    if(!ok){
      nodeConflict=job.error==='conflict';
      nodeMsg=job.error==='conflict'?'다른 창에서 기록이 바뀌어 특성을 저장하지 않았습니다 · 기존 기록은 그대로입니다. 최신 기록을 다시 읽어 주세요.':
        job.error==='unchanged'?'저장된 특성과 같아 저장하지 않았습니다.':(s.error||'특성을 저장하지 못했습니다 · 기존 기록은 그대로입니다.');
      return;
    }
    nodesEnter(s,true);
    nodeMsg=text==='[]'?'특성을 모두 해제했습니다 · 다음 사냥부터 적용':'특성을 저장했습니다 · 다음 사냥부터 적용 (PvP 미적용)';
  }finally{saving=false;if(active(s)&&page==='nodes')nodesRender();else if(active(s))status()}
}
function nodesRender(){
  const content=document.querySelector('.content'), top=content?.scrollTop, focus=document.activeElement?.id;
  render();
  const ct=document.querySelector('.content');
  if(ct&&top!=null)ct.scrollTop=top;
  if(focus)$(focus)?.focus?.({preventScroll:true});
}
async function editNodes(s,id){
  const c=selected(s);
  if(id.startsWith('nodeTab-')){
    // View only: draft, pending respec confirm and message all stay as they are.
    const b=id.slice(8);
    if(!BRANCHES[nodeWeapon(c.job)].some(([x])=>x===b))return;
    nodeBranch=b;
  }else if(id.startsWith('node-')){
    const n=NODES.find(n=>'node-'+n.id===id);
    if(!n||n.weapon!==nodeWeapon(c.job))return;
    const next=new Set(nodeDraft);
    if(next.has(n.id))next.delete(n.id);else next.add(n.id);
    if(!nodeCheck(c,[...next]).ok)return;
    nodeDraft=next;nodeMsg='';nodeConfirm=false;
  }else if(id==='nodesRevert'){nodeDraft=new Set(savedNodes(nodeExpected,c));nodeMsg='';nodeConfirm=false}
  else if(id==='nodesReset'){nodeConfirm=true;nodeMsg=''}
  else if(id==='nodesResetCancel')nodeConfirm=false;
  else if(id==='nodesSave'){
    const ids=[...nodeDraft];
    if(!nodeCheck(c,ids).ok||sameSet(nodeDraft,new Set(savedNodes(nodeExpected,c))))return;
    return nodesWrite(s,c,serializeCanonical(ids));
  }else if(id==='nodesResetConfirm'){
    if(!nodeConfirm)return;
    nodeConfirm=false;
    return nodesWrite(s,c,'[]');
  }else if(id==='nodesReload'){
    saving=true;
    try{
      const latest=decode(s.uid?await auth.read(s.uid):guestRead());
      if(!active(s)||page!=='nodes')return;
      if(s.dirty||latest.migrated||latest.revision<s.base.revision||JSON.stringify(latest.roster)!==JSON.stringify(s.roster)){
        nodeMsg='캐릭터 기록도 바뀌었습니다 · 페이지를 새로고침해 주세요 (이 창의 저장 전 변경은 사라집니다).';
      }else{
        s.base=latest;s.error='';nodesEnter(s,true);nodeMsg='최신 기록을 불러왔습니다.';
      }
    }catch(e){if(active(s))nodeMsg=known2(e)||'최신 기록을 읽지 못했습니다 · 연결 확인 후 다시 시도하세요.'}
    finally{saving=false}
    if(!active(s)||page!=='nodes')return;
  }else return;
  nodesRender();
}

const invalidPresets='스킬 배치 형식이나 버전을 확인할 수 없어 저장을 중단했습니다. 기존 기록은 유지됩니다.';
// A newer-version weapon in the save: nothing is written; the stored record stays as it is.
const updateRequired='업데이트 필요 · 이 기록에 새 버전 장비가 있어 이 화면에서 열거나 저장할 수 없습니다. 기존 기록은 그대로 유지됩니다. 새로고침해 최신 버전을 받아 주세요.';
const invalidNodes='특성 기록 형식이나 버전을 확인할 수 없어 열기·저장을 중단했습니다. 기존 기록은 그대로 유지됩니다.';
const nodeOrphan='삭제된 캐릭터의 특성 기록과 ID가 겹쳐 저장을 중단했습니다. 기존 기록은 그대로 유지됩니다.';
const known2=e=>e?.message==='invalid-presets'?invalidPresets:e?.message==='update-required'?updateRequired:
  e?.message==='invalid-nodes'?invalidNodes:e?.message==='node-orphan'?nodeOrphan:
  e?.message==='locked'?'잠긴 장비라 판매를 저장하지 않았습니다 (다른 창에서 잠금). 새로고침해 주세요 · 기존 기록은 그대로입니다.':
  e?.message==='invalid-enhance'?enhReason['invalid-enhance']:
  e?.message==='enhance-orphan'?'삭제된 캐릭터의 강화 기록과 ID가 겹쳐 저장을 중단했습니다. 기존 기록은 그대로입니다.':'';
function status(){
  const s=session;
  $('retry').hidden=!s?.error;
  // Active PvP never touches the save, so don't show a leftover PvE "saved" state there.
  $('status').textContent=notice || s?.error || (frameMode==='pvp' ? '연습 대전 · 성장 저장 없음' : frameMode==='growth' ? '성장 대전 · 보상·기록 저장 없음' : !s ?(ready?'모험을 시작하세요':'로그인 상태 확인 중…') :
    !s.roster?'캐릭터 확인 중…':s.dirty?'저장 대기 중 · 창을 닫지 마세요':
    (s.uid?'Google 계정':'게스트 · 이 기기')+(s.saved?' · 저장 완료':''));
}
const campImage=new Image();
campImage.onload=()=>document.querySelector('.scene').classList.add('camp-ready');
campImage.src='art/rift-camp-023.webp';

const clothing=[['pants_leather','pants'],['shoes_leather','shoes'],['torso_leather','armor']];
const requests=new WeakMap();
const portraitVersion={gs:'025',gun:'023'};
function visibleArt(equipped,type){
  // Variants share base art: layer by base id.
  const worn=equipped.map(baseOf).filter(Boolean);
  const weapon=worn.includes('gun_basic')||(!worn.includes('gs_basic')&&type==='gun')?'gun':'gs';
  const parts=clothing.filter(([id])=>worn.includes(id)).map(([,part])=>part);
  return {weapon,parts,worn};
}
function portrait(host,equipped,type){
  const {weapon,parts,worn}=visibleArt(equipped,type);
  const paths=['',...parts.map(part=>'-'+part)].map(part=>'art/hero-'+weapon+part+'-'+portraitVersion[weapon]+'.png');
  const key=paths.join('|');
  if(requests.get(host)?.key===key)return;
  const request={key};
  requests.set(host,request);
  host.classList.remove('cutout');
  host.replaceChildren();
  let pending=paths.length;
  const images=paths.map(()=>new Image());
  const fail=()=>{
    if(requests.get(host)!==request)return;
    requests.delete(host);
    const layers=['base',...parts];
    if(worn.includes('gun_basic'))layers.push('gun');
    else if(worn.includes('gs_basic'))layers.push('greatsword');
    else if(page==='create'||page==='login')layers.push(type);
    host.innerHTML=layers.map(layer=>`<img alt="" src="art/hero_${layer}_south_idle.png">`).join('');
  };
  images.forEach((image,i)=>{
    image.alt='';
    image.onload=()=>{
      if(requests.get(host)!==request||--pending)return;
      host.classList.add('cutout');
      host.replaceChildren(...images);
    };
    image.onerror=fail;
    image.src=paths[i];
  });
}
function sprite(type){
  const worn=page==='create'?[]:selected(session)?.equipped||[];
  portrait($('hero'),worn,type);
}
function render(next=page){
  enhNow=enhFor(session?selected(session):null);
  if(next==='skills'&&page!==next){
    expected=session.base;
    draft={...snapshot(expected,selected(session).characterId)};
    physical=null; pickSkill=null; mode='pve'; weaponTab=selected(session).job==='gun'?'Gun':'Sword';
  }
  if(next==='nodes'&&page!==next)nodesEnter(session);
  if(next!==page && page==='lobby' && ['skills','nodes','maps','select','info','social','shop'].includes(next) && !history.state?.forestMenu)
    history.pushState({forestMenu:true},'');
  if(next==='info'&&page!==next){inStorage=false;invFilter='all';focusItem=null;selling=null;detailOpen=false;detailKey=null;enhPending=null;enhShop=false;enhMsg='';enhConflict=false}
  if(next==='shop'&&page!==next){enhPending=null;enhMsg='';enhConflict=false;bulkPending=null;bulkMsg='';bulkConflict=false}
  if(next!==page)drawerOpen=false;
  if(next==='social'&&page!==next&&!frame)rankBoard.load();
  page=next;
  document.querySelector('main').setAttribute('data-page',page);
  const s=session,c=selected(s),list=s?.roster?.characters;
  sprite(page==='create'?job:c?.job||'greatsword');
  const leave=button('leave',s?.uid?'로그아웃':'로그인 화면');
  const back=button('home','← 로비');
  let html='';
  switch(page){
    case 'login':
      html='<h2>모험가 로그인</h2>'+button('google','Google로 로그인',true)+button('guest','게스트로 입장')+
        '<p>게스트 기록은 이 브라우저에만 남습니다. Google 계정과 공유되지 않습니다.</p>';break;
    case 'loading':html='<h2>계정 연결</h2>'+leave;break;
    case 'select':
      html=`<h2>캐릭터 선택 · ${list.length}/3</h2>`+list.map((p,i)=>button('pick'+i,
        `${p.characterId===c.characterId?'◆ ':''}${esc(p.name)} · Lv.${p.level}<small>${jobs[p.job]} · 경험치 ${p.xp} · ${p.gold} 골드</small>`)).join('')+
        (list.length<3?button('add','＋ 캐릭터 만들기',true):'')+leave;break;
    case 'create':
      nameCheck=null;
      html=`<h2>새 캐릭터 · ${list.length+1}/3</h2>
      <div class="row">${Object.entries(jobs).map(([id,name])=>`<button id="${id}" type="button" aria-pressed="${job===id}">${name}</button>`).join('')}</div>
      <form><label for="name">이름 · 한글, 영문, 숫자 2~8자 (공백·특수문자 불가)</label>
      <input id="name" required autocomplete="off" spellcheck="false" placeholder="캐릭터 이름">
      <div class="row"><button id="dupcheck" type="button">계정 내 중복확인</button></div>
      <p id="namecheck" role="status">이름을 입력하고 계정 내 중복확인을 눌러 주세요.</p>
      <p>중복확인은 ${s?.uid?'이 Google 계정':'이 브라우저의 게스트 기록'} 안의 캐릭터만 비교합니다(영문 대소문자 구분 없음). 다른 계정과의 중복은 아직 확인하지 않습니다. 생성 후 이름과 직업은 변경할 수 없습니다.</p>
      ${button('create','생성하고 입장',true)}</form>`+(c?button('switch','목록으로'):leave);break;
    case 'lobby':
      // 0.1.36: hero + one prominent hunt CTA; secondary destinations live in the ☰ drawer and the compact icon bar.
      html='<div class="camp"><div class="badges" aria-label="장착 장비">'+(c.equipped.map(id=>'<span class="'+rarityClass(id)+'" title="'+esc(displayName(id))+'">'+icon(id)+'<span class="sr">'+esc(displayName(id))+'</span></span>').join('')||'장착 장비 없음')+'</div>'+
        button('hunt',icon('gs_basic')+'사냥 출발  ›<small>고블린 숲</small>',true)+'</div>';break;
    case 'shop':html=shopPage(c);break;
    case 'skills':html=presetMenu(c);break;
    case 'nodes':html=nodesMenu(c);break;
    case 'info':html=inventory(c);break;
    case 'social':{
      // 0.1.40: signed-in users see the growth duel first (real level/gear stats, server-verified); practice stays optional.
      const gm=socialModel({signedIn:!!session?.uid}), open=gm.growth==='open', off=open?'':' disabled';
      const growthHtml=gm.growth==='hidden'?'':
        `<strong>성장 대전 · 실제 레벨·장비 능력치<br>서버가 저장된 캐릭터를 확인한 뒤 참가합니다</strong>
        <div>선택한 캐릭터의 저장된 레벨·장비·강화·PvP 스킬 배치로 참가합니다. ${GROWTH_MODE.ranked?'빠른 대전은 랭크전 · 승패에 따라 점수·티어가 바뀝니다. 방 만들기·참가는 일반 대전 (랭크 변화 없음).':'호환 모드 · 랭크 미반영 · 보상·랭크 변화는 없습니다.'}</div>
        ${gm.note?'<div role="note">'+esc(gm.note)+'</div>':''}
        ${GROWTH_R1.r1?'<div role="note">테스트 모드 · 새 이동 동기화(r1) 서버로 참가합니다</div>':''}
        ${GROWTH_R2.r2?'<div role="note">화면이 꺼지거나 앱을 전환해도 10초 안에 돌아오면 같은 대전이 이어집니다 (그동안 무적 아님)</div>':''}
        ${growthLobby.pending?'<div role="status">성장 대전 입장 확인 중…</div><button id="growthCancel">입장 취소</button>':
          `<button id="growthQuick" class="primary"${off}>${GROWTH_MODE.ranked?'랭크 빠른 대전':'성장 빠른 대전 (랭크 미반영)'}</button><button id="growthCreate"${off}>성장 방 만들기</button>
        <label for="growthCode">성장 대전 방 코드 · 영문 대문자·숫자 8자 (I·O·0·1 제외)</label>
        <input id="growthCode" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD2345"${off}>
        <button id="growthJoin"${off}>성장 방 참가</button>`}
        ${growthNotice?'<div role="alert">'+esc(growthNotice)+'</div>':''}
        ${open&&growthFailed&&growthLast&&!growthLobby.pending?'<button id="growthRetry">다시 시도</button>':''}
        <h3>1대1 연습 (선택)</h3>`;
      html=`<h2>소셜</h2>`+rankBoard.html()+growthHtml+(gm.note&&gm.growth==='hidden'?'<div role="note">'+esc(gm.note)+'</div>':'')+`
        <strong>1대1 연습 · 일반 능력치<br>저장한 PvP 연습 스킬 배치로 참가합니다</strong>
        <div>현재 무기와 옷차림으로 참가합니다. 능력치는 모두 같은 일반 능력치입니다.</div>
        <div>랭크 미반영 · 경험치·장비·금화 등 PvE 보상 없음 · 사냥 기록에 저장되지 않습니다.<br>무료 소규모 테스트로 참여 인원이 제한될 수 있습니다.</div>
        ${button('pvpQuick','빠른 대전',gm.growth!=='open')}${button('pvpCreate','방 만들기')}
        <label for="pvpCode">친구 방 코드 · 영문 대문자·숫자 8자 (I·O·0·1 제외)</label>
        <input id="pvpCode" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD2345">
        ${button('pvpJoin','친구 방 참가')}
        <div>← 로비 버튼이나 뒤로 가기로 대전을 나오면 이 화면으로 돌아옵니다.</div>
        <div class="row"><button disabled>친구 · 준비 중</button><button disabled>파티 · 준비 중</button></div>`;break;}
    case 'maps':html='<h2>사냥터 선택</h2>'+button('forest','고블린 숲  ›<small>1인 · 획득 장비 보기</small>')+back;break;
    case 'forest':
      // 0.1.37: ordinary hunt (unchanged) or the optional deep challenge; recommendation only, never a level gate.
      // 0.1.46 candidate: the deep bosses come by kills in this run (no timer).
      // 0.1.68: the ordinary hunt advances in stages by this run's kills (count / HP rule lives in Unity GfHuntStage only).
      html='<h2>고블린 숲</h2>'+button('start','일반 사냥 · 단계 진행  ›<small>처치 수로 다음 단계</small>',true)+
        button('startDeep','고블린 숲 심층 도전 (보스전)  ›<small>권장 Lv.'+DEEP.recommendLevel+(c.level<DEEP.recommendLevel?' · 현재 Lv.'+c.level+' (입장 가능)':'')+
          ' · 이번 도전 '+DEEP.captainKills.toLocaleString('en-US')+'마리 처치 시 고블린 대장 · 누적 '+DEEP.kingKills.toLocaleString('en-US')+
          '마리 + 대장 처치 시 고블린 왕 · 보상은 일반 고블린과 같음 · 기록 저장 없음</small>')+
        '<div class="forest-drops" role="region" aria-label="획득 장비" tabindex="0">'+forestSkills(c)+forestDrops(c)+'</div>'+back;break;
  }
  const tab={skills:'home',nodes:'home',lobby:'home',info:'info',maps:'hunt',forest:'hunt',social:'social',shop:'shop'}[page];
  document.querySelector('article').className=tab?'game':'';
  if(tab){
    const lo=catalog&&loadout(c,c.equipped,catalog,enhNow?.ranks);
    const who='<strong>'+esc(c.name)+'</strong> <b>Lv.'+c.level+'</b><small>'+jobs[c.job]+(lo?' · 체력 '+num(lo.hp):'')+' · XP '+c.xp+'/'+nextXp(c.level)+'</small>'+
      '<progress aria-label="경험치" value="'+c.xp+'" max="'+nextXp(c.level)+'"></progress>';
    const profileBar='<div class="profile"><button id="menu" class="menu-btn" aria-label="메뉴 열기" aria-haspopup="dialog" aria-controls="drawer" aria-expanded="false">☰</button>'+
      (page==='lobby'?'<button id="switch" class="who" aria-label="캐릭터 선택 · '+esc(c.name)+' Lv.'+c.level+'">'+who+'</button>':'<div class="who">'+who+'</div>')+
      '<b>'+icon('coin')+c.gold+' 골드</b>'+leave+'</div>';
    // Home keeps a compact icon bar (bag, skills, nodes, shop, social); other pages keep the 0.1.35 tab bar ids.
    const nav=page==='lobby'?[['tab-info','가방','torso_leather'],['skills','스킬','gs_basic'],['nodes','특성','ring_copper'],['shop','상점','coin'],['social','소셜','people']]:
      [['home','홈','home'],['info','가방·창고','torso_leather'],['hunt','사냥','gs_basic'],['social','소셜','people']];
    html=profileBar+'<div class="content">'+html.replace(back,'')+'</div><nav aria-label="주요 메뉴">'+nav.map(([id,label,img])=>
      '<button id="'+id+'" aria-pressed="'+(page!=='lobby'&&tab===id)+'">'+icon(img)+'<span>'+label+'</span></button>').join('')+'</nav>'+drawerHtml();
  }
  $('panel').innerHTML=html;
  applyDrawer();
  if(page==='select')list.forEach((p,i)=>{
    const face=document.createElement('span');
    face.className='portrait';
    $('pick'+i).prepend(face);
    portrait(face,p.equipped,p.job);
  });
  if($('google')) $('google').disabled=!ready;
  status();
  sheetHistory();
}
// The open inventory sheet owns one history entry, so the system back button closes it (popstate below)
// before it leaves the page. Closing it any other way (✕, tab switch, nav, sale/move) drops that entry again.
let sheetPopSkip=false;
const sheetOpen=()=>page==='info'&&!frame&&!!focusItem;
function sheetHistory(){
  if(sheetOpen()){if(!history.state?.sheet)history.pushState({...history.state,sheet:true},'')}
  // 0.1.38: one pending back only (a second render before its popstate must not pop the page entry too).
  else if(history.state?.sheet&&!sheetPopSkip){sheetPopSkip=true;history.back()}
}
function closeSheet(){
  const id=focusItem;
  focusItem=null;selling=null;detailOpen=false;detailKey=null;if(enhPending?.quote.op!=='buy')enhPending=null;
  rerenderInventory(()=>[...document.querySelectorAll('.grid [data-item]')].find(b=>b.dataset.item===id)??$(inStorage?'storage':'bag'));
}

// Terminal, idempotent PvP teardown: config is gone first, then the adapter is told to leave (same-origin only).
function leavePvp(f){
  pvpConfig=null;
  if(!f||f.dataset.pvpLeft)return;
  f.dataset.pvpLeft='1';
  try{const w=f.contentWindow;if(w&&typeof w.ForestPvpLeave==='function')w.ForestPvpLeave()}catch{}
}
// Terminal, idempotent growth teardown: the config and any unclaimed grant are dropped first, then the frame adapter leaves.
function leaveGrowth(f){
  growth=null;
  if(!f||f.dataset.growthLeft)return;
  f.dataset.growthLeft='1';
  try{const w=f.contentWindow;if(w&&typeof w.ForestGrowthLeave==='function')w.ForestGrowthLeave()}catch{}
}
function detach(){
  if(frameMode==='pvp')leavePvp(frame);
  if(frameMode==='growth')leaveGrowth(frame);
  growth=null;
  pvpConfig=null; frameMode=null; nodesFrozen=null; enhanceFrozen=null; challengeFrozen=null;
  frame?.remove(); frame=null;
  document.body.classList.remove('play');
  document.querySelector('main').hidden=false;
  $('back').hidden=true;
  status();
}
async function open(uid){
  detach();
  growthLobby.cancel();growthNotice='';growthLast=null;growthFailed=false;
  clearTimeout(session?.timer);
  notice=session?.dirty?'로그인 상태 변경으로 저장하지 못한 진행이 있습니다.':'';
  if(uid===undefined){session=null;render('login');return}
  const s=session={uid};
  render('loading');
  try{
    const doc=uid?await auth.read(uid):guestRead();
    if(!active(s))return;
    s.base=decode(doc);
    if(s.base.migrated){
      // 0.1.17 one-time reset: persisted (compare-and-set on the exact roster read) before anything is playable.
      notice='0.1.17 기록 변환 저장 중 · 모든 캐릭터 Lv.1부터 다시 시작 (장비·금화·처치 유지)';status();
      if(!await commit(s,s.base.roster)){
        if(session===s){notice='';s.error=s.error||'기록 변환 저장 실패 · 새로고침 후 다시 시도하세요.';status()}
        return;
      }
      notice='0.1.17 기록 변환 완료 · 레벨이 1로 초기화되었습니다 (장비·금화·처치 유지)';
    }
    s.roster=structuredClone(s.base.roster);
    render(selected(s)?'lobby':'create');
  }catch(e){
    if(session===s){s.error=known2(e)||'불러오기 실패 · 연결과 저장 데이터를 확인하세요.';status()}
  }
}

/** One transaction: write `roster` if the stored roster still equals s.base, then adopt the stored result. */
async function commit(s,roster,guard,preset,nodes,enh,extra){
  try{
    const update=doc=>{
      if(!active(s))throw Error();
      // 0.1.32: pure; recomputed from the live doc on every (re)play. Only the error label is recorded.
      if(enh)try{return saveEnhancement(doc,enh.expected,enh.quote,enh.roll)}catch(e){enh.error=e?.message;throw e}
      // 0.1.36 bulk sale / lock: pure transaction bodies (saveBulkSale / saveLock), same replay rules.
      if(extra)try{return extra.run(doc)}catch(e){extra.error=e?.message;throw e}
      if(preset)return savePresets(doc,preset.expected,preset.id,preset.entry);
      if(nodes)try{return saveNodes(doc,nodes.expected,nodes.id,nodes.text)}catch(e){nodes.error=e?.message;throw e}
      return merge(doc,s.base,roster,guard);
    };
    let doc;
    if(s.uid)doc=await auth.write(s.uid,update);
    else {
      const write=()=>{
        const value=update(guestRead());
        localStorage.setItem(key,JSON.stringify(value));
        return value;
      };
      // 0.1.32 enhancement writes need a verified exclusive Web Lock (fail closed); other guest writes are unchanged.
      const strict=enh||extra;
      if(strict){
        if(!window.isSecureContext||typeof navigator.locks?.request!=='function'){strict.error='weblocks';throw Error('weblocks')}
        doc=await navigator.locks.request(key,{mode:'exclusive'},lock=>{
          if(!lock||lock.name!==key||lock.mode!=='exclusive'){strict.error='weblocks';throw Error('weblocks')}
          return write();
        });
      }
      else doc=navigator.locks?await navigator.locks.request(key,write):write();
    }
    if(!active(s))return false;
    s.base=decode(doc);
    s.saved=true;s.error='';
    return true;
  }catch(e){
    if(active(s))s.error=known2(e)||(e.message==='conflict'?'다른 창의 기록과 충돌 · 저장 중단. 새로고침하면 이 창의 변경이 사라집니다.':
      e.message==='duplicate'?'이 계정에 같은 이름이 생겼습니다 · 다른 이름을 입력하세요.':
      '저장 실패 · 창을 닫지 말고 연결 확인 후 다시 시도하세요.');
    return false;
  }
}

function change(s,immediate=false){
  s.dirty=true;
  status();
  if(immediate || !s.uid) void flush(s);
  else if(!s.timer) s.timer=setTimeout(()=>flush(s),5000);
}
async function flush(s){
  if(!active(s))return false;
  clearTimeout(s.timer);s.timer=null;
  if(s.writing)return s.writing;
  if(!s.dirty)return true;
  s.writing=(async()=>{
    while(active(s)&&s.dirty){
      const snapshot=structuredClone(s.roster);
      if(!await commit(s,snapshot))return false;
      s.dirty=JSON.stringify(snapshot)!==JSON.stringify(s.roster);
    }
    return active(s);
  })();
  const ok=await s.writing;
  s.writing=null;
  if(active(s))status();
  return ok;
}

let frozen, nodesFrozen=null, enhanceFrozen=null, challengeFrozen=null;
const matchingFrame=(mode,version,source)=>frameMode===mode&&version===BRIDGE&&!!frame?.isConnected&&source===frame.contentWindow;
// PvE bridge: never answers a pvp frame, whatever its origin or bridge version.
window.RiftForestLoad=(version,source)=>frameMode!=='pvp'&&active(session)&&matchingFrame('pve',version,source)?JSON.stringify({...selected(session),...frozen}):'';
// 0.1.25 nodes (separate from the frozen v4 load/save DTO): the saved canonical of the character that entered the
// hunt, frozen before the frame existed. Only for the attached matching pve frame and that same character
// (id/job/level as at entry); anything else gets '{}'. Authorized: '' (literal empty string) when that character
// has no saved entry, '{"version":1,"nodes":<canonical>}' when it has one ('[]' included). Never answers PvP;
// an invalid or unauthorized call is always '{}', never '' or undefined.
window.RiftForestNodes=(version,source)=>{
  const f=nodesFrozen, c=selected(session);
  if(frameMode!=='pve'||!f||!active(session)||!matchingFrame('pve',version,source)||
     !c||c.characterId!==f.id||c.job!==f.job||c.level!==f.level)return '{}';
  return f.text;
};
// 0.1.31 enhancement (separate from the v4 DTO and from nodes, same gating): '' = no saved entry (exact baseline),
// '{"version":1,"ranks":...,"locks":...}' for the character that entered, '{}' for anything else. Never answers PvP.
window.RiftForestEnhance=(version,source)=>{
  const f=enhanceFrozen, c=selected(session);
  if(frameMode!=='pve'||!f||!active(session)||!matchingFrame('pve',version,source)||
     !c||c.characterId!==f.id||c.job!==f.job||c.level!==f.level)return '{}';
  return f.text;
};
// 0.1.37 hunt mode (separate from the v4 DTO, nodes and enhancement, same gating): the choice frozen at entry until the
// frame detaches, 'ordinary' or 'deep', only for the attached matching pve frame and the character that entered; anything
// else gets '{}' (Unity rejects it, never a silent downgrade). Never answers PvP; never saved.
window.RiftForestChallenge=(version,source)=>{
  const f=challengeFrozen, c=selected(session);
  if(frameMode!=='pve'||!f||!active(session)||!matchingFrame('pve',version,source)||
     !c||c.characterId!==f.id||c.job!==f.job||c.level!==f.level||!huntMode(f.mode))return '{}';
  return f.mode;
};
// PvP config: a fresh frozen copy of the minimal request, only for the attached matching pvp frame.
window.RiftPvpConfig=(version,source)=>{
  if(frameMode!=='pvp'||!pvpConfig||!active(session)||!matchingFrame('pvp',version,source)||!validPvpConfig(pvpConfig))return null;
  return Object.freeze({...pvpConfig});
};
// 0.1.40 growth bridges (C1; separate from the practice RiftPvpConfig and from every PvE bridge). Only the attached matching
// growth frame, only while the lobby identity is still the one the ticket was minted for (same signed-in user, selected
// character, committed revision, nothing pending). Config: frozen {op[, code], expected}. Ticket: one-shot, then gone.
const growthIdentity=s=>active(s)&&!!s.uid&&!s.dirty&&!s.leaving&&!!s.roster&&!!s.base?{characterId:s.roster.selectedId,revision:s.base.revision}:null;
function growthMatch(version,source){
  const id=growthIdentity(session);
  return frameMode==='growth'&&!!growth&&matchingFrame('growth',version,source)&&!!id&&
    id.characterId===growth.characterId&&id.revision===growth.revision;
}
window.RiftGrowthConfig=(version,source)=>growthMatch(version,source)?growth.config:null;
// 0.1.48: which growth contract minted the attached frame's ticket ('v3' default, 'r1' only via the explicit opt-in lobby).
window.RiftGrowthCohort=(version,source)=>growthMatch(version,source)?Object.freeze({cohort:growth.cohort,
  diag:(growth.cohort==='r1'&&GROWTH_R1.diag)||(growth.cohort==='r2'&&GROWTH_R2.diag)}):null;
// 0.1.55 CANDIDATE r2 resume: only the attached matching r2 frame, only while the lobby identity is still the one the match
// was entered with (same signed-in user, character, revision; growthMatch). Fresh ID token through the existing auth.token
// (no save read, no flush); the capability is passed through by value and never kept here.
window.RiftGrowthResume=(version,source,cap)=>{
  if(!growthResumer||!growthMatch(version,source)||growth.cohort!=='r2')return null;
  const s=session;
  return growthResumer({cap,token:()=>auth.token(s.uid)});
};
window.RiftGrowthTicket=(version,source)=>{
  if(!growthMatch(version,source)||!growth.grant)return null;
  const g=growth.grant;
  growth.grant=null;
  return Promise.resolve({ticket:g.ticket,expiresAt:g.expiresAt});
};
window.RiftForestSave=(p,version,source)=>{
  const s=session;
  if(frameMode==='pvp'||!active(s)||!matchingFrame('pve',version,source)||!Array.isArray(p?.storage)||s.leaving)return false;
  try{
    const current=selected(s);
    const next=echoedProfile(p,current,frozen);
    // Static items never vanish; a sold instance must be paid for; seq/rolls/progress never go back.
    if(!bridgeAccepts(current,next,enhanceView(s.base,current).locks))return false;
    if(JSON.stringify(next)!==JSON.stringify(current)){
      const moved=JSON.stringify(current.storage)!==JSON.stringify(next.storage);
      Object.assign(current,next);
      change(s,moved);
    }
    return true;
  }catch{return false}
};
function attach(mode,title,src){
  if(history.state?.forestMenu)history.replaceState({hunt:true},'');
  else history.pushState({hunt:true},'');
  frameMode=mode;
  frame=document.createElement('iframe');
  frame.title=title;
  frame.src=src;
  document.querySelector('main').hidden=true;
  $('back').hidden=false;
  document.body.classList.add('play');
  document.body.append(frame);
  status();
  // PvP only: the user's lobby click is the entry gesture; hand focus to the duel frame (hunt.html re-checks).
  if(mode==='pvp')try{frame.focus()}catch{}
}
// Cache-bust key for the hunt frame only; BRIDGE (bridge/PvP protocol) and `mode` are unchanged.
const BUILD_KEY='cache068-response068';
function enter(mode='ordinary'){
  const m=huntMode(mode);
  if(!m)return;
  frozen=snapshot(session.base,selected(session).characterId);
  const c=selected(session.base);
  nodesFrozen=Object.freeze({id:c.characterId,job:c.job,level:c.level,text:nodesLaunch(session.base,c)});
  enhanceFrozen=Object.freeze({id:c.characterId,job:c.job,level:c.level,text:enhanceLaunch(session.base,c)});
  challengeFrozen=Object.freeze({id:c.characterId,job:c.job,level:c.level,mode:m});
  attach('pve',m===DEEP.mode?'고블린 숲 심층':'고블린 숲','./hunt.html?v='+BRIDGE+'&b='+BUILD_KEY);
}
// Same Unity scene/loader as the hunt, explicit pvp mode. Nothing of the save is handed over beyond `config`.
function enterPvp(config){
  frozen=undefined; nodesFrozen=null; enhanceFrozen=null; challengeFrozen=null;
  pvpConfig=config;
  attach('pvp','1대1 연습','./hunt.html?v='+BRIDGE+'&b='+BUILD_KEY+'&mode=pvp');
}
// 0.1.40 growth frame: same Unity page, explicit growth mode; nothing of the save is handed over beyond the frozen config.
function enterGrowth(r){
  frozen=undefined; nodesFrozen=null; enhanceFrozen=null; challengeFrozen=null; pvpConfig=null;
  growth={config:r.config,grant:r.grant,characterId:r.characterId,revision:r.revision,cohort:growthCohort()};
  attach('growth','성장 대전','./hunt.html?v='+BRIDGE+'&b='+BUILD_KEY+'&mode=growth');
}
async function startGrowth(s,req){
  growthNotice='';growthFailed=false;
  const run=growthLobby.enter({op:req.op,code:req.code,signedIn:!!s.uid,
    async prepare(){
      // Exact saved revision: flush, then re-read from the server; anything pending, migrated or different is stale.
      if(!await flush(s)||!active(s))return {ok:false,code:'saveFailed'};
      const latest=decode(await auth.read(s.uid));
      if(!active(s))return {ok:false,code:'saveFailed'};
      if(s.dirty||latest.migrated||latest.revision!==s.base.revision||JSON.stringify(latest.roster)!==JSON.stringify(s.roster))return {ok:false,code:'stale'};
      const id=s.roster.selectedId, expected=expectedGrowth(FX,latest,id);
      return expected?{ok:true,characterId:id,revision:latest.revision,expected}:{ok:false,code:'expected'};
    },
    token:()=>auth.token(s.uid),
    current:()=>page==='social'&&!frame?growthIdentity(s):null});
  render('social');
  const r=await run;
  if(!active(s))return;
  if(!r.ok){
    if(page==='social'&&!frame){growthNotice=r.message;growthFailed=r.code!=='cancelled';render('social')}
    return;
  }
  if(page!=='social'||frame)return;
  enterGrowth(r);
}
async function home(){
  const s=session;
  if(!frame||s.leaving)return;
  if(frameMode==='growth'){
    // Leaving growth never writes the gameplay save.
    leaveGrowth(frame);
    detach();rankBoard.load({force:true});render('social');
    if(history.state?.hunt)history.replaceState({forestMenu:true},'');
    else if(!history.state?.forestMenu)history.pushState({forestMenu:true},'');
    return;
  }
  if(frameMode==='pvp'){
    // Leaving PvP never writes the gameplay save.
    leavePvp(frame);
    detach();render('social');
    // Back from the social page still returns to the lobby, like any other menu.
    if(history.state?.hunt)history.replaceState({forestMenu:true},'');
    else if(!history.state?.forestMenu)history.pushState({forestMenu:true},'');
    return;
  }
  s.leaving=true;
  frame.style.pointerEvents='none';
  frame.blur();
  await flush(s);
  if(!active(s))return;
  detach();s.leaving=false;render('lobby');
}
window.onpopstate=()=>{
  // 0.1.36 drawer entry: navigation pops it first, a plain close pops it silently, system back just closes it.
  if(drawerNav!==null){const n=drawerNav;drawerNav=null;void go(n);return}
  if(drawerPopSkip){drawerPopSkip=false;if(!history.state?.drawer)return}
  if(drawerOpen&&!history.state?.drawer){drawerOpen=false;applyDrawer();$('menu')?.focus();return}
  if(sheetPopSkip){sheetPopSkip=false;if(!history.state?.sheet)return}
  if(frame)void home();
  else if(page==='info'&&focusItem&&!history.state?.sheet&&active(session)&&session.roster)closeSheet();
  else if(selected(session)&&page!=='lobby')render('lobby');
};
$('back').onclick=()=>history.state?.hunt?history.back():home();
$('retry').onclick=()=>session.roster?flush(session).then(ok=>{if(ok&&page==='info'&&!frame&&!saving)rerenderInventory()}):open(session.uid);
window.addEventListener('beforeunload',e=>{
  if(session?.dirty){void flush(session);e.preventDefault();e.returnValue=true}
});
window.addEventListener('pagehide',()=>flush(session));
document.addEventListener('visibilitychange',()=>{if(document.hidden)void flush(session)});

function choose(s,p){
  s.roster.selectedId=p.characterId;
  change(s,true);render('lobby');
}
function nameStatus(text){const el=$('namecheck');if(el)el.textContent=text}
// Raw input only: no trim, no normalization. 2-8 Hangul syllables / ASCII letters / digits, 운영자 reserved.
function checkName(s,raw){
  if(!validNewName(raw))return raw.includes('운영자')?'운영자는 사용할 수 없는 이름입니다.':'한글, 영문, 숫자 2~8자만 쓸 수 있습니다 (공백·특수문자 불가).';
  if(nameTaken(s.roster,raw))return '이 계정에 같은 이름이 있습니다 (영문 대소문자 구분 없음).';
  return '';
}
$('panel').onsubmit=async e=>{
  e.preventDefault();
  const s=session,raw=$('name').value;
  if(!active(s)||page!=='create'||s.roster.characters.length>=3||creating)return;
  const problem=checkName(s,raw)||(nameCheck?.value===raw&&nameCheck.ok?'':'먼저 계정 내 중복확인을 눌러 주세요.');
  if(problem){$('name').setCustomValidity(problem);$('name').reportValidity();nameStatus(problem);return}
  creating=true;
  try{
    if(s.dirty&&!await flush(s))return;
    if(s.writing)await s.writing;
    const p=profile({characterId:crypto.randomUUID(),name:raw,job,level:1,xp:0,kills:0,gold:0,bag:[],equipped:[],storage:[],seq:0,rolls:0,lootCd:0});
    const next=structuredClone(s.roster);
    next.characters.push(p);next.selectedId=p.characterId;
    // Recheck inside the transaction against the stored roster.
    const ok=await commit(s,next,live=>{if(live.characters.length>=3||nameTaken(live,raw))throw Error('duplicate')});
    if(!active(s))return;
    if(!ok){nameCheck=null;nameStatus(s.error);status();return}
    s.roster=structuredClone(s.base.roster);s.dirty=false;
    render('lobby');
  }finally{creating=false}
};
$('panel').oninput=e=>{
  e.target.setCustomValidity('');
  if(e.target.id==='name'){nameCheck=null;nameStatus('이름이 바뀌었습니다 · 계정 내 중복확인을 다시 눌러 주세요.')}
};
// Bag/storage tabs on touch: switch on a real pointerup near the pointerdown, keyed by tab id
// (not element), so a render() that replaced the panel mid-tap cannot drop the navigation.
// The browser's synthesized click right after is swallowed; mouse and keyboard keep using click.
let tabDown=null,tabTap=null;
const TAB_SLOP=12,TAB_GHOST=800;
function selectTab(id){inStorage=id==='storage';focusItem=null;detailOpen=false;detailKey=null;enhPending=null;render()}
// Re-render the inventory in place: keep the list and panel scroll positions, return focus without scrolling.
const scrollers=['.pack .grid','.content','.inv-body','.sheet-body','#item-more'];
function rerenderInventory(focus,reveal){
  const tops=scrollers.map(q=>document.querySelector(q)?.scrollTop);
  render();
  scrollers.forEach((q,i)=>{const el=document.querySelector(q);if(el&&tops[i]!=null)el.scrollTop=tops[i]});
  const el=focus?.();
  el?.focus?.({preventScroll:true});
  // Phone sheet layout: the sheet shrinks the list area, so bring the just-selected row back into the list's
  // own view (only that scroller moves; the page and the sheet stay put).
  const body=document.querySelector('.inv-body');
  if(reveal&&el&&body&&body.scrollHeight>body.clientHeight&&el.getBoundingClientRect&&body.getBoundingClientRect){
    const r=el.getBoundingClientRect(), b=body.getBoundingClientRect();
    if(r.bottom>b.bottom)body.scrollTop+=r.bottom-b.bottom+4;
    else if(r.top<b.top)body.scrollTop-=b.top-r.top+4;
  }
}
// 0.1.38: lobby roster edit (equip / unequip / move / sale). The existing change() starts the one immediate flush; we
// join that same write (flush returns s.writing, never a second commit), then redraw once more so enhancement quotes
// come from the committed s.base. Failure keeps s.dirty / s.error (retry as before) and the quote stays blocked.
async function changeRedraw(s,focus){
  change(s,true);
  rerenderInventory(focus);
  await flush(s);
  if(!active(s)||page!=='info'||frame||saving)return;
  const a=document.activeElement, item=a?.dataset?.item, inList=!!a?.closest?.('.grid'), mine=$('panel').contains(a)&&a!==$('panel');
  rerenderInventory(()=>!mine?null:a.id?$(a.id):item?[...document.querySelectorAll('[data-item]')].find(b=>b.dataset.item===item&&!!b.closest('.grid')===inList):null);
}
const tabAt=(x,y)=>document.elementFromPoint?.(x,y)?.closest?.('#bag,#storage')?.id;
$('panel').onpointerdown=e=>{
  const t=e.pointerType!=='mouse'&&e.isPrimary!==false&&e.target.closest?.('#bag,#storage');
  tabDown=t&&page==='info'&&!frame?{id:t.id,pointer:e.pointerId,x:e.clientX,y:e.clientY}:null;
};
document.addEventListener('pointercancel',e=>{if(tabDown?.pointer===e.pointerId)tabDown=null},true);
document.addEventListener('pointerup',e=>{
  const d=tabDown;
  if(!d||d.pointer!==e.pointerId)return;
  tabDown=null;
  if(Math.hypot(e.clientX-d.x,e.clientY-d.y)>TAB_SLOP||tabAt(e.clientX,e.clientY)!==d.id)return;
  if(page!=='info'||frame||!active(session)||!session.roster)return;
  tabTap={id:d.id,t:Date.now()};
  notice='';selectTab(d.id);
},true);
// 특성 tablist: arrow/Home/End move focus to a sibling tab and open it (the click path keeps every guard).
$('panel').onkeydown=e=>{
  if(drawerOpen){
    if(e.key==='Escape'){e.preventDefault();return closeDrawer()}
    if(e.key==='Tab'){
      const list=drawerFocusables(), i=list.indexOf(document.activeElement);
      if(!list.length)return;
      if(e.shiftKey&&i<=0){e.preventDefault();list.at(-1).focus()}
      else if(!e.shiftKey&&(i<0||i===list.length-1)){e.preventDefault();list[0].focus()}
    }
    return;
  }
  if(e.key==='Escape'&&page==='shop'&&bulkPending&&!saving){e.preventDefault();bulkPending=null;bulkMsg='취소했습니다 · 판매 안 함';return rerenderInventory(()=>$('bulkPreview'))}
  // 0.1.38: Escape drops the skill / slot selection (the draft stays).
  if(e.key==='Escape'&&page==='skills'&&(pickSkill||physical!==null)&&!saving){e.preventDefault();pickSkill=null;physical=null;return skillsRender(e.target?.id)}
  if(e.key==='Escape'&&page==='info'&&focusItem&&!frame&&!saving){
    e.preventDefault();
    return history.state?.sheet?history.back():closeSheet();
  }
  const id=e.target?.id;
  if(page!=='nodes'||!id?.startsWith?.('nodeTab-')||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  const ids=BRANCHES[nodeWeapon(selected(session).job)].map(([b])=>'nodeTab-'+b), i=ids.indexOf(id);
  if(i<0)return;
  e.preventDefault();
  const next=$(ids[e.key==='Home'?0:e.key==='End'?ids.length-1:(i+(e.key==='ArrowRight'?1:ids.length-1))%ids.length]);
  next?.focus?.();next?.click?.();
};
$('panel').onclick=async e=>{
  const target=e.target.closest('button');
  if(!target||target.disabled||frame||saving)return;
  const id=target.id,s=session;
  if(tabTap&&(id==='bag'||id==='storage')){
    const ghost=Date.now()-tabTap.t<TAB_GHOST;
    tabTap=null;
    if(ghost)return;
  }
  notice='';
  if(id==='guest')return open(null);
  if(id==='google'||id==='leave'){
    if(s?.dirty && !await flush(s))return;
    if(session!==s)return;
    if(id==='leave'&&!s.uid)return open();
    target.disabled=true;
    try{await (id==='google'?auth.login():auth.logout())}
    catch{notice='로그인 상태 변경 실패 · 팝업 설정과 연결을 확인하세요.';status()}
    finally{target.disabled=false}
    return;
  }
  if(!active(s)||!s.roster)return;
  if(id==='menu')return openDrawer();
  if(id==='drawerClose'||id==='drawerScrim')return closeDrawer();
  if(Object.hasOwn(DRAWER_TO,id))return drawerGo(DRAWER_TO[id]);
  if(page==='skills' && /^(pve|pvp|Sword|Gun|slot[0-3]|set[0-4]|defaults|skillsCancel|saveSkills)$/.test(id))return editSkills(s,id);
  if(page==='shop'){
    if(target.dataset?.goenh){
      // Into the existing real enhancement sheet of that owned item (no shop-side transaction).
      const item=target.dataset.goenh, c=selected(s);
      if(!c.bag.includes(item)&&!c.storage.includes(item))return;
      render('info');inStorage=c.storage.includes(item);focusItem=item;
      return rerenderInventory(()=>$('details'));
    }
    if(/^(enhBuy1|enhBuy5|enhYes|enhNo|enhReload)$/.test(id))return editEnhance(s,id);
    if(/^(bulk-src-(bag|storage)|bulk-g[1-4]|bulkPreview|bulkYes|bulkYes2|bulkNo|bulkReload)$/.test(id))return editBulk(s,id);
  }
  if(id==='dupcheck'&&page==='create'){
    const raw=$('name').value, problem=checkName(s,raw);
    nameCheck={value:raw,ok:!problem};
    $('name').setCustomValidity('');
    nameStatus(problem||'이 계정 안에서는 사용할 수 있는 이름입니다 · 다른 계정과의 중복은 확인하지 않습니다.');
    return;
  }
  if(Object.hasOwn(jobs,id)){
    job=id;sprite(job);
    for(const k of Object.keys(jobs))$(k).setAttribute('aria-pressed',k===job);
    return;
  }
  if(id.startsWith('pick'))return choose(s,s.roster.characters[Number(id.slice(4))]);
  if(page==='nodes' && /^(nodeTab-[a-z]+|node-[a-z]+-[a-z]+-[A-F]|nodesSave|nodesRevert|nodesReset|nodesResetConfirm|nodesResetCancel|nodesReload)$/.test(id))return editNodes(s,id);
  if((id==='skills'||id==='nodes') && page==='lobby'){
    target.disabled=true;
    try{
      if(await flush(s)&&active(s)&&page==='lobby')render(id);
    }finally{target.disabled=false}
    return;
  }
  if(id==='rankRefresh'&&page==='social'){rankBoard.load();patchRank();return}
  const growthOp={growthQuick:'quick',growthCreate:'create',growthJoin:'join'}[id];
  if((growthOp||id==='growthRetry')&&page==='social'){
    const req=growthOp?{op:growthOp,code:growthOp==='join'?$('growthCode')?.value:undefined}:growthLast;
    if(!req)return;
    if(req.op==='join'&&!validRoomCode(req.code)){
      growthNotice=messageFor('code');growthFailed=false;
      if($('growthCode')){$('growthCode').setCustomValidity(growthNotice);$('growthCode').reportValidity()}
      render('social');
      return;
    }
    growthLast=req;
    return startGrowth(s,req);
  }
  if(id==='growthCancel'&&page==='social'){growthLobby.cancel();growthNotice=messageFor('cancelled');growthFailed=false;render('social');return}
  const pvpOp={pvpQuick:'quick',pvpCreate:'create',pvpJoin:'join'}[id];
  if(pvpOp&&page==='social'){
    // Raw code exactly as typed; nothing else from the input is ever used.
    const code=pvpOp==='join'?$('pvpCode')?.value:undefined;
    if(pvpOp==='join'&&!validRoomCode(code)){
      const problem='방 코드는 영문 대문자와 숫자 8자입니다 (I·O·0·1 제외, 예: ABCD2345).';
      $('pvpCode').setCustomValidity(problem);$('pvpCode').reportValidity();notice=problem;status();
      return;
    }
    target.disabled=true;
    try{
      // Pre-existing normal flush (no-op when nothing is pending). PvP itself never writes the save.
      if(!await flush(s))return;
      if(!active(s)||page!=='social'||frame)return;
      const c=selected(s);
      const config=pvpRequest(pvpOp,visibleArt(c.equipped,c.job),snapshot(s.base,c.characterId),code);
      if(!config){notice='1대1 연습 설정을 확인할 수 없습니다 · 스킬 배치를 다시 저장해 주세요.';status();return}
      enterPvp(config);
    }finally{target.disabled=false}
    return;
  }
  if(id==='start'||id==='startDeep'){
    target.disabled=true;
    try{
      if(!await flush(s))return;
      const latest=decode(s.uid?await auth.read(s.uid):guestRead());
      if(!active(s)||page!=='forest'||frame)return;
      if(latest.revision<s.base.revision||latest.migrated||JSON.stringify(latest.roster)!==JSON.stringify(s.roster))
        throw Error('conflict');
      s.base=latest;
      enter(id==='startDeep'?DEEP.mode:'ordinary');
    }catch(e){
      if(active(s)){s.error=known2(e)||'최신 저장 기록을 확인할 수 없습니다. 새로고침 후 다시 시도하세요.';status()}
    }finally{target.disabled=false}
    return;
  }
  if(page==='info'){
    const c=selected(s);
    if(id==='bag'||id==='storage')return selectTab(id);
    // 0.1.38 filter: view only; any open selection closes so no action can apply to a now-hidden item.
    if(/^inv-f-(all|weapon|armor|jewel)$/.test(id)){
      invFilter=id.slice(6);focusItem=null;selling=null;detailOpen=false;detailKey=null;if(enhPending?.quote.op!=='buy')enhPending=null;
      return rerenderInventory(()=>$(id));
    }
    if(target.dataset?.item){
      if(focusItem!==target.dataset.item){selling=null;if(enhPending?.quote.op!=='buy')enhPending=null}
      focusItem=target.dataset.item;
      const inList=!!target.closest('.grid');
      inStorage=c.storage.includes(focusItem);
      // No auto-scroll to the detail: the list stays where the user was.
      return rerenderInventory(()=>[...document.querySelectorAll('[data-item]')]
        .find(b=>b.dataset.item===focusItem&&!!b.closest('.grid')===inList),true);
    }
    if(id==='sheetClose')return history.state?.sheet?history.back():closeSheet();
    if(ENHANCE_ACTIONS&&/^(enhShop|enhBuy1|enhBuy5|enhUp|enhRisk|enhYes|enhYes2|enhNo|enhReload)$/.test(id))return editEnhance(s,id);
    if(id==='lockToggle'&&focusItem)return editLock(s);
    if(id==='details'){
      selling=null;
      detailOpen=!detailOpen;
      return rerenderInventory(()=>$('details'));
    }
    if(id==='sell'){
      // Explicit two-step sale of an unequipped rolled weapon. Static items have no sale button.
      if(selling!==focusItem){selling=focusItem;return rerenderInventory(()=>$('sell'))}
      selling=null;
      if(sell(c,focusItem,enhFor(c)?.locks)){focusItem=null;return changeRedraw(s,()=>$('sell')??$(inStorage?'storage':'bag'))}
      return rerenderInventory(()=>$('sell')??$(inStorage?'storage':'bag'));
    }
    selling=null;
    if(id==='move'&&transfer(c,focusItem,!inStorage)){
      focusItem=null;return changeRedraw(s,()=>$(inStorage?'storage':'bag'));
    }
    if(id==='equip'&&!inStorage&&equip(c,focusItem)){
      return changeRedraw(s,()=>$('details'));
    }
    // 0.1.36: same roster edit + normal merge as equip (no separate transaction, no bypass).
    if(id==='unequip'&&!inStorage&&unequip(c,focusItem)){
      return changeRedraw(s,()=>$('equip')??$('details'));
    }
  }
  const next={'tab-hunt':'maps','tab-info':'info',social:'social',switch:'select',add:'create',home:'lobby',info:'info',hunt:'maps',forest:'forest',shop:'shop'}[id];
  if(next)render(next);
};

// 0.1.32 enhancement actions. Ask: flush, then quote from the exact committed s.base. Confirm: the quote must still be
// for this very s.base (no dirty state); one transaction, never retried; adopt the committed base + roster, then render.
async function editEnhance(s,id){
  const focus=()=>$('enhYes')??$('enhNo')??$(id)??$('enhShop');
  if(id==='enhShop'){enhShop=!enhShop;if(enhPending?.quote.op==='buy')enhPending=null;return rerenderInventory(()=>$('enhShop'))}
  if(id==='enhNo'){enhPending=null;enhMsg='취소했습니다 · 소모 없음';return rerenderInventory(()=>$('enhShop'))}
  saving=true;
  try{
    if(id==='enhReload'){
      const latest=decode(s.uid?await auth.read(s.uid):guestRead());
      if(!active(s)||(page!=='info'&&page!=='shop'))return;
      if(s.dirty||latest.migrated||latest.revision<s.base.revision)enhMsg='저장 대기 중인 변경이 있어 다시 읽지 않았습니다 · 페이지를 새로고침해 주세요.';
      else{s.base=latest;s.roster=structuredClone(latest.roster);s.error='';enhConflict=false;enhPending=null;enhMsg='최신 기록을 불러왔습니다.'}
      return;
    }
    if(id==='enhYes'||id==='enhYes2'){
      const p=enhPending;enhPending=null;
      if(!p)return;
      const risk=p.quote.op==='risk';
      // 0.1.35: rare / legend risk needs the separate second confirmation (enhYes2 only after the first enhYes).
      if(id==='enhYes2'&&!(risk&&p.stage===2))return;
      if(id==='enhYes'&&risk&&rareRisk(p.quote.item)&&p.stage!==2){enhPending={...p,stage:2};enhMsg='';return}
      if(id==='enhYes'&&risk&&p.stage===2)return;
      if(s.dirty&&!await flush(s))return;
      if(!active(s))return;
      if(p.base!==s.base||s.dirty||JSON.stringify(s.roster)!==JSON.stringify(s.base.roster)){enhMsg='확인 뒤 기록이 바뀌어 실행하지 않았습니다 (소모 없음) · 다시 확인해 주세요.';return}
      // Exactly one roll per confirmed attempt, drawn here (never inside the transaction callback, never redrawn).
      const job=Object.freeze({expected:p.base,quote:Object.freeze({...p.quote}),roll:risk?riskRoll():undefined,error:undefined});
      const holder={...job};
      const ok=await commit(s,s.roster,null,null,null,holder);
      if(!active(s))return;
      if(!ok){
        if(holder.error){s.error='';enhMsg=reasonOf(holder.error);enhConflict=holder.error==='conflict'||holder.error==='forged'}
        else{enhMsg='저장하지 못했습니다 · 자동 재시도 없음. 최신 기록을 다시 읽어 확인해 주세요.';enhConflict=true}
        return;
      }
      if(!s.dirty)s.roster=structuredClone(s.base.roster);
      const q=p.quote;
      if(risk){
        const out=riskOutcome(riskKind(q.item),q.rank,job.roll), nm=nameOf(q.item).replace(/ #[0-9a-z]+$/i,'');
        enhMsg=out==='success'?'위험 강화 성공 · '+nm+' +'+(q.rank+1)+' (-'+q.gold+'G·강화석 '+q.stones+')':
          out==='maintain'?'위험 강화 유지 · '+nm+' +'+q.rank+' 그대로 (-'+q.gold+'G·강화석 '+q.stones+')':
          '위험 강화 파괴 · '+nm+' +'+q.rank+' 장비가 사라졌습니다 (-'+q.gold+'G·강화석 '+q.stones+')';
        if(out==='destroy'&&focusItem===q.item)focusItem=null;
      }
      else enhMsg=q.op==='buy'?'강화석 '+q.count+'개를 샀습니다 (-'+q.gold+'G)':displayName(q.item)+' 강화 완료 · 다음 사냥부터 적용';
      enhConflict=false;
      return;
    }
    if(!await flush(s)||!active(s))return;
    if(s.dirty||JSON.stringify(s.roster)!==JSON.stringify(s.base.roster)){enhMsg='저장 대기 중인 변경이 있어 확인할 수 없습니다 · 잠시 후 다시 시도하세요.';return}
    const base=selected(s.base), view=enhanceView(s.base,base), item=focusItem;
    const op=id==='enhBuy1'||id==='enhBuy5'?'buy':id==='enhRisk'?'risk':'up';
    const q=enhanceQuote(s.base,base,op,op==='buy'?Number(id.slice(6)):item);
    enhPending=q.ok?{quote:q.quote,base:s.base,stage:1}:null;
    enhMsg=q.ok?'':reasonOf(q.reason);
  }catch(e){if(active(s)){enhPending=null;enhMsg=known2(e)||'최신 기록을 읽지 못했습니다 · 연결 확인 후 다시 시도하세요.'}}
  finally{saving=false;if(active(s)&&(page==='info'||page==='shop')&&!frame)rerenderInventory(focus);else if(active(s))status()}
}

// Shared guard of the 0.1.36 writers: flush, then the quote must come from the exact committed s.base (nothing pending).
async function cleanBase(s){
  if(!await flush(s)||!active(s))return false;
  return !s.dirty&&JSON.stringify(s.roster)===JSON.stringify(s.base.roster);
}
async function runExtra(s,run){
  const holder={run,error:undefined};
  const ok=await commit(s,s.roster,null,null,null,null,holder);
  if(ok&&active(s)&&!s.dirty)s.roster=structuredClone(s.base.roster);
  if(!ok&&active(s)&&holder.error)s.error='';
  return {ok,error:holder.error};
}
// 0.1.36 bulk sale: selection toggles clear any preview; preview = bulkQuote on s.base; one or two explicit confirms;
// one transaction (saveBulkSale), never retried, never widened.
async function editBulk(s,id){
  const focus=()=>$(id)??$('bulkPreview')??$('bulkYes');
  const flip=(list,x,all)=>{const on=list.includes(x),next=on?list.filter(y=>y!==x):[...list,x];return all.filter(y=>next.includes(y))};
  if(id.startsWith('bulk-src-')){if(bulkPending)return;bulkSrc=flip(bulkSrc,id.slice(9),BULK_SOURCES);bulkMsg='';return rerenderInventory(focus)}
  if(/^bulk-g[1-4]$/.test(id)){if(bulkPending)return;bulkGr=flip(bulkGr,Number(id.at(-1)),BULK_GRADES);bulkMsg='';return rerenderInventory(focus)}
  if(id==='bulkNo'){bulkPending=null;bulkMsg='취소했습니다 · 판매 안 함 (변경 없음)';return rerenderInventory(()=>$('bulkPreview'))}
  saving=true;
  try{
    if(id==='bulkReload'){
      const latest=decode(s.uid?await auth.read(s.uid):guestRead());
      if(!active(s)||page!=='shop')return;
      if(s.dirty||latest.migrated||latest.revision<s.base.revision)bulkMsg='저장 대기 중인 변경이 있어 다시 읽지 않았습니다 · 페이지를 새로고침해 주세요.';
      else{s.base=latest;s.roster=structuredClone(latest.roster);s.error='';bulkConflict=false;bulkPending=null;bulkMsg='최신 기록을 불러왔습니다.'}
      return;
    }
    if(id==='bulkPreview'){
      bulkPending=null;
      if(!await cleanBase(s)){bulkMsg='저장 대기 중인 변경이 있어 미리보기할 수 없습니다 · 잠시 후 다시 시도하세요.';return}
      const q=bulkQuote(s.base,selected(s.base),bulkSrc,bulkGr);
      bulkPending=q.ok?{quote:Object.freeze({...q.quote}),skipped:q.skipped,base:s.base,stage:1}:null;
      bulkMsg=q.ok?'':(bulkReason[q.reason]||'판매할 수 없습니다.')+(q.reason==='empty'?' '+skippedText(q.skipped):'');
      return;
    }
    if(id==='bulkYes'||id==='bulkYes2'){
      const p=bulkPending;bulkPending=null;
      if(!p)return;
      const rare=p.quote.items.some(x=>(info(x)?.grade??0)>=3);
      // Rare / legend inside: the separate second confirmation (bulkYes2 only after the first bulkYes).
      if(id==='bulkYes'&&p.stage!==1)return;
      if(id==='bulkYes2'&&!(rare&&p.stage===2))return;
      if(id==='bulkYes'&&rare){bulkPending={...p,stage:2};bulkMsg='';return}
      if(!await cleanBase(s)||p.base!==s.base){bulkMsg='미리보기 뒤 기록이 바뀌어 판매하지 않았습니다 (변경 없음) · 다시 미리보기 해 주세요.';return}
      const r=await runExtra(s,doc=>saveBulkSale(doc,p.base,p.quote));
      if(!active(s))return;
      if(!r.ok){bulkMsg=r.error?(bulkReason[r.error]||known2({message:r.error})||'판매하지 못했습니다 · 기존 기록은 그대로입니다.'):'저장하지 못했습니다 · 자동 재시도 없음. 최신 기록을 다시 읽어 확인해 주세요.';
        bulkConflict=!r.error||r.error==='conflict'||r.error==='forged';return}
      if(p.quote.items.includes(focusItem))focusItem=null;
      bulkConflict=false;bulkMsg=p.quote.count+'개 판매 완료 · +'+p.quote.payout+'G';
      return;
    }
  }catch(e){if(active(s)){bulkPending=null;bulkMsg=known2(e)||'최신 기록을 읽지 못했습니다 · 연결 확인 후 다시 시도하세요.'}}
  finally{saving=false;if(active(s)&&page==='shop'&&!frame)rerenderInventory(focus);else if(active(s))status()}
}
// 0.1.36 free lock / unlock of the selected owned rolled item: one click, exact-revision transaction (saveLock).
const lockReason={owned:'보유 중인 장비가 아닙니다',fixed:'기본·고정 옵션 장비는 판매되지 않아 잠글 필요가 없습니다',already:'이미 바뀐 상태입니다 · 최신 기록을 다시 읽어 주세요',
  'lock-cap':'잠금 한도에 도달했습니다',rev:'강화 기록 한도',character:'선택한 캐릭터가 바뀌었습니다','lock-off':'잠금 기능이 꺼져 있습니다'};
async function editLock(s){
  saving=true;
  const item=focusItem;
  try{
    if(!await cleanBase(s)){enhMsg='저장 대기 중인 변경이 있어 잠금을 바꾸지 않았습니다 · 잠시 후 다시 시도하세요.';return}
    const c=selected(s.base), locked=!!enhanceView(s.base,c).locks.includes(item);
    const q=lockQuote(s.base,c,locked?'unlock':'lock',item);
    if(!q.ok){enhMsg=lockReason[q.reason]||reasonOf(q.reason);return}
    const base=s.base, quote=Object.freeze({...q.quote});
    const r=await runExtra(s,doc=>saveLock(doc,base,quote));
    if(!active(s))return;
    if(!r.ok){enhMsg=r.error?(lockReason[r.error]||reasonOf(r.error)):'저장하지 못했습니다 · 자동 재시도 없음. 최신 기록을 다시 읽어 확인해 주세요.';
      enhConflict=!r.error||r.error==='conflict'||r.error==='forged';return}
    enhConflict=false;
    enhMsg=(quote.op==='lock'?'잠금 완료 · 판매·위험 강화에서 보호':'잠금 해제 완료')+' (무료) · '+displayName(item);
  }catch(e){if(active(s))enhMsg=known2(e)||'최신 기록을 읽지 못했습니다 · 연결 확인 후 다시 시도하세요.'}
  finally{saving=false;if(active(s)&&page==='info'&&!frame)rerenderInventory(()=>$('lockToggle'));else if(active(s))status()}
}

function failed(){
  ready=false;
  if(session?.uid)void open();
  if(!session){notice='Google 연결 실패 · 새로고침하거나 게스트로 입장하세요.';render()}
}
render();
connect(uid=>queueMicrotask(()=>{
  ready=true;
  if(uid && uid!==session?.uid)void open(uid);
  else if(!uid && session?.uid)void open();
  else if(!session){notice='';render()}
}),failed).then(client=>{auth=client;if(session?.uid&&!session.roster)void open(session.uid)}).catch(failed);
