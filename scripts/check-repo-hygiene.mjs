// Keeps patient data and credentials out of the repository.
//
//   node scripts/check-repo-hygiene.mjs           scan every tracked file (also run by `npm test`)
//   node scripts/check-repo-hygiene.mjs --staged  scan only what is about to be committed (used by .githooks/pre-commit)
//
// .gitignore only stops accidental `git add`. This check is the actual rule: it fails
// on exported patient cases, raw photographs and scans outside the app assets, key files
// and strings that look like credentials.
import {spawnSync} from 'node:child_process';
import {readFileSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');

// Folders that exist only for real cases and local runs. Their README files are the one allowed content.
const PRIVATE_DIR=/^(calibration\/cases|calibration\/runs|private|patients|cases)\//;
const PRIVATE_DIR_ALLOWED=new Set(['calibration/cases/README.md']);
// Exports of the photo studio carry the patient's photographs as base64 text.
const EXPORTED_CASE_NAME=/(^|\/)[^/]*dossier-photo[^/]*\.json$/i;
// Photographs are allowed only as shipped app assets or documentation images.
const PHOTO=/\.(jpe?g|png|tiff?|bmp)$/i;
const PHOTO_ALLOWED_IN=/^(dist|docs\/images)\//;
// Never allowed anywhere: camera RAW and phone formats, DICOM, intraoral scan meshes, archives and key files.
const NEVER=/\.(heic|heif|dng|cr2|nef|arw|dcm|stl|ply|obj|zip|7z|rar|pem|p12|pfx|key)$/i;
const KEY_NAME=/(^|\/)(id_rsa|id_ed25519|id_ecdsa)(\.pub)?$|(^|\/)\.env(\.[^/]+)?$/;
const KEY_NAME_ALLOWED=/(^|\/)\.env\.example$/;

const SECRETS=[
 ['GitHub token',/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}\b/],
 ['GitHub fine-grained token',/\bgithub_pat_[A-Za-z0-9_]{50,}\b/],
 ['API key (sk-...)',/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}\b/],
 ['AWS access key id',/\bAKIA[0-9A-Z]{16}\b/],
 ['Google API key',/\bAIza[0-9A-Za-z_-]{35}\b/],
 ['Slack token',/\bxox[abprs]-[A-Za-z0-9-]{10,}\b/],
 ['Private key block',/-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY(?: BLOCK)?-----/]
];
const SKIP_CONTENT=/\.(webp|png|jpe?g|gif|ico|woff2?|ttf|bundle|glb|gz|pdf)$/i;
const MAX_SCAN_BYTES=16*1024*1024;
const EXPORTED_CASE_CONTENT=/"format"\s*:\s*"serp-zing-photo-case"/;
const BIG_PHOTO_DATA_URL=/data:image\/(?:jpeg|png|webp|heic);base64,[A-Za-z0-9+/=]{20000,}/;
const DATA_URL_ALLOWED_IN=/^(dist|offline)\//;

export function checkPath(path){
 const problems=[];
 if(PRIVATE_DIR.test(path)&&!PRIVATE_DIR_ALLOWED.has(path))problems.push('is inside a folder reserved for real cases and local runs');
 if(EXPORTED_CASE_NAME.test(path))problems.push('looks like an exported patient case (contains the photographs)');
 if(NEVER.test(path))problems.push('is a photo, scan, archive or key file type that must never be committed');
 else if(PHOTO.test(path)&&!PHOTO_ALLOWED_IN.test(path))problems.push('is a photograph outside dist/ and docs/images/');
 if(KEY_NAME.test(path)&&!KEY_NAME_ALLOWED.test(path))problems.push('looks like a credentials file');
 return problems;
}

export function checkContent(path,bytes){
 const problems=[];
 if(SKIP_CONTENT.test(path)||bytes.length>MAX_SCAN_BYTES)return problems;
 const text=bytes.toString('latin1');
 // Exports are JSON. Source and documentation may name the format without being an export.
 if(/\.json$/i.test(path)&&EXPORTED_CASE_CONTENT.test(text.slice(0,4096)))problems.push('is an exported photo case (serp-zing-photo-case)');
 if(!DATA_URL_ALLOWED_IN.test(path)&&BIG_PHOTO_DATA_URL.test(text))problems.push('embeds a photograph as a base64 data URL');
 for(const [name,pattern] of SECRETS)if(pattern.test(text))problems.push('contains what looks like a credential: '+name);
 return problems;
}

// `read(path)` returns the file's bytes. Returns [{path,problems:[...]}] for files with at least one problem.
export function findProblems(paths,read){
 const found=[];
 for(const path of paths){
  const problems=checkPath(path);
  try{problems.push(...checkContent(path,read(path)));}catch{/* deleted or unreadable: nothing to scan */}
  if(problems.length)found.push({path,problems});
 }
 return found;
}

function git(args){
 const result=spawnSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:64*1024*1024});
 return result.status===0?result.stdout:null;
}
export function trackedFiles(){const out=git(['ls-files','-z']);return out===null?null:out.split('\0').filter(Boolean);}
export function stagedFiles(){const out=git(['diff','--cached','--name-only','--diff-filter=ACMR','-z']);return out===null?null:out.split('\0').filter(Boolean);}
export const readFromRoot=path=>{const file=resolve(root,path);if(!statSync(file).isFile())throw new Error('not a file');return readFileSync(file);};

function main(){
 const staged=process.argv.includes('--staged'),paths=staged?stagedFiles():trackedFiles();
 if(!paths){console.error('Not a git work tree: nothing to check.');return;}
 const found=findProblems(paths,readFromRoot);
 if(!found.length){console.log('Repository hygiene: '+paths.length+' file(s) checked, no patient data or credentials found.');return;}
 console.error('Refusing: this repository must never hold patient data or credentials.\n');
 for(const {path,problems} of found)for(const problem of problems)console.error('  '+path+'\n    '+problem);
 console.error('\nKeep real photographs, exported cases and keys outside the repository. To drop a file from the commit:\n  git rm --cached <file>');
 process.exitCode=1;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
