import {mountConsultation} from './consultation.mjs?v=0.9';
import {FEES,defaultPlanning,validatePlanning,treatmentOptions,quote,prospective} from './planning.mjs?v=0.8';
import {t,language,onLanguageChange,setLanguage,startTranslation,translateText} from './i18n.mjs?v=0.9';
const $=id=>document.getElementById(id);
const h=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;};
const money=n=>new Intl.NumberFormat(language()==='fr'?'fr-CM':'en-CM',{maximumFractionDigits:0}).format(n)+' XAF';
const names=key=>{const row=FEES.find(r=>r[0]===key);return row?t(row[1],row[2]):key;};
export function mountPlanner(S,api){
 let tab='design',presenting=false;
 try{const prefs=JSON.parse(localStorage.getItem('prosthosmile-fees')??'null');if(prefs){const p=validatePlanning({...defaultPlanning(),...prefs});Object.assign(S.planning,{fees:p.fees,clinic:p.clinic,confirmed:p.confirmed});}}catch{}
 const persistFees=()=>{try{localStorage.setItem('prosthosmile-fees',JSON.stringify({fees:S.planning.fees,clinic:S.planning.clinic,confirmed:S.planning.confirmed}));}catch{}};
 function field(parent,label,key,options){const wrap=h('label',label,'field'),input=h('select');for(const [value,en,fr]of options){const o=h('option',t(en,fr));o.value=value;input.append(o);}input.value=S.planning.context[key];input.onchange=()=>{S.planning.context[key]=input.value;refresh();};wrap.append(input);parent.append(wrap);return input;}
 function setTab(next){tab=next;for(const name of ['design','planning','fees','consultation']){$(name+'Panel').hidden=name!==tab;const b=$('tab'+name);b.classList.toggle('active',name===tab);b.setAttribute('aria-selected',String(name===tab));}if(next!=='design')refresh();}
 function renderContext(){const root=$('planningContext');root.replaceChildren();
  field(root,t('Reason for discussion','Motif de discussion'),'issue',[['auto','From the tooth chart','Selon le schéma dentaire'],['replacement','Missing teeth','Dents absentes'],['fracture','Damaged tooth','Dent fracturée'],['esthetic','Appearance / veneer','Esthétique / facette']]);
  const hint=h('p',S.scan?.kind==='local'?t('Enter missing teeth yourself. A surface scan does not establish a diagnosis.','Renseignez les dents absentes. Un scan de surface ne pose pas de diagnostic.'):t('Missing sites come from this case’s tooth chart. Use Design to change a demo gap.','Les absences proviennent du schéma du cas. Modifiez les espaces de démonstration dans Conception.'),'tiny');root.append(hint);
  if(S.scan?.kind==='local'){const label=h('label',t('Missing sites · FDI, same arch','Dents absentes · FDI, même arcade'),'field'),input=h('input');input.value=S.planning.context.manualMissing;input.placeholder='46, 45';input.maxLength=100;input.onchange=()=>{S.planning.context.manualMissing=input.value;refresh();};label.append(input);root.append(label);}
  const checks=h('details');checks.open=false;checks.append(h('summary',t('Clinical findings entered by clinician','Constatations renseignées par le praticien')));
  const values=[['unknown','Not assessed','Non évalué'],['reviewed','Assessed · discussion possible','Évalué · discussion possible'],['unfavorable','Unfavorable / unresolved','Défavorable / non résolu']];
  field(checks,t('Supporting teeth','Dents piliers'),'supports',values);field(checks,t('Implant assessment · bone, oral & medical','Bilan implantaire · os, bouche et santé'),'implant',values);field(checks,t('Remaining tooth structure','Structure dentaire résiduelle'),'structure',values);
  const label=h('label',undefined,'check-field'),check=h('input');check.type='checkbox';check.checked=S.planning.context.includeThird;check.onchange=()=>{S.planning.context.includeThird=check.checked;refresh();};label.append(check,h('span',t('Include third molars in chart classification','Inclure les dents de sagesse dans la classification')));checks.append(label);root.append(checks);
 }
 function renderOptions(){const root=$('treatmentOptions');root.replaceChildren();let result;try{result=treatmentOptions(S,S.planning);}catch(e){root.append(h('p',t('Enter unique FDI numbers from the current arch.','Saisissez des numéros FDI uniques de l’arcade actuelle.'),'form-error'));$('chartClass').textContent='—';return;}
  const c=result.classification;$('chartClass').textContent=c.class==='edentulous'?t('Fully edentulous · no complete denture preview','Édentement complet · aperçu complet indisponible'):c.class?'Kennedy '+c.class+(c.modifications?' · '+t('modification ','modification ')+c.modifications:''):t('No missing sites entered','Aucune absence renseignée');
  $('chartSites').textContent=result.missing.length?'FDI '+result.missing.join(', '):'FDI '+S.selected;
  for(const o of result.options){const card=h('article',undefined,'option-card'+(o.disabled?' unavailable':''));card.append(h('h3',t(o.label,o.fr)),h('p',t(o.reason,o.reasonFr)));
   if(!o.disabled){const q=prospective(o,S.planning);card.append(h('strong',money(q.total),'option-price'));if(o.type==='bridge')card.append(h('small',t(`${o.targets.length} pontic(s) + 2 supporting crowns · ${o.targets.length+2} units`,`${o.targets.length} intermédiaire(s) + 2 couronnes piliers · ${o.targets.length+2} éléments`)));if(o.type==='implant')card.append(h('small',t('Includes implant + abutment + crown for one site.','Inclut implant + pilier + couronne pour un site.')));}
   const button=h('button',o.disabled?t('Preview unavailable for entered findings','Aperçu indisponible selon les données'):t('Build this preview','Créer cet aperçu'),'outline-btn');button.disabled=o.disabled||S.busy||!S.scan;button.onclick=async()=>{button.disabled=true;try{await api.preview(o);}finally{refresh();}};card.append(button);root.append(card);
  }
 }
 function renderQuote(){const p=S.planning,q=quote(S.restorations,p),root=$('estimateLines');root.replaceChildren();
  $('feeStatus').textContent=p.confirmed?t('Clinic fees · indicative estimate','Tarifs du cabinet · estimation indicative'):t('DEMO FEES · edit before quoting','TARIFS DE DÉMO · à modifier avant devis');
  if(!q.lines.length)root.append(h('p',t('Build a restoration to add its cost here.','Créez une restauration pour l’ajouter à l’estimation.'),'muted'));
  for(const line of q.lines){const row=h('div',undefined,'estimate-line'),text=h('div');text.append(h('span',names(line.key)),h('small',line.qty+' × '+money(line.unit)+(line.sites.length?' · FDI '+line.sites.join(', '):'')));row.append(text,h('strong',money(line.amount)));root.append(row);}
  if(q.discount)root.append(h('p',t('Discount','Remise')+' −'+money(q.discount),'muted'));
  $('estimateTotal').textContent=money(q.total);$('presentationTotal').textContent=money(q.total);$('presentationFeeStatus').textContent=p.confirmed?t('Indicative clinic estimate','Estimation du cabinet'):t('Illustrative demo estimate','Estimation de démonstration');
  $('presentationCount').textContent=S.restorations.length+' '+t('restoration(s)','restauration(s)');
 }
 function extras(){const root=$('estimateExtras');root.replaceChildren();for(const key of ['consultation','imaging']){const label=h('label',undefined,'check-field'),input=h('input');input.type='checkbox';input.checked=S.planning.extras[key];input.onchange=()=>{S.planning.extras[key]=input.checked;renderQuote();};label.append(input,h('span',names(key)+' · '+money(S.planning.fees[key])));root.append(label);}
  for(const [key,en,fr,max]of [['provisional','Provisional units (optional)','Éléments provisoires (facultatif)',32],['discount','Discount %','Remise %',100]]){const label=h('label',t(en,fr),'field'),input=h('input');input.type='number';input.min=0;input.max=max;input.step=1;input.value=key==='discount'?S.planning.discount:S.planning.extras.provisional;input.onchange=()=>{if(!input.checkValidity()||input.value===''){input.reportValidity();return;}const n=Number(input.value);if(key==='discount')S.planning.discount=n;else S.planning.extras.provisional=n;renderQuote();};label.append(input);root.append(label);}
 }
 function renderFees(){const root=$('feeInputs');root.replaceChildren();const clinic=h('label',t('Clinic / practice name (optional)','Nom du cabinet (facultatif)'),'field'),name=h('input');name.value=S.planning.clinic;name.maxLength=100;name.dataset.noTranslate='';name.oninput=name.onchange=()=>{S.planning.clinic=name.value.trim();persistFees();};clinic.append(name);root.append(clinic);
  const label=h('label',undefined,'check-field'),check=h('input');check.type='checkbox';check.checked=S.planning.confirmed;check.onchange=()=>{S.planning.confirmed=check.checked;persistFees();renderQuote();};label.append(check,h('span',t('I have reviewed these fees for my practice','J’ai vérifié ces tarifs pour mon cabinet')));root.append(label);
  for(const [key,en,fr]of FEES){const label=h('label',t(en,fr)+' · XAF','field fee-field'),input=h('input');input.type='number';input.min=0;input.max=100000000;input.step=1;input.value=S.planning.fees[key];input.onchange=()=>{if(!input.checkValidity()||input.value===''){input.reportValidity();return;}S.planning.fees[key]=Number(input.value);S.planning.confirmed=false;check.checked=false;persistFees();renderQuote();};label.append(input);root.append(label);}
 }
 function refresh(){renderQuote();if(tab==='planning'){renderContext();renderOptions();extras();}if(tab==='fees')renderFees();if(tab==='consultation')consultation.refresh();for(const b of document.querySelectorAll('[data-demo]'))b.disabled=S.busy;}
 async function present(){presenting=!presenting;$('studioShell').classList.toggle('presenting',presenting);$('presentButton').textContent=presenting?t('Exit presentation','Quitter la présentation'):t('Present','Présenter');
  if(presenting){try{if(!$('studioShell').requestFullscreen)throw new Error();await $('studioShell').requestFullscreen();}catch{api.toast(t('Presentation layout ready. Browser fullscreen is unavailable here.','Présentation prête. Le plein écran du navigateur est indisponible ici.'));}}
  else if(document.fullscreenElement)await document.exitFullscreen();
 }
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&presenting){presenting=false;$('studioShell').classList.toggle('presenting',false);$('presentButton').textContent=t('Present','Présenter');}});
 for(const name of ['design','planning','fees','consultation'])$('tab'+name).onclick=()=>setTab(name);
 $('languageButton').onclick=()=>setLanguage(language()==='fr'?'en':'fr');$('presentButton').onclick=present;$('summaryButton').onclick=()=>consultation.report();$('closeSummary').onclick=()=>$('summaryDialog').close();$('printSummary').onclick=()=>window.print();
 for(const b of document.querySelectorAll('[data-demo]'))b.onclick=async()=>{if(S.busy)return;await api.demo(b.dataset.demo);refresh();};
 $('presentBuild').onclick=()=>api.build();$('presentPlan').onclick=()=>{if(presenting)present();setTab('planning');};
 const consultation=mountConsultation(S,{capture:api.capture,notify:api.toast});
 const syncLanguage=()=>{$('languageButton').textContent=language()==='fr'?'EN':'FR';$('languageButton').setAttribute('aria-label',language()==='fr'?'Switch to English':'Passer en français');$('presentButton').textContent=presenting?t('Exit presentation','Quitter la présentation'):t('Present','Présenter');refresh();};
 onLanguageChange(syncLanguage);startTranslation();syncLanguage();setTab('design');return {refresh,setTab};
}
