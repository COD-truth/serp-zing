export const VIEWS=['face','mouth','upper'];
export const emptyPhotos=()=>Object.fromEntries(VIEWS.map(key=>[key,null]));
export function cameraConstraints(view){
 return {audio:false,video:{facingMode:{ideal:view==='face'?'user':'environment'},width:{ideal:1920},height:{ideal:1080}}};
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
