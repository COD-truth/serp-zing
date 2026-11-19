export const bridgeInspectionViews={
 before:['ridge-before.webp','Missing tooth 46 and the gum ridge','Dent 46 absente et crête gingivale'],
 after:['ridge-after.webp','Bridge in its normal position above the gum','Bridge dans sa position normale au-dessus de la gencive'],
 lifted:['ridge-lifted.webp','Bridge raised for inspection; the support teeth and gums are visible below','Bridge soulevé pour inspection ; les piliers et la gencive restent visibles'],
 section:['bridge-section.svg','Section through tooth 46 showing the space above the gum','Coupe de la 46 montrant l’espace au-dessus de la gencive']
};

export function bindBridgeInspection({root,imageKey,captionKey,lookup,inline={},translate=(_fr,en)=>en}){
 const image=lookup(imageKey),caption=lookup(captionKey),buttons=[...root.querySelectorAll('[data-ridge-view]')];
 const show=mode=>{
  const [file,en,fr]=bridgeInspectionViews[mode];
  image.src=inline[mode]??'./assets/'+file+'?v=0.20';image.alt=translate(fr,en);
  if(caption)caption.textContent=mode==='lifted'?translate('Vue éclatée : bridge soulevé pour l’inspection.','Exploded view: bridge lifted for inspection.'):mode==='section'?translate('Ivoire : céramique · Rose : gencive · Turquoise : dégagement','Ivory: ceramic · Pink: gum · Teal: clearance'):translate('Rendu du scan de démonstration','Rendered from the demonstration scan');
  for(const button of buttons){const active=mode===button.dataset.ridgeView;button.setAttribute('aria-pressed',String(active));button.classList.toggle('active',active);}
 };
 for(const button of buttons)button.onclick=()=>show(button.dataset.ridgeView);
 return {show};
}
