# SERP-ZING (ProsthoSmile) MVP

Private browser-local dental scan / restoration studio, derived from the user's ProsthoSmile prototype's scan-import and comparison workflow.

## Core workflow

Open `dist/index.html` via a static host. The default case is a real Poseidon3D mandibular scan with 46 absent between 45 and 47. Click Build bridge, then Compare. Upper and lower measured typodont scans remain available. Click a tooth or select its FDI number, choose edge repair / crown / veneer / implant / bridge / PAP / flexible partial, and build a restoration. Adjust enamel shade, material, scale and placement. Use front / occlusal / side views, before / after / adjustable comparison, image export, and save / reopen plan.

Local imports: triangulated STL, colored PLY, OBJ with optional locally selected MTL + textures, or GLB with embedded textures. One mesh bundle at a time, up to 75 MiB and 1.8 million vertices. Point clouds are rejected. Scan units can be declared before import; unknown scale is visually normalized. Rotation tools help orient external scans. Imported color/texture is preserved; plain geometry stays neutral. No inferred tissue segmentation is applied to patient scans.

Restoration placement on external scans is manual. Crowns/implant crowns use the measured typodont tooth library; veneers crop a local surface patch. Demo crowns use contralateral reference anatomy, mirrored and scaled approximately to the selected tooth’s visible dimensions. Crown contour controls deform mesh vertices (shape, convexity, incisal/cusp extension); height scaling keeps the cervical reference anchored. This is an external visual shape, with no internal fit or validated margin.

The original typodont demo presents a simulated broken central incisor. The demo-only Intact / Broken / Missing controls reversibly replace the displayed tooth geometry without mutating the original scan asset. Reconstruct crown replaces that tooth with new reference-based anatomy, so Before / After shows missing anatomy restored. Patient scan imports receive no simulated damage. Overlapping occupied FDI sites replace the previous complete restoration. Plans preserve editable reference geometry, contour settings, and demo conditions, and still accept older plans.

Plans are tied to scan bytes with SHA-256 (including companion textures and import units) or pinned demo version. Plan import validates geometry, transforms and scan identity before changing the scene. No server-side patient storage or scan upload.

## Edge repair (0.3)

The default fractured demo supports Repair edge: one continuous indexed tooth surface contains both the preserved healthy anatomy and the rebuilt missing portion. Healthy vertex positions and normals are retained. Contour deformation is weighted to the added region, with a smooth transition at the fracture boundary. Whole-object transforms are locked for repairs. Match remaining enamel keeps the repaired edge at the simulated enamel shade; choosing a shade changes only the added region. A weighted shader blends material roughness and clearcoat at the interface. Composite, ceramic and zirconia change appearance without altering completed geometry. Detail view inspects the repaired tooth and neighbors.

Repair is explicitly demo-only: the boundary and intact target are known because the fracture is simulated. Patient-scan fracture tracing, tooth segmentation and reference fitting remain unimplemented. Imported scans retain the existing manually positioned crown / veneer / implant workflow. Repair plans include their boundary, reference topology, normals and appearance settings; reopening rebuilds the derived mesh.

## Multi-tooth prostheses and appearance (0.4)

Bridge builds 1–4 contiguous pontics with two supporting crowns and geometric connectors; unsupported/free-end or disjoint spans are blocked. PAP (prothèse adjointe partielle) supports bilateral and free-end gap patterns with measured replacement teeth, rounded pink saddles/flanges, a lingual/palatal connector and clasp components. Acrylic construction uses a pink connector and wire clasps; metal construction uses a metal connector, retention rails, rests and minor connectors with acrylic saddles. Flexible partial uses a nylon/polyamide-style translucent pink connector/base and broader pink clasp extensions. “Valplast-style” describes the generic visual appearance: there is no brand affiliation, certified material or validated mechanical behavior.

Choose a type, mark the missing sites on the FDI map, then Build. In the demo this reversibly hides the selected original teeth. Central and bilateral demo gap presets replace the existing demo plan. Base thickness and flange height regenerate appliance geometry. Inspect restorations alone hides the scan in After view. Shade/material changes update every tooth component while preserving the completed shape. The exported plan preserves all component geometry/normals, material roles, spans, alignment, construction settings and whole-appliance placement; overlapping sites and incomplete/corrupt components are rejected on reopen.

Imported scans use the same complete appliance templates, manually aligned at the first replacement FDI site specified in the panel. The original imported scan colors/materials are preserved. Imported teeth/tissue are not segmented or adapted: tissue contact, clasp undercuts, preparation, contacts and occlusion are not calculated. Full dentures, implant-supported multi-unit frameworks, and fabrication-ready unions/internal surfaces are outside this MVP.

Enamel uses a restrained warm cervical / cooler incisal gradient, subtle procedural microtexture, clearcoat and low transmission. Tissue and pink appliance bases use separate gloss/transmission settings; metal has its own material. Room lighting is less intense to preserve color/highlight detail. Repair gradients and material blending retain the healthy enamel appearance at the fracture interface. These materials illustrate an appearance rather than reproduce a measured patient shade.

## Independent intraoral bridge case (0.5)

The default Bridge case uses Poseidon3D case 000099 (Tibor Kubik and Michal Spanel,2024), a different public IOS with a source missing 46 and author-supplied FDI face regions. Both 45 and 47 are present. No source 46 faces exist: a separate mirrored36-derived reference is aligned/width-fitted into the bounded gap with a generated basal cap. Before shows the original gap. Build bridge makes supporting crowns 47/45, pontic 46 and two connectors, then focuses the full span.38 is also absent distally. Missing source anatomy cannot be marked intact through a plan or display toggle. Demo damage/presets are disabled for this research case; typodont repair demos remain available.

The source is 155,904 triangles /77,954 exact-welded vertices. Preprocessing applies a proper rigid orientation/translation (no source mirroring),0.0001mm rounding and unchanged face-label order. No tooth was removed or gingiva synthesized. The source has no captured color: measured tooth/gum regions receive simulated materials. Member hashes and verifiedCRC32, published archive checksum and primary CC BY 4.0 license evidence are retained in `dist/assets/bridge-source.json`. The full archive checksum was not verified because only selected ZIP members were retrieved by public HTTP ranges.

Reproduce with Python+NumPy: `python scripts/prepare-bridge-case.py --source-dir /path/to/original/data/000099`. Supply the originalSTL and author QUADRANT_NUMBERING annotation named in the script. The annotation reader disallows all pickle globals. Output is `dist/assets/bridge-scan.json`. The derived pontic is visual anatomy; no patient-specific preparation, internal fit, contacts or occlusion are calculated.

## Clinical report and optical rendering edition 0.7

The studio now includes a Consultation panel and a Patient report action. Clinician-entered discussion, history, findings, assessment, options, agreed plan, care instructions and follow-up remain blank until entered. The report combines these notes, the built restoration materials/sites, relevant entered assessments and the actual itemized XAF estimate. On a working WebGL device it captures the original and treated scene from the same camera and lighting, temporarily disabling isolation and restoring the view afterward. The report can be printed through the browser. It uses ProsthoSmile branding and a navy/teal consultation layout informed by the user-provided Kanra Health SMILE example; no example diagnosis, prescription, patient data or numerical material ratings are copied.

Notes are stored only in memory until explicit plan or report export. The optional validated consultation field keeps version-1 plans backward compatible. New scan loads reset the notes. Self-recorded clinician review is invalidated when the captured plan, fees, appearance or notes change; it is not a clinical certification, secure signature or patient consent record.

Enamel, tissue and metal now have separate coherent procedural bump and roughness maps. Enamel preserves a restrained cervical/incisal gradient; gingiva and pink bases have mottling and wet surface optics, while ceramic, zirconia, composite and metal retain distinct properties. Imported patient colors and textures are not recolored. Clinical, Studio and Detail lighting presets provide key/fill/rim lighting, soft shadows, exposure control and a Balanced quality option. Known sample PAP/flexible bases receive a bounded vertical tissue refinement (at most 0.77 mm); teeth and clasp geometry are unchanged. This is illustrative and does not validate clinical contact. A veneer on the simulated fracture now uses intact reference anatomy with an incisal wrap, rather than reproducing the broken edge.

Validation: 60 automated tests passed, including clinical-note validation and plan roundtrips, stale reviews, report content, material/geometry preservation, veneer completion, bounded base refinement and before/after capture state. The production consultation module was exercised in French and English in a temporary browser fixture with demo data and correct bridge pricing. The fixture was removed before packaging. The managed preview browser cannot create a WebGL context, so final GPU visuals, native print pagination and hosted/device GPU performance remain unverified; no substitute renderer was introduced. Source topology, patient-specific fit, occlusion, surgical planning and diagnostic limitations remain unchanged.

## Source / licenses

`dist/assets/credits.html` gives all asset attribution. Typodont geometry: Luo Meng / UMP-45, CC BY 4.0, source commit `757df2ab4c83b8093fe10e281bdf1bb0fab80e46`. The original sample has no colors; tissue colors and approximate manual visual masks are derived display data. Three.js 0.160.0 and loaders: MIT. No external runtime CDN dependency.

## Limits

Visual communication only. No automatic segmentation, preparation/internal fit, margin calculation, occlusal validation, bone model, surgical guide, manufacturing output or clinical decision support. Shade colors are illustrative. Sample masks have approximate cervical boundaries; scans have cropped/open base margins. Separate demo arches are centered independently for viewing; their registered bite alignment is not used or claimed.

## Validation

Run `node --import ./tests/register-three.mjs --test tests/*.test.mjs`. Thirty-nine tests cover sample topology / FDI masks, reconstruction/repair and their healthy vertices/normals, contour controls, STL/OBJ/PLY/GLB parsing and companion safeguards, old/new plans, bridge span/component validity, bilateral/free-end partial components, changing bases without changing teeth, enamel gradients and material blending. Six integration tests execute the real application handlers against an in-memory DOM and Three scene: build, edge repair with natural enamel, switch construction/materials, original-tooth visibility, isolate, overlap replacement, manual imported-template alignment, and save/reopen. Added tests verify the new source license/hash, actual46 face absence, present45/47 supports, closed derived pontic, no source mirroring, gap preservation, bridge build/reopen and rejection of unavailable support teeth. This is state/geometry integration testing, not GPU/browser testing. `node --check` validates application modules. Static links and DOM bindings are also checked. Software renders inspect the prosthesis geometry; live browser/GPU QA was unavailable because the managed Sites environment had no control-browser capability.

The source repository and deployment are managed by Sites. `.openai/hosting.json` retains the exact private project identity. Audience must remain owner-only unless the user expressly authorizes sharing.

## Planning and presentation edition (0.6)

The main workspace and guide switch between French (default) and English. A local translation catalog covers static controls, common dynamic geometry/status messages and import errors, preserving their English source for reversible switching. Language and clinic-fee preferences are stored locally; patient findings are not persisted to browser storage. Third-party asset licenses remain available in their original language.

The inspector now has Design, Plan & estimate and Fees tabs. The plan panel derives missing sites from the case chart, or accepts clinician-entered FDI sites for an imported scan. Chart-based Kennedy I–IV / modification counts exclude third molars by default and require clinician confirmation. This simplified chart assumes every entered gap is to be replaced and no extractions are planned; the UI states those assumptions. Missing spaces drive bridge, implant and removable partial comparisons; a known demo fracture offers repair / crown, while an appearance discussion offers veneers. Supporting-teeth, implant assessment and remaining-structure fields default to not assessed. Unfavorable entered findings block the related guided preview. This is a bounded preview filter, not an automatic diagnosis or clinical eligibility system. Full dentures, multi-site implant frameworks and arbitrary patient-specific reconstruction are not implemented; implant comparison explicitly covers the first site only.

XAF amounts are illustrative sample fees, not researched Cameroon market rates. Users can edit each rate and explicitly mark them reviewed for their practice. Changing a rate invalidates that confirmation. The itemized current-plan quote counts bridge supporting crowns plus pontics, implant + abutment separately from the crown, and a PAP/flexible base plus each replacement tooth. Optional consultation, imaging allowance, provisional units and percentage discount are explicit inputs. Prospective option-card totals exclude these extras/discounts and do not become the current quote until actual geometry is built. No automatic tax, extraction, graft or unlisted treatment cost is added. Print / PDF uses a local summary dialog; the browser chooses the print destination.

Saved plans preserve the context, fee catalog, confirmation, extras and discount in an optional validated version-1 field, retaining compatibility with older plans. Plan import validates fees before modifying the scene. Fee edits, negative/nonfinite bounds, option switching, geometry replacement, totals, clinical inputs and reopen are covered by automated tests.

Presentation mode requests fullscreen on the studio element, with a focused 3D layout and Bridge 46, Fracture 11 and PAP demo shortcuts. Fullscreen is browser-dependent. The available Sites API/docs expose no branding-removal control; no platform DOM is hidden, authentication is retained, and host-badge visibility was not verified. The hosted audience stays owner-only. Test the exact event device/browser, projection, language, comparison slider and fullscreen before the session; these checks cannot substitute for live GPU testing.

Validation for 0.6: 50 automated tests plus static bindings/import/link checks. Live browser/GPU, fullscreen host-badge behavior and print rendering remain unverified in this environment.


## SERP-ZING consultation and rendering (0.8)

The visible application, report, exported images, saved-plan filename and favicon now use the name SERP-ZING supplied by the user for Dr Zing's commissioned software. Existing Site identity, private audience, saved-plan format and local preference keys remain compatible. This branding does not claim institutional endorsement or clinical validation.

The original procedural softbox environment adds broad, controlled reflections without a third-party HDR image. Enamel uses an independent optical UV channel to vary transmission and thickness from cervix to incisal/occlusal edge; source UVs and positions are retained. Local concavity adds a bounded (at most 7.5% enamel / 4.5% tissue) surface-shading modulation. This is visual relief, not a disease/defect indicator or a measured contact/occlusion calculation. The relief scale is based on RMS radius, so rigid placement and uniform unit changes preserve its appearance. Optical textures are shared and cached. The repair shader retains intact enamel optical properties in the preserved region and blends toward the restorative material at the interface.

Acrylic and flexible bases have a separate polished resin finish, distinct from gingiva and metal. The sheen control now updates sample gingiva and existing appliance bases. Colored or textured imported patient scans retain their materials; these procedural optical changes apply to sample geometry and constructed restorations.

The key shadow camera follows model bounds. Fine uses 2048 shadow maps; optional Ultra requests up to 4096, capped to the device's texture capability, with a 2.5 maximum pixel ratio. Balanced disables shadows and caps pixel ratio at 1.25. These settings change visual presentation only. No extra scan downloads, online rendering API or paid service were introduced.

The consultation form adds blank clinician-entered goals, uncertainties, rationale and treatment stages, organised into four groups. Reports include these when entered. Older note records normalise missing fields to blank on reopening. FR/EN switching preserves entered content. No diagnosis, drug instructions, automatic practitioner scoring or Cameroonian treatment reference was added in this visual update.

Validation: 69 automated tests, plus syntax, DOM bindings, links/imports, retained Site identity and diff checks. The production consultation component was browser-checked in isolation with explicitly fictional demo data (FR/EN, retained notes, report text and 360,000 XAF illustrative three-unit bridge total). The temporary fixture is excluded from deployment. This managed browser could not create WebGL, so final GPU appearance, device performance and native print pagination remain unverified. Patient-specific margins, internal fit, segmentation, occlusion, bone clearance and surgical/manufacturing validation remain outside the implemented visual workflow.


## Phone-first consultation (0.9)

`index.html` is the photo workspace. Face and intraoral photos can be selected from files or taken through the device camera chooser (`capture=user` / `capture=environment`, where supported). Images are resized locally (maximum long edge 1800 px), and only clinician-traced areas are changed. The shade edit retains the original pixel brightness variation; contour edits can sample enamel texture from that same photo. Neither edit estimates depth or transfers geometry between views. Viewport expansion and pan/zoom are independent of WebGL. A report includes the available original and simulated views, clinician notes and a manually entered FCFA estimate. Case JSON export intentionally includes the photos, and no patient photo is persisted automatically or sent to a server.

The gallery lists the three existing licensed reference meshes with mesh-derived WebP thumbnails; render them using `scripts/render-model-thumbs.py`. Links open a specific model in `studio.html`, which retains the earlier 3D workflow, enlarged viewer and zoom buttons. The 3D route is optional for photo consultation. The sample phone pair is fictional AI-generated imagery with an illustrative shade adjustment and contour patch; it is not patient data or a clinical outcome.

## Guided camera and upper-arch photo (0.10)

The photo studio accepts a front smile, intraoral close-up and optional upper-arch mirror photo. Live camera capture requests the front camera for the smile and rear camera for the mouth and arch; the phone photo picker is a fallback. The preview supports rotation and horizontal flip. Darkness, clipped highlights and low detail are heuristic prompts to review a still, not validation of dental coverage or shade. The camera stops after capture, on closing, and when leaving a live view.

Use a dental photography mirror with trained staff and the phone outside the mouth. Confirm the reflected orientation. Accepted views are included in the local case and report. Case JSON v2 adds the upper view; old v1 cases still open. This is 2D documentation; the 3D studio still uses its own imported scans or reference models.

## Phone-to-report walkthrough (0.11)

The photo studio has shortcuts for capture, comparison and the patient summary. The fictional consultation shows a clearly marked example amount in FCFA. In the guided camera, the separate practice option uses the licensed rendered upper model and simulates a dark frame so staff can see the retake prompt. A practice image cannot be saved to the case and does not start the camera. Moving to the next real capture waits for an explicit camera start. The 3D studio remains separate.


## Focused bridge 46 study

The private case-study.html route isolates one three-unit ceramic bridge for detailed review: before/after comparison, oblique/gumline/occlusal views, isolated and lifted inspection, FR/EN, PNG export and optional live 3D. The photo home page links to this study. The original uncolored research scan is unchanged; the focused teaching model reconstructs cervical contours, missing gingiva and schematic supporting-tooth preparations. These changes are explicitly labelled and are not clinical fit or CAD validation. Runtime images are rendered from the same compressed mesh used by the interactive viewer. Reproduction instructions and verification limits are in docs/BRIDGE_STUDY.md.

## Photo crown colour and light (0.22)

Front crown and veneer previews on a photo are now tinted from the neighbouring teeth at seven heights between the gum and the biting edge (lightness, red-green and yellow-blue), not from one small square. On the fictional demo photo the old preview crown was lighter and less yellow than its neighbours, its light ran the wrong way along the tooth, its biting edge faded out so the old chipped edge showed through, and its gum end took a cool tint. The pipeline now follows the neighbours' gradient, keeps highlights, softens only the gum end. The demo crown keeps its original size and position (the geometry numbers in phone.mjs are unchanged from main): its outline overlaps the old preview's outline by 96 %, and its biting edge now ends about 4 % lower because it is crisp instead of faded out. On that one fictional photograph the crown's colour difference to the left central incisor fell from 3.58 to 0.52 (CIEDE2000). These are measurements on a fictional image, not on patients. On 957 public photographs the new matching is not more accurate than the earlier one (docs/CALIBRATION.md, section 6), and a crown re-tint takes about 80 to 90 ms in Node on a two-core sandbox, against about 49 ms before. Ten unit tests in tests/crown-colour.test.mjs cover the colour maths and the edge treatment. The 3D view was not touched and was not tested on a real GPU.

## Broken-tooth repair (0.23)

The photo studio can now rebuild only the broken part of a chipped front tooth. It replaces an earlier idea, a drawn crown laid over the whole tooth, which looked pasted on and changed more of the tooth than the damage. The new engine edits the real photograph: the dentist taps the start of the break, the corner tip and the end of the break, and `dist/assets/edge-repair.mjs` paints the missing corner from the same tooth's own enamel (colour, edge tone, grain), with a rounded edge, and leaves every other pixel alone. Case files are version 4 and keep the three taps; version 1 to 3 files still open.

An automatic version (two taps on the gum line, completing the outline by mirror symmetry) was built first and measured on 106 simulated breaks in public photographs: it was good in 3 % of the cases and wrong in 30 %, so it is not offered in the app. It stays in the code with its tests.

The by-hand engine went through several versions on the same benchmark: a flat fill, a version with plane shading and mirrored texture (worse colour and a few changes far from the break), and the shipped one, which keeps the flat base but measures the edge tone and the grain from the tooth. Method, numbers and limits: `docs/BROKEN_TOOTH_REPAIR.md`. The benchmark photographs and scripts are not in the repository.

Checks: 132 automated tests (22 for the repair, 1 for the saved taps) and a browser run on the web app and both offline files (demo, three taps, saving the case, reopening it, FR/EN). The browser run found one bug, now fixed: the status line said "no repair on this photo" for a case that opened with a repair, because it read the result before it had been computed. The offline Studio edition also logs three blocked-image messages for gallery pictures that are not inlined in that file; they were there before this change.

Known leftovers: a step of a pixel or two where the new edge meets the old one, a faint trace of the old break line, and a tiny dark speck at the gum end, visible only when zoomed in. Not tested on real chipped teeth, molars or tilted teeth.

Tried and dropped: moving the first and last tap onto the real outline automatically (looking across the outline a little behind each end and snapping to where the enamel stops). On the 106 simulated breaks, with taps that were already exact, it moved 45 to 49 % of the ends and made 37 to 41 % of them worse; on shaky taps it improved and worsened about the same number. The outline found from colour alone is not reliable enough, so the engine takes the taps as given and the app relies on the person zooming in before tapping.

## Missing tooth from the matching tooth, and direct handling of the photo

Added the missing-tooth tool (`docs/MISSING_TOOTH.md`) with a fictional demo. Repair marks can be dragged after the repair. The photo can be moved with one finger and zoomed with two while a tool is active, and both tools are available in the expanded view. Exported cases are now version 5; versions 1 to 4 still open.

## Treatment steps

Added scaling, composite and crown steps on the patient photo (`docs/TREATMENT_STEPS.md`), a step bar, step pictures in the report and a fictional demo. Copying a damaged matching tooth also copied its damage; these steps use healthy enamel from the app's own fictional photo instead. Exported cases are now version 6; versions 1 to 5 still open.

## Bridge, partial denture and safer scaling

Added a bridge or removable partial denture over several upper teeth (three taps, four handles). Scaling now refuses views without gum, ignores beard, lips and the empty mouth, and no longer touches deep stains far from the gum: stress tests had shown it whitening a cavity and grooves on molars seen from above. Exported cases are now version 7; versions 1 to 6 still open. The denture base now takes the colour of the gum beside it, complete dentures were added, and a finder lists possible treatments from the teeth the dentist marks. New bridge and denture teeth looked pasted on: too dark and yellow, outlined in grey, mirrored, and lit from another photo. They now borrow the surface, shade and light of the patient's own teeth.

## Automatic scan

One press now finds the teeth and draws every possible treatment. A 1 MB network trained on the public Dentalai photos runs on the device; gum is rebuilt from pieces of real gum instead of averages, which looked blurred. Exported cases are now version 8; versions 1 to 7 still open.

## Hidden-tooth test, smile makeover, whitening, lower teeth

**The test.** On the public test photos accepted by the scan, one healthy front tooth is painted out (gum colour above, dark below). The app must notice it and draw it again; the drawing is compared with the real tooth. The finder network never trained on these photos, but the drawing rules were adjusted while looking at this test, so the numbers are a little flattering.

| | Upper, before | Upper, now | Lower (new) |
|---|---|---|---|
| Teeth hidden | 113 | 113 | 105 |
| Seen and redrawn | 106 | 105 | 98 |
| Right tooth number | 94 % | 94 % | 95 % |
| Exactly one tooth drawn in the space | 78 % | 80 % | 85 % |
| Overlap with the real tooth (median) | 75 % | 79 % | 73 % |
| Shade error (median) | 3.8 | 3.1 | 4.3 |

"Seen" counts a gap or a broken tooth marked at the right place. Shade error is the colour distance (CIELAB) between the drawn and the real tooth, only for patients whose left and right tooth look alike; those two real teeth differ by 2.5 (upper) and 3.0 (lower).

What changed: a new single tooth takes its height and, when it is a good model, its outline from the matching tooth on the other side, and its shade from the closest teeth. A space gets two teeth only when it is clearly wide enough. Gum is no longer painted in the dark beside the last tooth.

**Smile makeover.** A first version drew six new teeth: flat, grey, lumpy. It was dropped. The shipped one stretches the patient's own tooth surface to the new edge. It was judged by eye on about 30 public photos; there is no measured score, because no photo shows the real result.

**Known weaknesses.** One in five redrawn upper spaces still gets a wrong number of teeth. Gum above a complete denture can look flat. A wrong tooth number can put the makeover on the wrong teeth: check the chart first.
