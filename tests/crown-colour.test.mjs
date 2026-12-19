import test from 'node:test';
import assert from 'node:assert/strict';
import {adaptEnamelPixels,enamelBandLevel,labToRgb,matchCrownColour,readEnamelProfile,referenceLab,rgbToLab,shapeEdges} from '../dist/assets/enamel-photo.mjs';

// A stand-in for a baked crown sprite: 60 x 100, body in columns 8-51 and rows 4-95, biting edge at the TOP and gum end at the BOTTOM
// (the real front sprites are baked this way). colourAt(along): along = 0 at the gum end, 1 at the biting edge.
const W=60,H=100,X0=8,X1=51,Y0=4,Y1=95;
function sprite(colourAt){
 const data=new Uint8ClampedArray(W*H*4);
 for(let y=Y0;y<=Y1;y++)for(let x=X0;x<=X1;x++){
  const [r,g,b]=colourAt(1-(y-Y0)/(Y1-Y0)),i=(y*W+x)*4;data[i]=r;data[i+1]=g;data[i+2]=b;data[i+3]=255;
 }
 return data;
}
// baked look of the sprite: strongly yellow at the neck, pale and cool at the biting edge
const baked=along=>[236+2*along,200+32*along,140+82*along].map(Math.round);
const alphaAt=(data,x,y)=>data[(y*W+x)*4+3];
const median=v=>[...v].sort((p,q)=>p-q)[v.length>>1];
// median L*, a*, b* of the opaque central pixels in rows y0..y1-1
function level(data,y0,y1){
 const L=[],A=[],B=[];
 for(let y=y0;y<y1;y++)for(let x=20;x<40;x++){const i=(y*W+x)*4;if(data[i+3]<225)continue;const lab=rgbToLab(data[i],data[i+1],data[i+2]);L.push(lab[0]);A.push(lab[1]);B.push(lab[2]);}
 return [median(L),median(A),median(B)];
}
const deltaE76=(p,q)=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
const HEIGHTS=[.08,.2,.35,.5,.65,.8,.92];
const makeProfile=(L,b)=>({f:HEIGHTS,L,a:HEIGHTS.map(()=>3),b,key:1});
// neighbours that are brightest and least yellow at the gum margin, as in the demo photograph
const gumToEdge=makeProfile([82,81,80,79,78,77,75],[12,13.5,15,16,17,17.5,18]);
const edgeToGum=makeProfile([75,77,78,79,80,81,82],[18,17.5,17,16,15,13.5,12]);
const reference=profile=>({y:150,rg:30,gb:24,contrast:40,...(profile?{profile}:{})});
const top=data=>level(data,8,36),bottom=data=>level(data,64,92);

test('L*a*b* conversion matches the standard values and round-trips',()=>{
 const red=rgbToLab(255,0,0);
 assert.ok(Math.abs(red[0]-53.2408)<.02&&Math.abs(red[1]-80.0925)<.02&&Math.abs(red[2]-67.2032)<.02,String(red));
 assert.ok(deltaE76(rgbToLab(255,255,255),[100,0,0])<.01);
 assert.ok(rgbToLab(0,0,0)[0]<.001);
 let seed=12345,worst=0;
 const next=()=>(seed=(Math.imul(seed,1103515245)+12345)>>>0)/4294967296;
 for(let k=0;k<400;k++){
  const c=[next()*255,next()*255,next()*255].map(Math.round),back=labToRgb(...rgbToLab(...c));
  worst=Math.max(worst,...c.map((v,j)=>Math.abs(v-back[j])));
 }
 assert.ok(worst<=1,`round trip moved a channel by ${worst}`);
});

test('the lookup-table gamma stays within the rounding of the formula across the range',()=>{
 let worst=0;
 for(let v=0;v<=255;v++)for(const [a,b] of [[0,0],[6,-4],[-9,12]]){
  const L=v/255*100,got=labToRgb(L,a,b),fy=(L+16)/116,cube=f=>f*f*f>216/24389?f*f*f:(116*f-16)/(24389/27);
  const X=cube(fy+a/500)*.95047,Y=cube(fy),Z=cube(fy-b/200)*1.08883,lin=[3.2404542*X-1.5371385*Y-.4985314*Z,-.9692660*X+1.8760108*Y+.0415560*Z,.0556434*X-.2040259*Y+1.0572252*Z];
  lin.forEach((c,j)=>{const u=Math.max(0,Math.min(1,c)),want=255*(u<=.0031308?12.92*u:1.055*Math.pow(u,1/2.4)-.055);worst=Math.max(worst,Math.abs(got[j]-Math.max(0,Math.min(255,want))));});
 }
 // half a byte is the rounding to a whole byte itself; the table may add a hundredth or two on top
 assert.ok(worst<=.55,`table is ${worst} bytes from the formula`);
});

test('band levels read only enamel, and a profile needs four usable heights',()=>{
 const px=(count,...p)=>Array.from({length:count},()=>p).flat();
 const tooth=new Uint8ClampedArray([...px(40,213,183,141,255),...px(30,170,75,69,255),...px(10,253,253,253,255)]);
 const lvl=enamelBandLevel(tooth),want=rgbToLab(213,183,141);
 assert.equal(lvl.n,40);assert.ok(deltaE76([lvl.L,lvl.a,lvl.b],want)<.01);
 assert.equal(enamelBandLevel(new Uint8ClampedArray(px(30,170,75,69,255))),null,'gum alone is not enamel');
 const band=(f,L,b)=>({f,L,a:3,b,n:50});
 assert.equal(readEnamelProfile([band(.1,80,14),band(.4,79,15),band(.7,78,16)]),null);
 const ok=readEnamelProfile([band(.8,77,17),band(.1,82,12),band(.4,79,15),band(.6,78,16)]);
 assert.deepEqual(ok.f,[.1,.4,.6,.8],'sorted from the gum margin to the biting edge');
 const spike=readEnamelProfile([band(.1,80,14),band(.3,80,14),band(.5,99,14),band(.7,80,14),band(.9,80,14)]);
 assert.equal(spike.L[2],80,'one glare patch does not bend the profile');
});

test('the profile key ignores sub-unit jitter but follows real changes',()=>{
 const make=shift=>readEnamelProfile(HEIGHTS.map((f,i)=>({f,L:gumToEdge.L[i]+shift,a:3,b:gumToEdge.b[i],n:50}))).key;
 assert.equal(make(0),make(.2));
 assert.notEqual(make(0),make(2));
});

test('a front crown sprite emerges from the gum at its bottom and keeps a solid biting edge at its top',()=>{
 const data=sprite(baked);shapeEdges(data,W,reference(),true);
 const mid=30;
 assert.ok(alphaAt(data,mid,Y1-1)<90,'the gum end is feathered');
 assert.ok(alphaAt(data,mid,Y1-10)>=240,'the body is solid a short way up from the gum');
 // the old code measured from the wrong end, faded the biting edge and let the old tooth's chipped edge show through
 assert.ok(alphaAt(data,mid,Y0+1)>=210,`biting edge alpha ${alphaAt(data,mid,Y0+1)}`);
 assert.ok(alphaAt(data,mid,Y0+4)>=215);
 assert.ok(alphaAt(data,X0,50)<alphaAt(data,mid,50)*.5,'the side silhouette is softened');
 const flipped=sprite(along=>baked(1-along));shapeEdges(flipped,W,reference(),false);
 assert.ok(alphaAt(flipped,mid,Y0+1)<90&&alphaAt(flipped,mid,Y1-1)>=210,'neckAtBottom=false mirrors it');
});

test('with measured neighbours the crown is coloured like them from the gum to the biting edge',()=>{
 for(const [profile,sign] of [[gumToEdge,1],[edgeToGum,-1]]){
  const data=sprite(baked),before=sprite(baked);
  assert.ok(top(before)[2]<bottom(before)[2],'the baked sprite is yellowest at the neck');
  adaptEnamelPixels(data,reference(profile),[0,0,0],false,W,true);
  const goal=[median(profile.L),median(profile.a),median(profile.b)],whole=level(data,8,92);
  assert.ok(deltaE76(whole,goal)<4,`whole crown ${whole.map(v=>v.toFixed(1))} against ${goal}`);
  // the gradient follows the neighbours, whichever way it runs (the demo photograph has b* rising toward the edge)
  assert.ok(sign*(top(data)[2]-bottom(data)[2])>2,`b* from edge ${top(data)[2].toFixed(1)} to gum ${bottom(data)[2].toFixed(1)}`);
  assert.ok(sign*(bottom(data)[0]-top(data)[0])>2,`L* from gum ${bottom(data)[0].toFixed(1)} to edge ${top(data)[0].toFixed(1)}`);
 }
});

test('without a measured profile the crown still matches the single neighbour reading and keeps its own shading',()=>{
 const data=sprite(baked);adaptEnamelPixels(data,reference(),[0,0,0],false,W,true);
 const want=referenceLab(reference()),whole=level(data,8,92);
 assert.ok(deltaE76(whole,want)<4,`${whole.map(v=>v.toFixed(1))} against ${want.map(v=>v.toFixed(1))}`);
 assert.ok(top(data)[2]<bottom(data)[2],'no relighting without neighbours to light it from');
});

test('a shade correction shifts the whole crown from the neighbours and nothing else',()=>{
 const plain=sprite(baked),shaded=sprite(baked),shade=[-8,-5,-2];
 adaptEnamelPixels(plain,reference(gumToEdge),[0,0,0],false,W,true);
 adaptEnamelPixels(shaded,reference(gumToEdge),shade,false,W,true);
 const want=referenceLab(reference(),shade),base=referenceLab(reference()),a=level(plain,8,92),b=level(shaded,8,92);
 const move=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],expected=[want[0]-base[0],want[1]-base[1],want[2]-base[2]];
 assert.ok(deltaE76(move,expected)<2.5,`moved ${move.map(v=>v.toFixed(1))}, expected ${expected.map(v=>v.toFixed(1))}`);
});

test('dull shadows keep the tooth\'s warm hue instead of tipping toward blue, and highlights keep their lift',()=>{
 const data=sprite(along=>[216,192,154]);
 // a dull, nearly neutral shadow patch (narrow enough that its rows still read as tooth) and a few blown-out highlight pixels
 for(let y=60;y<68;y++)for(let x=24;x<36;x++){const i=(y*W+x)*4;data[i]=110;data[i+1]=104;data[i+2]=98;}
 for(let y=30;y<33;y++)for(let x=28;x<31;x++){const i=(y*W+x)*4;data[i]=data[i+1]=data[i+2]=250;}
 adaptEnamelPixels(data,reference(gumToEdge),[0,0,0],false,W,true);
 const px=(x,y)=>{const i=(y*W+x)*4;return rgbToLab(data[i],data[i+1],data[i+2]);};
 // the neighbours are less yellow than the sprite, so the colour shift is negative: applied blindly it carries a dull pixel through
 // neutral into blue, and without the chroma floor nothing brings it back
 const shadow=px(30,64),body=level(data,8,92);
 assert.ok(shadow[2]>3.5&&shadow[1]>3,`shadow is a*=${shadow[1].toFixed(1)} b*=${shadow[2].toFixed(1)}, not the tooth's warm hue`);
 assert.ok(px(29,31)[0]>body[0]+6,'a highlight stays clearly brighter than the body');
});

test('tiny or unreadable sprites are left alone and alpha is never created',()=>{
 const tiny=new Uint8ClampedArray(16*4).fill(200),copy=Array.from(tiny);
 matchCrownColour(tiny,4,reference(gumToEdge));assert.deepEqual(Array.from(tiny),copy);
 const data=sprite(baked),alpha=Array.from({length:W*H},(_,i)=>data[i*4+3]);
 adaptEnamelPixels(data,reference(gumToEdge),[0,0,0],false,W,true);
 for(let i=0;i<W*H;i++)if(alpha[i]===0)assert.equal(data[i*4+3],0);
});
