// Fill a gap with a copy of the patient's own matching tooth, on the photo itself.
//
// Three taps: the two edges of the gap at the gum line, then the middle of the matching tooth. The engine finds the
// outline of that tooth, mirrors it (a left tooth becomes a right tooth), fits it between the two marks and
// brings the thin gum border around its neck with it. Shape, colour and texture are those of the patient, not of a template.
//
// Pure functions on RGBA arrays, so the same code runs in the browser and in the Node tests.
// When no believable tooth is found under the third tap it says why and draws nothing.
import {labPlanes} from './edge-repair.mjs?v=0.23';

const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const median=list=>{if(!list.length)return 0;const s=Float64Array.from(list).sort();return s[s.length>>1];};

export const COPY_REASONS={
 'gap-invalid':['Placez les deux premiers repères aux deux bords de l’espace, au niveau de la gencive, puis touchez la dent jumelle.','Place the first two marks on both edges of the gap at the gum line, then tap the matching tooth.'],
 'donor-off-tooth':['Le troisième repère n’est pas sur une dent bien éclairée.','The third mark is not on a well-lit tooth.'],
 'donor-outline':['Le contour de cette dent n’est pas assez net. Touchez son milieu, ou choisissez une autre dent.','The outline of this tooth is not clear enough. Tap its middle, or choose another tooth.'],
 'donor-size':['Cette dent est trop différente de l’espace à remplir. Choisissez une dent de largeur proche.','This tooth is too different from the gap. Choose a tooth of similar width.']
};
const FAIL=(reason,extra={})=>({ok:false,reason,...extra});

function sampleRGB(data,W,H,x,y,out){
 x=clamp(x,0,W-1.001);y=clamp(y,0,H-1.001);
 const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0,i=(y0*W+x0)*4,x1=x0+1<W?4:0,y1=y0+1<H?W*4:0;
 for(let c=0;c<3;c++)out[c]=(data[i+c]*(1-fx)+data[i+x1+c]*fx)*(1-fy)+(data[i+y1+c]*(1-fx)+data[i+y1+x1+c]*fx)*fy;
 return out;
}
const enamelish=l=>l&&l[0]>42&&l[1]<16&&l[2]>-8&&l[2]<44;

// Outline of the tooth under a tap, as a radius for each direction around the tooth centre. The tooth is unrolled around
// its centre and the outline is the closed path that follows the strongest edges, stays smooth, and does not cross
// dark lines or gum. The width of the gap gives the scale, so a neighbour cannot be swallowed.
const RAYS=96,RINGS=72;
export function findToothOutline(image,frame,centre,width,options={}){
 const {data,width:W,height:H}=image,{e,v}=frame;
 const rMin=.2,rMax=1.12,step=(rMax-rMin)*width/(RINGS-1),n=RAYS*RINGS,rgba=new Uint8ClampedArray(n*4),p=[0,0,0],q=[0,0,0];
 const dir=[];for(let k=0;k<RAYS;k++){const t=2*Math.PI*k/RAYS;dir.push([Math.cos(t)*e[0]+Math.sin(t)*v[0],Math.cos(t)*e[1]+Math.sin(t)*v[1]]);}
 const inside=new Uint8Array(n);
 for(let k=0;k<RAYS;k++)for(let r=0;r<RINGS;r++){
  const R=rMin*width+r*step,o=(k*RINGS+r)*4,sum=[0,0,0];
  for(let s=-1;s<=1;s++){const a=s*.33*2*Math.PI/RAYS,x=centre[0]+R*(dir[k][0]*Math.cos(a)-dir[k][1]*Math.sin(a)),y=centre[1]+R*(dir[k][1]*Math.cos(a)+dir[k][0]*Math.sin(a));sampleRGB(data,W,H,x,y,p);for(let c=0;c<3;c++)sum[c]+=p[c]/3;}
  const x=centre[0]+R*dir[k][0],y=centre[1]+R*dir[k][1];inside[k*RINGS+r]=x>=1&&y>=1&&x<W-2&&y<H-2?1:0;
  rgba[o]=sum[0];rgba[o+1]=sum[1];rgba[o+2]=sum[2];rgba[o+3]=255;
 }
 const lab=labPlanes(rgba,RINGS,RAYS),ls=[],as=[],bs=[];
 for(let k=0;k<RAYS;k++)for(let r=0;r<RINGS*.16;r++){const i=k*RINGS+r;if(lab.L[i]>35&&lab.L[i]<98){ls.push(lab.L[i]);as.push(lab.A[i]);bs.push(lab.B[i]);}}
 if(ls.length<RAYS*4)return FAIL('donor-off-tooth');
 const ref=[median(ls),median(as),median(bs)];
 if(!enamelish(ref))return FAIL('donor-off-tooth');
 const cost=new Float32Array(n).fill(9),strength=new Float32Array(n);
 for(let k=0;k<RAYS;k++){
  const t=2*Math.PI*k/RAYS,co=Math.abs(Math.cos(t)),si=Math.abs(Math.sin(t));
  // a rounded box of half-width .5 and half-height .63 is only a weak guide
  const guide=Math.pow(Math.pow(co/.5,3.2)+Math.pow(si/.63,3.2),-1/3.2);
  let crossed=0;const row=k*RINGS;
  const bad=new Float32Array(RINGS);
  for(let r=0;r<RINGS;r++){const i=row+r,da=lab.A[i]-ref[1],dl=ref[0]-lab.L[i];bad[r]=Math.max(smooth(7,16,da),smooth(20,38,dl),inside[i]?0:1);}
  for(let r=2;r<RINGS-3;r++){
   const i=row+r;crossed+=bad[r-1];
   const L0=(lab.L[i-2]+lab.L[i-1])/2,L1=(lab.L[i+1]+lab.L[i+2])/2,A0=(lab.A[i-2]+lab.A[i-1])/2,A1=(lab.A[i+1]+lab.A[i+2])/2,B0=(lab.B[i-2]+lab.B[i-1])/2,B1=(lab.B[i+1]+lab.B[i+2])/2;
   const drop=clamp(L0-L1,-6,30),pink=clamp(A1-A0,-4,20),hue=Math.min(12,Math.abs(B1-B0));
   // the thin line between two touching teeth: darker than both sides
   const valley=clamp(Math.min(lab.L[i-3<row?row:i-3],lab.L[i+3])-Math.min(lab.L[i],lab.L[i+1]),0,20);
   const s=Math.min(28,Math.max(0,drop*.75+pink*1.5+hue*.25+valley*1.25));strength[i]=s;
   const R=rMin+r*(rMax-rMin)/(RINGS-1),off=(R-guide)/guide;
   cost[i]=3.2*Math.exp(-s/7)+(options.guide??2.6)*off*off*(off>0?1.6:1)+.55*Math.min(8,crossed)+(inside[i]?0:4);
  }
 }
 // closed smooth path (dynamic programming, run twice around the tooth so that the ends meet)
 const jump=3,bend=.16,total=RAYS*2,acc=new Float32Array(total*RINGS),from=new Int16Array(total*RINGS);
 for(let r=0;r<RINGS;r++)acc[r]=cost[r];
 for(let k=1;k<total;k++){const row=(k%RAYS)*RINGS;for(let r=0;r<RINGS;r++){
  let best=1e9,b=r;for(let d=-jump;d<=jump;d++){const s=r+d;if(s<0||s>=RINGS)continue;const c=acc[(k-1)*RINGS+s]+bend*d*d;if(c<best){best=c;b=s;}}
  acc[k*RINGS+r]=best+cost[row+r];from[k*RINGS+r]=b;}}
 let r=0;for(let i=1;i<RINGS;i++)if(acc[(total-1)*RINGS+i]<acc[(total-1)*RINGS+r])r=i;
 const path=new Float32Array(RAYS);
 for(let k=total-1;k>=0;k--){if(k>=RAYS/2&&k<RAYS*1.5)path[k%RAYS]=r;r=from[k*RINGS+r];}
 let clear=0;for(let k=0;k<RAYS;k++)if(strength[k*RINGS+Math.round(path[k])]>4)clear++;
 const smoothed=Float32Array.from(path,(_,k)=>{let s=0,w=0;for(let d=-2;d<=2;d++){const g=[.4,.24,.06][Math.abs(d)];s+=g*path[(k+d+RAYS)%RAYS];w+=g;}return rMin*width+(s/w+.15)*step;});
 const local=[];for(let k=0;k<RAYS;k++){const t=2*Math.PI*k/RAYS;local.push([Math.cos(t)*smoothed[k],Math.sin(t)*smoothed[k]]);}
 return {ok:true,local,clear:clear/RAYS,ref};
}
function bounds(points){let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const [x,y] of points){a=Math.min(a,x);b=Math.max(b,x);c=Math.min(c,y);d=Math.max(d,y);}return {x0:a,x1:b,y0:c,y1:d,w:b-a,h:d-c};}
const recentre=(centre,frame,x,y)=>[centre[0]+x*frame.e[0]+y*frame.v[0],centre[1]+x*frame.e[1]+y*frame.v[1]];

// options (all optional): mirror (default true), gum (default true), tone (brightness factor), width, height (factors), shift (towards the biting edge, in gap widths), side (sideways)
export function copyTooth(image,marks,options={}){
 const {data,width:W,height:H}=image,px=p=>[p[0]*W-.5,p[1]*H-.5];
 let a=px(marks.a),b=px(marks.b);const d=px(marks.donor);if(a[0]>b[0])[a,b]=[b,a];
 const G=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!(G>=18))return FAIL('gap-invalid');
 const e=[(b[0]-a[0])/G,(b[1]-a[1])/G],mid=[(a[0]+b[0])/2,(a[1]+b[1])/2];let v=[-e[1],e[0]];
 let off=(d[0]-mid[0])*v[0]+(d[1]-mid[1])*v[1];const along=(d[0]-mid[0])*e[0]+(d[1]-mid[1])*e[1];
 if(off<0){v=[-v[0],-v[1]];off=-off;}
 if(off<.12*G||Math.abs(along)<.5*G)return FAIL('gap-invalid');
 const frame={e,v};
 // two passes: the second one starts from the middle of the outline found by the first
 let centre=d,found=findToothOutline(image,frame,centre,G,options);if(!found.ok)return found;
 for(let pass=0;pass<2;pass++){const o=bounds(found.local),next=recentre(centre,frame,clamp((o.x0+o.x1)/2,-.3*G,.3*G),clamp((o.y0+o.y1)/2,-.3*G,.3*G)),again=findToothOutline(image,frame,next,clamp(o.w,.7*G,1.3*G),options);if(!again.ok)break;centre=next;found=again;}
 const box=bounds(found.local),report={gapPx:Math.round(G),donorWidthPct:Math.round(100*box.w/G),donorHeightPct:Math.round(100*box.h/G),clearEdge:Math.round(100*found.clear)};
 const outline=found.local.map(([x,y])=>{const q=recentre(centre,frame,x,y);return [(q[0]+.5)/W,(q[1]+.5)/H];});
 if(found.clear<.45||box.h/box.w<.7||box.h/box.w>2.2)return FAIL('donor-outline',{report,outline});
 if(box.w/G<.55||box.w/G>1.7)return FAIL('donor-size',{report,outline});
 // where the copy goes
 const mirror=options.mirror!==false,sx=G/box.w*(options.width??1),sy=sx*(options.height??1),top=(-.17+(options.shift??0))*G,side=(options.side??0)*G;
 const place=recentre(mid,frame,side,top+box.h*sy/2),bx=(box.x0+box.x1)/2,by=(box.y0+box.y1)/2;
 const shape=found.local.map(([x,y])=>[(mirror?-1:1)*(x-bx)*sx,(y-by)*sy]),R=RAYS;
 const tone=options.tone??1; // brightness chosen by eye: matching it from the neighbours automatically was tried and did not help
 const sb=bounds(shape),pad=Math.ceil(.18*G)+3,corners=[[sb.x0,sb.y0],[sb.x1,sb.y0],[sb.x0,sb.y1],[sb.x1,sb.y1]].map(([x,y])=>recentre(place,frame,x,y));
 const X0=Math.max(0,Math.floor(Math.min(...corners.map(c=>c[0]))-pad)),Y0=Math.max(0,Math.floor(Math.min(...corners.map(c=>c[1]))-pad)),X1=Math.min(W,Math.ceil(Math.max(...corners.map(c=>c[0]))+pad)),Y1=Math.min(H,Math.ceil(Math.max(...corners.map(c=>c[1]))+pad));
 const w=X1-X0,h=Y1-Y0;if(w<8||h<8)return FAIL('gap-invalid',{report,outline});
 const out=new Uint8ClampedArray(w*h*4),c3=[0,0,0],feather=Math.max(.8,.008*G),inset=Math.max(.8,.012*G),halo=.075*G,collar=.17*G,gumOn=options.gum!==false;
 let changed=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,s=((y+Y0)*W+x+X0)*4;for(let c=0;c<4;c++)out[i+c]=data[s+c];
  const dx=x+X0-place[0],dy=y+Y0-place[1],lx=dx*e[0]+dy*e[1],ly=dx*v[0]+dy*v[1];
  if(lx<sb.x0-pad||lx>sb.x1+pad||ly<sb.y0-pad||ly>sb.y1+pad)continue;
  // signed distance to the outline (positive outside) and its nearest point
  let best=1e18,nx=0,ny=0,odd=false;
  for(let k=0,j=R-1;k<R;j=k++){
   const A=shape[j],B=shape[k],ex=B[0]-A[0],ey=B[1]-A[1],t=clamp(((lx-A[0])*ex+(ly-A[1])*ey)/(ex*ex+ey*ey||1),0,1),qx=A[0]+t*ex,qy=A[1]+t*ey,D=(lx-qx)*(lx-qx)+(ly-qy)*(ly-qy);
   if(D<best){best=D;nx=qx;ny=qy;}
   if((A[1]>ly)!==(B[1]>ly)&&lx<(B[0]-A[0])*(ly-A[1])/(B[1]-A[1])+A[0])odd=!odd;
  }
  const dist=Math.sqrt(best)*(odd?-1:1),alpha=1-smooth(-feather,feather,dist),depth=(ly-sb.y0)/sb.h;
  if(dist>-feather&&depth<.8&&dist<collar){
   // around the neck: first the gum border of the matching tooth, where it is gum and where no neighbour tooth stands
   let lay=0;const was=Math.max(1,data[s]),onTooth=smooth(.74,.8,data[s+1]/was)*smooth(70,110,was);
   if(gumOn){
    // read a little outside the outline, where the pixel is gum and no longer a mix of gum and enamel
    const m=Math.hypot(nx,ny)||1,out2=Math.max(0,.03*G-dist)/m,g0=recentre(centre,frame,(mirror?-1:1)*(lx+nx*out2)/sx+bx,(ly+ny*out2)/sy+by);
    if(g0[0]>=0&&g0[1]>=0&&g0[0]<W-1&&g0[1]<H-1){
     sampleRGB(data,W,H,g0[0],g0[1],c3);const red=Math.max(1,c3[0]);
     lay=(1-smooth(.35*collar,collar,dist))*(1-smooth(.62,.8,depth))*(1-smooth(.72,.8,c3[1]/red))*smooth(45,80,red)*(1-onTooth);
     for(let c=0;c<3;c++)out[i+c]=data[s+c]*(1-lay)+c3[c]*lay;
    }
   }
   if(dist<halo&&depth<.3){const m=1-.16*(1-lay)*(1-onTooth)*(1-smooth(0,halo,dist))*(1-smooth(.1,.3,depth));for(let c=0;c<3;c++)out[i+c]*=m;}
  }
  if(alpha<=0)continue;
  // near the outline the colour is read a little inside the matching tooth, so its dark border or gum is not copied
  let ux=lx,uy=ly;if(dist>-inset){const m=Math.hypot(nx,ny)||1,k=clamp((dist+inset)/m,0,.5);ux=lx-lx*k;uy=ly-ly*k;}
  const dxs=(mirror?-1:1)*ux/sx+bx,dys=uy/sy+by,q=recentre(centre,frame,dxs,dys);
  sampleRGB(data,W,H,q[0],q[1],c3);
  for(let c=0;c<3;c++)out[i+c]=out[i+c]*(1-alpha)+clamp(c3[c]*tone,0,255)*alpha;
  changed++;
 }
 report.changedPx=changed;
 return {ok:true,patch:{x:X0,y:Y0,width:w,height:h,data:out},report,outline,frame:{e,v,gap:G},shape:shape.map(([x,y])=>{const q=recentre(place,frame,x,y);return [(q[0]+.5)/W,(q[1]+.5)/H];})};
}
