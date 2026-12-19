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
function colorFloor(k){return k==='mine'?'#b07b402c':'#78a5e62c';}
function block(x,y,w,h,tint){
 let rise=h>60?24:33;const c=tint==='mine';
 poly([x+4,y+h+6,x+w+13,y+h+10,x+w+12,y-4,x-1,y-5],'#0b0c18a8');
 poly([x,y+h-rise,x+w,y+h-rise,x+w,y+h,x,y+h],c?'#58413c':'#454158','#252434');
 poly([x+w-9,y-rise-6,x+w,y-rise,x+w,y+h,x+w-9,y+h+4],c?'#382b31':'#292b3f','#202333');
 poly([x,y-rise,x+w,y-rise,x+w,y+h-rise,x,y+h-rise],c?'#88705a':'#696780','#242536');
 poly([x,y-rise,x+w,y-rise,x+w-6,y-rise-6,x+6,y-rise-6],c?'#ac8868':'#9990a1');
 g.lineWidth=1;g.strokeStyle=c?'#cba17880':'#b0b2d466';
 for(let n=9;n<w-3;n+=15){g.beginPath();g.moveTo(x+n,y+h-rise+3);g.lineTo(x+n,y+h-2);g.stroke();}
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
return {squash,shadow,rig,block};
})();
