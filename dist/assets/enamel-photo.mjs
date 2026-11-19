const enamelByte=n=>Math.max(0,Math.min(255,n));
const enamelUnit=n=>Math.max(0,Math.min(1,n));
const enamelLuma=(r,g,b)=>.2126*r+.7152*g+.0722*b;
const enamelMask=(r,g,b)=>enamelUnit((r-b-5)/14)*enamelUnit((34-(r-g))/16)*enamelUnit((r+g+b-190)/100);
const enamelQuantile=(a,q)=>a[Math.round((a.length-1)*q)];

// Ignore red gum, dark embrasures and clipped glare. Keep the middle tone and
// dynamic range separate so a phone's exposure does not wash out the anatomy.
export function readEnamelReference(data){
 const pool=[];
 for(let i=0;i<data.length;i+=4){
  const [r,g,b,a]=data.subarray(i,i+4),y=enamelLuma(r,g,b),rg=r-g,gb=g-b;
  if(a<225||y<80||y>244||rg>61||rg<-9||gb>62||gb<-9||rg+gb>115||rg>gb*1.7+17)continue;
  pool.push([y,rg,gb]);
 }
 if(pool.length<16||pool.length<data.length/4*.16)return null;
 const channels=[0,1,2].map(k=>pool.map(p=>p[k]).sort((a,b)=>a-b)),ys=channels[0];
 return {y:enamelQuantile(ys,.54),rg:enamelQuantile(channels[1],.5),gb:enamelQuantile(channels[2],.5),contrast:enamelQuantile(ys,.9)-enamelQuantile(ys,.15)};
}

export function enamelPhotoDetail(data,size){
 const deltas=new Int8Array(size*size);let key=0;
 for(let i=0;i<deltas.length;i++){
  const x=i%size,y=Math.floor(i/size),j=i*4;let sum=0,n=0;
  if(data[j+3]<220)continue;
  const raw=enamelLuma(data[j],data[j+1],data[j+2]);
  if(raw<100||data[j]-data[j+1]>(data[j+1]-data[j+2])*1.8+21)continue;
  for(let yy=Math.max(0,y-3);yy<=Math.min(size-1,y+3);yy++){
   for(let xx=Math.max(0,x-3);xx<=Math.min(size-1,x+3);xx++){
    const at=(yy*size+xx)*4;if(data[at+3]<220)continue;
    sum+=enamelLuma(data[at],data[at+1],data[at+2]);n++;
   }
  }
  deltas[i]=Math.max(-18,Math.min(26,Math.round(raw-sum/Math.max(n,1))));key=Math.imul(key,31)+deltas[i]|0;
 }
 return {size,deltas,key};
}

export function adaptEnamelPixels(data,reference,correction=[0,0,0],mixed=false,width=0,softMargin=false){
 const pool=[];
 for(let i=0;i<data.length;i+=16){
  const r=data[i],g=data[i+1],b=data[i+2];if(data[i+3]>220&&(!mixed||enamelMask(r,g,b)>.65))pool.push([enamelLuma(r,g,b),r-g,g-b]);
 }
 if(!pool.length)return;
 const pivot=[0,1,2].map(k=>enamelQuantile(pool.map(p=>p[k]).sort((a,b)=>a-b),.54));
 const dy=reference?Math.max(-59,Math.min(39,(reference.y-pivot[0])*.94)):0;
 const rg=reference?Math.max(-25,Math.min(28,(reference.rg-pivot[1])*.86)):0;
 const gb=reference?Math.max(-25,Math.min(27,(reference.gb-pivot[2])*.86)):0;
 const balance=.2126*rg-.0722*gb;
 const delta=[dy+rg-balance,dy-balance,dy-gb-balance];
 const contrast=reference?.contrast>0?Math.max(.92,Math.min(1.20,.94+reference.contrast/160)):1;
 const detail=reference?.detail,height=width?data.length/4/width:0;
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]===0)continue;
  const r=data[i],g=data[i+1],b=data[i+2],mask=mixed?enamelMask(r,g,b):1;if(mask<.01)continue;
  const y=enamelLuma(r,g,b),highlight=enamelUnit((y-205)/47),deep=enamelUnit((95-y)/35),mix=(1-.68*highlight)*(1-.3*deep)*mask;
  let grain=0,margin=0;
  if(width&&reference){
   const px=(i/4%width+.5)/width,py=(Math.floor(i/4/width)+.5)/height;
   if(detail){const tx=enamelUnit(px)*.999*detail.size,ty=enamelUnit(1-py)*.999*detail.size,x0=Math.floor(tx),y0=Math.floor(ty),x1=Math.min(detail.size-1,x0+1),y1=Math.min(detail.size-1,y0+1),t=tx-x0,u=ty-y0,ds=detail.deltas;
    grain=((ds[y0*detail.size+x0]*(1-t)+ds[y0*detail.size+x1]*t)*(1-u)+(ds[y1*detail.size+x0]*(1-t)+ds[y1*detail.size+x1]*t)*u)*.65;}
   if(softMargin)margin=enamelUnit((py-.81)/.17)*enamelUnit((reference.y-20-y)/45)*15;
  }
  for(let k=0;k<3;k++)data[i+k]=enamelByte(data[i+k]+mix*(delta[k]+correction[k]+(y-pivot[0])*(contrast-1))+mask*(grain+margin*(1-k*.15)));
 }
}
