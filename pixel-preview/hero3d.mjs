// hero3d.mjs - real 3D heroes for 밤의 균열, composited into the 2D top-down arena.
//
// Pipeline: one offscreen three.js WebGL canvas, an orthographic camera tilted so its ground squash equals the game's
// Depth.squash (.73), a warm key light with a cast shadow on a ShadowMaterial ground plane, a cool rim light and a sky
// fill. Each frame game.js asks for ONE frame of the current class, then drawImage()s it at the hero's feet, so gameplay,
// input and hit-boxes stay 2D and the camera follows exactly as before.
//
// Models: Kenney "Mini Characters" (CC0) - raider/female-d/male-d rigged GLBs plus anim.glb (idle, walk). three.js is the
// bundled vendor/three copy (MIT). No CDN. If WebGL, a model or the animation file fails, Hero3D.ready() stays false and
// the game keeps drawing the previous 2D hero; nothing here can make the game unavailable.
//
// Coordinates: world x = game x, world z = game y, world y = height. Models are fitted with Box3 so the feet sit at y=0 on
// the origin and the body is HEIGHT units tall; the weapon props are built in those same units.
import * as THREE from './vendor/three/three.module.min.js';
import {GLTFLoader} from './vendor/three/GLTFLoader.js';

const SQUASH=.73,EL=Math.asin(SQUASH);
const FILES={great:'male-d',shield:'female-d',bow:'raider'};
const BASE='art/hero3d/';
const VIEW=210;   // frame width/height in game units at zoom 1
const FEET=.8;    // feet are 80% down the frame
const HEIGHT=112; // fitted model height in game units
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

const state={status:'loading',frames:0,renderer:null,scene:null,camera:null,models:{},px:0,clips:null,error:null,missing:[]};
const log=(...a)=>{try{console.warn('Hero3D',...a)}catch{}};

function fail(e){
  if(state.status.startsWith('failed'))return;
  state.status='failed: '+String(e&&e.message||e).slice(0,120);state.error=e;
  log(state.status);
}

// ---- small geometry helpers (all in game units) ---------------------------------------------------------------
const mat=(color,metalness=.1,roughness=.65)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
function cast(m){m.castShadow=true;return m;}
function box(w,h,d,material){return cast(new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material));}
function cyl(rt,rb,h,material,seg=12){return cast(new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,seg),material));}
function extrude(points,depth,material){
  const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x,y)));
  const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false});geo.translate(0,0,-depth/2);
  return cast(new THREE.Mesh(geo,material));
}
// A blade pointing along +Y from the hand (y=0 is the grip).
function sword(len,wid,palette){
  const g=new THREE.Group();
  const blade=extrude([[-wid/2,0],[wid/2,0],[wid*.54,len*.84],[0,len],[-wid*.54,len*.84]],wid*.3,palette.blade);blade.position.y=9;g.add(blade);
  const guard=box(wid*2.3,3.6,wid*.8,palette.trim);guard.position.y=9;g.add(guard);
  const grip=cyl(1.9,1.9,17,palette.grip);grip.position.y=0;g.add(grip);
  const pommel=cast(new THREE.Mesh(new THREE.SphereGeometry(3,10,8),palette.trim));pommel.position.y=-9;g.add(pommel);
  return g;
}

const PALETTE={
  great:{blade:mat(0xdfe6ea,.7,.28),trim:mat(0xc2453a,.35,.45),grip:mat(0x3b2a26,0,.9),cloth:mat(0xa3322d,0,.85)},
  shield:{blade:mat(0xe6edf0,.7,.3),trim:mat(0xe8d49a,.6,.35),grip:mat(0x33261f,0,.9),cloth:mat(0x2f9c8d,0,.85),steel:mat(0xaab8c4,.65,.35)},
  bow:{blade:mat(0x4a5560,.7,.4),trim:mat(0xe6a73c,.3,.5),grip:mat(0x2a2d33,0,.8),cloth:mat(0x59664d,0,.9)}
};

// ---- per-class props: distinct silhouettes, equipped weapon geometry -------------------------------------------
function buildProps(k,H){
  const P=PALETTE[k],props=new THREE.Group(),parts={};
  if(k==='great'){
    // greatsword on the right, red cape and shoulder plates: tall, wide, back-heavy silhouette
    const pivot=new THREE.Group();parts.weapon=pivot;
    const s=sword(H*.66,H*.1,P);s.position.y=H*.04;pivot.add(s);props.add(pivot);
    const cape=box(H*.3,H*.4,1.8,P.cloth);cape.position.set(0,H*.5,-H*.13);cape.rotation.x=.12;props.add(cape);parts.cape=cape;
    for(const sx of [-1,1]){const p=cast(new THREE.Mesh(new THREE.SphereGeometry(H*.075,12,8),P.blade));p.scale.set(1.15,.62,1);p.position.set(sx*H*.2,H*.67,0);props.add(p);}
  }else if(k==='shield'){
    // heater shield on the left, short blade on the right, tabard: compact, defensive
    const pivot=new THREE.Group();parts.weapon=pivot;
    const s=sword(H*.34,H*.07,P);s.position.y=H*.02;pivot.add(s);props.add(pivot);
    const sh=new THREE.Group();parts.shield=sh;
    const face=extrude([[-H*.13,H*.14],[H*.13,H*.14],[H*.13,-H*.02],[0,-H*.2],[-H*.13,-H*.02]],H*.035,P.cloth);
    const rim=extrude([[-H*.15,H*.16],[H*.15,H*.16],[H*.15,-H*.03],[0,-H*.23],[-H*.15,-H*.03]],H*.03,P.trim);rim.position.z=-H*.012;
    const boss=cast(new THREE.Mesh(new THREE.SphereGeometry(H*.04,10,8),P.trim));boss.position.z=H*.025;
    sh.add(rim,face,boss);props.add(sh);
    const tab=box(H*.2,H*.2,1.6,P.cloth);tab.position.set(0,H*.3,H*.12);props.add(tab);
  }else{
    // rifle held across the chest pointing where the gunner faces, pack on the back, cap brim
    const rifle=new THREE.Group();parts.weapon=rifle;
    const body=box(H*.05,H*.07,H*.2,P.blade);body.position.z=H*.03;
    const stock=box(H*.045,H*.09,H*.14,P.grip);stock.position.set(0,-H*.012,-H*.1);stock.rotation.x=-.18;
    const barrel=box(H*.028,H*.028,H*.26,P.blade);barrel.position.z=H*.22;
    const scope=cyl(H*.02,H*.02,H*.12,P.trim);scope.rotation.x=Math.PI/2;scope.position.set(0,H*.055,H*.03);
    const mag=box(H*.035,H*.09,H*.05,P.grip);mag.position.set(0,-H*.07,H*.02);
    rifle.add(body,stock,barrel,scope,mag);props.add(rifle);
    const pack=box(H*.2,H*.26,H*.1,P.cloth);pack.position.set(0,H*.5,-H*.15);props.add(pack);
    const brim=cyl(H*.17,H*.17,2.2,P.cloth,16);brim.position.y=H*.93;parts.brim=brim;props.add(brim);
  }
  return {props,parts};
}

// ---- scene -----------------------------------------------------------------------------------------------------
function initScene(){
  const canvas=document.createElement('canvas');
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('context lost');});
  const scene=new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xbfd2ff,0x30283a,.9));
  // key from the upper left (slightly behind) so its cast shadow falls right/down like the 2D arena shadows; a soft front
  // fill keeps the face readable and a cool rim from the back right separates the silhouette from the floor.
  const key=new THREE.DirectionalLight(0xfff0d6,2.8);key.position.set(-80,230,-20);key.target.position.set(0,30,0);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-120,right:120,top:120,bottom:-120,near:10,far:500});key.shadow.bias=-.0005;key.shadow.normalBias=.6;
  const fill=new THREE.DirectionalLight(0xdbe6ff,.8);fill.position.set(40,70,160);fill.target.position.set(0,50,0);
  const rim=new THREE.DirectionalLight(0x8cc4ff,1.5);rim.position.set(100,80,-140);rim.target.position.set(0,50,0);
  scene.add(key,key.target,fill,fill.target,rim,rim.target);
  // Physically shaded ground contact: only the shadow is drawn, the 2D arena floor shows through.
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(320,320),new THREE.ShadowMaterial({opacity:.34}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const camera=new THREE.OrthographicCamera(-VIEW/2,VIEW/2,VIEW*FEET,-VIEW*(1-FEET),1,2000);
  camera.position.set(0,Math.sin(EL)*800,Math.cos(EL)*800);camera.lookAt(0,0,0);
  Object.assign(state,{renderer,scene,camera});
}

function prepareMaterials(root){
  root.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=true;o.receiveShadow=false;
    const m=o.material=o.material.clone();
    m.roughness=.82;m.metalness=0;
    if(m.map){m.map.magFilter=THREE.NearestFilter;m.map.minFilter=THREE.NearestFilter;m.map.generateMipmaps=false;m.map.needsUpdate=true;}
  });
}

function buildModel(k,gltf,clips){
  const root=gltf.scene,rig=new THREE.Group(),fit=new THREE.Group();
  prepareMaterials(root);
  fit.add(root);rig.add(fit);
  const find=n=>root.getObjectByName(n)||null;
  const nodes={torso:find('torso'),armL:find('arm-left'),armR:find('arm-right'),head:find('head'),body:find('body-mesh'),headMesh:find('head-mesh')};
  for(const [n,v] of Object.entries(nodes))if(!v)state.missing.push(k+':'+n);
  // idle pose first so the fit sees a standing character
  const mixer=new THREE.AnimationMixer(root),act={};
  if(clips){for(const name of ['idle','walk']){const c=THREE.AnimationClip.findByName(clips,name);if(c){act[name]=mixer.clipAction(c);act[name].play();act[name].setEffectiveWeight(name==='idle'?1:0);}else state.missing.push('clip:'+name);}}
  mixer.update(0);root.updateMatrixWorld(true);
  for(const n of Object.values(nodes))if(n)n.userData.q0=n.quaternion.clone();
  const box0=new THREE.Box3().setFromObject(root),size=box0.getSize(new THREE.Vector3());
  const scale=size.y>1e-6?HEIGHT/size.y:1;fit.scale.setScalar(scale);rig.updateMatrixWorld(true);
  const box1=new THREE.Box3().setFromObject(fit),mid=box1.getCenter(new THREE.Vector3());
  fit.position.set(-mid.x,-box1.min.y,-mid.z); // feet on the origin, centered over it: no floating, no sinking
  rig.updateMatrixWorld(true);
  const rest={};
  const at=o=>o?o.getWorldPosition(new THREE.Vector3()):null;
  rest.torsoY=nodes.torso?at(nodes.torso).y:HEIGHT*.5;
  rest.armR=at(nodes.armR)||new THREE.Vector3(-HEIGHT*.2,HEIGHT*.6,0);
  rest.armL=at(nodes.armL)||new THREE.Vector3(HEIGHT*.2,HEIGHT*.6,0);
  const {props,parts}=buildProps(k,HEIGHT);
  rig.add(props);
  // equipment: helmet and chest plate sized from the fitted head/body boxes
  const worn={};
  const hb=nodes.headMesh?new THREE.Box3().setFromObject(nodes.headMesh):null;
  if(hb){
    const hs=hb.getSize(new THREE.Vector3()),hc=hb.getCenter(new THREE.Vector3());
    const dome=cast(new THREE.Mesh(new THREE.SphereGeometry(hs.x*.58,16,10,0,Math.PI*2,0,Math.PI*.52),PALETTE[k].blade));
    dome.position.set(hc.x,hb.max.y-hs.y*.42,hc.z);worn.head=dome;props.add(dome);dome.visible=false;
    if(parts.brim)parts.brim.position.set(hc.x,hb.max.y-hs.y*.12,hc.z+hs.z*.12);
  }
  const bb=nodes.body?new THREE.Box3().setFromObject(nodes.body):null;
  if(bb){
    const bs=bb.getSize(new THREE.Vector3()),bc=bb.getCenter(new THREE.Vector3());
    const plate=box(bs.x*1.04,bs.y*.34,bs.z*1.12,PALETTE[k].blade);plate.position.set(bc.x,bc.y+bs.y*.12,bc.z);worn.body=plate;props.add(plate);plate.visible=false;
  }
  const m={k,rig,props,parts,worn,nodes,mixer,act,rest,t:null,ready:true,hands:{
    r:new THREE.Vector3(rest.armR.x,HEIGHT*.46,rest.armR.z+HEIGHT*.1),
    l:new THREE.Vector3(rest.armL.x,HEIGHT*.46,rest.armL.z+HEIGHT*.12)}};
  rig.visible=false;state.scene.add(rig);
  return m;
}

const _q=new THREE.Quaternion(),_x=new THREE.Vector3(1,0,0);
function twist(node,angle){if(node&&angle){_q.setFromAxisAngle(_x,angle);node.quaternion.multiply(_q);}}

function poseModel(m,o){
  const p=o.p,calm=!!o.calm,dt=m.t==null?0:clamp(o.time-m.t,0,.1);m.t=o.time;
  const run=clamp((p.run||0)*(calm?.7:1),0,1);
  if(m.act.idle)m.act.idle.setEffectiveWeight(1-run);
  if(m.act.walk){m.act.walk.setEffectiveWeight(run);m.act.walk.timeScale=.55+run*(calm?.5:.95);}
  if(m.act.idle)m.act.idle.timeScale=calm?.5:.9;
  m.mixer.update(dt);
  // without animation clips nothing rewrites the bones each frame, so restore the rest pose before adding overlays
  if(!m.act.idle&&!m.act.walk)for(const n of Object.values(m.nodes))if(n&&n.userData.q0)n.quaternion.copy(n.userData.q0);
  const atk=clamp((p.pose||0)/.2,0,1),u=1-atk,swing=atk>0?Math.sin(u*Math.PI)*(calm?.5:1):0;
  const dash=p.dash>0,guard=p.guard>0;
  const kick=calm?0:(p.kickT>0?p.kickT/.14:0)*(p.kickS||0),ka=p.kickA||0;
  m.rig.position.set(Math.cos(ka)*kick*4,0,Math.sin(ka)*kick*4);
  m.rig.rotation.y=Math.PI/2-o.a;
  // attack/dash/guard overlays on the animated skeleton
  twist(m.nodes.torso,calm?0:(dash?.32:atk*.28+run*.1));
  twist(m.nodes.armR,-(m.k==='bow'?atk*.5:swing*1.6));
  twist(m.nodes.armL,m.k==='shield'&&guard?-1.1:0);
  m.rig.updateMatrixWorld(true);
  const torsoY=m.nodes.torso?m.nodes.torso.getWorldPosition(_v).y:m.rest.torsoY,bob=clamp(torsoY-m.rest.torsoY,-6,6);
  m.props.position.y=bob;
  // weapon follows the right-hand anchor; swing arcs forward in the facing plane
  const w=m.parts.weapon;
  if(w){
    if(m.k==='bow'){
      w.position.set(m.hands.r.x*.2,HEIGHT*.47,HEIGHT*.16-atk*5);w.rotation.set(-.05+atk*.05,.12,0);
    }else{
      w.position.copy(m.hands.r);
      const rest=m.k==='great'?.9:.6,raise=-.9,hit=2.3;
      w.rotation.set(dash?-.35:atk>0?raise+(hit-raise)*Math.sin(Math.min(1,u*1.15)*Math.PI/2):rest+run*.15*Math.sin(o.time*9),0,m.hands.r.x<0?.05:-.05);
    }
  }
  const sh=m.parts.shield;
  if(sh){
    sh.position.copy(m.hands.l);sh.position.z+=H_SH;sh.position.y+=(guard?9:0);
    sh.rotation.set(guard?-.12:.05,0,0);
    if(guard)sh.position.z+=6;
  }
  if(m.parts.cape)m.parts.cape.rotation.x=.12+run*.35*(calm?.4:1);
  m.worn.head&&(m.worn.head.visible=!!o.head);
  m.worn.body&&(m.worn.body.visible=!!o.body);
  if(m.parts.brim)m.parts.brim.visible=!o.head;
}
const _v=new THREE.Vector3(),H_SH=HEIGHT*.03;

function ensureSize(px){
  if(state.px===px)return;
  state.px=px;state.renderer.setPixelRatio(1);state.renderer.setSize(px,px,false);
}

const HERO_SCALE=.64;
// One composited frame for the hero. Returns null (caller draws the 2D hero) unless everything is ready.
function frame(o){
  if(state.status!=='ready')return null;
  const m=state.models[o.k];if(!m||!m.ready)return null;
  try{
    const px=clamp(Math.round(VIEW*(o.zoom||1)*(o.dpr||1)),96,640);
    ensureSize(px);
    for(const v of Object.values(state.models))v.rig.visible=v===m;
    poseModel(m,o);
    state.renderer.render(state.scene,state.camera);
    state.frames++;
    const w=VIEW*(o.zoom||1)*HERO_SCALE; // shrink the composited quad around the foot anchor (dx/dy scale with w/h)
    return {canvas:state.renderer.domElement,dx:-w/2,dy:-w*FEET,w,h:w};
  }catch(e){fail(e);return null;}
}

function ready(k){return state.status==='ready'&&!!state.models[k]?.ready;}

async function load(){
  const loader=new GLTFLoader();
  const get=name=>new Promise((res,rej)=>loader.load(BASE+name+'.glb',res,undefined,rej));
  let clips=null;
  try{clips=(await get('anim')).animations;}catch(e){log('anim.glb unavailable, static poses only',e&&e.message);}
  state.clips=clips;
  let loaded=0;
  await Promise.all(Object.entries(FILES).map(async([k,file])=>{
    try{state.models[k]=buildModel(k,await get(file),clips);loaded++;}
    catch(e){log('model '+file+' failed',e&&e.message);}
  }));
  if(!loaded)throw new Error('no hero model loaded');
  state.status='ready';
}

try{
  initScene();
  load().catch(fail);
}catch(e){fail(e);}

globalThis.Hero3D={
  ready,frame,fail,
  get status(){return state.status;},
  get frames(){return state.frames;},
  get missing(){return [...state.missing];},
  get loaded(){return Object.keys(state.models).filter(k=>state.models[k].ready);},
  size:{view:VIEW,feet:FEET,height:HEIGHT,squash:SQUASH}
};
