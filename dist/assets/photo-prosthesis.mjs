// Illustrative treatment templates. They are never fitted to or measured from a photo.
export const PHOTO_APPLIANCES={
 bridge:{fr:'Bridge · 3 éléments',en:'Bridge · 3 units',report:'bridge',units:3,detail:['Deux couronnes recouvrent les dents piliers. Le pontique central remplace la dent absente.','Two crowns cover the support teeth, and the central pontic replaces the missing tooth.']},
 partial:{fr:'PAP · avec crochets',en:'Partial denture · with clasps',report:'partial',units:2,detail:['Dents de remplacement sur une base rose avec crochets visibles.','Replacement teeth on a pink base with visible clasps.']},
 flexible:{fr:'PAP · flexible',en:'Flexible partial denture',report:'partial',units:2,detail:['Base rose et extensions souples, illustrées sans crochets métalliques.','Pink base and flexible extensions, illustrated without metal clasps.']},
 implant:{fr:'Couronne sur implant',en:'Implant crown',report:'implant',units:1,detail:['L’aperçu en bouche montre la couronne. La vue séparée montre aussi le pilier et l’implant.','The photo preview shows the crown. The separate view also shows the abutment and implant.']},
 crown:{fr:'Couronne',en:'Crown',report:'crown',units:1,detail:['Forme extérieure d’une couronne, réglable sur la photo.','An exterior crown shape you can position on the photo.']},
 veneer:{fr:'Facette',en:'Veneer',report:'veneers',units:1,detail:['Coque de la face visible de la dent.','A shell covering the visible face of a tooth.']}
};
export const PROSTHESIS_TONES={natural:[223,210,185],A1:[237,223,197],A2:[226,210,181],A3:[215,194,161],B1:[240,231,209]};
const clip=(x,a,b)=>Math.max(a,Math.min(b,x));
const between=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
const normPoint=p=>Array.isArray(p)&&p.length===2&&p.every(x=>between(x,0,1));
export function validatePhotoAppliance(p){
 if(!p||!Object.hasOwn(PHOTO_APPLIANCES,p.type)||!Object.hasOwn(PROSTHESIS_TONES,p.shade)||!['upper','lower'].includes(p.arch)||!['front','top'].includes(p.angle)||!normPoint(p.a)||!normPoint(p.b)||Math.hypot(p.a[0]-p.b[0],p.a[1]-p.b[1])<.018||!between(p.scale,.5,1.6)||!between(p.height,.55,1.55)||!between(p.rotation,-50,50)||!between(p.opacity,.3,1)||(p.anchor!==undefined&&p.anchor!=='gum')||(p.offset!==undefined&&(!between(p.offset,-30,30)||p.anchor!=='gum')))throw new Error('invalid-photo-appliance');
 if((p.enamelPoint!==undefined&&!normPoint(p.enamelPoint))||(p.anatomy!==undefined&&!['anterior','posterior'].includes(p.anatomy)))throw new Error('invalid-photo-appliance');
 return {type:p.type,shade:p.shade,arch:p.arch,angle:p.angle,a:[...p.a],b:[...p.b],scale:p.scale,height:p.height,rotation:p.rotation,opacity:p.opacity,...(p.anchor==='gum'?{anchor:'gum',offset:p.offset??0}:{}),...(p.enamelPoint?{enamelPoint:[...p.enamelPoint]}:{}),...(p.anatomy==='anterior'?{anatomy:'anterior'}:{})};
}
export function photoAppliancePose(p,w,h){
 const [a,b]=p.a[0]>p.b[0]?[p.b,p.a]:[p.a,p.b],dx=(b[0]-a[0])*w,dy=(b[1]-a[1])*h;
 return {x:(a[0]+b[0])*w/2,y:(a[1]+b[1])*h/2,width:Math.hypot(dx,dy)*p.scale,angle:Math.atan2(dy,dx)+Math.PI*p.rotation/180};
}
const color=(c,d=0)=>`rgb(${c.map(x=>Math.round(clip(x+d,0,255))).join(',')})`;
function toothOutline(g,posterior){
 g.beginPath();
 if(posterior){g.moveTo(-13,15);g.bezierCurveTo(-22,11,-25,-9,-19,-17);g.bezierCurveTo(-16,-23,-11,-23,-7,-19);g.bezierCurveTo(-3,-18,0,-23,5,-22);g.bezierCurveTo(10,-22,12,-18,15,-19);g.bezierCurveTo(21,-20,24,-13,23,-5);g.bezierCurveTo(23,6,19,12,13,16);g.quadraticCurveTo(0,21,-13,15);}
 else{g.moveTo(-11,15);g.bezierCurveTo(-17,10,-22,-7,-20,-17);g.quadraticCurveTo(-18,-22,-10,-22);g.quadraticCurveTo(3,-24,16,-21);g.quadraticCurveTo(22,-20,21,-11);g.bezierCurveTo(19,1,17,11,11,16);g.quadraticCurveTo(0,20,-11,15);}
 g.closePath();
}
function tooth(g,x,y,s,rgb,{top=false,posterior=true,upper=false,tilt=0,underside=false}={}){
 g.save();g.translate(x,y);g.rotate(tilt);g.scale(s,s*(upper&&!top?-1:1));
 const sh=g.createRadialGradient(-8,-8,2,-2,-4,33);sh.addColorStop(0,color(rgb,25));sh.addColorStop(.38,color(rgb,10));sh.addColorStop(.72,color(rgb,-9));sh.addColorStop(1,color(rgb,-58));
 toothOutline(g,posterior);g.fillStyle=sh;g.fill();g.lineWidth=.9;g.strokeStyle=color(rgb,-45);g.stroke();g.clip();
 const neck=g.createLinearGradient(0,3,0,21);neck.addColorStop(0,'rgba(126,83,40,0)');neck.addColorStop(1,'rgba(115,75,39,.37)');g.fillStyle=neck;g.fillRect(-25,2,52,24);
 if(top&&!underside){const pit=g.createRadialGradient(0,-2,0,0,-2,18);pit.addColorStop(0,'rgba(97,61,36,.38)');pit.addColorStop(.7,'rgba(97,61,36,.1)');pit.addColorStop(1,'rgba(97,61,36,0)');g.fillStyle=pit;g.fillRect(-23,-22,48,44);g.beginPath();g.moveTo(-14,-6);g.quadraticCurveTo(-7,-1,-3,-3);g.quadraticCurveTo(2,5,10,5);g.moveTo(-2,-3);g.quadraticCurveTo(3,-8,8,-13);g.moveTo(1,1);g.quadraticCurveTo(-2,7,-6,11);g.strokeStyle='rgba(109,68,45,.55)';g.lineWidth=1.2;g.stroke();}
 g.fillStyle='rgba(255,253,238,.15)';g.beginPath();g.ellipse(-9,-4,2.5,9,.30,0,Math.PI*2);g.fill();g.restore();
}
function oval(g,x,y,rx,ry,paint){g.beginPath();g.ellipse(x,y,rx,ry,0,0,Math.PI*2);g.fillStyle=paint;g.fill();}
function pinkBase(g,upper,flex,top){
 g.save();if(upper&&!top)g.scale(1,-1);const c=g.createLinearGradient(0,top?-30:2,0,35);c.addColorStop(0,flex?'#e7a3ad':'#f0a6ac');c.addColorStop(.4,flex?'#b96377':'#cf7788');c.addColorStop(1,flex?'#844956':'#8e455a');
 g.beginPath();if(top){g.moveTo(-68,-7);g.bezierCurveTo(-58,-37,-27,-36,0,-27);g.bezierCurveTo(25,-36,56,-35,67,-8);g.bezierCurveTo(75,26,39,34,0,34);g.bezierCurveTo(-43,34,-75,27,-68,-7);}else{g.moveTo(-69,22);g.quadraticCurveTo(-51,4,-24,9);g.quadraticCurveTo(-6,12,0,9);g.quadraticCurveTo(37,4,69,22);g.quadraticCurveTo(57,34,1,35);g.quadraticCurveTo(-55,35,-69,22);}g.closePath();g.fillStyle=c;g.fill();
 g.lineCap='round';for(const side of [-1,1]){g.beginPath();g.moveTo(side*47,19);g.bezierCurveTo(side*69,25,side*75,-6,side*59,top?-21:-7);g.strokeStyle=flex?'#be7f8d':'#535a62';g.lineWidth=flex?7:4;g.stroke();g.strokeStyle=flex?'#e9adb7':'#d1d7da';g.lineWidth=flex?3:1.6;g.stroke();}g.restore();
}
function hardware(g){
 const m=g.createLinearGradient(-12,0,12,0);m.addColorStop(0,'#6a777d');m.addColorStop(.28,'#dfe7e9');m.addColorStop(.55,'#a0adb2');m.addColorStop(1,'#617075');
 g.beginPath();g.moveTo(-9,-6);g.lineTo(9,-6);g.lineTo(9,2);g.lineTo(14,4);g.lineTo(13,30);g.quadraticCurveTo(11,39,7,46);g.lineTo(-7,46);g.quadraticCurveTo(-11,39,-13,30);g.lineTo(-14,4);g.lineTo(-9,2);g.closePath();g.fillStyle=m;g.fill();
 for(let i=7;i<=40;i+=4){g.beginPath();g.moveTo(-13+Math.max(0,i-27)*.35,i+1);g.lineTo(13-Math.max(0,i-27)*.35,i-2);g.strokeStyle='#586a71';g.lineWidth=1.45;g.stroke();}
}
export function drawPhotoAppliance(g,type,shade,opts={}){
 const info=PHOTO_APPLIANCES[type];if(!info)return;
 const {x=0,y=0,width=140,height=1,rotation=0,opacity=1,arch='lower',angle='front',outside=false}=opts;
 const top=angle==='top',upper=arch==='upper',rgb=PROSTHESIS_TONES[shade]??PROSTHESIS_TONES.natural,scale=width/(type==='bridge'?140:info.units===2?145:49);
 g.save();g.translate(x,y);g.rotate(rotation);g.scale(scale,scale*height);g.globalAlpha=opacity;
 if(outside){oval(g,0,(type==='implant'&&!top)?43:top?24:22,type==='bridge'?65:info.units===2?64:23,top?10:6,'rgba(24,42,49,.13)');}
 if(type==='bridge'){
  const c=g.createLinearGradient(0,-10,0,12);c.addColorStop(0,color(rgb,-8));c.addColorStop(1,color(rgb,-37));g.fillStyle=c;g.fillRect(-54,-7,108,15);
  [-46,0,46].forEach((p,i)=>tooth(g,p,top?(i===1?4:0):i===1?1:0,i===1?1.04:1,rgb,{top,upper,underside:outside&&top,tilt:(i-1)*.055}));
  if(outside&&top){for(const x of [-46,46]){oval(g,x,0,12,10,'#9c8971');oval(g,x,-.5,9.7,7.7,'#52473d');oval(g,x-1,1,7,4.8,'#6e5f51');}}
 }else if(info.units===2){pinkBase(g,upper,type==='flexible',top);[-22,22].forEach((p,i)=>tooth(g,p,-3,1,rgb,{top,upper,tilt:i?.09:-.09}));}
 else if(type==='implant'&&outside&&!top){hardware(g);tooth(g,0,-25,1,rgb,{top});}
 else{tooth(g,0,0,1,rgb,{top,posterior:type!=='veneer',upper,underside:outside&&top});if(outside&&top&&(type==='crown'||type==='veneer')){oval(g,0,2,type==='veneer'?14:13,type==='veneer'?6:11,'#8d7a67');oval(g,0,3,type==='veneer'?11:10,type==='veneer'?4:8,'#544a41');}}
 g.restore();
}
