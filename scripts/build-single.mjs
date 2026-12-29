// Builds ONE self-contained HTML file with all three pages (photo studio, 3D studio, case study), scans and images.
// usage: node scripts/build-single.mjs <esbuild-dir> [out.html]
import {readFileSync,writeFileSync,readdirSync,statSync,mkdirSync} from 'node:fs';
import {join,relative,extname,dirname,resolve} from 'node:path';
import {createRequire} from 'node:module';
import {gzipSync} from 'node:zlib';
const root=resolve(dirname(new URL(import.meta.url).pathname),'..'),dist=join(root,'dist'),assets=join(dist,'assets');
const esbuild=createRequire(resolve(process.argv[2]||'.')+'/')('esbuild');
const out=process.argv[3]||join(root,'offline','SERP-ZING_Complet_Hors_Ligne.html');
const mime={'.webp':'image/webp','.svg':'image/svg+xml','.json':'application/json','.gz':'application/gzip','.html':'text/html','.png':'image/png','.bin':'application/octet-stream'};
const files={};
(function walk(d){for(const n of readdirSync(d)){const p=join(d,n);if(statSync(p).isDirectory()){walk(p);continue;}
 const e=extname(n);if(!mime[e])continue;{const k='assets/'+relative(assets,p).replaceAll('\\','/');files[k]=e==='.json'?'data:application/x-gz-json;base64,'+gzipSync(readFileSync(p),{level:9}).toString('base64'):'data:'+mime[e]+';base64,'+readFileSync(p).toString('base64');}}})(assets);
const stripQuery={name:'sq',setup(b){b.onResolve({filter:/\?/},a=>({path:resolve(a.resolveDir,a.path.split('?')[0])}));}};
async function bundle(entry){const r=await esbuild.build({entryPoints:[join(assets,entry)],bundle:true,format:'esm',alias:{three:join(assets,'three.module.js')},write:false,minify:true,target:'es2022',plugins:[stripQuery],logLevel:'error'});return r.outputFiles[0].text;}
const pages={};
for(const [name,file,entry] of [['index','index.html','phone.mjs'],['studio','studio.html','app.mjs'],['case','case-study.html','case-study.mjs']]){
 let html=readFileSync(join(dist,file),'utf8');
 html=html.replace(/<script type="importmap">.*?<\/script>/s,'');
 html=html.replace(/<link rel="stylesheet" href="\.\/assets\/([^"?]+)[^"]*">/g,(_,c)=>'<style>'+readFileSync(join(assets,c),'utf8')+'</style>');
 html=html.replace(/<link rel="icon"[^>]*>/g,'');
 const js=(await bundle(entry)).replaceAll('</script','<\\/script');
 html=html.replace(/<script type="module" src="[^"]+"><\/script>/,'@@BUNDLE@@');
 html=html.replace(/(src|poster)="\.\/(assets\/[^"?]+)[^"]*"/g,'$1="data:," data-asset="$2"');
 pages[name]=html.replace('@@BUNDLE@@',()=>'<script type="module">'+js+'</script>');
}
pages.credits=readFileSync(join(assets,'credits.html'),'utf8');
const runtime=`(()=>{
const F=window.__FILES,P=window.__PAGES;
const key=u=>{try{u=String(u);}catch{return null}const m=u.match(/(?:^|\\/)(assets\\/[^?#]+)/);return m&&F[decodeURIComponent(m[1])]?decodeURIComponent(m[1]):null;};
const of=window.fetch.bind(window);window.fetch=async(u,o)=>{const k=key(u?.url??u);if(!k)return of(u,o);const r=await of(F[k]);if(!F[k].startsWith('data:application/x-gz-json'))return r;return new Response(r.body.pipeThrough(new DecompressionStream('gzip')),{headers:{'Content-Type':'application/json'}});};
const sp=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,'src');
Object.defineProperty(HTMLImageElement.prototype,'src',{get(){return sp.get.call(this)},set(v){const k=key(v);sp.set.call(this,k?F[k]:v);},configurable:true});
const sa=Element.prototype.setAttribute;Element.prototype.setAttribute=function(n,v){if(n==='src'||n==='href'){const k=key(v);if(k)v=F[k];}return sa.call(this,n,v);};
window.__fixAssets=()=>{for(const e of document.querySelectorAll('[data-asset]'))e.src=F[e.dataset.asset]||'';
 for(const a of document.querySelectorAll('a[href]')){const h=a.getAttribute('href');if(/credits\\.html/.test(h))a.setAttribute('data-go','credits'),a.dataset.q='';
  else if(/studio\\.html/.test(h))a.dataset.go='studio',a.dataset.q=(h.split('?')[1]||'').replace(/&amp;/g,'&');
  else if(/case-study\\.html/.test(h))a.dataset.go='case',a.dataset.q='';
  else if(/^\\.\\/?(index\\.html)?$|index\\.html/.test(h))a.dataset.go='index',a.dataset.q='';}};
const L=[],R=new Set(),T=new Set(),O=[];
const ael=window.addEventListener.bind(window);window.addEventListener=(t,f,o)=>{L.push([t,f,o]);return ael(t,f,o);};
const raf=window.requestAnimationFrame.bind(window);window.requestAnimationFrame=f=>{const id=raf(t=>{R.delete(id);f(t);});R.add(id);return id;};
const si=window.setInterval.bind(window);window.setInterval=(f,d,...a)=>{const id=si(f,d,...a);T.add(id);return id;};
const RO=window.ResizeObserver;if(RO)window.ResizeObserver=class extends RO{constructor(f){super(f);O.push(this);}};
const router=e=>{const a=e.target.closest&&e.target.closest('a[data-go]');if(!a)return;e.preventDefault();window.__go(a.dataset.go,a.dataset.q);};
const installRouter=()=>document.addEventListener('click',router,true);
const teardown=()=>{for(const [t,f,o] of L.splice(0))window.removeEventListener(t,f,o);for(const id of R)cancelAnimationFrame(id);R.clear();for(const id of T)clearInterval(id);T.clear();for(const o of O.splice(0))try{o.disconnect()}catch{}};
window.__go=(name,q)=>{teardown();try{history.replaceState(null,'',location.pathname+(q?'?'+q:''));}catch{}try{const h=P[name];document.open();document.write(h);document.close();installRouter();}catch(err){document.body.innerHTML='<pre style="padding:20px;font:14px monospace;white-space:pre-wrap">SERP-ZING: erreur au chargement / load error\\n'+String(err&&err.stack||err)+'\\n\\n'+navigator.userAgent+'</pre>';}};
})();`;
// each page runs __fixAssets before its own bundle: inject a tiny call right before the bundle script
for(const k of Object.keys(pages))pages[k]=pages[k].replace(/<script type="module">/,'<script>(window.__fixAssets&&window.__fixAssets());</script><script type="module">');
const esc=s=>s.replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
const html='<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SERP-ZING · Complet hors ligne</title></head><body><script>window.__FILES='+esc(JSON.stringify(files))+';window.__PAGES='+esc(JSON.stringify(pages))+';</script><script>'+runtime+'</script><script>window.__go("index",location.search.slice(1));</script></body></html>';
mkdirSync(dirname(out),{recursive:true});writeFileSync(out,html);
console.log(out,(html.length/1e6).toFixed(1)+' MB');
