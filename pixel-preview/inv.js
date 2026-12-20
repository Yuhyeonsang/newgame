'use strict';
// Icon inventory: equipped paper-doll slots, a carried-item grid, and a same-slot stat comparison.
// Original inline SVG only. The lobby (no run) and an unsafe battlefield open it read-only; equip/unequip/sell
// repeat every camp, level and ownership check at the moment of the click.
const Inv=(()=>{
const root=()=>document.getElementById('inv');
const esc=t=>String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const ST=['power','hp','speed','cdr','armor','move','steal'];
const NAME={power:'공격력',hp:'최대 체력',speed:'공격속도',cdr:'쿨타임 감소',armor:'받는 피해 감소',move:'이동속도',steal:'생명력 흡수'};
const PCT=new Set(['speed','cdr','armor','move','steal']);
// Camp bulk sale limits: only common, unworn, cheap, non-ring, non-unique gear; at most BULK_CAP items per sale.
const BULK_CAP=20,BULK_PRICE=30;
const SLOT_NAME={weapon:'무기',head:'투구',body:'갑옷',hands:'장갑',feet:'신발',ear:'귀걸이',neck:'목걸이',belt:'벨트',ring1:'반지 I',ring2:'반지 II'};
// 3-column paper doll; null entries are empty grid cells that keep the figure centered.
const DOLL=['neck','head','ear','weapon','body','hands','ring1','belt','ring2',null,'feet',null];
const CAT={weapon:'weapon',head:'armor',body:'armor',hands:'armor',feet:'armor',ear:'acc',neck:'acc',belt:'acc',ring:'acc'};
const FILTERS=[['all','전체'],['weapon','무기'],['armor','방어구'],['acc','장신구']];
const P={
 head:'<path d="M5 23V15C5 8.5 9.5 4 16 4s11 4.5 11 11v8h-6v-6H11v6z"/><rect class="x" x="15" y="3" width="2" height="9"/>',
 body:'<path d="M10 4 3 8l3 6 3-2v16h14V12l3 2 3-6-7-4c-1 2.5-3.5 4-6 4s-5-1.5-6-4z"/><rect class="x" x="15" y="9" width="2" height="19"/>',
 hands:'<path d="M8 28V16l-2-5 2-1 2 3V5h3v8h1V3h3v10h1V5h3v9h1V9h3v12c0 4-3 7-7 7z"/>',
 feet:'<path d="M10 4h9v12l7 4c2 1 3 2.5 3 4.5V28H7V4z"/><rect class="x" x="7" y="24" width="22" height="2.5"/>',
 ear:'<circle cx="16" cy="9" r="4.5" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M16 15l-5 7 5 8 5-8z"/>',
 neck:'<path d="M5 4c0 12 4.5 17 11 17s11-5 11-17" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M16 20l-4.5 4.5L16 30l4.5-5.5z"/>',
 belt:'<rect x="2" y="11" width="28" height="10" rx="2"/><rect x="12" y="9" width="8" height="14" rx="2" fill="none" stroke="#10131d" stroke-width="2"/>',
 ring:'<circle cx="16" cy="19" r="8" fill="none" stroke="currentColor" stroke-width="3.5"/><path d="M11.5 9 16 3l4.5 6L16 14z"/>',
 great:'<path d="M25 2h5v5L15 22l-5-5z"/><path d="M6 17l9 9-2.5 2.5-9-9z" class="x"/><path d="M7 25l-4 4 1.5 1.5 4-4z"/>',
 shield:'<path d="M16 3l11 4v8c0 7-5 11-11 14C10 26 5 22 5 15V7z"/><path d="M16 8v16M10 14h12" fill="none" stroke="#10131d" stroke-width="2.2"/>',
 bow:'<path d="M2 13h17l3-3h5v4h3v5h-7l-2 4h-3l-.5-4H12l-3 7H5l2-7H2z"/>'
};
const icon=k=>'<svg class="ico" viewBox="0 0 32 32" fill="currentColor" aria-hidden="true" focusable="false">'+(P[k]||P.ring)+'</svg>';
const SIL='<svg class="sil" viewBox="0 0 100 160" aria-hidden="true" focusable="false"><g fill="#212840" stroke="#38426a" stroke-width="1.5"><circle cx="50" cy="22" r="14"/><path d="M32 42h36l6 44-9 3-3-26v30l5 53H54l-4-42-4 42H33l5-53V63l-3 26-9-3z"/></g></svg>';
let st,snap,last='',opener=null;
const level=()=>Hunt.stat.lv;
const unit=k=>PCT.has(k)?'%':'';
const inRun=()=>typeof s!=='undefined'&&!!s;
const canAct=()=>inRun()&&inCamp();

function snapshot(){
 const k=inRun()?s.k:selected,v=RPG.view(),items=[];
 for(const i of bag.list){
  const m=model[i.id];if(!m||m.k!==k)continue;
  const o=i.options||{},stats={power:i.power+(o.power||0),hp:i.life+(o.hp||0)};
  for(const x of ['speed','cdr','armor','move','steal'])if(o[x])stats[x]=o[x];
  items.push({uid:i.uid,src:'w',slot:'weapon',group:'weapon',icon:k,name:m.name,title:(i.rank!=null?'['+Hunt.rarity[i.rank].name+'] ':'')+m.name,
   rank:i.rank??0,req:i.rank!=null?i.req:0,stats,note:m.skill+' · '+m.desc,price:8+i.power*2+i.life,
   worn:bag.eq[k]===i.uid&&(i.req||1)<=level()?'weapon':null});
 }
 for(const g of v.gear){
  const stats={...g.options};if(g.base)stats.armor=(stats.armor||0)+g.base;
  items.push({uid:g.uid,src:'g',slot:null,group:g.group,icon:g.group,name:g.name,title:g.title,rank:g.rank,req:g.req,stats,
   note:g.uniqueText?'고유: '+g.uniqueText:'',price:g.price,unique:!!g.unique,worn:Object.keys(v.wear).find(sl=>v.wear[sl]===g.uid)||null});
 }
 return {k,items,v};
}
const at=slot=>snap.items.find(i=>i.worn===slot)||null;
const byUid=uid=>snap.items.find(i=>i.uid===uid)||null;
const colorOf=rank=>Hunt.rarity[Math.max(0,Math.min(3,rank|0))].color;
const rankName=rank=>Hunt.rarity[Math.max(0,Math.min(3,rank|0))].name;
function target(it){
 if(it.worn)return it.worn;
 if(it.group==='weapon')return 'weapon';
 if(it.group==='ring')return st.ring||(!at('ring1')?'ring1':!at('ring2')?'ring2':'ring1');
 return it.group;
}
const fits=(it,slot)=>it.group==='weapon'?slot==='weapon':it.group==='ring'?slot==='ring1'||slot==='ring2':it.group===slot;
const lockedBy=it=>it.req>level();

function slotHtml(slot){
 if(!slot)return '<span></span>';
 const it=at(slot),sel=it?st.sel===it.uid:st.slot===slot&&!st.sel,group=slot.replace(/\d$/,'');
 const label=SLOT_NAME[slot]+(it?': '+it.title+(it.req?' 착용 Lv.'+it.req:''):': 비어 있음');
 return '<button type="button" class="slot'+(it?' r'+it.rank:' empty')+(sel?' sel':'')+'" style="--c:'+(it?colorOf(it.rank):'#46507a')+'" data-act="slot" data-slot="'+slot+'" aria-pressed="'+sel+'" aria-label="'+esc(label)+'">'
  +icon(it?it.icon:group==='weapon'?snap.k:group)+'<small>'+(it?(it.req?'Lv.'+it.req:it.group==='weapon'?'기본':'무제한'):SLOT_NAME[slot])+'</small>'+(it&&it.rank?'<u>'+'◆'.repeat(it.rank)+'</u>':'')+'</button>';
}
function cellHtml(it,i){
 const bulk=!!st.bulk,ok=bulk&&bulkOk(it),pick=bulk&&st.bulk.sel.has(it.uid);
 const sel=bulk?pick:st.sel===it.uid,lock=lockedBy(it);
 const label=it.title+' '+(SLOT_NAME[it.group==='ring'?'ring1':it.group]||'').replace(/ I$/,'')+(it.req?' 착용 Lv.'+it.req:'')+(it.worn?' 장착 중':'')+(lock?' 레벨 부족':'')+(bulk?(ok?' · 일괄 판매 '+it.price+'G'+(pick?' 선택됨':''):' · 일괄 판매 불가'):'');
 return '<button type="button" class="cell r'+it.rank+(sel?' sel':'')+(it.worn?' worn':'')+(lock?' lock':'')+(bulk&&!ok?' dim':'')+(pick?' bsel':'')+'" style="--c:'+colorOf(it.rank)+'" data-act="item" data-i="'+i+'" aria-pressed="'+sel+'"'+(bulk&&!ok?' aria-disabled="true"':'')+' aria-label="'+esc(label)+'">'
  +icon(it.icon)+(it.req?'<small>Lv.'+it.req+'</small>':'')+(it.rank?'<u>'+'◆'.repeat(it.rank)+'</u>':'')+(pick?'<b>✓</b>':it.worn?'<b>장착</b>':'')+'</button>';
}
// ---- camp bulk sale -----------------------------------------------------------------------------------------
// Eligible = common rank, not worn (also not worn by any class), no unique effect, not a ring, price <= BULK_PRICE.
// Rare and above only sell through the single-item confirmation. Nothing is mutated until the explicit confirm.
const weaponHeld=uid=>Object.values(bag.eq).includes(uid);
function bulkOk(it){
 return !!it&&!it.worn&&!(it.src==='w'&&weaponHeld(it.uid))&&(it.rank|0)===0&&it.group!=='ring'&&!it.unique&&it.price>=0&&it.price<=BULK_PRICE;
}
const bulkEligible=()=>snap.items.filter(bulkOk);
function bulkPicked(){
 const items=[...st.bulk.sel].map(byUid).filter(Boolean);
 return {items,total:items.reduce((a,i)=>a+i.price,0)};
}
function bulkToggle(uid){
 const b=st.bulk,it=byUid(uid);if(!b||!bulkOk(it))return;
 b.ask=false;b.msg='';
 if(b.sel.has(uid))b.sel.delete(uid);
 else if(b.sel.size<BULK_CAP)b.sel.add(uid);
 else b.msg='한 번에 최대 '+BULK_CAP+'개까지 고를 수 있어요.';
}
// Commit: re-read the live bag, re-check EVERY item and the previewed total, then change everything or nothing.
function bulkCommit(){
 const b=st.bulk;if(!b||!b.ask)return false;
 b.ask=false;snap=snapshot();
 const uids=[...b.sel],items=uids.map(byUid);
 const stale=m=>{b.sel=new Set(uids.filter(u=>bulkOk(byUid(u))));b.msg=m||'목록이 바뀌어 아무것도 팔지 않았어요. 선택을 다시 확인해 주세요.';return false;};
 if(!canAct()||!uids.length||uids.length>BULK_CAP||items.some(it=>!bulkOk(it)))return stale();
 const total=items.reduce((a,i)=>a+i.price,0);
 if(total!==b.total||uids.length!==b.count)return stale();
 const weapons=items.filter(i=>i.src==='w'),gear=items.filter(i=>i.src==='g');
 if(weapons.some(i=>!bag.list.some(v=>v.uid===i.uid)||weaponHeld(i.uid)))return stale();
 const gearTotal=gear.length?RPG.sellMany(gear.map(i=>i.uid),gear.reduce((a,i)=>a+i.price,0)):0;
 if(gearTotal===null)return stale();
 const gone=new Set(weapons.map(i=>i.uid));
 bag.list=bag.list.filter(v=>!gone.has(v.uid));bag.coins+=total;saveGear();
 b.sel=new Set();b.total=0;b.count=0;b.msg='판매 완료 · '+items.length+'개 · +'+total+'G';
 sync();return true;
}
function bulkHtml(){
 const b=st.bulk,{items,total}=bulkPicked(),elig=bulkEligible().length;
 let h='<h3>일괄 판매</h3><p class="meta">일반 등급 · 미착용 · '+BULK_PRICE+'G 이하 장비만 고를 수 있어요. 반지, 희귀 이상, 고유 효과, 착용 중인 장비는 일괄 판매에서 제외돼요. 희귀 이상은 개별 판매에서 한 번 더 확인해요.</p>'
  +'<p class="sum" role="status">선택 '+items.length+' / '+BULK_CAP+'개 · 예상 수익 '+total+'G · 판매 가능 '+elig+'개</p>';
 if(b.msg)h+='<p class="why" role="status">'+esc(b.msg)+'</p>';
 if(items.length)h+='<ul class="bulkList">'+items.map(i=>'<li>'+esc(i.title)+' <b>'+i.price+'G</b></li>').join('')+'</ul>';
 if(b.ask)h+='<p class="warn">'+items.length+'개를 합계 '+total+'G에 팔면 되돌릴 수 없어요.</p><div class="acts"><button type="button" data-act="bulkno">취소</button><button type="button" class="danger" data-act="bulkgo">정말 판매 · '+items.length+'개 · '+total+'G</button></div>';
 else h+='<div class="acts"><button type="button" data-act="bulkall"'+(elig?'':' disabled')+'>조건에 맞는 장비 선택 ('+Math.min(elig,BULK_CAP)+')</button><button type="button" data-act="bulknone"'+(items.length?'':' disabled')+'>선택 해제</button>'
  +'<button type="button" class="primary" data-act="bulkask"'+(items.length?'':' disabled')+'>선택 판매 · '+total+'G</button><button type="button" data-act="bulkoff">일괄 판매 닫기</button></div>';
 return h;
}
function rowsFor(it,cur,single){
 const keys=ST.filter(k=>(it.stats[k]||0)||(cur&&cur.stats[k]));
 if(!keys.length)return '<tr><td colspan="4">옵션 없음</td></tr>';
 return keys.map(k=>{
  const b=it.stats[k]||0,a=cur?cur.stats[k]||0:0,d=b-a,u=unit(k);
  if(single)return '<tr><th scope="row">'+NAME[k]+'</th><td colspan="3">+'+b+u+'</td></tr>';
  const cls=d>0?'up':d<0?'down':'same',txt=d>0?'▲ +'+d+u:d<0?'▼ −'+(-d)+u:'＝ 같음';
  return '<tr><th scope="row">'+NAME[k]+'</th><td>'+(cur?a+u:'—')+'</td><td>'+b+u+'</td><td class="'+cls+'">'+txt+'</td></tr>';
 }).join('');
}
// Equipped cooldown aggregate: raw sum of worn pieces (weapon included) vs what the game really applies (RPG caps it).
// A piece already worn elsewhere leaves its old slot first, so it is never counted twice.
const rawCdr=()=>snap.items.reduce((a,i)=>a+(i.worn?i.stats.cdr||0:0),0);
function cdrHtml(it,cur,slot,single){
 const now=rawCdr(),mine=it.stats.cdr||0;
 if(single||(cur&&cur.uid===it.uid))return now?'<p class="sum cdr">'+esc(RPG.cdrTotalText(now))+'</p>':'';
 const c=RPG.cdrChange(now,[cur?cur.stats.cdr||0:0,it.worn&&it.worn!==slot?mine:0],mine);
 return c.rawBefore||c.rawAfter?'<p class="sum cdr">'+esc(RPG.cdrText(c))+'</p>':'';
}
function detailHtml(){
 if(st.bulk)return bulkHtml();
 const it=st.sel?byUid(st.sel):null,camp=canAct();
 if(!it){
  const worn=snap.items.filter(i=>i.worn),sum={};
  for(const w of worn)for(const k of ST)if(w.stats[k])sum[k]=(sum[k]||0)+w.stats[k];
  const line=ST.filter(k=>sum[k]&&k!=='cdr').map(k=>NAME[k]+' +'+sum[k]+unit(k)).join(' · ');
  const emptySlot=st.slot&&!at(st.slot);
  return '<h3>'+(emptySlot?SLOT_NAME[st.slot]+' · 비어 있음':'장비를 눌러 보세요')+'</h3>'
   +'<p>'+(emptySlot?'이 칸에 맞는 가방 장비 '+snap.items.filter(i=>fits(i,st.slot)).length+'개':'칸이나 가방 아이콘을 누르면 이름·능력치·현재 장비와의 차이가 여기에 나와요.')+'</p>'
   +'<p class="sum">'+(line||sum.cdr?'장착 합계'+(line?' · '+esc(line):''):'아직 장착한 장비가 없어요.')+'</p>'
   +(sum.cdr?'<p class="sum cdr">'+esc(RPG.cdrTotalText(sum.cdr))+'</p>':'')+modeNote(camp);
 }
 const slot=target(it),cur=it.worn?null:at(slot),single=!!it.worn;
 const lock=lockedBy(it);
 let h='<h3 style="color:'+colorOf(it.rank)+'">'+icon(it.icon)+'<span>'+esc(it.title)+'</span></h3>'
  +'<p class="meta">'+SLOT_NAME[it.group==='ring'?(it.worn||slot):it.group]+' · '+rankName(it.rank)+' · '+(it.req?'착용 Lv.'+it.req+(lock?' <b class="down">(현재 Lv.'+level()+')</b>':''):'레벨 제한 없음')+(it.worn?' · <b class="up">장착 중</b>':'')+'</p>';
 if(!single&&it.group==='ring')h+='<p class="meta">비교·장착 칸 <button type="button" class="mini" data-act="ring" aria-label="비교할 반지 칸 바꾸기">'+SLOT_NAME[slot]+' ⇄</button></p>';
 h+='<table><thead><tr><th></th>'+(single?'<th colspan="3">능력치</th>':'<th>장착 중</th><th>선택</th><th>차이</th>')+'</tr></thead><tbody>'
  +(single?'':'<tr class="who"><th></th><td colspan="3">'+(cur?esc(cur.title):'비어 있는 '+SLOT_NAME[slot]+' 칸')+' → '+esc(it.name)+'</td></tr>')
  +rowsFor(it,cur,single)+'</tbody></table>'+cdrHtml(it,cur,slot,single);
 if(it.note)h+='<p class="note2">'+esc(it.note)+'</p>';
 if(!camp)h+=modeNote(false);
 h+='<div class="acts">';
 if(st.ask&&!it.worn){
  h+='<p class="warn">'+esc(it.title)+'을(를) '+it.price+'G에 팔면 되돌릴 수 없어요.</p>'
   +'<button type="button" data-act="sellno">취소</button><button type="button" class="danger" data-act="sellgo"'+(camp?'':' disabled')+'>정말 판매 · '+it.price+'G</button>';
 }else if(it.worn){
  h+='<button type="button" data-act="unequip"'+(camp?'':' disabled')+'>장착 해제</button>';
 }else{
  h+='<button type="button" class="primary" data-act="equip"'+(camp&&!lock?'':' disabled')+'>'+(lock?'Lv.'+it.req+' 필요':'장착'+(it.group==='ring'?' · '+SLOT_NAME[slot]:''))+'</button>'
   +'<button type="button" data-act="ask"'+(camp?'':' disabled')+'>판매 · '+it.price+'G</button>';
 }
 return h+'</div>';
}
function modeNote(camp){
 return camp?'':'<p class="why">'+(inRun()?'읽기 전용 · 전투는 멈춰 있어요. 바닥의 푸른 원(안전지대)에서만 장착·해제·판매할 수 있어요.':'읽기 전용 · 사냥터의 안전지대(푸른 원)에서 장착·판매할 수 있어요.')+'</p>';
}
function render(){
 const el=root();if(!el)return;
 snap=snapshot();
 const camp=canAct(),others=bag.list.filter(i=>model[i.id]&&model[i.id].k!==snap.k).length;
 const shown=snap.items.map((it,i)=>[it,i]).filter(([it])=>(st.filter==='all'||CAT[it.group]===st.filter)&&(!st.group||it.group===st.group));
 const chips=FILTERS.map(([f,n])=>'<button type="button" class="chip" data-act="filter" data-f="'+f+'" aria-pressed="'+(st.filter===f&&!st.group)+'">'+n+'</button>').join('')
  +(st.group?'<button type="button" class="chip on" data-act="filter" data-f="all" aria-pressed="true">'+SLOT_NAME[st.group==='ring'?'ring1':st.group].replace(/ I$/,'')+'만 보기 ✕</button>':'');
 const carried=snap.items.length;
 const grid=shown.length?shown.map(([it,i])=>cellHtml(it,i)).join('')
  :'<div class="blank" role="note"><svg class="ico" viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="9" width="22" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3 3"/><path d="M11 9V6h10v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>'
   +'<b>'+(carried?'이 조건에 맞는 장비가 없어요':'가방이 비어 있어요')+'</b><span>'+(carried?'위의 필터를 바꿔 보세요.':'몬스터를 잡으면 바닥에 장비가 떨어져요. 가까이 가서 주운 뒤 안전지대에서 장착하세요. 정예와 보스일수록 좋은 장비가 나와요.')+'</span></div>';
 el.innerHTML='<section class="invPanel" aria-label="장비 가방">'
  +'<header class="invHead"><h2 id="invTitle">장비 · 가방</h2><span class="invGold">'+bag.coins.toLocaleString('ko-KR')+' G</span>'
  +(camp?'<button type="button" data-act="skills">스킬 설정</button><button type="button" data-act="bulk" aria-pressed="'+!!st.bulk+'">일괄 판매</button>':'')+'<button type="button" data-act="close">닫기</button>'
  +'<span class="invMode'+(camp?' ok':'')+'">'+(camp?'안전지대 · 장착·해제·판매 가능':inRun()?'읽기 전용 · 안전지대 밖':'읽기 전용 · 로비')+'</span></header>'
  +'<div class="invMain"><div class="invBody"><div class="doll">'+SIL+DOLL.map(slotHtml).join('')+'</div>'
  +'<div class="chips" role="group" aria-label="가방 필터">'+chips+'<span class="cnt">가방 '+carried+(others?' · 다른 직업 무기 '+others:'')+'</span></div>'
  +'<div class="grid" role="group" aria-label="가방 장비">'+grid+'</div></div>'
  +'<aside class="invDetail" aria-live="polite">'+detailHtml()+'</aside></div></section>';
 last=el.innerHTML;
 el.onclick=ev=>{
  const n=ev.target&&ev.target.closest?ev.target.closest('[data-act]'):null;if(!n)return;
  const d=n.dataset||{};run(d.act,{slot:d.slot,f:d.f,uid:d.i!==undefined?snap.items[Number(d.i)]?.uid:undefined});
 };
}
function pickSlot(slot){
 const it=at(slot);st.ask=false;
 if(it){st.sel=it.uid;st.slot=slot;st.group=null;}
 else{st.sel=null;st.slot=slot;st.group=slot.replace(/\d$/,'');st.filter='all';}
}
function equip(){
 const it=st.sel&&byUid(st.sel);if(!it||it.worn||!canAct()||lockedBy(it))return false;
 const slot=target(it);
 if(it.src==='w'){
  if(!bag.list.some(v=>v.uid===it.uid))return false;
  const before=s.p.hp;bag.eq[s.k]=it.uid;refreshGear();s.p.hp=Math.min(s.p.max,before);saveGear();
 }else if(!RPG.wear(slot,it.uid))return false;
 sync();return true;
}
function unequip(){
 const it=st.sel&&byUid(st.sel);if(!it||!it.worn||!canAct())return false;
 if(it.src==='w'){const before=s.p.hp;delete bag.eq[s.k];refreshGear();s.p.hp=Math.min(s.p.max,before);saveGear();}
 else if(!RPG.unwear(it.worn))return false;
 sync();return true;
}
function sell(){
 const it=st.sel&&byUid(st.sel);st.ask=false;
 if(!it||it.worn||!canAct())return false;
 if(it.src==='w'){
  if(!bag.list.some(v=>v.uid===it.uid)||Object.values(bag.eq).includes(it.uid))return false;
  bag.list=bag.list.filter(v=>v.uid!==it.uid);bag.coins+=it.price;saveGear();
 }else if(!RPG.sell(it.uid))return false;
 st.sel=null;sync();return true;
}
function run(act,d={}){
 // While bulk mode is open the single-item actions are inert, so nothing is equipped or sold by accident.
 if(st.bulk&&['equip','unequip','ask','sellgo','sellno','slot','ring'].includes(act))return;
 switch(act){
  case 'close':close();return;
  case 'skills':if(!canAct())return;hide();RPG.spells();return;
  case 'bulk':if(canAct()){st.bulk=st.bulk?null:{sel:new Set(),ask:false,msg:'',total:0,count:0};st.ask=false;}break;
  case 'bulkoff':st.bulk=null;break;
  case 'bulkall':if(st.bulk&&canAct()){snap=snapshot();st.bulk.sel=new Set(bulkEligible().slice(0,BULK_CAP).map(i=>i.uid));st.bulk.ask=false;st.bulk.msg='';}break;
  case 'bulknone':if(st.bulk){st.bulk.sel=new Set();st.bulk.ask=false;st.bulk.msg='';}break;
  case 'bulkask':if(st.bulk&&canAct()){snap=snapshot();const {items,total}=bulkPicked();if(items.length&&items.every(bulkOk)){st.bulk.ask=true;st.bulk.total=total;st.bulk.count=items.length;st.bulk.msg='';}}break;
  case 'bulkno':if(st.bulk)st.bulk.ask=false;break;
  case 'bulkgo':bulkCommit();break;
  case 'slot':pickSlot(d.slot);break;
  case 'item':if(st.bulk){if(d.uid)bulkToggle(d.uid);break;}if(d.uid&&byUid(d.uid)){st.sel=d.uid;st.ask=false;}break;
  case 'filter':st.filter=d.f||'all';st.group=null;st.slot=null;break;
  case 'ring':st.ring=target(byUid(st.sel)||{group:'ring'})==='ring1'?'ring2':'ring1';break;
  case 'equip':equip();break;
  case 'unequip':unequip();break;
  case 'ask':if(canAct())st.ask=true;break;
  case 'sellno':st.ask=false;break;
  case 'sellgo':sell();break;
  default:return;
 }
 render();refocus(act,d);
}
function refocus(act,d){
 const el=root();if(!el||!el.querySelector)return;
 const q=act==='slot'?'[data-slot="'+d.slot+'"]':act==='item'&&d.uid?'[data-i="'+snap.items.findIndex(i=>i.uid===d.uid)+'"]':'[data-act="'+(act==='sellgo'||act==='sellno'?'ask':act==='equip'||act==='unequip'?'close':act==='bulkgo'||act==='bulkno'||act==='bulkask'?'bulkall':act)+'"]';
 const n=el.querySelector(q);if(n&&n.focus)n.focus({preventScroll:true});
}
function open(){
 const lobby=!inRun();opener=lobby?document.getElementById('equipment'):null;
 st={sel:null,slot:null,group:null,filter:'all',ask:false,ring:null};
 snap=snapshot();
 const first=snap.items.find(i=>!i.worn)||snap.items.find(i=>i.worn);if(first)st.sel=first.uid;
 render();const el=root();el.hidden=false;
 const f=el.querySelector&&el.querySelector('[data-act="close"]');
 requestAnimationFrame(()=>f&&f.focus&&f.focus({preventScroll:true}));
}
function hide(){const el=root();if(el)el.hidden=true;}
function close(){
 hide();
 if(typeof mode!=='undefined'&&mode==='bag'){playing();sync();}
 else if(opener&&opener.focus)requestAnimationFrame(()=>opener.focus({preventScroll:true}));
}
return {open,hide,close,run,snapshot:()=>(snap=snapshot()),state:()=>st,get html(){return last;}};
})();
globalThis.invReady=true;
