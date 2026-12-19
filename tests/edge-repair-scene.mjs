// Test helper: a drawn front tooth between two neighbours. Not a test itself.
// A drawn upper front tooth between two neighbours: pink gum above, a dark gap between teeth, a dark mouth below the biting edge.
function prng(seed){let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
export const GUM=[198,108,112],CAVITY=[58,34,36],ENAMEL=[233,218,192];

export function scene({chip=null,scar=true,a=52,b=66,transpose=false,seed=7}={}){
 const W=320,H=300,cx=160,cy=150,gap=a*2+5,rand=prng(seed),yGum=cy-.78*b;
 const inTooth=(x,y,mx)=>(Math.abs(x-mx)/a)**2.6+(Math.abs(y-cy)/b)**2.6<=1&&y>=yGum;
 const data=new Uint8ClampedArray(W*H*4),tooth=new Uint8Array(W*H),removed=new Uint8Array(W*H);
 let rc=0,ccx=0,ccy=0;
 if(chip){rc=chip.radius*a;ccx=cx+chip.side*.8*a;ccy=cy+.84*b;}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x;let c;
  const centre=inTooth(x,y,cx),left=inTooth(x,y,cx-gap),right=inTooth(x,y,cx+gap);
  const gone=chip&&centre&&Math.hypot(x-ccx,y-ccy)<=rc;
  if(centre)tooth[i]=1;if(gone)removed[i]=1;
  if((centre&&!gone)||left||right){
   const mx=centre?cx:left?cx-gap:cx+gap,shade=1+.05*(x-mx)/a+.05*(y-cy)/b+(centre?0:-.03);
   c=ENAMEL.map((v,k)=>v*shade-(k===2?(y-cy)/b*3:0)+(rand()-.5)*3);
   if(centre&&chip&&scar&&!gone&&Math.hypot(x-ccx,y-ccy)<=rc+3.5)c=[c[0]*.9,c[1]*.82,c[2]*.62];
  }else c=y<yGum?GUM.map(v=>v+(rand()-.5)*5):CAVITY.map(v=>v+(rand()-.5)*3);
  data[i*4]=c[0];data[i*4+1]=c[1];data[i*4+2]=c[2];data[i*4+3]=255;
 }
 const marks={a:[(cx-.8*a)/W,(cy-.72*b)/H],b:[(cx+.8*a)/W,(cy-.72*b)/H]};
 if(!transpose)return {image:{data,width:W,height:H},marks,tooth,removed,W,H};
 // the same picture turned a quarter turn
 const t=new Uint8ClampedArray(W*H*4),tt=new Uint8Array(W*H),tr=new Uint8Array(W*H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const j=x*H+(H-1-y);t.set(data.subarray((y*W+x)*4,(y*W+x)*4+4),j*4);tt[j]=tooth[y*W+x];tr[j]=removed[y*W+x];}
 return {image:{data:t,width:H,height:W},marks:{a:[1-marks.a[1],marks.a[0]],b:[1-marks.b[1],marks.b[0]]},tooth:tt,removed:tr,W:H,H:W};
}
export const apply=(image,patch)=>{const out=new Uint8ClampedArray(image.data);for(let y=0;y<patch.height;y++)for(let x=0;x<patch.width;x++){const s=(y*patch.width+x)*4,o=((patch.y+y)*image.width+patch.x+x)*4;for(let k=0;k<4;k++)out[o+k]=patch.data[s+k];}return out;};
export const isTooth=(d,i)=>Math.hypot(d[i*4]-CAVITY[0],d[i*4+1]-CAVITY[1],d[i*4+2]-CAVITY[2])>110&&d[i*4+1]>150;
export function distanceTo(mask,W,H,limit){ // chessboard-ish distance from the mask, capped at limit
 const out=new Float32Array(W*H).fill(limit);const list=[];for(let i=0;i<W*H;i++)if(mask[i]){out[i]=0;list.push(i);}
 for(const i of list){const x=i%W,y=(i/W)|0;for(let dy=-limit;dy<=limit;dy++)for(let dx=-limit;dx<=limit;dx++){const X=x+dx,Y=y+dy;if(X<0||Y<0||X>=W||Y>=H)continue;const d=Math.hypot(dx,dy);if(d<out[Y*W+X])out[Y*W+X]=d;}}
 return out;
}

