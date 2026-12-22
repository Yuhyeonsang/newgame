import {arena,handoff,pins} from './protocol.mjs'
import {unityOrigin} from './origin.mjs'

const exact=(o,...keys)=>o!==null && typeof o==='object' && !Array.isArray(o) &&
  Reflect.ownKeys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k))
let prepared,session,bootstrap='',latest=''

function reset(){
  if(!session)return
  session.move={x:0,y:0}
  session.hold=null
  session.fighting=false
}
function leave(){
  prepared=null
  cancel()
  const old=session
  session=null
  latest=bootstrap=''
  old?.client.disconnect()
}
function prepare(options){
  try{
    if(prepared||session||latest||globalThis.location.origin!==unityOrigin)return false
    const {op,kind,mask,slots,code}=options
    if(!exact(options,'op','kind','mask','slots',...(op==='join'?['code']:[]))||
       !['quick','create','join'].includes(op)||!['sword','gun'].includes(kind)||
       !Number.isInteger(mask)||mask<0||mask>7||
       typeof slots!=='string'||!/^\d{4}$/.test(slots))return false
    const spec=handoff('#a='+kind[0]+mask+'&l='+slots)
    if(!spec||op==='join'&&(typeof code!=='string'||!/^[A-HJ-NP-Z2-9]{8}$/.test(code)))return false
    // Validated and frozen here; no socket exists until the first native poll after bootstrap.
    const config=JSON.stringify({version:1,...spec,width:720,height:450,pixelsPerUnit:26.31578947368421})
    prepared=Object.seal({op,kind,code,mask,spec,config,armed:false})
    return true
  }catch{return false}
}
function connect(){
  const {op,kind,code,mask,spec,config}=prepared
  prepared=null
  try{
    if(globalThis.location.origin!==unityOrigin)return false
    const s={loadout:spec.loadout}
    s.client=arena({
      page:globalThis.location.origin,
      config:{origin:unityOrigin,url:'wss://'+pins.origin.slice(8)+'/ws'},
      controls:()=>s.move,
      reset:()=>{if(session===s)reset()},
      render(f){
        if(session!==s)return
        const local=!Object.hasOwn(f,'n')
        if(local&&(!exact(f,'state')||
           !['connecting','offline','invalid','disabled','left','cancelled'].includes(f.state)))return
        s.fighting=f.state==='fight'
        latest=JSON.stringify(local?{state:f.state}:f)
        if(local?f.state!=='connecting':['done','expired','idle'].includes(f.state)){
          session=null
          s.client.disconnect()
        }else if(s.fighting&&unfocused()){
          interrupt()
        }
      }
    })
    session=s
    reset()
    latest=''
    bootstrap=config
    s.client.start(op,kind,code,mask,spec.loadout)
    if(session===s)return true
  }catch{}
  // Fail closed: a connect failure leaves no bootstrap, packet or session behind.
  leave()
  return false
}
function start(options){
  return prepare(options)&&connect()
}
function unfocused(){
  return document.hidden||document.hasFocus?.()===false
}
function interrupt(){
  // Focus loss before the first native poll drops the staged/armed command without a socket.
  if(prepared){
    prepared=null
    bootstrap=''
  }
  cancel()
  session?.client.cancel()
}
function cancel(){
  const s=session
  if(!s)return
  const hold=s.hold
  s.move={x:0,y:0}
  s.hold=null
  if(hold)s.client.release(hold.token,true)
}
function input(raw){
  const s=session
  if(!s?.fighting||typeof raw!=='string'||raw.length>512)return
  let m
  try{m=JSON.parse(raw)}catch{return}
  if(!m)return
  const {x,y,edge,slot}=m
  const slotted=Object.hasOwn(m,'slot')
  if(!exact(m,'x','y','edge',...(slotted?['slot']:[]))||
     ![x,y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1)||
     !['move','press','release','cancel'].includes(edge)||
     (slotted?edge==='move'||!Number.isInteger(slot)||slot<1||slot>4:
       edge!=='move'&&edge!=='cancel'))return
  if(edge==='cancel'){
    if(!slotted||slot===s.hold?.slot)cancel()
    return
  }
  if(unfocused())return
  if(edge==='release'&&s.hold?.slot!==slot||edge==='press'&&(s.hold||!s.loadout[slot-1]))return
  s.move={x,y:-y}
  if(edge==='press'){
    const token=s.client.action(slot)
    if(token!==undefined)s.hold={token,slot}
  }else if(edge==='release'){
    const {token}=s.hold
    s.hold=null
    s.client.release(token)
  }
}

globalThis.NightRiftPvp=Object.freeze({prepare,start})
// Once imported, PvP never hands Unity an empty bootstrap: '' would boot PvE.
const sentinel='{}'
// Bootstrap only arms; it never opens a socket, so Unity may finish initializing first.
globalThis.ForestPvpBootstrap=()=>{
  if(prepared&&!session){
    prepared.armed=true
    bootstrap=prepared.config
  }
  return bootstrap||sentinel
}
// The first native poll after bootstrap opens exactly one WSS. A failure there is reported
// once as local offline; nothing retries until the next explicit prepare.
globalThis.ForestPvpPoll=()=>{
  if(prepared?.armed&&!connect())latest=JSON.stringify({state:'offline'})
  const packet=latest
  latest=''
  if(!session)bootstrap=''
  return packet
}
globalThis.ForestPvpInput=input
globalThis.ForestPvpLeave=leave
globalThis.addEventListener('blur',interrupt)
globalThis.addEventListener('pagehide',interrupt)
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()})
