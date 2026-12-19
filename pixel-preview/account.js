'use strict';
// Account data lives only in this tab until a server transaction succeeds.
globalThis.RiftStore=(()=>{
 const fields=new Map([
  ['newgame.rift.alpha.gear.v1','bag'],
  ['newgame.rift.gear-spells.v2','gear'],
  ['newgame.rift.hunt.character.v1','hero'],
  ['newgame.rift.alpha.best','best']
 ]);
 const status=text=>document.getElementById('cloudStatus').textContent=text;
 let session=null,client,display,attempt=0,guest=false,closing=false;
 function validate(data){
  if(data?.version!==1||!Number.isSafeInteger(data.revision)||data.revision<1||
     !data.payload||!Object.keys(data.payload).length)throw Error();
  for(const [name,value] of Object.entries(data.payload)){
   if(![...fields.values()].includes(name)||typeof value!=='string'||value.length>65536)throw Error();
   const obj=JSON.parse(value);
   if(!obj||typeof obj!=='object'||Array.isArray(obj))throw Error();
  }
  return data;
 }
 function guestProgress(){
  const payload={};
  try{
   for(const [key,name] of fields){
    const value=localStorage.getItem(key);
    if(value)payload[name]=value;
   }
   validate({version:1,revision:1,payload});
   const {bag,gear,hero,best}=Object.fromEntries(Object.entries(payload).map(([k,v])=>[k,JSON.parse(v)]));
   if(bag?.coins||bag?.list?.length||gear?.gear?.length||Object.values(gear?.books||{}).some(Boolean)||
      Object.values(gear?.learn||{}).some(a=>a.length)||hero?.lv>1||hero?.xp||
      Object.values(hero?.clears||{}).some(Boolean)||Object.values(best||{}).some(Boolean))return payload;
  }catch{}
 }
 function schedule(s){
  if(s.conflict)return;
  s.dirty=true;
  status('계정 저장 대기 중');
  if(!s.timer)s.timer=setTimeout(()=>flush(s),4000);
 }
 async function flush(s){
  if(!s||s!==session||s.conflict)return false;
  clearTimeout(s.timer);s.timer=null;
  if(s.pending)return (await s.pending)&&flush(s);
  if(!s.dirty)return true;
  s.dirty=false;
  const record={version:1,revision:s.revision+1,payload:{...s.payload}};
  status('계정 저장 중…');
  s.pending=(async()=>{
   try{
    validate(record);
    await client.write(s.uid,s.revision,record,()=>s===session);
    if(s!==session)return false;
    s.revision=record.revision;
    status(s.dirty?'계정 저장 대기 중':'계정 저장 완료');
    return true;
   }catch(e){
    if(s===session){
     s.dirty=true;
     s.conflict=e===conflict;
     status(s.conflict?'저장 충돌 · 다른 창의 기록을 유지했어요. 다시 로그인하세요.':'저장 실패 · 연결 확인 후 로그아웃 시 재시도합니다.');
    }
    return false;
   }
  })();
  const ok=await s.pending;
  s.pending=null;
  return ok;
 }
 function reset(message=''){
  attempt++;if(session?.timer)clearTimeout(session.timer);session=null;guest=false;closing=false;
  status(message);display('entry');
 }
 async function logout(){
  if(closing)return;
  const s=session;
  if(!s)return reset();
  closing=true;
  showLobby('entry');
  $('guest').disabled=$('google').disabled=true;
  try{
   const saved=await flush(s);
   if(session!==s)return;
   if(!saved&&!window.confirm('저장하지 못한 변경이 사라집니다. 그래도 로그아웃할까요?')){
    closing=false;showLobby('jobs');return;
   }
   await client.logout();
   if(session===s)reset();
  }catch{
   if(session===s){closing=false;showLobby('jobs');status('로그아웃 실패 · 다시 시도하세요.')}
  }finally{$('guest').disabled=$('google').disabled=false;}
 }
 async function login(){
  const id=++attempt;
  $('google').disabled=true;
  status('Google 로그인 중…');
  try{
   const uid=await client.login();
   if(id!==attempt){await client.logout();return;}
   status('계정 기록 읽는 중…');
   const data=await client.read(uid);
   if(id!==attempt){await client.logout();return;}
   if(client.uid()!==uid)throw Error();
   if(data!==null)validate(data);
   const progress=data===null&&guestProgress();
   const copy=progress&&window.confirm('비어 있는 계정에 이 브라우저의 게스트 진행을 복사할까요? 취소하면 새로 시작합니다.');
   session={uid,revision:data?.revision||0,payload:copy?progress:data?.payload||{}};
   display('jobs');
   status(data?'계정 기록 불러오기 완료':'새 계정 · 진행하면 저장됩니다.');
   if(copy){schedule(session);await flush(session);}
  }catch{
   if(id===attempt){
    if(client.uid())await client.logout().catch(()=>{});
    if(id===attempt)reset('로그인 또는 기록 읽기 실패 · 다시 시도하거나 게스트로 시작하세요.');
   }
  }finally{$('google').disabled=false;}
 }
 async function connect(){
  try{
   const response=await fetch('./firebase.web.json',{mode:'same-origin',cache:'no-store',credentials:'omit',redirect:'error'});
   if(!response.ok)return;
   const config=await response.json();
   if(typeof config.projectId!=='string'||!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(config.projectId)||
      config.authDomain!==config.projectId+'.firebaseapp.com'||!/^AIza[\w-]{35}$/.test(config.apiKey)||
      !/^1:\d+:web:[a-f0-9]+$/.test(config.appId)||/placeholder|example|replace|your-project/i.test(config.projectId))return;
   const {apiKey,authDomain,projectId,appId}=config;
   enable(await firebaseClient({apiKey,authDomain,projectId,appId}));
  }catch{if(!guest)status('Google 연결 불가 · 게스트로 플레이할 수 있어요.');}
 }
 function enable(adapter){
  client=adapter;
  client.observe(uid=>{
   if(session&&session.uid!==uid)reset(closing?'':'로그인 상태가 변경됐어요. 다시 로그인하세요.');
  });
  $('google').disabled=false;
  $('google').textContent='Google 로그인';
  $('google').onclick=login;
 }
 function bind(render){
  display=render;
  $('google').disabled=true;
  $('guest').onclick=()=>{attempt++;guest=true;status('');display('jobs');};
  addEventListener('pagehide',()=>flush(session));
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush(session);});
  if(typeof fetch==='function')connect();
 }
 return {bind,logout,enable,flush:()=>flush(session),
  get current(){return session||guest||null;},
  getItem(key){return session?session.payload[fields.get(key)]??null:localStorage.getItem(key);},
  setItem(key,value){
   const name=fields.get(key);
   if(!name)return;
   if(!session)return localStorage.setItem(key,value);
   if(session.payload[name]===value)return;
   session.payload[name]=value;schedule(session);
  }
 };
})();

const conflict=new Error('revision mismatch');
async function firebaseClient(config){
 const base='https://www.gstatic.com/firebasejs/10.14.1/';
 const [app,auth,db]=await Promise.all(['app','auth','firestore'].map(name=>import(base+'firebase-'+name+'.js')));
 app.setLogLevel('silent');
 const instance=app.initializeApp(config,'newgame-rift');
 const account=auth.initializeAuth(instance,{persistence:auth.inMemoryPersistence,popupRedirectResolver:auth.browserPopupRedirectResolver});
 const store=db.getFirestore(instance);
 const ref=uid=>db.doc(store,'riftSaves',uid);
 return {
  uid:()=>account.currentUser?.uid,
  observe:fn=>auth.onAuthStateChanged(account,user=>fn(user?.uid)),
  login:async()=> (await auth.signInWithPopup(account,new auth.GoogleAuthProvider())).user.uid,
  logout:()=>auth.signOut(account),
  async read(uid){
   const snap=await db.getDocFromServer(ref(uid));
   return snap.exists()?snap.data():null;
  },
  write:(uid,revision,record,active)=>saveTransaction(db,store,ref(uid),revision,record,
    ()=>active()&&account.currentUser?.uid===uid)
 };
}
function saveTransaction(db,store,ref,revision,record,active){
 return db.runTransaction(store,async tx=>{
  const snap=await tx.get(ref);
  if(!active()||(snap.exists()?revision===0||snap.data().revision!==revision:revision!==0))throw conflict;
  tx.set(ref,record);
 });
}
