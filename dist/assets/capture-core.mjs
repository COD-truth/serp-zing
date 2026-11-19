export const VIEWS=['face','mouth','upper'];
export const emptyPhotos=()=>Object.fromEntries(VIEWS.map(key=>[key,null]));
export function cameraConstraints(view){
 return {audio:false,video:{facingMode:{ideal:view==='face'?'user':'environment'},width:{ideal:view==='face'?1920:2560},height:{ideal:view==='face'?1080:1440}}};
}
export function stopCamera(stream){for(const track of stream?.getTracks()??[])track.stop();}
export function photoWarnings({data,width,height}){
 if(width<3||height<3||data.length!==width*height*4)return ['unavailable'];
 const gray=new Float32Array(width*height);let dark=0,white=0,mean=0,sum=0,square=0,n=0;
 for(let i=0;i<gray.length;i++){
  const j=i*4,r=data[j],g=data[j+1],b=data[j+2],l=.2126*r+.7152*g+.0722*b;
  gray[i]=l;mean+=l;dark+=Number(l<40);white+=Number(Math.min(r,g,b)>247);
 }
 for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
  const i=y*width+x,d=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-width]-gray[i+width];sum+=d;square+=d*d;n++;
 }
 return [mean/gray.length<61||dark/gray.length>.58?'dark':null,white/gray.length>.065?'highlights':null,square/n-(sum/n)**2<32?'soft':null].filter(Boolean);
}

// Some Android file providers return a generic or aliased MIME type for a valid photo.
export async function photoBlobForDecode(blob){
 const type=blob.type.toLowerCase();
 if(/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(type))return blob;
 if(!['','application/octet-stream','image/jpg','image/pjpeg','image/x-png'].includes(type))throw new Error('photo-format');
 const b=new Uint8Array(await blob.slice(0,32).arrayBuffer());
 const ascii=(start,end)=>String.fromCharCode(...b.slice(start,end));
 let format;
 if(b[0]===255&&b[1]===216&&b[2]===255)format='jpeg';
 else if(b[0]===137&&ascii(1,4)==='PNG'&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10)format='png';
 else if(ascii(0,4)==='RIFF'&&ascii(8,12)==='WEBP')format='webp';
 else if(ascii(4,8)==='ftyp'){
  const brands=[ascii(8,12)];for(let i=16;i+4<=b.length;i+=4)brands.push(ascii(i,i+4));
  if(brands.some(x=>['avif','avis'].includes(x)))format='avif';
  else if(brands.some(x=>['heic','heix','hevc','hevx','mif1','msf1'].includes(x)))format='heic';
 }
 if(!format)throw new Error('photo-format');
 return blob.slice(0,blob.size,'image/'+format);
}
