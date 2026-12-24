import {VIEWS} from './capture-core.mjs';
import {validatePhotoAppliance} from './photo-prosthesis.mjs?v=0.17';
export {VIEWS};
export const SHADES={natural:[222,208,181],A1:[236,222,196],A2:[225,208,178],A3:[213,193,159],B1:[242,233,213]};
export const TREATMENTS=['discussion','composite','veneers','crown','bridge','partial','implant'];
export const MAX_EDGE=2560,MAX_IMAGE_BYTES=24*1024*1024,MAX_CASE_BYTES=20*1024*1024;
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function fitPhoto(w,h,W,H,zoom=1,pan=[0,0]){
 const fit=Math.min(W/w,H/h),width=w*fit*zoom,height=h*fit*zoom;
 const moveX=Math.max(0,(width-W)/2),moveY=Math.max(0,(height-H)/2);
 return {width,height,x:(W-width)/2+clamp(pan[0],-1,1)*moveX,y:(H-height)/2+clamp(pan[1],-1,1)*moveY};
}
export const imagePoint=(x,y,rect)=>[(x-rect.x)/rect.width,(y-rect.y)/rect.height];
const unit=n=>Number.isFinite(n)&&n>=0&&n<=1;
export const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(unit);
export const polygonArea=p=>Math.abs(p.reduce((sum,[x,y],i)=>{const [a,b]=p[(i+1)%p.length];return sum+x*b-y*a;},0))/2;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
const inBox=(p,a,b)=>[0,1].every(i=>p[i]>=Math.min(a[i],b[i])-1e-10&&p[i]<=Math.max(a[i],b[i])+1e-10);
function intersect(a,b,c,d){
 const s=[cross(a,b,c),cross(a,b,d),cross(c,d,a),cross(c,d,b)];
 if(s[0]*s[1]<0&&s[2]*s[3]<0)return true;
 return s.some((x,i)=>Math.abs(x)<1e-10&&inBox([c,d,a,b][i],i<2?a:c,i<2?b:d));
}
export function validMask(points){
 if(!Array.isArray(points)||points.length<3||points.length>40||!points.every(validPoint)||polygonArea(points)<.000025)return false;
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length];if(Math.hypot(a[0]-b[0],a[1]-b[1])<.0005)return false;
  for(let j=i+2;j<points.length;j++){if(i===0&&j===points.length-1)continue;if(intersect(a,b,points[j],points[(j+1)%points.length]))return false;}
 }
 return true;
}
export function validateEdit(e){
 if(!e||!validMask(e.points)||!['shade','shape'].includes(e.mode)||!Object.hasOwn(SHADES,e.shade)||!unit(e.amount)||(e.source!=null&&!validPoint(e.source)))throw new Error('invalid-edit');
 return {points:e.points.map(p=>p.slice()),mode:e.mode,shade:e.shade,amount:e.amount,source:e.source?.slice()??null};
}
export function tintPixels(data,shade,amount){
 const rgb=SHADES[shade],s=clamp(amount,0,1),target=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
 for(let i=0;i<data.length;i+=4){if(!data[i+3])continue;const l=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2],lift=(target-l)*.30*s;
  for(let k=0;k<3;k++)data[i+k]=clamp(data[i+k]+lift+((rgb[k]-target)-(data[i+k]-l))*.54*s,0,255);
 }
 return data;
}
// The two marks of a broken-tooth repair: the left and right edge of the tooth at the gum line, as fractions of the photo.
// A repair is either two marks at the gum line (automatic try) or three taps on the missing edge (by hand: start, tip, end).
export function validateRepair(r){
 if(r&&r.edge!=null){
  const e=r.edge;
  if(!e||!validPoint(e.p)||!validPoint(e.tip)||!validPoint(e.q)||Math.hypot(e.p[0]-e.q[0],e.p[1]-e.q[1])<.01)throw new Error('invalid-repair');
  return {edge:{p:e.p.slice(),tip:e.tip.slice(),q:e.q.slice()}};
 }
 if(!r||!validPoint(r.a)||!validPoint(r.b)||Math.hypot(r.a[0]-r.b[0],r.a[1]-r.b[1])<.02)throw new Error('invalid-repair');
 return {a:r.a.slice(),b:r.b.slice()};
}
// Missing teeth filled with a copy of a matching tooth: two marks on the gap at the gum line, one on the matching tooth, and small adjustments.
export const MAX_COPIES=8;
export function validateCopy(c){
 const range=(value,fallback,low,high)=>{const n=value===undefined?fallback:value;if(!Number.isFinite(n)||n<low||n>high)throw new Error('invalid-copy');return n;};
 if(!c||!validPoint(c.a)||!validPoint(c.b)||!validPoint(c.donor)||Math.hypot(c.a[0]-c.b[0],c.a[1]-c.b[1])<.01)throw new Error('invalid-copy');
 for(const key of ['mirror','gum'])if(c[key]!==undefined&&typeof c[key]!=='boolean')throw new Error('invalid-copy');
 return {a:c.a.slice(),b:c.b.slice(),donor:c.donor.slice(),mirror:c.mirror??true,gum:c.gum??true,width:range(c.width,1,.6,1.5),height:range(c.height,1,.6,1.5),tone:range(c.tone,1,.7,1.3),shift:range(c.shift,0,-1,1),side:range(c.side,0,-1,1)};
}
// Treatment steps: scaling (0 = none) and one entry per treated upper front tooth. left and right are half-widths in tooth heights.
export const PLAN_TEETH=[13,12,11,21,22,23];
export const SPAN_ORDER=[14,13,12,11,21,22,23,24];
export function validatePlan(p){
 const num=(v,low,high)=>{if(!Number.isFinite(v)||v<low||v>high)throw new Error('invalid-plan');return v;};
 if(!p||!Array.isArray(p.teeth)||p.teeth.length>PLAN_TEETH.length)throw new Error('invalid-plan');
 const seen=new Set(),teeth=p.teeth.map(t=>{
  if(!t||!PLAN_TEETH.includes(t.n)||seen.has(t.n)||!['composite','crown'].includes(t.kind)||!validPoint(t.neck)||!validPoint(t.edge)||Math.hypot(t.neck[0]-t.edge[0],t.neck[1]-t.edge[1])<.02)throw new Error('invalid-plan');
  seen.add(t.n);return {n:t.n,kind:t.kind,neck:t.neck.slice(),edge:t.edge.slice(),left:num(t.left,.08,1.2),right:num(t.right,.08,1.2),tone:num(t.tone??1,.7,1.3)};
 });
 const spots=p.spots??[],keeps=p.keeps??[];for(const list of [spots,keeps])if(!Array.isArray(list)||list.length>60||!list.every(validPoint))throw new Error('invalid-plan');
 // several teeth at once: a bridge or a removable partial denture
 const spans=p.spans??[];if(!Array.isArray(spans)||spans.length>2)throw new Error('invalid-plan');
 const list=spans.map(t=>{const a=SPAN_ORDER.indexOf(t?.from),b=SPAN_ORDER.indexOf(t?.to);if(a<0||b<=a||!['bridge','partial'].includes(t.kind)||!['left','right','gum','edge'].every(k=>validPoint(t[k]))||Math.hypot(t.left[0]-t.right[0],t.left[1]-t.right[1])<.04||Math.hypot(t.gum[0]-t.edge[0],t.gum[1]-t.edge[1])<.02)throw new Error('invalid-plan');
  return {from:t.from,to:t.to,kind:t.kind,left:t.left.slice(),right:t.right.slice(),gum:t.gum.slice(),edge:t.edge.slice(),tone:num(t.tone??1,.7,1.3),flange:num(t.flange??.2,.05,.6)};});
 return {scaling:num(p.scaling??0,0,1),teeth,...(list.length?{spans:list}:{}),...(spots.length?{spots:spots.map(q=>q.slice())}:{}),...(keeps.length?{keeps:keeps.map(q=>q.slice())}:{})};
}
export function validateCase(x){
 if(!x||x.format!=='serp-zing-photo-case'||![1,2,3,4,5,6,7].includes(x.version)||!x.photos||!TREATMENTS.includes(x.treatment)||typeof x.alias!=='string'||x.alias.length>80||typeof x.notes!=='string'||x.notes.length>2000||!(x.fee===null||Number.isInteger(x.fee)&&x.fee>=0&&x.fee<=100000000)||typeof x.demo!=='boolean')throw new Error('invalid-case');
 const photos={};for(const key of x.version===1?VIEWS.slice(0,2):VIEWS){const p=x.photos[key];if(p===null||p===undefined){photos[key]=null;continue;}
  if(typeof p.image!=='string'||p.image.length>6*1024*1024||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(p.image)||!Array.isArray(p.edits)||p.edits.length>24)throw new Error('invalid-case');
  photos[key]={image:p.image,edits:p.edits.map(validateEdit)};
  if(x.version>=3&&p.prosthesis!=null)photos[key].prosthesis=validatePhotoAppliance(p.prosthesis);
  if(x.version>=4&&p.repair!=null)photos[key].repair=validateRepair(p.repair);
  if(x.version>=5&&p.copies!=null){if(!Array.isArray(p.copies)||p.copies.length>MAX_COPIES)throw new Error('invalid-case');photos[key].copies=p.copies.map(validateCopy);}
  if(x.version>=6&&p.plan!=null)photos[key].plan=validatePlan(p.plan);
 }
 if(!VIEWS.some(key=>photos[key]))throw new Error('invalid-case');
 return {format:x.format,version:x.version,photos,alias:x.alias,notes:x.notes,treatment:x.treatment,fee:x.fee,demo:x.demo};
}
export const SCAN_LIBRARY=[
 {id:'upper',fr:'Arcade supérieure',en:'Upper arch',kind:['Typodont scanné','Scanned typodont'],detail:['Couronne, facette et réparation de bord','Crown, veneer and edge repair'],author:'Luo Meng (UMP-45)',source:'https://github.com/UMP-45/dental-scan-geometry',triangles:73524},
 {id:'lower',fr:'Arcade inférieure',en:'Lower arch',kind:['Typodont scanné','Scanned typodont'],detail:['Prothèses amovibles et aperçu des restaurations','Removable prostheses and restoration preview'],author:'Luo Meng (UMP-45)',source:'https://github.com/UMP-45/dental-scan-geometry',triangles:77181},
 {id:'bridge',fr:'Bridge sur la 46',en:'Bridge at tooth 46',kind:['Scan de recherche Poseidon3D','Poseidon3D research scan'],detail:['46 absente dans le scan source, entre 45 et 47','46 is missing in the source scan, between 45 and 47'],author:'Tibor Kubik · Michal Spanel',source:'https://zenodo.org/records/15608906',triangles:155904}
];
