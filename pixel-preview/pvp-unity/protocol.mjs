export const chargeProgress=ms=>Math.max(0,Math.min(1,(ms-120)/380))
export const protocol='night-rift-charge-v4'
export const pins=Object.freeze({origin:'https://night-rift-pvp-alpha.dbgustkd9425.workers.dev',url:'wss://night-rift-pvp-alpha.dbgustkd9425.workers.dev/ws'})

export function endpoint({origin,url}=pins,page){
  try{
    const a=new URL(origin), b=new URL(url)
    const host=u=>u.hostname.split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    if(page===origin && a.protocol==='https:' && origin===a.origin && a.port!=='0' &&
       b.protocol==='wss:' && url==='wss://'+b.hostname+'/ws' && host(a) && host(b)) return url
  }catch{}
  return null
}

export function axes(x,y,radius=1){
  if(!Number.isFinite(x)||!Number.isFinite(y)) return {x:0,y:0}
  const n=Math.max(1,radius,Math.hypot(x,y))
  return {x:x/n,y:y/n}
}

const invite=v=>typeof v==='string' && /^[A-HJ-NP-Z2-9]{8}$/.test(v)
const weapon=v=>v==='gun'||v==='sword'
const range=(v,max,min=0)=>Number.isFinite(v)&&v>=min&&v<=max
const integer=(v,max,min)=>Number.isInteger(v)&&range(v,max,min)
const exact=(o,...keys)=>o && typeof o==='object' && !Array.isArray(o) &&
  Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k))
const heading=v=>range(v,Math.PI,-Math.PI)
const player=p=>exact(p,'kind','hp','angle','x','y','ready','flash','face',...(p&&Object.hasOwn(p,'mask')?['mask']:[])) &&
  (!Object.hasOwn(p,'mask')||integer(p.mask,7)) && heading(p.face) &&
  weapon(p.kind)&&integer(p.hp,100,1)&&range(p.x,701,19)&&range(p.y,431,19)&&
  integer(p.ready,Number.MAX_SAFE_INTEGER)&&Number.isFinite(p.angle)&&integer(p.flash,4)
const shot=p=>exact(p,'i','life','dx','dy','x','y',...(p&&Object.hasOwn(p,'id')?['id']:[]))&&integer(p.i,1)&&integer(p.life,31,1)&&
  range(p.x,720)&&range(p.y,450)&&range(p.dx,13,-13)&&range(p.dy,13,-13)

export const kit=Object.freeze({
 sword:Object.freeze(['rift_cleave','star_fall','whirl_cut','guard_stance']),
 gun:Object.freeze(['break_shot','rapid_fire','pierce_shot','emergency_roll'])
})
export const selection=(kind,list)=>weapon(kind)&&Array.isArray(list)&&list.length===4&&
 Array.from(list).every((id,i)=>id===null||(kit[kind].includes(id)&&list.indexOf(id)===i))

export function handoff(hash){
 const m=typeof hash==='string'&&/^#a=([sg])([0-7])(?:&l=([0-4]{4}))?$/.exec(hash)
 if(!m)return
 const kind=m[1]==='s'?'sword':'gun'
 const loadout=m[3]===undefined?kit[kind]:Array.from(m[3],n=>n==='0'?null:kit[kind][n-1])
 if(selection(kind,loadout))return {kind,mask:Number(m[2]),loadout}
}

// v4 holds: sword 'range' scales dash travel; gun 'shot' only aims a fixed ray. Roll never holds.
export const chargeKind=id=>id==='rift_cleave'||id==='star_fall'?'range':
  id==='break_shot'||id==='rapid_fire'||id==='pierce_shot'?'shot':null
export const charges=id=>chargeKind(id)!==null
function visuals(c){
 const h=c.charge
 if(h!==null&&(!exact(h,'slot','ms','x','y','kind','angle',...(h?.kind==='shot'?['fromX','fromY']:[]))||!integer(h.slot,4,1)||!charges(c.loadout[h.slot-1])||
   h.kind!==chargeKind(c.loadout[h.slot-1])||!integer(h.ms,500)||!heading(h.angle)||
   (h.kind==='range'?!range(h.x,701,19)||!range(h.y,431,19):!range(h.x,720)||!range(h.y,450)||
     !range(h.fromX,701,19)||!range(h.fromY,431,19))||c.cd[h.slot-1]||
   (c.mobility&&c.loadout[h.slot-1]!=='rapid_fire'&&c.loadout[h.slot-1]!=='pierce_shot')||
   c.lock||c.guard||c.wind||c.riposte||c.effect))return false
 return Array.isArray(c.fx)&&c.fx.length<=16&&c.fx.every((e,i)=>
   exact(e,'n','age','id','type','angle','x','y')&&integer(e.n,Number.MAX_SAFE_INTEGER,1)&&
   (!i||e.n>c.fx[i-1].n&&e.age<=c.fx[i-1].age)&&integer(e.age,599)&&heading(e.angle)&&
   range(e.x,701,19)&&range(e.y,431,19)&&typeof e.id==='string'&&c.loadout.includes(e.id)&&
   (e.type==='cast'||(e.id==='guard_stance'?['counter','block','hit'].includes(e.type):
     e.id!=='emergency_roll'&&['strike','hit'].includes(e.type))))
}
function telemetry(c,kind){
  if(!exact(c,'fx','charge','mobility','loadout','cd','effect','cool','guard','perfect','riposte','wind','counter','slide','lock')||
     typeof c.counter!=='boolean')return false
  if(!integer(c.mobility,kind==='gun'?3000:1400)||!selection(kind,c.loadout)||!Array.isArray(c.cd)||c.cd.length!==c.loadout.length||
     !c.cd.every((v,i)=>integer(v,c.loadout[i]===null?0:6000)))return false
  if(!visuals(c))return false
  const e=c.effect
  if(e!==null&&(!exact(e,'slot','angle','left')||!integer(e.slot,c.loadout.length,1)||
    !heading(e.angle)||!integer(e.left,900,1)||!c.cd[e.slot-1]))return false
  const sword=kind==='sword'
  const defense=c.loadout.indexOf(sword?'guard_stance':'emergency_roll')
  if(c.cool!==(c.cd[defense]??0)||((c.counter||c.riposte||c.guard)&&defense<0))return false
  if(e&&(e.slot-1===defense||e.left!==c.lock||c.slide||c.wind))return false
  return integer(c.cool,sword?1800:3000)&&integer(c.guard,sword?280:0)&&
    integer(c.perfect,Math.max(0,c.guard-160))&&integer(c.riposte,sword?550:0)&&
    integer(c.wind,sword?(c.counter?200:400):0)&&(!c.counter||c.wind>0)&&
    integer(c.slide,sword?0:200)&&integer(c.lock,900)&&
    (!c.slide||c.lock===c.slide+150)&&(!c.guard||!c.riposte)&&
    Math.max(c.guard,c.riposte,c.slide)<=c.cool
}
function valid(f){
  const shape=(...extra)=>exact(f,'state','n','result','code','error',...extra)
  if(f.state==='done') return shape()&&f.error===null&&f.code===null&&['win','loss','draw','void'].includes(f.result)
  if(f.result!==null || (f.state!=='host'&&f.code!==null)) return false
  if(f.state==='idle') return shape()&&[null,'unavailable','full'].includes(f.error)
  if(f.error!==null) return false
  switch(f.state){
    case 'expired': return shape()
    case 'host': return shape('left')&&invite(f.code)&&integer(f.left,300000,1)
    case 'queue': return shape('left')&&integer(f.left,60000,1)
    case 'fight': return shape('left','players','me','shots','combat')&&integer(f.left,75000,1)&&integer(f.me,1)&&
      Array.isArray(f.players)&&f.players.length===2&&f.players.every(player)&&
      Array.isArray(f.combat)&&f.combat.length===2&&
        f.combat.every((c,i)=>telemetry(c,f.players[i].kind)&&(!c.effect||c.effect.angle===f.players[i].face))&&
      Array.isArray(f.shots)&&f.shots.length<=64&&f.shots.every(o=>shot(o)&&f.players[o.i].kind==='gun'&&(!Object.hasOwn(o,'id')||kit.gun.slice(0,3).includes(o.id)&&f.combat[o.i].loadout.includes(o.id)))
    default: return false
  }
}

export function arena({config=pins,page,Socket=globalThis.WebSocket,clock=globalThis,
  now=()=>performance.now(),render,controls,reset}){
  const url=endpoint(config,page)
  let active
  function finish(s,event={state:'offline'}){
    if(!s||active!==s) return
    active=null
    clock.clearInterval(s.loop)
    clock.clearTimeout(s.deadline)
    reset()
    try{s.ws.close()}catch{}
    render(event)
  }
  function send(s,m){
    try{
      if(s.ws.readyState===1 && s.ws.bufferedAmount<=4096){
        s.ws.send(JSON.stringify(m))
        return true
      }
    }catch{}
    finish(s)
    return false
  }
  function arm(s){
    s.last=now()
    clock.clearTimeout(s.deadline)
    s.deadline=clock.setTimeout(()=>finish(s),4000)
  }
  function dispatch(s,command){
    s.command=command
    s.phase='sent'
    send(s,command)
  }
  function receive(s,raw){
    if(active!==s)return
    if(now()-s.last>=4000||typeof raw!=='string'||raw.length>16384)return finish(s)
    let f
    try{f=JSON.parse(raw)}catch{return finish(s)}
    if(typeof f?.n!=='string'||!f.n.length||f.n.length>64||s.seen.has(f.n))return finish(s)
    s.seen.add(f.n)
    if(!send(s,{op:'ack',n:f.n}))return
    if(!valid(f))return finish(s)
    arm(s)
    const {phase,command}=s
    const waiting=phase==='host'||phase==='queue'
    if(f.state==='idle'){
      if(phase==='opening'&&!f.error)return dispatch(s,command)
      if(phase==='sent'&&f.error){
        if((command.op==='join')!==(f.error==='unavailable'))return finish(s)
        s.phase='idle'
        s.command=null
        return render(f)
      }
      // A heartbeat can already be in flight when a command is sent.
      if(!f.error&&(phase==='idle'||phase==='sent'))return
      return finish(s)
    }
    if(!waiting&&phase!=='sent'&&phase!=='fight')return finish(s)
    if(f.state==='done')return finish(s,f)
    if(f.state==='expired')return finish(s,waiting?f:undefined)
    if(f.state==='fight'){
      const peer=f.players[1-f.me]
      if(f.players[f.me].mask!==command.mask || (peer.mask===undefined)!==(command.mask===undefined) ||
        f.players[f.me].kind!==command.kind || (phase==='fight'&&
        (s.me!==f.me||s.other!==peer.kind||s.peerMask!==peer.mask)))return finish(s)
      const other=f.combat[1-f.me].loadout.join()
      if(f.combat[f.me].loadout.join()!==command.loadout.join()||
        (phase==='fight'&&other!==s.otherKit))return finish(s)
      s.otherKit=other
      s.me=f.me
      s.other=peer.kind
      s.peerMask=peer.mask
    }else{
      if(phase!=='sent'&&phase!==f.state)return finish(s)
      if(command.op!==(f.state==='host'?'create':'quick') || (s.code&&s.code!==f.code))return finish(s)
      s.code=f.code
    }
    s.phase=f.state
    render(f)
  }
  function start(op,kind,code,mask,list){
    if(!url)return render({state:'disabled'})
    if(active&&active.phase!=='idle')return
    if(!weapon(kind)||!['quick','create','join'].includes(op))return
    if(!selection(kind,list))return
    const command={op,kind,combat:2,loadout:[...list]}
    if(mask!==undefined){
      if(!integer(mask,7))return
      command.mask=mask
    }
    if(op==='join'){
      if(!invite(code))return render({state:'invalid'})
      command.code=code
    }
    render({state:'connecting'})
    if(active)return dispatch(active,command)
    let ws
    try{ws=new Socket(url,protocol)}catch{return render({state:'offline'})}
    const s=active={ws,command,phase:'opening',seq:0,seen:new Set(),lastInput:-Infinity}
    ws.onmessage=e=>receive(s,e.data)
    ws.onerror=ws.onclose=()=>finish(s)
    arm(s)
    s.loop=clock.setInterval(()=>{
      if(active!==s)return
      const t=now()
      if(t-s.last>=4000||ws.bufferedAmount>4096)return finish(s)
      if(s.phase!=='fight'||ws.bufferedAmount||t-s.lastInput<56)return
      const {x,y}=controls()
      s.lastInput=t
      send(s,{op:'input',seq:s.seq++,...axes(x,y),attack:true})
    },60)
  }
  function action(slot){
    const s=active
    if(s?.phase!=='fight'||s.hold!==undefined||!integer(slot,s.command.loadout.length,1)||!s.command.loadout[slot-1]||s.ws.bufferedAmount||now()-s.last>=300)return
    const {x,y}=controls()
    s.lastInput=now()
    if(!send(s,{op:'input',seq:s.seq++,...axes(x,y),attack:true}))return
    const seq=s.seq++,charge=charges(s.command.loadout[slot-1])
    if(send(s,{op:charge?'charge':'action',seq,slot})&&charge)return s.hold=seq
  }
  // A same-turn tap can still have its input and charge queued in WebSocket FIFO order.
  const maxPendingReleaseBytes=512
  function release(start,cancel=false){
    const s=active
    if(start===undefined||s?.hold!==start)return
    s.hold=undefined
    const t=now()
    if(!cancel&&t-s.last<300&&t-s.lastInput<300&&s.ws.bufferedAmount<=maxPendingReleaseBytes){
      const {x,y}=controls()
      s.lastInput=t
      if(!send(s,{op:'input',seq:s.seq++,...axes(x,y),attack:true}))return
      return send(s,{op:'release',seq:s.seq++,start})
    }
    send(s,{op:'abort',seq:s.seq++,start})
  }
  function cancel(){
    const s=active
    if(!s)return
    if(['host','queue','sent'].includes(s.phase)&&!send(s,{op:'cancel'}))return
    finish(s,{state:s.phase==='fight'?'left':'cancelled'})
  }
  function disconnect(){
    if(active)finish(active)
    else reset()
  }
  return {enabled:!!url,start,cancel,disconnect,action,release}
}
