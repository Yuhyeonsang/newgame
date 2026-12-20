import {connect} from './auth.js';
import {profile,decode,merge,gear,jobs,validName,nextXp} from './forest.js';

const $=id=>document.getElementById(id);
const key='nightRift.guest.forestRoster015';
let auth, session, frame, page='login', job='greatsword', ready=false, notice='';
const selected=s=>s?.roster?.characters.find(c=>c.characterId===s.roster.selectedId);
const active=s=>s && s===session && (!s.uid || auth?.uid()===s.uid);
const guestRead=()=>JSON.parse(localStorage.getItem(key)??'null');
const button=(id,label,primary=false)=>`<button id="${id}" class="${primary?'primary':''}">${label}</button>`;
const names=ids=>ids.map(id=>gear[id]).join(' · ')||'없음';

function status(){
  const s=session;
  $('retry').hidden=!s?.error;
  $('status').textContent=notice || s?.error || (!s ? (ready?'모험을 시작하세요':'로그인 상태 확인 중…') :
    !s.roster?'캐릭터 확인 중…':s.dirty?'저장 대기 중 · 창을 닫지 마세요':
    (s.uid?'Google 계정':'게스트 · 이 기기')+(s.saved?' · 저장 완료':''));
}
function sprite(type){
  const worn=page==='create'?[]:selected(session)?.equipped||[];
  const layers=['base'];
  if(worn.includes('pants_leather'))layers.push('pants');
  if(worn.includes('shoes_leather'))layers.push('shoes');
  if(worn.includes('torso_leather'))layers.push('armor');
  layers.push(worn.includes('gun_basic')?'gun':worn.includes('gs_basic')?'greatsword':type);
  $('hero').innerHTML=layers.map(layer=>`<img alt="" src="art/hero_${layer}_south_idle.png">`).join('');
}
function render(next=page){
  if(next!==page && page==='lobby' && ['maps','select','info'].includes(next) && !history.state?.forestMenu)
    history.pushState({forestMenu:true},'');
  page=next;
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
      html=`<p>◆ 숲의 야영지 · 대기 중</p><h2>${c.name} <b>Lv.${c.level}</b></h2>
      <div class="stats">${jobs[c.job]} · 경험치 ${c.xp}/${nextXp(c.level)} · <b>${c.gold} 골드</b>
      <progress aria-label="경험치" value="${c.xp}" max="${nextXp(c.level)}"></progress>
      <p>장착 · ${names(c.equipped)}</p></div>
      <div class="row">${button('info','정보 · 장비')}${button('switch','캐릭터 선택')}</div>
      <div class="row">${['친구','파티','PvP'].map(x=>`<button disabled>${x}<small>준비 중</small></button>`).join('')}</div>`+
        button('hunt','사냥터 선택  ›',true)+leave;break;
    case 'info':
      html=`<h2>${c.name} · ${jobs[c.job]}</h2><p>Lv.${c.level} · 경험치 ${c.xp} · 처치 ${c.kills} · ${c.gold} 골드</p>
      <b>장착 장비</b><div class="stats">${names(c.equipped)}</div>
      <b>가방</b><div class="stats">${names(c.bag)}</div><p>고블린 숲에서 얻은 장비만 표시합니다.</p>`+back;break;
    case 'maps':html='<h2>사냥터 선택</h2>'+button('forest','고블린 숲  ›<small>1인 · 획득 장비 보기</small>')+back;break;
    case 'forest':
      html='<h2>고블린 숲</h2><b>몬스터별 획득 가능 장비</b>'+
        [['melee','전사',[0,1,2,3,4]],['archer','궁수',[0,1,4,5]],['mage','마법사',[6,7,5]]].map(([id,title,items])=>
          `<div class="drop"><img alt="" src="art/goblin_${id}_south_idle.png"><div>고블린 ${title}<p>${items.map(i=>Object.values(gear)[i]).join(' · ')}</p></div></div>`).join('')+
        button('start','사냥 시작',true)+back;break;
  }
  $('panel').innerHTML=html;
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

window.RiftForestLoad=()=>active(session)&&frame?.isConnected?JSON.stringify(selected(session)):'';
window.RiftForestSave=p=>{
  const s=session;
  if(!active(s)||!frame?.isConnected||s.leaving)return false;
  try{
    const current=selected(s);
    const next=profile(p,current);
    if(next.level<current.level || next.kills<current.kills ||
      (next.level===current.level && next.xp<current.xp))return false;
    if(JSON.stringify(next)!==JSON.stringify(current)){
      Object.assign(current,next);
      change(s);
    }
    return true;
  }catch{return false}
};
function enter(){
  if(history.state?.forestMenu)history.replaceState({hunt:true},'');
  else history.pushState({hunt:true},'');
  frame=document.createElement('iframe');
  frame.title='고블린 숲';
  frame.src='./hunt.html';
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
  const p={characterId:crypto.randomUUID(),name,job,level:1,xp:0,kills:0,gold:0,bag:[],equipped:[]};
  s.roster.characters.push(p);choose(s,p);
};
$('panel').oninput=e=>e.target.setCustomValidity('');
$('panel').onclick=async e=>{
  const target=e.target.closest('button');
  if(!target||target.disabled||frame)return;
  const id=target.id,s=session;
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
  const next={switch:'select',add:'create',home:'lobby',info:'info',hunt:'maps',forest:'forest'}[id];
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
