import {connect} from './auth.js?v=026-goblin';
import {transfer,equip,profile,decode,merge,items,SLOTS,RARITY,baseOf,slotOf,resolveCatalog,jobs,validName,nextXp} from './forest.js?v=026-goblin';

const $=id=>document.getElementById(id);
const key='nightRift.guest.forestRoster015';
let auth, session, frame, page='login', job='greatsword', ready=false, notice='';
const selected=s=>s?.roster?.characters.find(c=>c.characterId===s.roster.selectedId);
const active=s=>s && s===session && (!s.uid || auth?.uid()===s.uid);
const guestRead=()=>JSON.parse(localStorage.getItem(key)??'null');
const button=(id,label,primary=false)=>`<button id="${id}" class="${primary?'primary':''}">${label}</button>`;

let focusItem, catalog, inStorage=false;
fetch('./unity-0.1.16-goblin/guide_manifest.json').then(r=>r.json()).then(data=>{
  catalog=resolveCatalog(data)||undefined;
}).catch(()=>{}).finally(()=>{if(page==='info'||page==='forest')render()});

const esc=s=>String(s).replace(/[&<>"']/g,ch=>'&#'+ch.charCodeAt(0)+';');
const nameOf=id=>Object.hasOwn(items,id)?items[id].name:'';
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

const statRows=[['atk','공격'],['def','방어'],['hp','체력'],['speed','이속%'],['damage','피해'],
  ['cooldown','간격(초)'],['range','사거리'],['knock','넉백'],['lifesteal','흡혈%']];
const num=v=>String(Number(Number(v).toFixed(3)));
// Rows for every stat either item has. Lower cooldown is better.
function compareRows(current,item){
  if(!catalog)return '';
  const a=current?catalog.stats[current]:null,b=catalog.stats[item];
  return statRows.map(([key,label])=>{
    const x=a?a[key]:0,y=b[key];
    if(!x&&!y)return '';
    const d=Number((y-x).toFixed(3));
    const better=(key==='cooldown'?-d:d)>0;
    return '<tr><th scope="row">'+label+'</th><td>'+(a?num(x):'-')+'</td><td>'+num(y)+'</td><td>'+
      (d?'<em class="'+(better?'up':'down')+'">'+(d>0?'+':'')+num(d)+'</em>':'=')+'</td></tr>';
  }).join('');
}
function inventory(c){
  const list=inStorage?c.storage:c.bag;
  if(!list.includes(focusItem))focusItem=list[0];
  const item=focusItem, owned=!!item, worn=owned&&c.equipped.includes(item);
  const slot=owned?slotOf(item):null, current=slot?c.equipped.find(id=>slotOf(id)===slot):undefined;
  // Only truly equipped items fill a slot; owned-but-unequipped items stay in the bag grid.
  const cells=SLOTS.map(([key,label])=>{
    const id=c.equipped.find(x=>slotOf(x)===key);
    if(!id)return '<button disabled class="slot empty" aria-label="'+label+' 비어 있음">'+icon(slotIcon[key])+
      '<span>'+label+'</span><small>빈칸</small></button>';
    return '<button data-item="'+id+'" class="slot worn r-'+items[id].rarity+'" aria-pressed="'+(slot===key)+'" aria-label="'+
      esc(label+' 장착: '+nameOf(id))+'">'+icon(id)+'<span>'+esc(nameOf(id))+'</span><small class="badge">장착</small></button>';
  });
  const tiles=list.map(id=>{
    const on=c.equipped.includes(id),it=items[id];
    const state=on?'장착 중':inStorage?'창고 보관':'가방';
    return '<button data-item="'+id+'" aria-label="'+esc(it.name+' · '+RARITY[it.rarity]+' · '+state)+'" aria-pressed="'+(id===item)+
      '" class="tile r-'+it.rarity+(on?' worn':'')+'">'+icon(id)+'<span>'+esc(it.name)+'</span>'+
      (on?'<small class="badge">장착</small>':inStorage?'<small class="badge store">보관</small>':'')+'</button>';
  });
  const actions=inStorage?button('move','가방으로 찾기',true):
    worn?'<button disabled>장착 중 · 창고 보관 불가</button>':
    button('equip',current?'교체':'장착',true)+button('move','창고에 맡기기');
  let detail='<div class="detail">창고가 비어 있습니다.<br>가방에서 미장착 장비를 골라 맡기세요.</div>';
  if(owned){
    const it=items[item],rows=compareRows(current,item);
    const where=worn?'장착 중':inStorage?'창고 보관 중 · 가방으로 찾은 뒤 장착할 수 있습니다':'가방 · 미장착';
    const info=catalog?.stats[item]?.description;
    detail='<div class="detail"><strong>'+esc(slotLabel[slot])+' · '+esc(it.name)+
      ' <small class="rar r-'+it.rarity+'">'+RARITY[it.rarity]+'</small></strong>'+
      '<p class="state">'+where+'</p>'+(info?'<p class="desc">'+esc(info)+'</p>':'')+
      '<p class="vs">현재 <b>'+esc(current?nameOf(current):'빈칸')+'</b> → 선택 <b>'+esc(it.name)+'</b></p>'+
      (rows?'<table class="cmp"><thead><tr><th scope="col">능력치</th><th scope="col">현재</th><th scope="col">선택</th><th scope="col">차이</th></tr></thead><tbody>'+
        rows+'</tbody></table>':'<p class="values">능력치 정보를 불러올 수 없습니다.</p>')+
      '<div class="row">'+actions+'</div></div>';
  }
  return `<div class="rack">${cells.join('')}</div><div class="pack">
    <div class="row"><button id="bag" aria-pressed="${!inStorage}">가방 · ${c.bag.length}</button>
    <button id="storage" aria-pressed="${inStorage}">창고 · ${c.storage.length}</button></div>
    ${owned?`<div class="grid">${tiles.join('')}</div>`:''}${detail}
    </div>`;
}

const pct=v=>(Math.round(v*10000)/100)+'%';
const dropFallback={goblin_melee:['gs_basic','gun_basic','torso_leather','pants_leather','shoes_leather'],
  goblin_archer:['gun_basic','gs_basic','shoes_leather','necklace_fang'],goblin_mage:['earring_green','ring_copper','necklace_fang']};
function forestDrops(){
  const monsters=[['goblin_melee','melee','전사'],['goblin_archer','archer','궁수'],['goblin_mage','mage','마법사']];
  const rows=monsters.map(([cid,art,title])=>{
    const list=catalog?catalog.drops.filter(d=>d.creature===cid).map(d=>esc(nameOf(d.gear))+' '+pct(d.chance)):
      dropFallback[cid].map(id=>esc(nameOf(id)));
    return `<div class="drop"><img alt="" src="art/goblin_${art}_south_idle.png"><div>고블린 ${title}<p>${list.join(' · ')}</p></div></div>`;
  }).join('');
  const groups=['uncommon','rare'].map(r=>{
    const ids=Object.keys(items).filter(id=>items[id].rarity===r);
    const list=ids.map(id=>{
      const s=catalog?.stats[id];
      return esc(nameOf(id))+(s?' (Lv.'+s.minLevel+'+ '+pct(s.chance)+')':'');
    });
    return '<p class="rarity"><span class="rar r-'+r+'">'+RARITY[r]+'</span> '+list.join(' · ')+'</p>';
  }).join('');
  return '<b>몬스터별 기본 장비 <span class="rar r-common">'+RARITY.common+'</span></b>'+rows+
    '<p class="rarity">'+(catalog?.pity?catalog.pity+'번 연속 실패하면 아직 없는 기본 장비 1개 보장 · ':'')+
    '모두 모은 뒤 중복은 소량 금화로 바뀌고 기존 장비는 그대로입니다.</p>'+
    '<b>옵션 장비 · 같은 외형, 모든 몬스터 · 확률 낮음</b>'+groups;
}

function status(){
  const s=session;
  $('retry').hidden=!s?.error;
  $('status').textContent=notice || s?.error || (!s ? (ready?'모험을 시작하세요':'로그인 상태 확인 중…') :
    !s.roster?'캐릭터 확인 중…':s.dirty?'저장 대기 중 · 창을 닫지 마세요':
    (s.uid?'Google 계정':'게스트 · 이 기기')+(s.saved?' · 저장 완료':''));
}
const campImage=new Image();
campImage.onload=()=>document.querySelector('.scene').classList.add('camp-ready');
campImage.src='art/rift-camp-023.webp';

const clothing=[['pants_leather','pants'],['shoes_leather','shoes'],['torso_leather','armor']];
const requests=new WeakMap();
const portraitVersion={gs:'025',gun:'023'};
function portrait(host,equipped,type){
  // Variants share base art: layer by base id.
  const worn=equipped.map(baseOf).filter(Boolean);
  const weapon=worn.includes('gun_basic')||(!worn.includes('gs_basic')&&type==='gun')?'gun':'gs';
  const parts=clothing.filter(([id])=>worn.includes(id)).map(([,part])=>part);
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
  if(next!==page && page==='lobby' && ['maps','select','info','social'].includes(next) && !history.state?.forestMenu)
    history.pushState({forestMenu:true},'');
  if(next==='info'&&page!==next){inStorage=false;focusItem=selected(session).bag[0]}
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
        `${p.characterId===c.characterId?'◆ ':''}${p.name} · Lv.${p.level}<small>${jobs[p.job]} · 경험치 ${p.xp} · ${p.gold} 골드</small>`)).join('')+
        (list.length<3?button('add','＋ 캐릭터 만들기',true):'')+leave;break;
    case 'create':
      html=`<h2>새 캐릭터 · ${list.length+1}/3</h2>
      <div class="row">${Object.entries(jobs).map(([id,name])=>`<button id="${id}" aria-pressed="${job===id}">${name}</button>`).join('')}</div>
      <form><label for="name">이름 · 한글, 영문, 숫자 2~12자</label>
      <input id="name" maxlength="12" required autocomplete="off" placeholder="캐릭터 이름">
      <p>생성 후 이름과 직업은 변경할 수 없습니다.</p>
      ${button('create','생성하고 입장',true)}</form>`+(c?button('switch','목록으로'):leave);break;
    case 'lobby':
      html='<aside>'+button('switch',icon('people')+'캐릭터')+button('info',icon('torso_leather')+'장비')+'</aside>'+
        '<div class="camp"><div class="badges">'+(c.equipped.map(id=>'<span class="r-'+items[id].rarity+'" title="'+esc(nameOf(id))+'">'+icon(id)+'<span class="sr">'+esc(nameOf(id))+'</span></span>').join('')||'장착 장비 없음')+'</div>'+
        button('hunt',icon('gs_basic')+'사냥터 선택  ›',true)+'</div>';break;
    case 'info':html=inventory(c);break;
    case 'social':html='<h2>소셜</h2>'+['친구','파티','PvP'].map(x=>'<button disabled>'+x+' · 준비 중</button>').join('');break;
    case 'maps':html='<h2>사냥터 선택</h2>'+button('forest','고블린 숲  ›<small>1인 · 획득 장비 보기</small>')+back;break;
    case 'forest':
      html='<h2>고블린 숲</h2>'+forestDrops()+button('start','사냥 시작',true)+back;break;
  }
  const tab={lobby:'home',info:'info',maps:'hunt',forest:'hunt',social:'social'}[page];
  document.querySelector('article').className=tab?'game':'';
  if(tab){
    const profileBar='<div class="profile"><div><strong>'+c.name+'</strong> <b>Lv.'+c.level+'</b><small>'+jobs[c.job]+' · XP '+c.xp+'/'+nextXp(c.level)+'</small>'+
      '<progress aria-label="경험치" value="'+c.xp+'" max="'+nextXp(c.level)+'"></progress></div><b>'+icon('coin')+c.gold+' 골드</b>'+leave+'</div>';
    const nav=[['home','홈','home'],['info','가방·창고','torso_leather'],['hunt','사냥','gs_basic'],['social','소셜','people']];
    html=profileBar+'<div class="content">'+html.replace(back,'')+'</div><nav>'+nav.map(([id,label,img])=>
      '<button id="'+(page==='lobby'&&['hunt','info'].includes(id)?'tab-'+id:id)+'" aria-pressed="'+(tab===id)+'">'+icon(img)+label+'</button>').join('')+'</nav>';
  }
  $('panel').innerHTML=html;
  if(page==='select')list.forEach((p,i)=>{
    const face=document.createElement('span');
    face.className='portrait';
    $('pick'+i).prepend(face);
    portrait(face,p.equipped,p.job);
  });
  if($('google')) $('google').disabled=!ready;
  status();
}

function detach(){
  frame?.remove(); frame=null;
  document.body.classList.remove('play');
  document.querySelector('main').hidden=false;
  $('back').hidden=true;
}
async function open(uid){
  detach();
  clearTimeout(session?.timer);
  notice=session?.dirty?'로그인 상태 변경으로 저장하지 못한 진행이 있습니다.':'';
  if(uid===undefined){session=null;render('login');return}
  const s=session={uid};
  render('loading');
  try{
    const doc=uid?await auth.read(uid):guestRead();
    if(!active(s))return;
    s.base=decode(doc);
    s.roster=structuredClone(s.base.roster);
    render(selected(s)?'lobby':'create');
  }catch{
    if(session===s){s.error='불러오기 실패 · 연결과 저장 데이터를 확인하세요.';status()}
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
    try{
      while(active(s)&&s.dirty){
        const snapshot=structuredClone(s.roster);
        const update=doc=>{
          if(!active(s))throw Error();
          return merge(doc,s.base,snapshot);
        };
        let doc;
        if(s.uid)doc=await auth.write(s.uid,update);
        else {
          const commit=()=>{
            const value=update(guestRead());
            localStorage.setItem(key,JSON.stringify(value));
            return value;
          };
          doc=navigator.locks?await navigator.locks.request(key,commit):commit();
        }
        s.base=decode(doc);
        s.dirty=JSON.stringify(snapshot)!==JSON.stringify(s.roster);
        s.saved=true;s.error='';
      }
      return active(s);
    }catch(e){
      s.error=e.message==='conflict'?'다른 창의 기록과 충돌 · 저장 중단. 새로고침하면 이 창의 변경이 사라집니다.':
        '저장 실패 · 창을 닫지 말고 연결 확인 후 다시 시도하세요.';
      return false;
    }
  })();
  const ok=await s.writing;
  s.writing=null;
  if(active(s))status();
  return ok;
}

const matchingFrame=(version,source)=>version==='026-goblin'&&frame?.isConnected&&source===frame.contentWindow;
window.RiftForestLoad=(version,source)=>active(session)&&matchingFrame(version,source)?JSON.stringify(selected(session)):'';
window.RiftForestSave=(p,version,source)=>{
  const s=session;
  if(!active(s)||!matchingFrame(version,source)||!Array.isArray(p?.storage)||s.leaving)return false;
  try{
    const current=selected(s);
    const next=profile(p,current);
    if([...current.bag,...current.storage].some(id=>!next.bag.includes(id)&&!next.storage.includes(id)))return false;
    if(next.level<current.level || next.kills<current.kills ||
      (next.level===current.level && next.xp<current.xp))return false;
    if(JSON.stringify(next)!==JSON.stringify(current)){
      const moved=JSON.stringify(current.storage)!==JSON.stringify(next.storage);
      Object.assign(current,next);
      change(s,moved);
    }
    return true;
  }catch{return false}
};
function enter(){
  if(history.state?.forestMenu)history.replaceState({hunt:true},'');
  else history.pushState({hunt:true},'');
  frame=document.createElement('iframe');
  frame.title='고블린 숲';
  frame.src='./hunt.html?v=026-goblin';
  document.querySelector('main').hidden=true;
  $('back').hidden=false;
  document.body.classList.add('play');
  document.body.append(frame);
}
async function home(){
  const s=session;
  if(!frame||s.leaving)return;
  s.leaving=true;
  frame.style.pointerEvents='none';
  frame.blur();
  await flush(s);
  if(!active(s))return;
  detach();s.leaving=false;render('lobby');
}
window.onpopstate=()=>{
  if(frame)void home();
  else if(selected(session)&&page!=='lobby')render('lobby');
};
$('back').onclick=()=>history.state?.hunt?history.back():home();
$('retry').onclick=()=>session.roster?flush(session):open(session.uid);
window.addEventListener('beforeunload',e=>{
  if(session?.dirty){void flush(session);e.preventDefault();e.returnValue=true}
});
window.addEventListener('pagehide',()=>flush(session));
document.addEventListener('visibilitychange',()=>{if(document.hidden)void flush(session)});

function choose(s,p){
  s.roster.selectedId=p.characterId;
  change(s,true);render('lobby');
}
$('panel').onsubmit=e=>{
  e.preventDefault();
  const s=session,name=$('name').value.trim();
  if(!active(s)||page!=='create'||s.roster.characters.length>=3)return;
  if(!validName(name)||s.roster.characters.some(p=>p.name===name)){
    $('name').setCustomValidity('중복되지 않는 한글, 영문, 숫자 2~12자를 입력하세요.');
    $('name').reportValidity();return;
  }
  const p={characterId:crypto.randomUUID(),name,job,level:1,xp:0,kills:0,gold:0,bag:[],equipped:[],storage:[]};
  s.roster.characters.push(profile(p));choose(s,p);
};
$('panel').oninput=e=>e.target.setCustomValidity('');
// Bag/storage tabs on touch: switch on a real pointerup near the pointerdown, keyed by tab id
// (not element), so a render() that replaced the panel mid-tap cannot drop the navigation.
// The browser's synthesized click right after is swallowed; mouse and keyboard keep using click.
let tabDown=null,tabTap=null;
const TAB_SLOP=12,TAB_GHOST=800;
function selectTab(id){inStorage=id==='storage';focusItem=null;render()}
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
$('panel').onclick=async e=>{
  const target=e.target.closest('button');
  if(!target||target.disabled||frame)return;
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
  if(Object.hasOwn(jobs,id)){
    job=id;sprite(job);
    for(const k of Object.keys(jobs))$(k).setAttribute('aria-pressed',k===job);
    return;
  }
  if(id.startsWith('pick'))return choose(s,s.roster.characters[Number(id.slice(4))]);
  if(id==='start'){
    target.disabled=true;
    const ok=await flush(s);
    target.disabled=false;
    if(ok&&active(s)&&page==='forest'&&!frame)enter();
    return;
  }
  if(page==='info'){
    const c=selected(s);
    if(id==='bag'||id==='storage')return selectTab(id);
    if(target.dataset?.item){
      focusItem=target.dataset.item;
      inStorage=c.storage.includes(focusItem);
      return render();
    }
    if(id==='move'&&transfer(c,focusItem,!inStorage)){
      focusItem=null;change(s,true);return render();
    }
    if(id==='equip'&&!inStorage&&equip(c,focusItem)){
      change(s,true);return render();
    }
  }
  const next={'tab-hunt':'maps','tab-info':'info',social:'social',switch:'select',add:'create',home:'lobby',info:'info',hunt:'maps',forest:'forest'}[id];
  if(next)render(next);
};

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
