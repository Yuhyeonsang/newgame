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
// greatC = the 폐성당-only greatsword hero (same model file, rebuilt with muted materials, a small fitted helm and a cloak).
const FILES={great:'male-d',shield:'female-d',bow:'raider',greatC:'male-d'};
const VIEW_E=116;          // enemy frame width/height in game units (enemies are shorter than heroes)
const CH_SCALE=.78;        // 폐성당 hero quad scale: ~87 px figure at zoom 1.46 (default look keeps .64)
const MAX_FRAMES=96,MAX_BYTES=16e6,BAKE_BUDGET=2; // strict enemy frame cache + bakes allowed per animation frame
const COS_EL=Math.cos(EL);
const BASE='art/hero3d/';
const VIEW=210;   // frame width/height in game units at zoom 1
const FEET=.8;    // feet are 80% down the frame
const HEIGHT=112; // fitted model height in game units
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

const state={status:'loading',frames:0,renderer:null,scene:null,camera:null,cameraE:null,lights:null,style:'default',models:{},mobs:{},mobOff:false,px:0,clips:null,error:null,missing:[]};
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

// ---- 폐성당 greatsword: lean, matte gunmetal with burnished edges, aubergine cloak, small fitted helm ------------
const CH={
  gun:mat(0x4c525b,.35,.82),edge:mat(0x8d8c88,.4,.55),dark:mat(0x16131b,0,1),brass:mat(0x6f5a3c,.3,.75),
  cloak:mat(0x4a2238,0,1),cloak2:mat(0x5e2b40,0,1),leather:mat(0x2c2522,0,1)
};
function buildPropsChapel(H){
  const props=new THREE.Group(),parts={};
  const pivot=new THREE.Group();parts.weapon=pivot;
  const s=sword(H*.68,H*.092,{blade:CH.gun,trim:CH.brass,grip:CH.leather});s.position.y=H*.04;
  for(const sx of [-1,1]){const e=box(.9,H*.5,H*.092*.34,CH.edge);e.position.set(sx*H*.092*.34,9+H*.32,0);s.add(e);} // burnished edge strips
  pivot.add(s);props.add(pivot);
  const cape=box(H*.26,H*.42,1.6,CH.cloak);cape.position.set(0,H*.5,-H*.125);cape.rotation.x=.12;props.add(cape);parts.cape=cape;
  const mantle=cast(new THREE.Mesh(new THREE.CylinderGeometry(H*.115,H*.16,H*.1,8),CH.cloak2));mantle.position.set(0,H*.68,-H*.01);mantle.scale.set(1,1,.8);props.add(mantle);
  return {props,parts};
}
function buildGearChapel(props,nodes,worn,H){
  const hb=nodes.headMesh?new THREE.Box3().setFromObject(nodes.headMesh):null;
  if(hb){
    const hs=hb.getSize(new THREE.Vector3()),hc=hb.getCenter(new THREE.Vector3()),R=hs.x*.5,eyeY=hb.min.y+hs.y*.55,fz=hc.z+hs.z*.5;
    const hex=(rt,rb,h,m)=>{const o=cyl(rt,rb,h,m,6);o.rotation.y=Math.PI/6;o.scale.z=.94;return o;};
    // cloak hood is always visible; the neck drape stays under the helm
    const hood=hex(R*.82,R*1.08,hs.y*.78,CH.cloak);hood.position.set(hc.x,hb.max.y-hs.y*.36,hc.z-hs.z*.04);props.add(hood);worn.hood=hood;
    const drape=box(hs.x*.95,hs.y*.62,hs.z*.22,CH.cloak2);drape.position.set(hc.x,hb.min.y+hs.y*.2,hc.z-hs.z*.4);props.add(drape);
    // fitted helm: beveled hexagonal shell, dark visor slit, brow ridge, cheek plates, low crest
    const helm=new THREE.Group();
    const shell=hex(R*.9,R*1.12,hs.y*.8,CH.gun);shell.position.set(hc.x,hb.max.y-hs.y*.38,hc.z);helm.add(shell);
    const cap=hex(R*.5,R*.9,hs.y*.12,CH.edge);cap.position.set(hc.x,hb.max.y+hs.y*.02,hc.z);helm.add(cap);
    const visor=box(hs.x*.74,hs.y*.12,hs.z*.12,CH.dark);visor.position.set(hc.x,eyeY,fz+.4);helm.add(visor);
    const brow=box(hs.x*.86,hs.y*.07,hs.z*.14,CH.edge);brow.position.set(hc.x,eyeY+hs.y*.12,fz);helm.add(brow);
    const bar=box(hs.x*.1,hs.y*.34,hs.z*.1,CH.edge);bar.position.set(hc.x,eyeY-hs.y*.12,fz+.5);helm.add(bar);
    for(const sx of [-1,1]){const ch=box(hs.x*.1,hs.y*.34,hs.z*.5,CH.gun);ch.position.set(hc.x+sx*hs.x*.5,eyeY-hs.y*.12,hc.z+hs.z*.06);helm.add(ch);}
    const crest=box(hs.x*.09,hs.y*.14,hs.z*.8,CH.edge);crest.position.set(hc.x,hb.max.y+hs.y*.1,hc.z);helm.add(crest);
    helm.visible=false;props.add(helm);worn.head=helm;
  }
  const bb=nodes.body?new THREE.Box3().setFromObject(nodes.body):null;
  if(bb){
    const bs=bb.getSize(new THREE.Vector3()),bc=bb.getCenter(new THREE.Vector3());
    const g=new THREE.Group();
    const plate=box(bs.x*.98,bs.y*.3,bs.z*1.08,CH.gun);plate.position.set(bc.x,bc.y+bs.y*.14,bc.z);g.add(plate);
    const sash=box(bs.x*.2,bs.y*.7,bs.z*1.14,CH.cloak2);sash.position.set(bc.x+bs.x*.12,bc.y,bc.z);sash.rotation.z=.42;g.add(sash);
    for(const sx of [-1,1]){const pl=box(bs.x*.38,bs.y*.08,bs.z*1.1,CH.edge);pl.position.set(bc.x+sx*bs.x*.5,bc.y+bs.y*.33,bc.z);pl.rotation.z=-sx*.3;g.add(pl);}
    g.visible=false;props.add(g);worn.body=g;
  }
}

// ---- 폐성당 enemies: hooded hollow armor with candle light, procedural, same camera as the hero -------------------
const MOBS={ // h = figure height in game units; boss intentionally absent (stays on the old sprite)
  grunt:{h:62,L:1,armor:0x4a4a5c,cloth:0x3d2a5c,trim:0x6e5a8e,glow:0xb894ff,candles:1},
  fast:{h:54,L:.8,armor:0x44485a,cloth:0x57294f,trim:0x7e4c78,glow:0xff9ad0,candles:1,hunch:.22},
  tank:{h:72,L:1.3,armor:0x55505f,cloth:0x30304a,trim:0x6a6482,glow:0x9ab0ff,candles:1,shield:true},
  elite:{h:78,L:1.2,armor:0x5a5058,cloth:0x4a2650,trim:0xb08a4a,glow:0xffd48a,candles:3}
};
function buildMob(kind){
  const d=MOBS[kind],h=d.h,L=d.L,rig=new THREE.Group(),P={};
  const armor=mat(d.armor,.3,.8),cloth=mat(d.cloth,0,1),trim=mat(d.trim,.35,.7),dark=mat(0x14121c,0,1),wood=mat(0x2a2220,0,1),wax=mat(0xd8c7a0,0,.9);
  const glow=new THREE.MeshBasicMaterial({color:d.glow}),flame=new THREE.MeshBasicMaterial({color:0xffc46a});
  const hipY=h*.42;
  for(const sx of [-1,1]){
    const pv=new THREE.Group();pv.position.set(sx*h*.08*L,hipY,0);
    const leg=box(h*.1*L,h*.42,h*.11*L,armor);leg.position.y=-h*.21;
    const boot=box(h*.12*L,h*.06,h*.17*L,dark);boot.position.set(0,-h*.39,h*.02);
    pv.add(leg,boot);rig.add(pv);P[sx<0?'legL':'legR']=pv;
  }
  const up=new THREE.Group();rig.add(up);P.up=up;
  const skirt=cyl(h*.13*L,h*.17*L,h*.14,cloth,6);skirt.position.y=hipY+h*.02;up.add(skirt);
  const torso=cyl(h*.15*L,h*.11*L,h*.3,armor,6);torso.position.y=h*.6;torso.rotation.y=Math.PI/6;up.add(torso);
  const hollow=box(h*.1,h*.12,h*.03,dark);hollow.position.set(0,h*.6,h*.12*L);up.add(hollow);
  const core=box(h*.04,h*.05,h*.03,glow);core.position.set(0,h*.6,h*.135*L);up.add(core);
  const cape=box(h*.24*L,h*.4,h*.025,cloth);cape.position.set(0,h*.57,-h*.14*L);cape.rotation.x=.08;up.add(cape);
  for(const sx of [-1,1]){
    const pd=box(h*.15*L,h*.06,h*.15*L,trim);pd.position.set(sx*h*.19*L,h*.76,0);pd.rotation.z=-sx*.35;up.add(pd);
    const arm=new THREE.Group();arm.position.set(sx*h*.19*L,h*.72,0);
    const a=box(h*.07,h*.3,h*.08,armor);a.position.y=-h*.15;arm.add(a);up.add(arm);P[sx<0?'armL':'armR']=arm;
  }
  const head=new THREE.Group();head.position.set(0,h*.86,0);up.add(head);P.head=head;
  const hood=cyl(h*.045,h*.115,h*.27,cloth,5);hood.position.y=h*.05;hood.rotation.y=Math.PI;head.add(hood);
  const face=box(h*.1,h*.1,h*.04,dark);face.position.set(0,h*.02,h*.085);head.add(face);
  for(const sx of [-1,1]){const e=new THREE.Mesh(new THREE.BoxGeometry(h*.026,h*.02,h*.01),glow);e.position.set(sx*h*.027,h*.03,h*.108);head.add(e);}
  if(d.hunch)up.rotation.x=d.hunch;
  // prop: candle staff in the right hand (the hero carries a sword; no hero-like head or weapon here)
  const prop=new THREE.Group();prop.position.set(0,-h*.3,h*.04);P.armR.add(prop);
  const pole=cyl(h*.012,h*.014,h*.78,wood,6);pole.position.y=h*.12;prop.add(pole);
  const dish=cyl(h*.06,h*.04,h*.015,trim,8);dish.position.y=h*.51;prop.add(dish);
  for(let i=0;i<d.candles;i++){
    const a=i/d.candles*Math.PI*2,r=d.candles>1?h*.035:0,cx=Math.cos(a)*r,cz=Math.sin(a)*r;
    const w=cast(new THREE.Mesh(new THREE.CylinderGeometry(h*.014,h*.016,h*.07,6),wax));w.position.set(cx,h*.55,cz);prop.add(w);
    const f=new THREE.Mesh(new THREE.SphereGeometry(h*.02,6,5),flame);f.scale.y=1.4;f.position.set(cx,h*.6,cz);prop.add(f);
  }
  if(d.shield){const sh=box(h*.04,h*.34,h*.24,armor);sh.position.set(-h*.07,-h*.12,h*.05);const rm=box(h*.05,h*.1,h*.26,trim);rm.position.set(-h*.07,-h*.28,h*.05);P.armL.add(sh,rm);}
  rig.visible=false;state.scene.add(rig);
  return {kind,rig,P,d};
}
function poseMob(m,pose){
  const P=m.P,w=pose===5,sw=pose>=1&&pose<=4?Math.sin((pose-1)/4*Math.PI*2):0;
  P.legL.rotation.x=sw*.65;P.legR.rotation.x=-sw*.65;
  P.armL.rotation.x=-sw*.5-(w?.4:0);P.armR.rotation.x=sw*.5-(w?2.2:0);
  P.up.position.y=pose>=1&&pose<=4?-Math.abs(sw)*1.6:0;
  P.head.rotation.x=w?-.18:.06;
}

// ---- scene -----------------------------------------------------------------------------------------------------
// Lighting presets. 'default' is the original look; 'chapel' lowers highlights (muted key, ACES tone-mapping, high roughness
// materials) and uses a higher key so the cast shadow is short; 'mob' = chapel plus a warm candle rim for enemy bakes.
const STYLES={
  default:{tone:THREE.NoToneMapping,exp:1,hemi:[0xbfd2ff,0x30283a,.9],key:[0xfff0d6,2.8,-80,230,-20],fill:[0xdbe6ff,.8],rim:[0x8cc4ff,1.5],warm:0,shadow:.34},
  chapel:{tone:THREE.ACESFilmicToneMapping,exp:.82,hemi:[0x8d97b8,0x2a2430,.85],key:[0xffddb0,2.1,-55,280,-10],fill:[0xb9c3dc,.45],rim:[0x7f8fc0,.9],warm:0,shadow:.3},
  mob:{tone:THREE.ACESFilmicToneMapping,exp:.82,hemi:[0x8d97b8,0x2a2430,.85],key:[0xffddb0,2.0,-55,280,-10],fill:[0xb9c3dc,.4],rim:[0x7f8fc0,.8],warm:1.3,shadow:.3}
};
function setStyle(name){
  if(state.style===name||!STYLES[name])return;
  state.style=name;const S=STYLES[name],L=state.lights,R=state.renderer;
  R.toneMapping=S.tone;R.toneMappingExposure=S.exp;
  L.hemi.color.set(S.hemi[0]);L.hemi.groundColor.set(S.hemi[1]);L.hemi.intensity=S.hemi[2];
  L.key.color.set(S.key[0]);L.key.intensity=S.key[1];L.key.position.set(S.key[2],S.key[3],S.key[4]);
  L.fill.color.set(S.fill[0]);L.fill.intensity=S.fill[1];
  L.rim.color.set(S.rim[0]);L.rim.intensity=S.rim[1];
  L.warm.intensity=S.warm;L.floor.material.opacity=S.shadow;
}
function makeCamera(view){
  const c=new THREE.OrthographicCamera(-view/2,view/2,view*FEET,-view*(1-FEET),1,2000);
  c.position.set(0,Math.sin(EL)*800,Math.cos(EL)*800);c.lookAt(0,0,0);return c;
}
function initScene(){
  const canvas=document.createElement('canvas');
  const renderer=new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,premultipliedAlpha:true,powerPreference:'low-power'});
  renderer.setClearColor(0x000000,0);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail('context lost');});
  const scene=new THREE.Scene();
  const hemi=new THREE.HemisphereLight(0xbfd2ff,0x30283a,.9);scene.add(hemi);
  // key from the upper left (slightly behind) so its cast shadow falls right/down like the 2D arena shadows; a soft front
  // fill keeps the face readable and a cool rim from the back right separates the silhouette from the floor.
  const key=new THREE.DirectionalLight(0xfff0d6,2.8);key.position.set(-80,230,-20);key.target.position.set(0,30,0);
  key.castShadow=true;key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-120,right:120,top:120,bottom:-120,near:10,far:500});key.shadow.bias=-.0005;key.shadow.normalBias=.6;
  const fill=new THREE.DirectionalLight(0xdbe6ff,.8);fill.position.set(40,70,160);fill.target.position.set(0,50,0);
  const rim=new THREE.DirectionalLight(0x8cc4ff,1.5);rim.position.set(100,80,-140);rim.target.position.set(0,50,0);
  // warm candle rim (intensity 0 except while baking enemies); always present so the shader program never changes
  const warm=new THREE.DirectionalLight(0xffa456,0);warm.position.set(70,50,150);warm.target.position.set(0,35,0);
  scene.add(key,key.target,fill,fill.target,rim,rim.target,warm,warm.target);
  // Physically shaded ground contact: only the shadow is drawn, the 2D arena floor shows through.
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(320,320),new THREE.ShadowMaterial({opacity:.34}));
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
  const camera=makeCamera(VIEW),cameraE=makeCamera(VIEW_E);
  Object.assign(state,{renderer,scene,camera,cameraE,lights:{hemi,key,fill,rim,warm,floor}});
}

function prepareMaterials(root,chap){
  root.traverse(o=>{
    if(!o.isMesh)return;
    o.castShadow=true;o.receiveShadow=false;
    const m=o.material=o.material.clone();
    m.roughness=chap?1:.82;m.metalness=0;
    if(chap&&m.color)m.color.set(0x8f8a98); // mute the texture: no toy-bright saturation under the chapel light
    if(m.map){m.map.magFilter=THREE.NearestFilter;m.map.minFilter=THREE.NearestFilter;m.map.generateMipmaps=false;m.map.needsUpdate=true;}
  });
}

function buildModel(key,gltf,clips){
  const chap=key==='greatC',k=chap?'great':key;
  const root=gltf.scene,rig=new THREE.Group(),fit=new THREE.Group();
  prepareMaterials(root,chap);
  fit.add(root);rig.add(fit);
  const find=n=>root.getObjectByName(n)||null;
  const nodes={torso:find('torso'),armL:find('arm-left'),armR:find('arm-right'),head:find('head'),body:find('body-mesh'),headMesh:find('head-mesh')};
  for(const [n,v] of Object.entries(nodes))if(!v)state.missing.push(key+':'+n);
  // chapel proportions: smaller head, lean arms and torso (re-applied each pose in case a clip writes scale)
  const lean={head:[.82,.82,.82],armL:[.76,1,.76],armR:[.76,1,.76],torso:[.93,1,.93]};
  const shape=()=>{if(chap)for(const [n,s] of Object.entries(lean))if(nodes[n])nodes[n].scale.set(...s);};
  shape();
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
  const {props,parts}=chap?buildPropsChapel(HEIGHT):buildProps(k,HEIGHT);
  rig.add(props);
  // equipment: helmet and chest plate sized from the fitted head/body boxes
  const worn={};
  if(chap)buildGearChapel(props,nodes,worn,HEIGHT);
  const hb=!chap&&nodes.headMesh?new THREE.Box3().setFromObject(nodes.headMesh):null;
  if(hb){
    const hs=hb.getSize(new THREE.Vector3()),hc=hb.getCenter(new THREE.Vector3());
    const dome=cast(new THREE.Mesh(new THREE.SphereGeometry(hs.x*.58,16,10,0,Math.PI*2,0,Math.PI*.52),PALETTE[k].blade));
    dome.position.set(hc.x,hb.max.y-hs.y*.42,hc.z);worn.head=dome;props.add(dome);dome.visible=false;
    if(parts.brim)parts.brim.position.set(hc.x,hb.max.y-hs.y*.12,hc.z+hs.z*.12);
  }
  const bb=!chap&&nodes.body?new THREE.Box3().setFromObject(nodes.body):null;
  if(bb){
    const bs=bb.getSize(new THREE.Vector3()),bc=bb.getCenter(new THREE.Vector3());
    const plate=box(bs.x*1.04,bs.y*.34,bs.z*1.12,PALETTE[k].blade);plate.position.set(bc.x,bc.y+bs.y*.12,bc.z);worn.body=plate;props.add(plate);plate.visible=false;
  }
  const m={k,chap,shape,rig,props,parts,worn,nodes,mixer,act,rest,t:null,ready:true,hands:{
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
  if(m.shape)m.shape();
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
  if(m.worn.hood)m.worn.hood.visible=!o.head; // chapel: cloak hood when bare-headed, fitted helm when a helmet is worn
}
const _v=new THREE.Vector3(),H_SH=HEIGHT*.03;

function ensureSize(px){
  if(state.px===px)return;
  state.px=px;state.renderer.setPixelRatio(1);state.renderer.setSize(px,px,false);
}

const HERO_SCALE=.64;
// One composited frame for the hero. Returns null (caller draws the 2D hero) unless everything is ready.
function showOnly(target){
  for(const v of Object.values(state.models))v.rig.visible=v===target;
  for(const v of Object.values(state.mobs))v.rig.visible=v===target;
}
// o.style==='chapel' selects the 폐성당 look: muted light preset, the lean greatsword model (great class only) and a larger quad.
// The great class has no chapel model if greatC failed to load: frame() returns null so the caller keeps its 2D hero.
function modelFor(k,style){
  if(style==='chapel'&&k==='great')return state.models.greatC;
  return state.models[k];
}
function frame(o){
  if(state.status!=='ready')return null;
  const chapel=o.style==='chapel',m=modelFor(o.k,o.style);if(!m||!m.ready)return null;
  try{
    const px=clamp(Math.round(VIEW*(o.zoom||1)*(o.dpr||1)),96,640);
    ensureSize(px);setStyle(chapel?'chapel':'default');
    showOnly(m);
    poseModel(m,o);
    state.renderer.render(state.scene,state.camera);
    state.frames++;
    const w=VIEW*(o.zoom||1)*(chapel?CH_SCALE:HERO_SCALE); // shrink the composited quad around the foot anchor (dx/dy scale with w/h)
    return {canvas:state.renderer.domElement,dx:-w/2,dy:-w*FEET,w,h:w};
  }catch(e){fail(e);return null;}
}

function ready(k,style){return state.status==='ready'&&!!modelFor(k,style)?.ready;}

// ---- baked enemy frames -------------------------------------------------------------------------------------------
// Each frame is rendered once with the same orthographic camera as the hero, copied into a small 2D canvas and reused for
// every enemy that shares kind/facing(8)/pose(idle, 4 walk, wind-up)/pixel size. Strictly bounded LRU; at most BAKE_BUDGET
// WebGL renders per animation frame, so a crowd never renders per enemy per RAF.
const cache=new Map();let cacheBytes=0,bakedNow=0,bakes=0,hits=0,warmQueue=null;
function beginFrame(){bakedNow=0;}
function cacheGet(key){const e=cache.get(key);if(e){cache.delete(key);cache.set(key,e);}return e;}
function cacheSet(key,e){
  cache.set(key,e);cacheBytes+=e.bytes;
  while((cache.size>MAX_FRAMES||cacheBytes>MAX_BYTES)&&cache.size>1){
    const [k,v]=cache.entries().next().value;cache.delete(k);cacheBytes-=v.bytes;
    if(v.canvas){v.canvas.width=0;v.canvas.height=0;}
  }
}
const bucket=n=>clamp(Math.ceil(n/32)*32,64,384);
const viewOf=a=>((Math.round((+a||0)/(Math.PI/4))%8)+8)%8;
function poseOf(o){return o.wind?5:(!o.calm&&o.moving?1+(((Math.floor(o.phase||0)%4)+4)%4):0);}
const keyOf=(kind,view,pose,px)=>kind+'|'+view+'|'+pose+'|'+px;
function bake(kind,view,pose,px){
  let mm=state.mobs[kind];if(!mm)mm=state.mobs[kind]=buildMob(kind);
  ensureSize(px);setStyle('mob');showOnly(mm);
  poseMob(mm,pose);mm.rig.rotation.y=Math.PI/2-view*Math.PI/4;mm.rig.updateMatrixWorld(true);
  state.renderer.render(state.scene,state.cameraE);
  const c=document.createElement('canvas');c.width=px;c.height=px;c.getContext('2d').drawImage(state.renderer.domElement,0,0);
  const e={canvas:c,bytes:px*px*4,kind,view};bakes++;cacheSet(keyOf(kind,view,pose,px),e);return e;
}
// Returns {canvas,dx,dy,w,h,top} or null (caller then draws its old sprite). top = figure height in screen px.
function enemy(o){
  if(state.status!=='ready'||state.mobOff||!MOBS[o.kind])return null;
  try{
    const zoom=o.zoom||1,px=bucket(VIEW_E*zoom*(o.dpr||1)),view=viewOf(o.a),pose=poseOf(o);
    let e=cacheGet(keyOf(o.kind,view,pose,px));
    if(e)hits++;
    else if(bakedNow<BAKE_BUDGET){bakedNow++;e=bake(o.kind,view,pose,px);}
    if(!e)for(const p of [0,1,2,3,4,5]){e=cacheGet(keyOf(o.kind,view,p,px));if(e)break;} // same facing, nearest available pose
    if(!e)return null;
    const w=VIEW_E*zoom;
    return {canvas:e.canvas,dx:-w/2,dy:-w*FEET,w,h:w,top:MOBS[o.kind].h*1.05*COS_EL*zoom};
  }catch(err){state.mobOff=true;log('enemy frames disabled',err&&err.message);return null;}
}
// Gradually pre-bake idle frames (one per animation frame, only with spare budget) so first sightings are already cached.
function warm(o){
  if(state.status!=='ready'||state.mobOff||bakedNow>=BAKE_BUDGET-1)return;
  try{
    const px=bucket(VIEW_E*(o.zoom||1)*(o.dpr||1));
    if(!warmQueue||warmQueue.px!==px){warmQueue={px,list:[]};for(const kind of Object.keys(MOBS))for(let v=0;v<8;v++)warmQueue.list.push([kind,v]);}
    while(warmQueue.list.length){
      const [kind,v]=warmQueue.list.shift();
      if(cache.has(keyOf(kind,v,0,px)))continue;
      bakedNow++;bake(kind,v,0,px);return;
    }
  }catch(err){state.mobOff=true;log('enemy warm-up disabled',err&&err.message);}
}
const cacheInfo={
  get size(){return cache.size;},get bytes(){return cacheBytes;},get bakes(){return bakes;},get hits(){return hits;},
  limits:{frames:MAX_FRAMES,bytes:MAX_BYTES,bakesPerFrame:BAKE_BUDGET},
  // pure cache helpers so the bound can be tested without WebGL
  _put(key,bytes){cacheSet(key,{canvas:{width:1,height:1},bytes});},_has:key=>cache.has(key),_clear(){cache.clear();cacheBytes=0;},
  _view:viewOf,_pose:poseOf,_kinds:()=>Object.keys(MOBS)
};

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
  ready,frame,fail,enemy,warm,beginFrame,enemyCache:cacheInfo,
  get status(){return state.status;},
  get frames(){return state.frames;},
  get missing(){return [...state.missing];},
  get loaded(){return Object.keys(state.models).filter(k=>state.models[k].ready);},
  size:{view:VIEW,feet:FEET,height:HEIGHT,squash:SQUASH}
};
