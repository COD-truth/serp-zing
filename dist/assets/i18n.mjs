let lang='fr';try{lang=localStorage.getItem('prosthosmile-language')==='en'?'en':'fr';}catch{}
const listeners=new Set();export const language=()=>lang;export const t=(en,fr)=>lang==='fr'?fr:en;export const onLanguageChange=fn=>listeners.add(fn);
export function setLanguage(next){lang=next==='en'?'en':'fr';try{localStorage.setItem('prosthosmile-language',lang);}catch{}applyTranslation();for(const fn of listeners)fn();}
const pairs=`
Photo studio|Studio photo
Expand view|Agrandir la vue
Restore panels|Rétablir les panneaux
Zoom out|Zoom arrière
Zoom in|Zoom avant
STUDIO / 0.8|STUDIO / 0.8
Use Consultation to record the discussion, examination, options, care instructions and follow-up. Patient report combines these notes, the current 3D before/after view and the itemized estimate. No diagnosis or medication is filled in automatically.|Utilisez Consultation pour renseigner les échanges, l’examen, les options, les consignes et le suivi. Le compte rendu réunit ces notes, la comparaison 3D et l’estimation détaillée. Aucun diagnostic ni médicament n’est rempli automatiquement.
Patient report|Compte rendu patient
Consultation|Consultation
Consultation notes|Notes de consultation
Enter findings and the agreed plan. Notes stay on this device and are included only when you export a plan or report.|Saisissez les constatations et le plan convenu. Les notes restent sur cet appareil et sont incluses lors de l’export d’un plan ou d’un compte rendu.
I reviewed this consultation and estimate|J’ai relu cette consultation et cette estimation
Review is self-recorded, not a clinical certification or digital signature. Changes require a new review.|Relecture déclarée, sans certification clinique ni signature numérique. Toute modification nécessite une nouvelle relecture.
Lighting|Éclairage
Clinical|Clinique
Studio|Studio
Detail light|Relief
Quality|Qualité
Fine|Précision
Ultra|Ultra
Lighting and Quality change the presentation only. Ultra uses higher resolution shadows when supported; Balanced reduces graphics load. Captured scan colors remain unchanged.|Éclairage et Qualité modifient uniquement la présentation. Ultra augmente la résolution des ombres si possible ; Équilibré réduit la charge graphique. Les couleurs capturées du scan sont conservées.
Balanced|Équilibré
Exposure|Exposition
SERP-ZING · Private studio|SERP-ZING · Studio privé
RESTORATION STUDIO|STUDIO DE RESTAURATION
Private workspace|Espace privé
Present|Présenter
Quick guide|Guide rapide
Save plan|Enregistrer le plan
YOUR CASE|VOTRE CAS
A clearer view|Une vision plus claire
of the next smile.|du prochain sourire.
Explore real surface geometry. Shape a restoration. Compare the result.|Explorez le scan. Modelez une restauration. Comparez le résultat.
Choose a scan|Choisir un scan
Sample scans|Scans de démonstration
Typodont + intraoral bridge case · CC BY 4.0|Typodont + cas intraoral pour bridge · CC BY 4.0
Upper arch|Arcade supérieure
Lower arch|Arcade inférieure
Bridge case · new scan|Cas de bridge · scan intraoral
Missing tooth + adjacent supports|Dent absente et piliers adjacents
Ready for a bridge preview|Prêt pour un aperçu de bridge
1. Build bridge · 2. Compare · 3. Detail|1. Créer le bridge · 2. Comparer · 3. Détail
Load your scan|Charger votre scan
STL, PLY, OBJ or GLB · up to 75 MB|STL, PLY, OBJ ou GLB · jusqu’à 75 Mo
For textured OBJ, select its MTL + images together.|OBJ texturé : sélectionnez ensemble MTL et images.
Your scan stays on this device.|Votre scan reste sur cet appareil.
No patient file is uploaded.|Aucun fichier patient n’est envoyé.
SCAN|SCAN
Loading sample…|Chargement du scan…
GEOMETRY|GÉOMÉTRIE
COLOR SOURCE|SOURCE DES COULEURS
Orientation & display|Orientation et affichage
Rotate X 90°|Rotation X 90°
Rotate Y 90°|Rotation Y 90°
Rotate Z 90°|Rotation Z 90°
Import units|Unités du scan
Millimeters|Millimètres
Centimeters|Centimètres
Meters|Mètres
Unknown · visual fit|Inconnues · ajustement visuel
Uncolored scan tint|Teinte du scan sans couleurs
Neutral scan|Scan neutre
Ivory model|Modèle ivoire
Gingival model|Modèle gingival
Select a site|Choisir un site
Select a tooth, or mark several missing sites for a bridge or partial denture. On your scan, first click a placement surface.|Choisissez une dent ou plusieurs sites absents pour un bridge ou une PAP. Sur votre scan, cliquez d’abord sur une surface.
Selected tooth / site|Dent / site sélectionné
Demo tooth regions are approximate, manually derived masks.|Les régions dentaires du modèle sont délimitées manuellement et approximatives.
Demo tooth condition|État dentaire de démonstration
Broken crown|Couronne fracturée
Missing tooth|Dent absente
Intact tooth|Dent intacte
Simulated damage for this demo. Repair the fractured edge or replace the outer crown.|Fracture simulée. Réparez le bord fracturé ou reconstruisez la couronne.
Assets & licenses ↗|Ressources et licences ↗
Open a saved plan|Ouvrir un plan enregistré
3D WORKSPACE|ESPACE 3D
Maxillary demo|Démonstration maxillaire
Mandibular demo|Démonstration mandibulaire
Before|Avant
After|Après
Compare|Comparer
DEMO CASES|CAS DE DÉMONSTRATION
Fracture · 11|Fracture · 11
PAP / flexible|PAP / flexible
Build preview|Créer l’aperçu
Plan & estimate|Plan et estimation
AFTER|APRÈS
RESTORATION PREVIEW|APERÇU DE RESTAURATION
BEFORE|AVANT
Preparing the dental scan|Préparation du scan dentaire
Loading measured surface geometry…|Chargement de la géométrie mesurée…
Front|Face
Occlusal|Occlusal
Side|Profil
Detail|Détail
Fit|Cadrer
↔ Drag to orbit|↔ Glissez pour tourner
Scroll to zoom|Défilez pour zoomer
Click a tooth to select|Cliquez sur une dent
Illustrative demo estimate|Estimation de démonstration
FDI TOOTH MAP|SCHÉMA DENTAIRE FDI
Select a tooth to preview|Choisissez une dent
Initializing the viewer…|Initialisation de la vue…
Save image|Enregistrer l’image
Visual communication preview. Fit, margins, occlusion and implant positioning require clinical design and verification.|Aperçu de communication. Adaptation, limites, occlusion et position implantaire nécessitent une conception et une validation cliniques.
03 / RESTORATION|03 / RESTAURATION
Design the change|Concevoir le résultat
Design|Conception
Fees|Tarifs
Repair edge|Réparer le bord
Crown|Couronne
Veneer|Facette
Implant|Implant
Bridge|Bridge
Flexible|Flexible
Restore the missing fracture edge and preserve the remaining tooth.|Reconstituez le bord fracturé en préservant la dent restante.
See implant body through gingiva|Voir l’implant à travers la gencive
Schematic · no bone model|Schématique · sans modèle osseux
MISSING TEETH|DENTS ABSENTES
None selected|Aucune sélection
Click the FDI map to choose replacement sites. In the demo, this also creates the gaps.|Cliquez sur le schéma FDI pour choisir les sites à remplacer. En démonstration, cela crée les espaces.
Demo: central gap|Démo : espace central
Demo: bilateral gaps|Démo : espaces bilatéraux
PAP construction|Conception de la PAP
Acrylic base + wire clasps|Base résine et crochets métalliques
Metal framework + acrylic saddles|Châssis métallique et selles en résine
Base thickness|Épaisseur de base
Flange height|Hauteur de la fausse gencive
Flexible partial is a Valplast-style appearance preview, without brand certification or tissue-fit validation.|La PAP flexible illustre un aspect de type Valplast, sans certification de marque ni validation de l’adaptation tissulaire.
Inspect restorations alone|Examiner les restaurations seules
Hides the scan in After view.|Masque le scan dans la vue Après.
ENAMEL SHADE|TEINTE DE L’ÉMAIL
Material|Matériau
Composite|Composite
Glass ceramic|Vitrocéramique
Zirconia|Zircone
Match remaining enamel|Harmoniser avec l’émail restant
Blend shade and finish at the fracture interface.|Harmonise la teinte et la finition au niveau de la fracture.
EDGE CONTOUR|CONTOUR DU BORD
CROWN CONTOUR|CONTOUR CORONAIRE
New repair|Nouvelle réparation
New crown|Nouvelle couronne
Editing live|Modification en direct
Reconstruct to edit|Reconstruire pour modifier
Anatomical shape|Forme anatomique
Natural|Naturelle
Slim|Fine
Fuller|Plus pleine
Convexity|Convexité
Edge / cusp|Bord / cuspide
Reference anatomy is fitted approximately to the tooth’s visible dimensions.|L’anatomie de référence est ajustée approximativement aux dimensions visibles de la dent.
REFINE PLACEMENT|AFFINER LA POSITION
Reset|Réinitialiser
Width|Largeur
Height|Hauteur
Depth|Profondeur
Left / right|Gauche / droite
Up / down|Haut / bas
In / out|Avant / arrière
Rotation|Rotation
GINGIVAL APPEARANCE|ASPECT GINGIVAL
Surface sheen|Brillance de surface
Demo gingiva is shaded from a manual mask.|La gencive de démonstration est colorée selon un masque manuel.
TREATMENT PLAN|PLAN DE TRAITEMENT
Your restorations will appear here.|Vos restaurations apparaîtront ici.
Clear restorations|Effacer les restaurations
Compare options for the entered findings. Clinical suitability remains to be confirmed.|Comparez les options selon les données renseignées. L’indication clinique reste à confirmer.
Chart-based classification · clinician confirmation required. Third molars excluded by default.|Classification selon le schéma · à confirmer par le praticien. Dents de sagesse exclues par défaut.
Classification assumes the entered gaps will be replaced and no extractions are planned. Reassess after examination.|La classification suppose le remplacement des absences renseignées, sans extractions prévues. Réévaluez après examen.
CURRENT 3D PLAN|PLAN 3D ACTUEL
Only built restorations are included. Option cards show separate, undiscounted comparisons.|Seules les restaurations créées sont comptées. Les cartes comparent des options séparées, sans remise.
Summary / print estimate|Récapitulatif / imprimer
Not a diagnosis or prescription. Examination, radiographs where indicated, periodontal findings and occlusion remain necessary.|Ce n’est ni un diagnostic ni une prescription. Examen, radiographies si indiquées, bilan parodontal et occlusion restent nécessaires.
Practice fees|Tarifs du cabinet
Illustrative sample amounts in XAF, not surveyed market prices. Edit each item for your practice. Fee preferences stay on this browser.|Montants fictifs en XAF, sans étude des prix du marché. Adaptez chaque tarif au cabinet. Les préférences restent dans ce navigateur.
Bridge units include supporting crowns and pontics. Implant pricing separates implant + abutment from its crown. Partial dentures include a base plus replacement teeth. No tax or unlisted care is added automatically.|Le bridge compte les piliers et intermédiaires. L’implant et son pilier sont distincts de la couronne. La PAP compte la base et les dents. Aucun soin non listé ni taxe n’est ajouté automatiquement.
SERP-ZING / QUICK GUIDE|SERP-ZING / GUIDE RAPIDE
Scan. Explore. Explain.|Scanner. Explorer. Expliquer.
Start with the bridge case: 46 is absent between 45 and 47 in a real, openly licensed intraoral scan. Build bridge, then use Before / After / Compare. Detail frames the complete span.|Commencez par le cas de bridge : la 46 est absente entre 45 et 47 sur un vrai scan intraoral sous licence ouverte. Créez le bridge puis utilisez Avant / Après / Comparer. Détail cadre l’ensemble.
Use Plan & estimate to compare ceramic or zirconia bridges, an implant with its crown, acrylic or metal PAP, and flexible partial dentures. Options reflect entered tooth-chart findings and require clinical assessment.|Plan et estimation permet de comparer bridges céramique ou zircone, implant avec couronne, PAP résine ou métallique et PAP flexible. Les options dépendent du schéma renseigné et nécessitent un bilan clinique.
For composite repair, load Upper arch: the fractured edge of 11 is rebuilt from known reference anatomy. Crown and veneer controls reshape the added surface. Imported scans use manually placed templates; patient-specific fracture fitting is not available.|Pour le composite, chargez l’arcade supérieure : le bord fracturé de 11 est reconstruit selon une anatomie de référence connue. Les commandes modèlent la restauration. Les scans importés utilisent des modèles placés manuellement ; l’adaptation aux fractures du patient n’est pas disponible.
In Fees, replace the illustrative XAF amounts with your practice fees. Bridge estimates count pontics and supporting crowns; implants include a separate crown line. The current estimate counts only restorations already built. Review optional extras before printing.|Dans Tarifs, remplacez les montants fictifs en XAF par ceux du cabinet. Le bridge compte piliers et intermédiaires ; la couronne implantaire est séparée. L’estimation compte les restaurations déjà créées. Vérifiez les suppléments avant impression.
Present opens a focused layout and requests fullscreen for this studio. Your browser may restrict fullscreen. Use Escape or Exit presentation to return. FR / EN switches language.|Présenter ouvre une vue épurée et demande le plein écran pour ce studio. Le navigateur peut le limiter. Échap ou Quitter la présentation permet de revenir. FR / EN change la langue.
Scans are processed on this device. Saved plans contain cropped restoration surfaces, clinical inputs and fees, but omit the full scan. Reload the same scan to reopen a plan. Keep exported files secure.|Les scans sont traités sur cet appareil. Les plans enregistrés contiennent les surfaces des restaurations, les données cliniques et les tarifs, sans le scan complet. Rechargez le même scan pour rouvrir un plan. Protégez les exports.
Appearance is simulated. Geometry, margins, tissue adaptation, contacts, occlusion and bone clearance require professional verification. Flexible partials show a Valplast-style appearance without brand certification.|L’apparence est simulée. Géométrie, limites, adaptation tissulaire, contacts, occlusion et distance à l’os nécessitent une vérification professionnelle. La PAP flexible présente un aspect de type Valplast, sans certification de marque.
Clinical references|Références cliniques
Clinical prompts draw on patient information from the ADA, NHS and American College of Prosthodontists; the app’s rules are communication aids.|Les rappels cliniques s’appuient sur l’ADA, le NHS et l’American College of Prosthodontists ; les règles servent à la communication.
ADA · Bridges|ADA · Bridges
ADA · Crowns|ADA · Couronnes
NHS · Dentures|NHS · Prothèses amovibles
ACP · Dental implants|ACP · Implants dentaires
Print / save PDF|Imprimer / enregistrer en PDF
Close guide|Fermer le guide
Close summary|Fermer le récapitulatif
Studio panels|Panneaux du studio
Interactive dental simulation|Simulation dentaire interactive
Selected tooth FDI number|Numéro FDI de la dent sélectionnée
Before and after comparison divider|Séparation avant / après
Tooth selector|Sélecteur dentaire
Front view|Vue de face
Occlusal view|Vue occlusale
Side view|Vue de profil
Gumline|Limite gingivale
Cross-section|Coupe
In place|En place
Lifted|Soulevé
Inspect gap|Inspecter le dégagement
Rendered from the demonstration scan|Rendu du scan de démonstration
Exploded view: bridge lifted for inspection.|Vue éclatée : bridge soulevé pour l’inspection.
Ivory: ceramic · Pink: gum · Teal: clearance|Ivoire : céramique · Rose : gencive · Turquoise : dégagement
Bridge in its normal position above the gum|Bridge dans sa position normale au-dessus de la gencive
Bridge raised for inspection; the support teeth and gums are visible below|Bridge soulevé pour inspection ; les piliers et la gencive restent visibles
Missing tooth 46 and the gum ridge|Dent 46 absente et crête gingivale
See the clearance under tooth 46|Voir le dégagement sous la 46
Clearance under tooth 46|Dégagement sous la 46
Close section|Fermer la coupe
Section through tooth 46 showing the space above the gum|Coupe de la 46 montrant l’espace au-dessus de la gencive
Tongue side · Clearance under 46 · Cheek side|Côté langue · Dégagement sous la 46 · Côté joue
The ivory outline is ceramic. The rose outline is gingiva. The teal marker shows the separation in this demo.|Le tracé ivoire indique la céramique. Le tracé rose indique la gencive. Le repère turquoise montre la séparation dans cette démonstration.
45–46–47 bridge · Gumline|Bridge 45–46–47 · limite gingivale
3D unavailable on this device · scan comparison shown|3D indisponible sur cet appareil · comparaison du scan affichée
Bridge gumline comparison|Comparaison de la limite gingivale du bridge
Inspect the bridge and gum boundary from the cheek side|Examiner le bridge et la limite gingivale côté joue
Teeth and ceramic|Dents et céramique
Gingiva|Gencive
45 · support / 46 · pontic / 47 · support|45 · pilier / 46 · pontique / 47 · pilier
Inspect selected tooth and adjacent anatomy|Examiner la dent et l’anatomie adjacente
Fit scan in view|Cadrer le scan
Light rose|Rose clair
Muted rose|Rose doux
Pigmented gingiva|Gencive pigmentée
Deep pigmented gingiva|Gencive fortement pigmentée
Light rose gingiva|Gencive rose clair
Muted rose gingiva|Gencive rose doux
Maxillary typodont|Typodont maxillaire
Mandibular typodont|Typodont mandibulaire
Simulated enamel + gingiva|Émail et gencive simulés
Uncolored intraoral scan. Enamel and gingival colors are simulated.|Scan intraoral sans couleurs. Émail et gencive colorés artificiellement.
Reading your local scan|Lecture de votre scan local
The selected units do not fit a dental scan. Choose Unknown · visual fit, then load again.|Les unités ne correspondent pas à un scan dentaire. Choisissez Inconnues · ajustement visuel et rechargez.
Imported texture|Texture importée
Imported vertex colors|Couleurs de sommets importées
Uncolored · neutral tint|Sans couleurs · teinte neutre
Your scan|Votre scan
Click the intended tooth or site, then assign an FDI number. Placement is manual.|Cliquez sur la dent ou le site puis attribuez un numéro FDI. Le placement est manuel.
Click your scan to set a site first. Anatomical crowns use the demo tooth library.|Cliquez d’abord sur le scan. Les couronnes utilisent la bibliothèque de démonstration.
Imported tissue colors are preserved. Gingiva controls apply to the demo only.|Les couleurs importées sont préservées. Les réglages gingivaux concernent la démonstration.
Click a site to place|Cliquez pour placer le site
Local scan loaded · select a site on the surface|Scan local chargé · sélectionnez un site sur la surface
Choose a tooth in the demo, or select its FDI number below.|Choisissez une dent ou son numéro FDI ci-dessous.
Only the missing edge is rebuilt. Remaining tooth geometry stays in place.|Seul le bord absent est reconstruit. La géométrie restante est préservée.
Replacement crown uses reference anatomy and approximate dimension matching.|La couronne utilise une anatomie de référence ajustée approximativement.
Replacement teeth use measured demo anatomy; bases, connectors and clasps are visual approximations.|Les dents utilisent l’anatomie mesurée de démonstration ; bases, connexions et crochets sont approximatifs.
Simulated fracture: repair the edge or reconstruct the crown.|Fracture simulée : réparez le bord ou reconstruisez la couronne.
Missing demo tooth: choose a crown, implant or multi-tooth prosthesis.|Dent de démonstration absente : choisissez une couronne, un implant ou une prothèse plurale.
Choose Broken crown to test reconstruction on this demo tooth.|Choisissez Couronne fracturée pour tester la reconstruction.
Supporting crowns follow this scan. The pontic uses fitted reference tooth anatomy; contacts and occlusion remain unvalidated.|Les piliers suivent le scan. L’intermédiaire utilise une anatomie de référence ajustée ; contacts et occlusion non validés.
This scan already has a gap. The bridge sites are selected: click Build bridge, then Compare.|Ce scan présente déjà un espace. Les sites sont sélectionnés : créez le bridge puis comparez.
Edge repair requires the known demo fracture boundary.|La réparation nécessite la limite de fracture connue de la démonstration.
Click a site on your scan. Reference anatomy is placed manually.|Cliquez sur votre scan. L’anatomie de référence est placée manuellement.
Click to toggle missing teeth|Cliquez pour indiquer les absences
Complete the fractured edge as a continuous surface, preserving healthy anatomy.|Reconstituez le bord fracturé avec une surface continue, en préservant l’anatomie saine.
Rebuild a replacement crown from reference anatomy. Contour controls reshape its mesh live.|Reconstruisez une couronne selon l’anatomie de référence. Les commandes modifient sa forme en direct.
A thin labial surface shell following the tooth contour.|Une fine coque vestibulaire suivant le contour dentaire.
An anatomical crown with a schematic titanium screw. No bone or surgical planning.|Couronne anatomique et vis en titane schématique. Sans planification osseuse ni chirurgicale.
Replace a bounded gap with pontics, supporting crowns and connected geometry.|Remplacez un espace encastré par des intermédiaires reliés aux couronnes piliers.
Prothèse adjointe partielle: replacement teeth, pink saddles and clasps. Choose acrylic or a metal framework.|Prothèse adjointe partielle : dents, selles roses et crochets. Choisissez résine ou châssis métallique.
Valplast-style visual preview: replacement teeth, a translucent pink nylon-style base and flexible clasp extensions.|Aperçu de type Valplast : dents, base rose translucide de type nylon et extensions flexibles.
Building the complete prosthesis|Construction de la prothèse complète
Updating the partial denture|Mise à jour de la PAP
Preparing the restoration|Préparation de la restauration
Select a broken tooth in the demo to use edge repair.|Sélectionnez une dent fracturée de démonstration pour réparer le bord.
No measured tooth is available at this demo site.|Aucune dent mesurée disponible sur ce site.
Remove restoration|Supprimer la restauration
BEFORE · SIMULATED DEMO DAMAGE|AVANT · FRACTURE SIMULÉE
BEFORE · ORIGINAL SURFACE|AVANT · SURFACE D’ORIGINE
BEFORE · ORIGINAL INTRAORAL SCAN|AVANT · SCAN INTRAORAL D’ORIGINE
AFTER · RESTORATION PREVIEW|APRÈS · APERÇU DE RESTAURATION
Plan saved. Reload the same scan before reopening this plan.|Plan enregistré. Rechargez le même scan pour le rouvrir.
This plan is too large.|Ce plan est trop volumineux.
Plan restored on this scan.|Plan restauré sur ce scan.
Image export was unavailable on this device.|Export d’image indisponible sur cet appareil.
Units apply to the next scan import. Reload the scan to change units.|Les unités s’appliquent au prochain import. Rechargez le scan pour les changer.
The sample scan could not be loaded. Try reloading.|Le scan de démonstration n’a pas pu être chargé. Rechargez la page.
Include all missing sites in this arch, or restore the supporting teeth first.|Incluez toutes les absences de cette arcade ou restaurez d’abord les piliers.
3D viewer unavailable|Vue 3D indisponible
The 3D context was interrupted. Reload the page to continue.|Le contexte 3D a été interrompu. Rechargez la page.
The 3D viewer could not start. Enable WebGL / hardware acceleration in a current browser, then reload.|La vue 3D n’a pas démarré. Activez WebGL / l’accélération matérielle dans un navigateur récent et rechargez.
Edge repair|Réparation du bord
Select or add a restoration to inspect its detail.|Sélectionnez ou ajoutez une restauration pour voir le détail.
Mark one or more available teeth as missing in the same arch.|Indiquez une ou plusieurs dents absentes de la même arcade.
Bridge preview needs 1–4 consecutive missing teeth with a tooth on each side. Other gap patterns can be previewed with PAP.|Le bridge nécessite 1 à 4 absences consécutives entre deux dents. Les autres espaces peuvent être prévisualisés par une PAP.
This partial-denture preview needs at least two remaining teeth. Complete dentures are not implemented.|Cet aperçu de PAP nécessite au moins deux dents restantes. La prothèse complète n’est pas disponible.
Select a scan file.|Sélectionnez un fichier de scan.
Choose files totaling less than 75 MB.|Sélectionnez moins de 75 Mo au total.
Select one scan, plus optional MTL and texture images.|Sélectionnez un scan avec, si nécessaire, son MTL et ses textures.
Empty scan or too many vertices. Export a lighter mesh (under 1.8M vertices).|Scan vide ou trop lourd. Exportez un maillage de moins de 1,8 million de sommets.
The scan has invalid coordinates.|Le scan contient des coordonnées invalides.
This file is a point cloud. Export a triangulated surface mesh.|Ce fichier est un nuage de points. Exportez un maillage de surface triangulé.
The scan has invalid face indices.|Les indices de faces du scan sont invalides.
The scan has no usable surface extent.|Le scan ne contient pas de surface exploitable.
The combined mesh is too large. Export a lighter scan.|Le maillage combiné est trop lourd. Exportez un scan plus léger.
No triangulated surface found in the scan.|Aucune surface triangulée trouvée dans le scan.
Poseidon3D intraoral scan · 46 is absent, bounded by 45 and 47. The source gap is real; the pontic is fitted from the measured opposite molar 36.|Scan intraoral Poseidon3D · 46 absente entre 45 et 47. L’espace est réel ; l’intermédiaire est adapté à partir de la molaire opposée 36 mesurée.
Click the first replacement site on your scan.|Cliquez sur le premier site à remplacer sur votre scan.
Click a site on your scan first.|Cliquez d’abord sur un site du scan.
Partial-denture base and framework updated|Base et châssis de PAP modifiés
The proposed supports are missing. Include these sites or restore the supporting teeth.|Les piliers proposés sont absents. Incluez ces sites ou restaurez les dents piliers.
Invalid planning or fee settings.|Paramètres de planification ou tarifs invalides.
Load the same scan with the same import units before opening this plan.|Chargez le même scan avec les mêmes unités avant d’ouvrir le plan.
This is not a supported SERP-ZING plan.|Ce format de plan SERP-ZING n’est pas pris en charge.
`;
export const catalog=Object.fromEntries(pairs.trim().split('\n').map(line=>line.split('|')));
const fragments={
 'Manual template: click ':'Modèle manuel : cliquez sur ','the first replacement site':'le premier site à remplacer',' on your scan. The appliance uses demo anatomy; adjust orientation and placement. No automatic tissue fit.':' sur votre scan. La prothèse utilise l’anatomie de démonstration ; ajustez orientation et position. Sans adaptation tissulaire automatique.','Missing local texture ':'Texture locale manquante : ','. Select the scan, MTL and all texture images together.':'. Sélectionnez ensemble scan, MTL et toutes les textures.','Edge repair':'Réparation du bord','Edge restored · tooth ':'Bord reconstitué · dent ',' built · ':' créé · ',' replacement teeth · ':' dent(s) remplacée(s) · ','repair':'réparation','veneer':'facette','crown':'couronne','Repair fracture · ':'Réparer la fracture · ','Reconstruct crown · ':'Reconstruire la couronne · ','Build ':'Créer ','Rebuild ':'Reconstruire ','Flexible partial':'PAP flexible','Composite repair':'Réparation composite','Add ':'Ajouter ','+ Add ':'+ Ajouter ',' to tooth ':' sur la dent ','Tooth ':'Dent ','Toggle missing tooth ':'Marquer l’absence de la dent ','Select tooth ':'Sélectionner la dent ','Enamel shade ':'Teinte d’émail ','Supports: ':'Piliers : ',' missing':' absente(s)','Match':'Harmonisée','upper':'supérieur','lower':'inférieur','incisor':'incisive','canine':'canine','premolar':'prémolaire','molar':'molaire','ceramic':'céramique','zirconia':'zircone','acrylic':'résine','metal':'métal','nylon-style':'type nylon','Crown':'Couronne','Veneer':'Facette','Repair':'Réparation',
 'New scan · missing ':'Nouveau scan · absence ',' · supports ':' · piliers ',' · click Build bridge':' · cliquez sur Créer le bridge','Broken-tooth demo · Repair edge completes tooth ':'Démo de fracture · Réparer le bord reconstitue la dent ',' while preserving remaining anatomy':' en préservant l’anatomie restante','Site selected · assign FDI ':'Site sélectionné · attribuez le FDI ',' or choose another number':' ou choisissez un autre numéro',' · demo template':' · modèle de démonstration',' · approximate demo design':' · conception approximative',' contour updated · geometry changed':' : contour et géométrie modifiés','manual alignment required':'alignement manuel requis','approximate visual preview':'aperçu visuel approximatif',' · remaining anatomy preserved':' · anatomie restante préservée',' added · refine placement in the panel':' ajouté · affinez le placement dans le panneau','Simulated ':'Simulation : ','broken':'fracturée','intact':'intacte',' demo tooth ':' dent de démonstration ',' · reconstruct or compare':' · reconstruisez ou comparez',' triangles':' triangles','restorations':'restaurations','Remove ':'Supprimer ','Edit ':'Modifier ',' on tooth ':' sur la dent '
};
const escaped=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const fragmentsRE=new RegExp(Object.keys(fragments).sort((a,b)=>b.length-a.length).map(escaped).join('|'),'g');
export function translateText(raw){if(lang==='en')return raw;const trim=raw.trim();if(catalog[trim])return raw.replace(trim,catalog[trim]);return raw.replace(fragmentsRE,m=>fragments[m]);}
let observer=null;const records=new WeakMap(),attrs=new WeakMap();
function translateNode(node){if(!node.data?.trim())return;let r=records.get(node);if(!r||node.data!==r.rendered)r={source:node.data};const next=translateText(r.source);if(node.data!==next)node.data=next;r.rendered=next;records.set(node,r);}
export function applyTranslation(){if(typeof document==='undefined'||!document.createTreeWalker)return;observer?.disconnect();document.documentElement.lang=lang;
 const walker=document.createTreeWalker(document.body,4);let node;while((node=walker.nextNode())){if(node.parentElement?.closest('script,style,textarea,[data-no-translate]'))continue;translateNode(node);}
 for(const e of document.querySelectorAll('[title],[aria-label],[placeholder]')){if(e.closest('[data-no-translate]'))continue;let r=attrs.get(e)??{};for(const key of ['title','aria-label','placeholder']){const now=e.getAttribute(key);if(now===null)continue;if(!r[key]||r[key].rendered!==now)r[key]={source:now};const next=translateText(r[key].source);if(next!==now)e.setAttribute(key,next);r[key].rendered=next;}attrs.set(e,r);}
 observer?.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','placeholder']});
}
export function startTranslation(){if(typeof MutationObserver!=='undefined'&&!observer)observer=new MutationObserver(applyTranslation);applyTranslation();}
