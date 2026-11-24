# ProsthoSmile sample geometry

## Scanned typodont (upper and lower arch)
Geometry by **Luo Meng (UMP-45)**, Dental Scan: Mesh Processing & Registration (Showcase).
Source: https://github.com/UMP-45/dental-scan-geometry
Pinned commit: 757df2ab4c83b8093fe10e281bdf1bb0fab80e46
Licensed **Creative Commons Attribution 4.0 International**, https://creativecommons.org/licenses/by/4.0/.

The author states all meshes are their own scanner captures of a commercial plastic dental typodont and contain no patient data. The data license is stated in the README; the MIT root LICENSE covers the analysis code separately.

Changes: quadric decimation, support-slab crop, rigid coordinate rotation, 0.001 mm rounding, and manual approximate visual tooth masks/FDI assignment. Original data has no color. Enamel and gingiva appearance shown by ProsthoSmile is simulated. Visual masks are not clinical segmentation. Crown geometry is derived from mirrored reference tooth anatomy with approximate dimension fitting and editable vertex deformations. Demo damage is simulated. Edge repair derives a continuous exterior surface from known intact demo anatomy, preserves the healthy portion, and applies weighted material shading to the added region. No preparation or internal fit is calculated.

## Prosthesis components and procedural appearance (0.4)
All added connectors, denture bases/flanges, clasps, frameworks and rests are generated locally by application geometry code. Replacement teeth reuse the attributed CC BY 4.0 typodont regions above. Enamel/tissue gradients and microtextures are procedural. No third-party product mesh, texture, reference image or diagram is included. Component-category references are linked in `credits.html`. Valplast-style is a generic visual description with no affiliation or certified material claim.


## Poseidon3D bridge case (0.5)
Tibor Kubik and Michal Spanel (2024), *LMVSegRNN and Poseidon3D: Addressing Challenging Teeth Segmentation Cases in 3D Dental Surface Orthodontic Scans*, Bioengineering 11(10):1014. https://doi.org/10.3390/bioengineering11101014
Dataset: https://zenodo.org/records/15608906 — **CC BY 4.0**, https://creativecommons.org/licenses/by/4.0/. Primary license evidence: the record API metadata.license.id=cc-by-4.0.

`bridge-scan.json` derives from original `data/000099/000099_MODEL_mandible.stl` and its author-supplied QUADRANT_NUMBERING per-face FDI annotation. This is a different, publicly released intraoral research scan with 46 absent between existing45 and 47;38 is also absent distally. No source tooth was removed. Exact-coordinate welding, rigid orientation/translation and0.0001mm rounding were applied; face order and labels are retained. The separate46 reference is mirrored from measured 36, aligned/width-fitted to the gap and closed with a generated basal surface. It is restoration geometry, not captured missing anatomy. No gingiva was generated. Enamel/gingival colors and finish are simulated because the source is uncolored. This preview is neither author-endorsed nor clinically validated.

`bridge-source.json` retains source member names, hashes, verifiedZIP memberCRC32 and primary license evidence. The archiveMD5 was published by the source but not independently verified: only selected members were retrieved. `scripts/prepare-bridge-case.py` regenerates the display asset from the originalSTL and annotation with Python+NumPy, disallowing pickle globals.


## Photo demonstration and gallery (0.9)
`demo-phone.webp` is an original fictional image pair generated with OpenAI image generation for this software demonstration. Prompt: photorealistic two-panel phone capture of a fictional adult Cameroonian woman's frontal smile and intraoral view with a small incisal chip; no real patient, text or logos. The application crops each panel locally and applies a hand-defined visual edit. `model-{upper,lower,bridge}.webp` are orthographic thumbnail renders of the attributed original display meshes above, with simulated surface colors; the same CC BY 4.0 attribution applies.

## Photo prosthesis renders

`photo-models/` contains offline rasterizations of existing SERP-ZING meshes. Bridge and posterior crown use the Poseidon3D assets above (including the derived replacement tooth 46); the partial dentures, clasps and veneer use the attributed typodont and project-generated structures. The cervical cuts, appearances and mesh projection are illustrative. Source mesh export, rendering and packaging are in `scripts/*photo-preview-meshes*`.

The layered enamel variants and the parametric anterior crown were created for SERP-ZING. The displayed models are illustrative.

The cheek-side ridge comparison (`ridge-before.webp`, `ridge-after.webp`) uses the same attributed Poseidon3D scan. The before view preserves the measured missing-46 site. In the after view, the existing replacement template is adapted visually along the ridge, with the source scan and support geometry unchanged. Source export is in `scripts/export-bridge-ridge-preview.mjs`; lighting and view are in `scripts/render-photo-preview-meshes.py`.


## Focused bridge 46 teaching study

The assets in bridge-study/ are explicitly reconstructed teaching models derived from the same CC BY 4.0 Poseidon3D 000099 source above, by Tibor Kubik and Michal Spanel. Source tooth positions and occlusal reference anatomy are retained as inputs. The original bridge-scan.json remains unchanged. Cervical surfaces are regularized, the pontic underside is refined, and a smooth gingival segment, hollow visual retainer shells, connectors and schematic prepared supporting teeth are generated for illustration. The reconstructed tissue and preparation shapes are not measured patient anatomy. This study does not establish internal fit, clinical margins, contact, occlusion, safety or manufacturing suitability.

The twelve computed views and the interactive viewer use the same bridge-study/model.json.gz mesh. Per-image source hashes are retained in bridge-study/views.json. Materials, colors and lights are simulated; no clinical photograph or patient shade is represented. Build, render and packaging scripts are included in scripts/; see docs/BRIDGE_STUDY.md.
