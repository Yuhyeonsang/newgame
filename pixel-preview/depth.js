'use strict';
const Depth=(()=>{
const squash=.73;
const playerLooks={
 great:{main:'#5e9fa9',light:'#a4e0d9',dark:'#284052',metal:'#d9e5df',bright:'#fff4bf',cloth:'#bb624b',shade:'#542d37'},
 shield:{main:'#7986ad',light:'#c9d9ed',dark:'#3b4567',metal:'#e9d6a2',bright:'#fff1bc',cloth:'#527e83',shade:'#253746'},
 bow:{main:'#648b6e',light:'#b5c99a',dark:'#30464a',metal:'#b9c5ce',bright:'#f9de9f',cloth:'#cb8964',shade:'#704344'}
};
const foes={
 grunt:{main:'#77667c',light:'#d5c3b4',dark:'#383044',metal:'#d8cdb5',bright:'#fff0ca',cloth:'#5d515e',shade:'#363140'},
 fast:{main:'#697e5b',light:'#adc083',dark:'#344331',metal:'#cabaa0',bright:'#fff0ae',cloth:'#9b684f',shade:'#573945'},
 tank:{main:'#8c706d',light:'#c7a88f',dark:'#493c4d',metal:'#9d8b8f',bright:'#f6c69d',cloth:'#77536b',shade:'#49394d'},
 elite:{main:'#a88454',light:'#edd493',dark:'#614652',metal:'#e9c897',bright:'#ffedbc',cloth:'#9d5d62',shade:'#563445'},
 boss:{main:'#865268',light:'#d98d84',dark:'#4a2b4a',metal:'#dec6ad',bright:'#ffca9a',cloth:'#994759',shade:'#521d42'}
};
function poly(coords,color,outline){
 g.beginPath();g.moveTo(coords[0],coords[1]);for(let i=2;i<coords.length;i+=2)g.lineTo(coords[i],coords[i+1]);g.closePath();g.fillStyle=color;g.fill();if(outline){g.lineWidth=1;g.strokeStyle=outline;g.stroke();}
}
function oval(x,y,rx,ry,color){g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=color;g.fill();}
function shadow(x,y,r,light=false){
 oval(x+7,y+5,r*1.55,r*.68,'#0b0c19a8');oval(x,y+3,r*1.04,r*.39,'#070910cb');if(light)oval(x,y+2,r*.75,r*.27,colorFloor(light));
}
// Draw-time pose for the hero, derived from the presentation state the game keeps (run blend, lean, footfall,
// settle, kick). Reduced motion zeroes everything so only the static shadow and heading remain.
function motion(p){
 const calm=typeof reducedFx!=='undefined'&&reducedFx.matches;
 if(calm)return {run:0,settle:0,foot:0,lean:0,ox:0,oy:0,sx:1,sy:1};
 const run=p.run||0,settle=p.settle>0?p.settle/.2:0,foot=p.foot>0?p.foot/.11:0;
 const kick=(p.kickT>0?p.kickT/.14:0)*(p.kickS||0),ka=p.kickA||0;
 return {run,settle,foot,lean:p.lean||0,ox:Math.cos(ka)*kick*4,oy:Math.sin(ka)*kick*4,
  sx:1+settle*.06+foot*.02-run*.01,sy:1-settle*.07-foot*.03+run*.015};
}
// Directional ground shadow: light from the upper left, stretched along the run and squashed on landing.
function footShadow(p,r,light=false){
 const m=motion(p),stretch=1+m.run*.2+m.settle*.25;
 oval(p.x+m.ox*.6+5+m.lean*4,p.y+m.oy*.6+4,r*1.5*stretch,r*.5,'#0b0c19a0');
 oval(p.x+m.ox*.6+m.lean*1.5,p.y+m.oy*.6+2,r*(1+m.settle*.18+m.foot*.1),r*.36,'#070910d2');
 if(light)oval(p.x,p.y+2,r*.7,r*.25,colorFloor(light));
}
// Chassis-style heading marker on the ground: an eased arc and tip that points where the hero faces.
function heading(p,color){
 const a=p.ha??p.a,r=23;
 g.save();g.translate(p.x,p.y);g.lineCap='round';
 g.globalAlpha=.5;g.strokeStyle=color;g.lineWidth=2.4;
 g.beginPath();g.arc(0,0,r,a-.55,a+.55);g.stroke();
 g.globalAlpha=.72;g.fillStyle=color;g.beginPath();
 g.moveTo(Math.cos(a)*(r+6),Math.sin(a)*(r+6));g.lineTo(Math.cos(a+.17)*(r-2),Math.sin(a+.17)*(r-2));g.lineTo(Math.cos(a-.17)*(r-2),Math.sin(a-.17)*(r-2));g.closePath();g.fill();
 g.restore();
}
function colorFloor(k){return k==='mine'?'#b07b402c':'#78a5e62c';}
// Obstacle skins: every hunt has its own material and silhouette (the footprint x,y,w,h is always the collision box).
const blockSkin={
 chapel:{face:'#454158',side:'#292b3f',top:'#696780',cap:'#9990a1',line:'#252434',mark:'#b0b2d466'},
 crypt:{face:'#4a3654',side:'#2a1f35',top:'#76608a',cap:'#a58dba',line:'#241830',mark:'#c8a6dd66'},
 mine:{face:'#58413c',side:'#382b31',top:'#88705a',cap:'#ac8868',line:'#252434',mark:'#cba17880'},
 mist:{face:'#47604f',side:'#2a3f38',top:'#6e8f72',cap:'#9cc59a',line:'#1c2d28',mark:'#c1e8b066'}
};
function block(x,y,w,h,tint){
 const k=blockSkin[tint]||blockSkin.chapel,rise=h>60?24:33;
 if(tint==='mist'){
  // mossy boulder / ancient stump: rounded body, elliptical cap, long soft shadow
  const cx=x+w/2,top=y-rise,bot=y+h-4,rx=w/2+1,ry=Math.max(8,h*.2);
  oval(cx+7,bot+5,rx*1.15,ry*.95,'#0a0e1a99');
  g.fillStyle=k.face;g.beginPath();g.moveTo(cx-rx,top);g.lineTo(cx-rx,bot);g.ellipse(cx,bot,rx,ry,0,pi,0,true);g.lineTo(cx+rx,top);g.closePath();g.fill();
  g.fillStyle='#0a1a1566';g.fillRect(cx+rx*.3,top,rx*.7,bot-top);
  oval(cx,top,rx,ry*.8,k.top);oval(cx-1,top-1,rx*.7,ry*.5,k.cap);
  g.lineWidth=1.5;g.strokeStyle=k.mark;
  for(let n=0;n<3;n++){g.beginPath();g.moveTo(cx-rx*.6+n*rx*.5,top+ry);g.lineTo(cx-rx*.5+n*rx*.5,bot-2);g.stroke();}
  return;
 }
 poly([x+4,y+h+6,x+w+13,y+h+10,x+w+12,y-4,x-1,y-5],'#0b0c18a8');
 poly([x,y+h-rise,x+w,y+h-rise,x+w,y+h,x,y+h],k.face,k.line);
 poly([x+w-9,y-rise-6,x+w,y-rise,x+w,y+h,x+w-9,y+h+4],k.side,k.line);
 poly([x,y-rise,x+w,y-rise,x+w,y+h-rise,x,y+h-rise],k.top,k.line);
 poly([x,y-rise,x+w,y-rise,x+w-6,y-rise-6,x+6,y-rise-6],k.cap);
 g.lineWidth=1;g.strokeStyle=k.mark;
 for(let n=9;n<w-3;n+=15){g.beginPath();g.moveTo(x+n,y+h-rise+3);g.lineTo(x+n,y+h-2);g.stroke();}
 if(tint==='mine'){g.fillStyle='#7fd8ffcc';g.fillRect(x+w*.3,y-rise+4,3,3);g.fillRect(x+w*.7,y+h-rise-6,3,3);}
 if(tint==='crypt'){g.fillStyle='#d8a4ff88';g.fillRect(x+w/2-1,y-rise+2,2,Math.min(14,h*.3));}
}
function rig(x,y,k,phase,moving,facing,hit=false,motion=0){
 const hero=!!playerLooks[k], m=(hero?playerLooks:foes)[k]||foes.grunt;
 let scale=hero?1:k==='boss'?1.58:k==='elite'?1.28:k==='tank'?1.14:k==='fast'?.83:.90;
 const stride=moving?Math.sin(phase*14)*5:0,bob=moving?Math.abs(Math.sin(phase*14))*2.6:Math.sin(phase*4)*.8;
 const face=Math.cos(facing)<-.12?-1:1;
 g.save();g.translate(x,y);g.scale(scale*face,scale/squash);g.translate(motion*3,-bob);
 const armor=hit?'#f5d5ac':m.main, hi=hit?'#fff3d4':m.light, ink='#202035';
 // The far leg, cape and near leg sit on different depth planes.
 poly([-11,-19,-3,-18,-5+stride,-5,-12+stride,-3],m.dark,ink);
 poly([-12+stride,-6,-5+stride,-8,-4+stride,-2,-13+stride,0],m.shade,ink);
 poly([8,-23,15,-12,9,-3,0,-10],m.shade,ink);
 poly([0,-18,9,-20,9-stride,-5,2-stride,-4],armor,ink);
 poly([2-stride,-7,9-stride,-8,13-stride,-3,3-stride,-2],m.dark,ink);
 // Light-facing front and darker side of the torso.
 poly([-12,-33,-8,-39,6,-40,13,-35,12,-18,-8,-15,-13,-23],armor,ink);
 poly([4,-37,13,-35,12,-18,5,-16,6,-28],m.dark);
 poly([-11,-31,-4,-35,5,-36,7,-32,-1,-29,-10,-27],hi);
 poly([-9,-22,9,-24,10,-19,-8,-17],m.cloth,ink);
 poly([-1,-23,4,-24,4,-20,-1,-19],m.bright);
 poly([-14,-34,-10,-39,-6,-36,-8,-28,-13,-27,-16,-30],hi,ink);
 poly([8,-36,15,-33,17,-26,13,-20,9,-24],m.dark,ink);
 // Helmets, hoods and skulls have distinct fronts and lit edges.
 if(k==='great'||k==='shield'){
  poly([-10,-45,-8,-50,0,-54,9,-51,13,-44,10,-35,0,-33,-9,-38],m.metal,ink);
  poly([-9,-46,-6,-50,0,-52,6,-51,4,-46,-6,-43],m.bright);
  poly([8,-49,13,-44,10,-35,6,-37,8,-44],m.dark);
  poly([-3,-44,9,-45,8,-41,-4,-40],ink);
  poly([k==='great'?-6:0,-51,-7,-56,2,-58,8,-55,3,-52],m.cloth,ink);
  for(let i=0;i<3;i++){g.fillStyle=m.dark;g.fillRect(i*2,-39,1,4);}
 }else if(k==='bow'){
  poly([-10,-46,-6,-52,3,-54,11,-49,13,-41,7,-34,-5,-35,-10,-39],m.cloth,ink);
  poly([-10,-46,-4,-53,5,-55,10,-51,4,-48,-3,-47],m.light,ink);
  poly([7,-47,13,-40,9,-36,5,-38],m.shade);
  g.fillStyle='#352437';g.fillRect(3,-43,6,2);
 }else{
  poly([-11,-42,-8,-50,0,-53,9,-49,12,-41,8,-33,-6,-34,-10,-37],hi,ink);
  poly([7,-48,12,-41,8,-33,5,-35,7,-41],m.dark);
  if(k==='boss'||k==='elite'){
   poly([-9,-45,-15,-50,-15,-58,-9,-54,-5,-48],m.metal,ink);
   poly([8,-46,13,-53,15,-59,17,-52,13,-44],m.metal,ink);
  }
  g.fillStyle='#291e34';g.fillRect(-6,-43,5,3);g.fillRect(4,-44,5,3);g.fillStyle=m.bright;g.fillRect(5,-44,2,2);
 }
 if(k==='shield'){
  poly([10,-34,22,-35,26,-29,25,-18,18,-11,11,-16,8,-24],m.metal,ink);
  poly([12,-31,21,-31,23,-26,22,-20,18,-15,12,-19,10,-24],m.main);
  poly([18,-31,22,-29,22,-20,18,-15],m.dark);
  poly([14,-29,19,-28,20,-24,17,-21,13,-24],m.bright);
 }else if(k==='great'){
  g.save();g.translate(13,-24);g.rotate(motion?-.6:-.22);
  poly([-1,-3,8,-6,34,-3,38,2,32,6,8,4,0,2],m.metal,ink);
  poly([8,-6,34,-3,38,2,8,0],m.bright);
  poly([8,0,38,2,32,6,8,4],m.dark);
  poly([4,-6,8,-6,8,6,4,6],m.cloth,ink);g.restore();
 }else if(k==='bow'){
  poly([9,-27,30,-31,35,-29,36,-25,23,-23,20,-16,15,-17,14,-22,8,-20],m.dark,ink);
  poly([11,-28,32,-31,35,-29,17,-25],m.metal);poly([8,-25,15,-26,16,-22,10,-20],m.cloth,ink);
 }
 g.restore();
}

const floors=new Map();
const forest={}, sheets={hero:[32,32,29,6],mole:[24,24,22,4],treant:[31,35,33,4]};
function forestReady(){
 if(!forest.tileset){
  const names=['tileset','tree_orange','tree_pink','bush'];
  for(const body of Object.keys(sheets))for(const pose of ['idle','walk'])
   for(const dir of ['front','back','side'])names.push(body+'_'+pose+'_'+dir);
  for(const name of names){
   const img=forest[name]=new Image();
   img.src='art/forest_'+name+'.png?v='+BUILD;
  }
 }
 return Object.values(forest).every(img=>img.complete&&img.naturalWidth);
}

function forestFloor(ctx,W,H){
 const random=seed(1219),rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
 ctx.imageSmoothingEnabled=false;
 // Muted blue-gray / brown cracked masonry (no yellow): enemy and hero silhouettes must pop against it.
 rect(0,0,W,H,'#1d1f29');
 const slab=['#3f4251','#444654','#494a55','#4c4a50','#514c4c'];
 const crack=(x,y,len,c)=>{ctx.strokeStyle=c;ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(x,y);let px=x,py=y;
  for(let i=0;i<3;i++){px+=(random()-.35)*len/3;py+=(random()-.2)*len/3;ctx.lineTo(px,py);}ctx.stroke();};
 // Broken stone nave and transept. Only the original and appended wall footprints block movement.
 for(let y=0;y<H;y+=24)for(let x=0;x<W;x+=24){
  // nave + transept cross, plus the east cloister walk (y 530..690) and south court (x 590..1060) that the larger map adds
  const cx=x+12,cy=y+12,edge=Math.min(Math.abs(cx-670)-85,Math.abs(cy-510)-60,
   Math.max(Math.abs(cx-1180)-510,Math.abs(cy-610)-80),Math.max(Math.abs(cx-825)-235,Math.abs(cy-880)-380));
  if(edge<random()*52-22&&random()>.09){
   rect(x,y,24,24,'#2a2c37');                                  // grout
   rect(x+1,y+1,22,22,slab[Math.floor(random()*slab.length)]);
   rect(x+1,y+1,22,1,'#5a5c6a');rect(x+1,y+1,1,22,'#4f5160'); // lit edge toward the key light
   if(random()<.16)crack(x+3+random()*14,y+3,16,'#20212b');
  }else if(random()<.2){
   rect(x+6,y+8,5,3,'#2c2d38');rect(x+12,y+13,3,3,'#363846'); // rubble
  }
 }
 // lamplight pools (warm) and one cool shaft from the clerestory, painted over the floor but under the pillars
 const pool=(x,y,r,rgb,a)=>{const gr=ctx.createRadialGradient(x,y,2,x,y,r);gr.addColorStop(0,'rgba('+rgb+','+a+')');gr.addColorStop(.55,'rgba('+rgb+','+a*.4+')');gr.addColorStop(1,'rgba('+rgb+',0)');ctx.fillStyle=gr;ctx.fillRect(x-r,y-r,r*2,r*2);};
 for(const [x,y,r] of [[560,450,150],[790,450,150],[640,830,170],[1060,610,150],[300,610,130],[870,990,150]])pool(x,y,r,'224,160,98',.2);
 pool(670,330,210,'124,143,184',.12);
 for(const [x,y] of [[560,450],[790,450],[640,830],[1060,610],[300,610],[870,990]]){rect(x-4,y,2,2,'#f0c27a');rect(x+1,y-2,2,3,'#f0c27a');rect(x+4,y+2,2,2,'#e0a862');}
 // edge walls: dark masonry band around the map instead of trees
 const band=(x,y,w,h)=>{rect(x,y,w,h,'#23252f');for(let j=0;j<h;j+=12)for(let i=(j/12%2)*14;i<w;i+=28)rect(x+i,y+j,26,1,'#2f313d');};
 band(0,0,W,30);band(0,H-30,W,30);band(0,0,30,H);band(W-30,0,30,H);
 rect(0,30,W,3,'#0f1018');
 // blocks: stone pillars/walls, courses of masonry with a lit top edge and a dark base shadow
 for(const [x,y,w,h] of Hunt.maps.chapel.blocks){
  rect(x+5,y+6,w,h,'#12131a99');                               // short soft contact shadow
  rect(x,y,w,h,'#33353f');
  for(let j=0;j<h;j+=18){
   rect(x,y+j,w,1,'#23242d');
   for(let i=((j/18|0)%2)*9;i<w;i+=22)rect(x+i,y+j,1,Math.min(18,h-j),'#23242d');
  }
  rect(x,y,w,3,'#6a6d7c');rect(x,y,2,h,'#555867');rect(x+w-3,y,3,h,'#272832');
  if(w>=40&&h>=40){rect(x+w/2-1,y+h*.3,2,h*.3,'#2a2b35');rect(x+w/2-6,y+h*.4,12,2,'#2a2b35');} // carved cross, muted
 }
}

// Coordinates in the 32px hero sheet, relative to the feet.
function outfit(g,p,k,dir,frame,id){
 const ink='#241d35', steel='#8194b4', edge='#e4f7ff';
 const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
 const trim=k==='great'?'#ff644d':k==='shield'?'#68ebc4':'#ffca58';
 g.translate(0,frame===1||frame===4?-1:0);
 if(RPG.equippedAt('body')){
  box(-8,-10,15,4,ink);box(-5,-9,9,6,ink);
  box(-7,-10,13,3,steel);box(-4,-8,7,4,steel);
  box(-7,-10,4,1,edge);box(2,-10,4,1,edge);box(-2,-8,3,3,trim);
 }
 if(RPG.equippedAt('head')){
  box(-6,-22,11,7,ink);box(-8,-18,15,4,ink);
  box(-5,-21,9,6,steel);box(-7,-17,13,2,edge);
  box(-2,-23,2,7,edge);box(-3,-26,4,3,trim);box(-6,-25,4,2,trim);
  box(-7,-14,2,3,steel);if(dir!=='side')box(4,-14,2,3,steel);
 }
 if(k==='shield'){
  const tower=id==='guard', w=tower?11:8,h=tower?16:11;
  const x=dir==='side'?4:-11,y=-7-Math.floor(h/2);
  box(x,y,w,h,ink);box(x+1,y+1,w-2,h-2,steel);
  box(x+2,y+2,w-4,h-4,'#324964');box(x+3,y+3,2,h-6,trim);
  if(id==='heal'){box(x-1,y+4,10,2,trim);box(x+2,y-2,4,3,edge);}
 }
 const active=p.pose>0;
 g.translate(dir==='side'&&k==='shield'?11:6,-7);
 if(k==='bow'){
  g.rotate(dir==='back'?-1.35:dir==='front'?1.13:0);
  const len=id==='pierce'?19:id==='frost'?15:11;
  box(active?-5:-3,-3,len+3,5,ink);box(-2,-2,len,2,steel);
  box(0,1,3,3,trim);box(len-3,-3,3,4,active?edge:trim);
  if(id==='pierce')box(2,-6,7,3,ink);
  if(id==='frost')for(let i=4;i<12;i+=3)box(i,-5,2,8,'#78ecff');
 }else{
  const len=k==='shield'?10:id?21:15,w=id==='wide'?8:id==='quick'?3:5;
  g.rotate(active?(dir==='front'?2.1:dir==='back'?.1:1.48):.32);
  const x=-Math.floor(w/2);
  box(-1,-2,3,6,ink);box(x,-len,w,len-2,ink);
  box(x+1,-len+1,w-2,len-3,active?edge:steel);box(x,-len,1,len-3,edge);
  box(-4,-3,9,2,trim);
  if(id==='wide')box(-3,-19,3,13,trim);
  if(id==='quick')for(let i=6;i<20;i+=5)box(1,-i,3,2,'#8beaff');
 }
}

function pixel(unit,a,kit){
 const {x,y,type}=unit;
 const body=kit?'hero':type==='fast'||type==='grunt'?'mole':'treant';
 const [w,h,feet,count]=sheets[body];
 const side=Math.abs(Math.cos(a))>.7071;
 const dir=side?'side':Math.sin(a)>0?'front':'back';
 const moving=kit?unit.moving:unit.wind<=0;
 const img=forest[body+(moving?'_walk_':'_idle_')+dir];
 const frame=moving?Math.floor(kit?unit.walk:s.t*9)%count:0;
 const scale=kit?1.25:type==='boss'?2:type==='elite'?1.5:type==='fast'?.85:1;
 const mo=kit?motion(unit):null;
 if(kit)footShadow(unit,7*scale);else oval(x,y,8*scale,4*scale,'#35182985');
 g.save();g.translate(x+(mo?mo.ox:0),y+(mo?mo.oy:0));
 if(mo)g.transform(1,0,-mo.lean*.05,1,0,0);
 g.scale((side&&Math.cos(a)<0?-scale:scale)*(mo?mo.sx:1),scale/squash*(mo?mo.sy:1));
 g.drawImage(img,frame*w,0,w,h,-Math.floor(w/2),-feet,w,h);
 if(kit){
  outfit(g,unit,kit,dir,frame,s.equipped?.id);
 }else if(unit.wind>0||unit.hit>0){
  g.fillStyle=unit.wind>0?'#ff382e':'#fff';
  g.fillRect(-2,-feet-4,4,5);g.fillRect(-2,-feet+2,4,2);
 }
 g.restore();
}

// ---- per-map dressing: depth layers, props, rails, carpets, pools, edge shading -----------------------------------
// Walkable-only decoration. Anything that blocks movement is a Hunt.maps[id].blocks rectangle, which is drawn by
// block() (and by forestFloor for the pixel chapel), so art and collisions always share one table.
function dress(ctx,id,W,H,rnd){
 const ell=(x,y,rx,ry,c,rot=0)=>{ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot,0,T);ctx.fill();};
 const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h);};
 const glow=(x,y,r,col)=>{const l=ctx.createRadialGradient(x,y,1,x,y,r);l.addColorStop(0,col+'88');l.addColorStop(.4,col+'30');l.addColorStop(1,col+'00');ctx.fillStyle=l;ctx.fillRect(x-r,y-r,r*2,r*2);};
 const line=(x1,y1,x2,y2,c,w)=>{ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();};
 if(id==='mine'){
  // warm rock cavern: ore-carts rails east and south, lamp pools, rubble and glinting ore
  for(const y of [598,622])line(130,y,W-90,y,'#8d6f55',3);
  for(let x=140;x<W-100;x+=26)rect(x,592,6,36,'#4a3326');
  for(const x of [838,862])line(x,622,x,H-90,'#8d6f55',3);
  for(let y=640;y<H-100;y+=26)rect(832,y,36,6,'#4a3326');
  for(let i=0;i<46;i++){const x=rnd()*W,y=rnd()*H;ell(x,y,8+rnd()*20,3+rnd()*7,rnd()<.5?'#1a1116aa':'#6d4a3355');}
  for(let i=0;i<70;i++){const x=rnd()*W,y=rnd()*H;rect(x,y,3,3,rnd()<.5?'#7fd8ffcc':'#ffb45acc');}
  for(const [x,y] of [[1480,420],[1480,840],[1000,1180],[300,1150]])glow(x,y,150,'#ff9b3a');
  // raised ledge where the original cavern meets the new east and south galleries
  rect(1334,0,10,1020,'#2a1d1ecc');rect(0,1014,1344,10,'#2a1d1ecc');
 }else if(id==='crypt'){
  // violet tomb: red runner carpet, rune seal, bone drifts, cracked slabs
  rect(150,586,W-260,64,'#4d2236');rect(150,586,W-260,4,'#a2745e');rect(150,646,W-260,4,'#a2745e');
  for(let x=170;x<W-120;x+=48)rect(x,606,22,3,'#7a4258');
  glow(1500,618,170,'#cf7dff');ctx.strokeStyle='#d8a4ff99';ctx.lineWidth=3;
  for(const r of [64,100]){ctx.beginPath();ctx.arc(1500,618,r,0,T);ctx.stroke();}
  for(let i=0;i<5;i++){const a=i*T/5;line(1500+Math.cos(a)*64,618+Math.sin(a)*64,1500+Math.cos(a+2.5)*64,618+Math.sin(a+2.5)*64,'#d8a4ff88',2);}
  for(let i=0;i<60;i++){const x=1340+rnd()*(W-1380),y=rnd()*H;rect(x,y,5+rnd()*6,2,'#d9d2c7aa');}
  for(let i=0;i<50;i++){const x=rnd()*W,y=rnd()*H;line(x,y,x+rnd()*26-13,y+rnd()*20,'#150f20aa',1.5);}
  for(const [x,y] of [[1450,330],[1450,560],[1450,780],[400,1160],[880,1190]])glow(x,y,110,'#d688ff');
  rect(1334,0,10,1020,'#1a1224cc');rect(0,1014,1344,10,'#1a1224cc');
 }else if(id==='mist'){
  // teal marsh: shallow puddles, reed tufts, two more stepping-stone loops and drifting fog bands
  for(let i=0;i<16;i++){const x=rnd()*W,y=rnd()*H,rx=30+rnd()*60;ell(x,y,rx,rx*.38,'#0c2a2fcc');ell(x-rx*.1,y-rx*.06,rx*.82,rx*.28,'#2a6b6a99');ctx.strokeStyle='#a5e8dc55';ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(x,y,rx*.55,rx*.17,0,0,T);ctx.stroke();}
  ctx.strokeStyle='#4d6f5a';ctx.lineWidth=84;ctx.beginPath();ctx.ellipse(1500,640,170,250,0,0,T);ctx.stroke();glow(1500,640,240,'#68cdb1');
  ctx.lineWidth=70;ctx.beginPath();ctx.ellipse(690,1110,320,110,0,0,T);ctx.stroke();
  for(let i=0;i<36;i++){const a=i*T/36;rect(1500+Math.cos(a)*170-5,640+Math.sin(a)*250-3,10,6,'#8fb69a');}
  for(let i=0;i<120;i++){const x=rnd()*W,y=rnd()*H;for(let j=0;j<3;j++)line(x+j*3,y,x+j*3+rnd()*4-2,y-8-rnd()*8,'#6fa774',1.6);}
  for(let b=0;b<5;b++){const y=120+b*250+rnd()*60,l=ctx.createLinearGradient(0,y,0,y+90);l.addColorStop(0,'#b8f2df00');l.addColorStop(.5,'#b8f2df22');l.addColorStop(1,'#b8f2df00');ctx.fillStyle=l;ctx.fillRect(0,y,W,90);}
  rect(1334,0,10,1020,'#10282499');rect(0,1014,1344,10,'#10282499');
 }else if(id==='chapel'){
  // blue flagstone fallback: east and south halls with carpets, paving plaza and braziers
  rect(670,540,W-740,140,'#4a3a5c');rect(670,540,W-740,4,'#c9a95b');rect(670,676,W-740,4,'#c9a95b');
  rect(600,520,450,H-580,'#3e3556');rect(600,520,4,H-580,'#c9a95b');rect(1046,520,4,H-580,'#c9a95b');
  for(let y=0;y<4;y++)for(let x=0;x<4;x++)rect(1480+x*46,490+y*46,44,44,(x+y)%2?'#6a7ba3':'#5d6d94');
  for(const [x,y] of [[1470,455],[1470,765],[520,1150],[1140,1150],[825,1230]])glow(x,y,130,'#ffb458');
  for(let i=0;i<40;i++){const x=rnd()*W,y=rnd()*H;line(x,y,x+rnd()*30-15,y+rnd()*22,'#0a1020aa',1.5);}
  rect(1334,0,10,1020,'#161d34cc');rect(0,1014,1344,10,'#161d34cc');
 }
 // every hunt: darken the outer 80px so the border reads as raised wall, and tint the new region slightly
 for(const [x0,y0,x1,y1,w,h] of [[0,0,0,80,W,80],[0,H-80,0,H,W,80],[0,0,80,0,80,H],[W-80,0,W,0,80,H]]){
  const l=ctx.createLinearGradient(x0,y0,x1||x0,y1||y0);
  const inward=(y0===H-80||x0===W-80);l.addColorStop(inward?0:1,'#06070e00');l.addColorStop(inward?1:0,'#06070ebb');
  ctx.fillStyle=l;ctx.fillRect(x0,y0,w,h);
 }
}

function ground(id='chapel'){
 const key=id+':'+map.w+'x'+map.h;
 if(floors.has(key)){const hit=floors.get(key);floors.delete(key);floors.set(key,hit);return hit;}
 const c=document.createElement('canvas');c.width=map.w;c.height=map.h;
 const ctx=c.getContext('2d'),mine=id==='mine',W=c.width,H=c.height;
 const bg=ctx.createLinearGradient(0,0,W,H);bg.addColorStop(0,mine?'#311e1c':'#10192b');bg.addColorStop(.55,mine?'#524038':'#293d48');bg.addColorStop(1,mine?'#231a26':'#151d2d');
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const rnd=seed(mine?423:752);
 const halo=(x,y,r,col)=>{const l=ctx.createRadialGradient(x,y,1,x,y,r);l.addColorStop(0,col+'7a');l.addColorStop(.34,col+'30');l.addColorStop(1,col+'00');ctx.fillStyle=l;ctx.fillRect(x-r,y-r,r*2,r*2);};
 if(id==='mist'||id==='crypt'){
  const mist=id==='mist';
  ctx.fillStyle=mist?'#163b36':'#32263e';ctx.fillRect(0,0,W,H);
  if(mist){
   for(const x of [492,848]){
    ctx.strokeStyle='#355749';ctx.lineWidth=112;
    ctx.beginPath();ctx.ellipse(x,510,178,258,0,0,T);ctx.stroke();
    halo(x,510,260,'#68cdb1');
   }
  }else{
   for(let y=0;y<H;y+=58)for(let x=(y%116)-56;x<W;x+=115){
    ctx.fillStyle=rnd()<.5?'#403149':'#392d45';ctx.fillRect(x,y,112,55);
    if(rnd()<.26){ctx.fillStyle='#221d30';ctx.fillRect(x+34,y+6,4,28);ctx.fillRect(x+27,y+13,18,4);}
   }
   for(const [x,y] of Hunt.maps.crypt.blocks)halo(x,y,122,'#d688ff');
  }
  for(let i=0;i<1900;i++){
   const x=rnd()*W,y=rnd()*H;
   ctx.fillStyle=mist?'#92dca335':'#d3a1cb2a';ctx.fillRect(x,y,6,3);
   ctx.fillRect(x+4,y-3,3,3);
  }
 }else{
 for(let y=5,row=0;y<H-12;y+=38,row++){
  if(mine){
   for(let n=0;n<25;n++){let x=rnd()*W,r=7+rnd()*25;ctx.fillStyle=rnd()<.5?'#a4694124':'#160f223d';ctx.beginPath();ctx.ellipse(x,y+rnd()*36,r,2+rnd()*5,-.12,0,T);ctx.fill();}
  }else for(let x=-34+(row%2)*30;x<W;x+=60){
   const a=rnd(), hy=5+rnd()*12;ctx.fillStyle=a>.80?'#688a8440':a>.35?'#53798429':'#11172758';ctx.fillRect(x+1,y+1,57,34);
   ctx.fillStyle='#9cbdbe27';ctx.fillRect(x+4,y+2,50,1);ctx.fillStyle='#0c101975';ctx.fillRect(x+2,y+34,55,2);
   if(a>.85){ctx.strokeStyle='#0a13248f';ctx.beginPath();ctx.moveTo(x+14,y);ctx.lineTo(x+27,y+hy);ctx.lineTo(x+24,y+33);ctx.stroke();}
  }
 }
 for(const [x,y] of (mine?[[334,326],[958,326],[334,746],[958,746]]:[[390,390],[945,390],[390,718],[945,718]])){
   halo(x,y,161,mine?'#ee993a':'#719dde');ctx.fillStyle=mine?'#ffe1a3':'#bedafe';ctx.fillRect(x-4,y-4,8,8);
 }
 if(mine){/* rails are drawn by dress() */}
 else{
  for(const q of [-102,102]){ctx.strokeStyle='#93866e76';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(670+q,13);ctx.lineTo(670+q,H-13);ctx.stroke();}
  ctx.strokeStyle='#88b7bc51';ctx.lineWidth=3;ctx.beginPath();ctx.arc(670,510,84,0,T);ctx.stroke();
 }
 }
 if(id==='forest')forestFloor(ctx,W,H);else dress(ctx,id,W,H,seed(id==='mine'?91:id==='crypt'?57:id==='mist'?33:id==='chapel'?15:5));
 halo(camp.x,camp.y,112,'#33c4b3');
 ctx.beginPath();ctx.arc(camp.x,camp.y,camp.r,0,T);ctx.fillStyle='#123c476c';ctx.fill();ctx.lineWidth=3;ctx.strokeStyle='#83ece0';ctx.stroke();
 ctx.setLineDash([2,6]);ctx.beginPath();ctx.arc(camp.x,camp.y,camp.r-6,0,T);ctx.stroke();ctx.setLineDash([]);
 ctx.fillStyle='#c5fff0';ctx.font='bold 14px system-ui';ctx.textAlign='center';ctx.fillText('안전지대',camp.x,camp.y+26);
 ctx.fillStyle='#142838';ctx.fillRect(camp.x-12,camp.y-18,24,19);ctx.strokeStyle='#afe9d1';ctx.lineWidth=2;ctx.strokeRect(camp.x-12,camp.y-18,24,19);ctx.fillStyle='#ffdd82';ctx.fillRect(camp.x-2,camp.y-11,4,6);
 ctx.strokeStyle=mine?'#a27b55':'#66819a';ctx.lineWidth=10;ctx.strokeRect(4,4,W-8,H-8);
 for(let x=32;x<W-28;x+=64)for(const y of [4,H-24]){ctx.fillStyle=mine?'#714736':'#567086';ctx.fillRect(x,y,19,20);ctx.fillStyle='#b0a893';ctx.fillRect(x,y,19,4);}
 // bounded cache: the two most recently used floors (each is at most ~2.3 MP)
 floors.set(key,c);while(floors.size>2)floors.delete(floors.keys().next().value);return c;
}
function hero(p,k){
 const m=playerLooks[k],face=Math.cos(p.a)<-.12?-1:1,back=Math.sin(p.a)<-.54;
 const step=p.moving?Math.sin(p.walk):0,bob=p.moving?Math.abs(step)*3.9:Math.sin(performance.now()*.004)*.65;
 const dash=p.dash>0||p.evade>0, strike=Math.min(1,(p.pose||0)/.17);
 const mo=motion(p);
 footShadow(p,19,true);
 g.save();g.translate(p.x+mo.ox,p.y+mo.oy);g.transform(1,0,-mo.lean*.05,1,0,0);g.scale(face*1.12*mo.sx,1.12/squash*mo.sy);g.translate(dash?6:0,-bob);
 const ink='#101829',flesh=k==='bow'?'#d9a47d':'#edb494', hit=p.iframe>0&&Math.floor(performance.now()/62)%2===0;
 if(hit)g.globalAlpha=.65;
 const rear=step*7,front=-step*7;
 poly([-9,-29,-1,-26,-3+rear,-9,-8+rear,-2,-16+rear,-3,-14+rear,-10],m.dark,ink);
 poly([2,-28,10,-28,12+front,-11,17+front,-6,16+front,-1,7+front,-1,4+front,-7],m.metal,ink);
 poly([6+front,-8,13+front,-8,17+front,-5,16+front,-1,7+front,-1],m.dark,ink);
 poly([-14,-46,-6,-51,10,-48,21,-18,15,-9,4,-15,-16,-8,-20,-15],k==='great'?'#963946':m.shade,ink);
 poly([-13,-44,0,-41,8,-35,15,-13,4,-18,-11,-13],m.cloth);
 poly([-14,-46,-4,-51,10,-49,17,-40,13,-25,4,-20,-9,-23,-15,-31],m.main,ink);
 poly([-12,-44,-1,-48,11,-44,7,-37,-4,-34,-11,-36],m.light);
 poly([9,-46,17,-40,13,-25,5,-21,5,-31],m.dark);
 poly([-12,-29,13,-31,13,-27,-12,-24],m.shade,ink);
 poly([-2,-29,4,-30,5,-26,-1,-25],m.bright,ink);
 poly([-16,-47,-8,-52,-3,-46,-6,-38,-17,-36,-20,-42],m.metal,ink);
 poly([8,-48,15,-46,23,-40,20,-34,11,-34,7,-40],m.metal,ink);
 poly([16,-44,23,-40,20,-34,14,-34],m.dark);
 if(k==='bow'){
  poly([-10,-58,-9,-65,0,-71,10,-69,17,-62,12,-55,9,-47,-5,-47,-13,-53],m.shade,ink);
  poly([-11,-60,-8,-65,4,-68,12,-65,16,-61,7,-57,-13,-55],m.cloth,ink);
  if(!back){poly([-5,-58,9,-59,10,-53,5,-49,-3,-51],flesh,ink);poly([3,-57,10,-58,9,-55,3,-54],ink);}
 }else{
  poly([-13,-60,-8,-68,0,-73,10,-69,15,-61,12,-51,5,-45,-7,-48,-14,-54],m.metal,ink);
  poly([-12,-62,-6,-68,0,-71,9,-68,8,-63,-3,-59],m.bright);
  poly([8,-68,15,-61,12,-51,5,-45,6,-53,10,-58],m.dark,ink);
  if(!back)poly([-3,-60,12,-62,12,-57,0,-55,-6,-56],ink);
  poly([-9,-67,-14,-72,-12,-76,0,-79,9,-75,12,-71,-2,-72],m.cloth,ink);
 }
 if(k==='great'){
  g.save();g.translate(15+4*strike,-31);g.rotate(dash?-.87:-.94+1.14*strike+step*.10);
  poly([-9,0,5,-6,10,-6,22,-9,49,-5,55,0,47,6,22,8,9,5,-8,3],m.metal,ink);
  poly([9,-6,22,-9,49,-5,55,0,24,-2,9,0],m.bright);poly([9,1,24,-2,55,0,47,6,22,8,9,5],'#789fac');
  poly([3,-8,8,-9,11,7,5,9],m.cloth,ink);oval(-4,1,4.5,5,m.dark);g.restore();
 }else if(k==='shield'){
  let lift=p.guard>0?7:0;
  g.save();g.translate(0,-lift);poly([10,-44,29,-45,36,-38,34,-24,25,-11,11,-17,5,-30],m.bright,ink);
  poly([12,-40,27,-41,32,-36,30,-25,24,-15,13,-21,9,-30],m.main,ink);
  poly([23,-40,31,-36,30,-25,24,-15,20,-23],m.dark);
  poly([20,-36,25,-33,24,-25,18,-23,15,-28,16,-33],m.bright,ink);g.restore();
 }else{
  g.save();g.translate(13-strike*6,-35-strike*2);g.rotate(-.12-strike*.12);
  poly([-5,0,8,-5,24,-7,39,-7,42,-3,41,2,20,3,13,13,6,11,7,5,-5,4],m.dark,ink);
  poly([3,-2,15,-5,39,-7,42,-3,23,-1,8,2],m.metal);
  if(strike>.45){poly([40,-5,61,-9,52,-3,67,0,50,3,57,7,40,2],'#ffbb5f');poly([42,-3,55,0,42,2],'#fff0a4');}g.restore();
 }
 g.restore();
}

let portraitVersion=0;
function portrait(canvas,k,id,ready){
 const version=++portraitVersion;
 const ctx=canvas.getContext('2d');
 if(!ctx)return;
 const rect=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
 ctx.imageSmoothingEnabled=false;
 const sky=ctx.createLinearGradient(0,0,0,58);
 sky.addColorStop(0,'#131b48');sky.addColorStop(.7,'#435c97');sky.addColorStop(1,'#83d5cd');
 rect(0,0,160,80,sky);
 for(let i=0;i<56;i++)rect(i*47%160,i*i*7%39,1,1,'#c6edff');
 for(const [r,c] of [[17,'#80faff12'],[13,'#80faff24'],[9,'#c6ffff']]){
  for(let y=-r;y<=r;y++){
   const w=Math.round(Math.sqrt(r*r-y*y));
   rect(80-w,17+y,2*w+1,1,c);
  }
 }
 for(let i=0;i<40;i++){
  const h=5+i*17%13;
  rect(4*i,56-h,4,h,'#283c66');
  rect(4*i+1,53-h,2,3,'#283c66');
 }
 // Broken vaulted bays on either side of the clearing.
 for(const side of [1,-1]){
  ctx.save();
  if(side<0){ctx.translate(160,0);ctx.scale(-1,1)}
  for(const x of [6,40]){
   rect(x,12,10,46,'#191c39');
   rect(x+6,12,3,44,'#444975');
   for(let y=17;y<55;y+=8)rect(x,y,10,1,'#111933');
   for(const y of [11,14,51,55]){
    rect(x-3,y,16,4,'#262846');rect(x-3,y,16,1,'#727fa8');
   }
   for(let j=0;j<6;j++){
    const a=x+(x===6?1:-1)*j*2;
    rect(a,10-j*3,10,4,'#1b203f');rect(a+8,10-j*3,2,3,'#525c86');
   }
  }
  rect(0,40,40,19,'#1b2344');
  for(let j=0;j<12;j++)rect(j*3,39-j%4,3,2,'#49818b');
  ctx.restore();
 }
 rect(0,58,160,22,'#181c37');
 for(let row=0;row<4;row++)for(let x=-12+row%2*12;x<160;x+=24){
  rect(x,58+row*6,23,5,'#30395c');rect(x,58+row*6,23,1,'#505d81');
 }
 for(const [y,w,c] of [[68,39,'#65789c'],[64,34,'#90dfe1'],[61,29,'#59819c']]){
  rect(80-w,y,2*w,4,'#192340');rect(80-w,y,2*w,1,c);
 }
 for(const x of [34,126]){
  rect(x-2,49,4,13,'#171831');rect(x-5,48,10,3,'#733850');
  rect(x-4,43,8,5,'#ff7543');rect(x-2,39,4,8,'#ffab4f');rect(x,37,2,9,'#ffb454');
  rect(x-1,43,3,5,'#fff4a4');
  for(let j=0;j<6;j++)rect(x-4+j*7%10,35-j*3,1,1,'#ffcd75');
 }
 forestReady();
 const dir=k==='bow'?'side':'front',img=forest['hero_idle_'+dir];
 function draw(){
  if(version!==portraitVersion||!img.naturalWidth)return;
  ctx.save();
  try{
   ctx.translate(k==='bow'?75:80,61);
   rect(-10,-2,20,3,'#151934');
   ctx.scale(1.5,1.5);
   ctx.drawImage(img,0,0,32,32,-16,-29,32,32);
   outfit(ctx,{pose:0},k,dir,0,id);
   ready();
  }finally{ctx.restore()}
 }
 if(img.complete)draw();else img.addEventListener('load',draw,{once:true});
}
return {portrait,squash,shadow,footShadow,heading,motion,rig,block,ground,hero,forestReady,pixel};
})();
