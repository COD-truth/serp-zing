import {geometryFromData} from './geometry.mjs?v=0.8';
import {ARCHES,planSpan} from './prosthesis.mjs?v=0.8';

// Missing source teeth stay absent. Separate derived crown templates are only
// used by restoration previews; they are never represented as scanned anatomy.
export function prepareCaseTemplates(data,prepared){
  const spec=data.bridgeCase;if(!spec)return prepared;
  if(!['upper','lower'].includes(spec.arch)||!Array.isArray(spec.targets)||!spec.targets.length||!Array.isArray(spec.sourceMissing)||!Array.isArray(spec.supports))throw new Error('Invalid bridge case.');
  for(const fdi of spec.targets){
    if(prepared.parts.has(fdi))throw new Error('The bridge gap must be absent from the source scan.');
    const template=spec.templates?.[fdi];if(!template||!data.landmarks[fdi]||!Array.isArray(template.sourceTeeth)||!template.sourceTeeth.length||template.sourceTeeth.some(f=>!prepared.parts.has(f)))throw new Error('Missing reference anatomy for the bridge gap.');
    const g=geometryFromData(template.geometry);g.translate(-prepared.center.x,-prepared.center.y,-prepared.center.z);g.computeBoundingBox();prepared.parts.set(fdi,g);
  }
  const span=planSpan('bridge',spec.targets,[...prepared.parts.keys()].filter(Boolean),spec.arch);
  if(JSON.stringify(span.supports)!==JSON.stringify(spec.supports)||span.supports.some(f=>spec.sourceMissing.includes(f)))throw new Error('The bridge case lacks both adjacent support teeth.');
  if(spec.sourceMissing.some(f=>!ARCHES[spec.arch].includes(f))||spec.targets.some(f=>!spec.sourceMissing.includes(f)))throw new Error('Invalid missing-tooth map.');
  return prepared;
}

export function caseDefaults(data){
  if(!data.bridgeCase)return null;
  return {arch:data.bridgeCase.arch,selected:data.bridgeCase.targets[0],type:'bridge',conditions:Object.fromEntries(data.bridgeCase.sourceMissing.map(f=>[f,'missing'])),targets:[...data.bridgeCase.targets]};
}
