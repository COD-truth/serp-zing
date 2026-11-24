# SERP-ZING · ProsthoSmile

Private dental consultation and visual simulation MVP commissioned for Dr Zing Salomon. The source includes the phone photo studio, optional 3D scan studio, demonstration assets, rendering tools, tests and standalone offline photo edition.

**Current scope:** visual patient communication. Patient-specific prosthesis fit, automatic diagnosis and manufacturing-ready dental CAD are not implemented. Phone photographs support 2D previews; they do not become measured intraoral scans.

## Focused bridge 46 case

Open `dist/case-study.html` through the static server below. This new single-case study provides ceramic A2 before/after comparison, oblique/gumline/occlusal views, bridge-only and lifted inspection, FR/EN, PNG export and optional interactive 3D. Cervical contours, missing gingiva and supporting-tooth preparations are explicitly illustrative reconstructions. The original research scan remains unchanged. See `docs/BRIDGE_STUDY.md` for reproduction and verification limits.

## Run locally

Requires Python 3 to serve the existing files. No install or build is needed for the application.

```sh
git clone https://github.com/COD-truth/serp-zing.git
cd serp-zing
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Open `http://localhost:8080` for photos or `http://localhost:8080/studio.html` for 3D. Camera permissions depend on the device/browser; live camera access requires a secure context. The native photo picker remains available. Interactive 3D requires WebGL; the known bridge demo has an image inspection fallback.

To use the standalone photo edition, download `offline/SERP-ZING_Studio_Photo_Hors_Ligne.html` and open it in a browser. It contains its own scripts and images and has network connections disabled. It includes photo previews and bridge demonstration inspection, rather than the interactive 3D scan studio. Some phones require opening downloaded HTML in a browser instead of their file previewer.

## What works now

- French/English phone photo capture or import, front/intraoral/upper-arch views, original-versus-preview comparison and local case/report export.
- Manually placed visual crown, bridge, implant, veneer, composite, PAP and flexible-partial previews. Photo restorations use mesh-derived transparent renders with adjustable anchors and enamel matching.
- 3D STL/PLY/OBJ/GLB import, licensed reference scans and restoration geometry, tooth selection, material/shade controls, manual placement and saved plans.
- A known missing-46 demonstration with supports 45 and 47, a connected three-unit bridge, and in-place/lifted/cross-section inspection. The lifted image is an explanatory exploded view.
- Editable illustrative FCFA estimates and clinician-entered consultation notes/reports. Defaults are example fees, not a Cameroon price survey.
- Local processing: no paid image-generation API or server-side patient storage in this implementation. Exported cases can contain photographs and clinical notes; handle them accordingly.

The bridge ridge adaptation is specific to the labelled demonstration scan. Photo placement and imported-scan alignment are manual. Sample shape, gingival contact, shade and occlusion are illustrative and have not been clinically validated.

## Code map

| Location | Purpose |
| --- | --- |
| `dist/index.html`, `dist/assets/phone.mjs` | Photo studio and application controls |
| `dist/assets/guided-camera.mjs`, `capture-core.mjs` | Capture and image-review prompts |
| `dist/assets/photo-prosthesis.mjs`, `photo-mesh-sprites.mjs`, `enamel-photo.mjs` | Restoration overlays and enamel matching |
| `dist/studio.html`, `dist/assets/app.mjs` | Interactive Three.js scan studio |
| `dist/assets/repair.mjs`, `crown.mjs`, `prosthesis.mjs`, `bridge-ridge.mjs` | Restoration and demonstration geometry |
| `dist/assets/planning.mjs`, `planner-ui.mjs`, `consultation.mjs` | Options, estimates, notes and reports |
| `dist/assets/bridge-inspection.mjs` | Shared in-place, lifted and section inspection |
| `scripts/` | Scan preparation, mesh export, rendering and offline packaging |
| `tests/` | Geometry, workflow, capture, case validation and static checks |
| `offline/` | Downloadable standalone photo application |
| `reference/` | Original ProsthoSmile prototype |
| `history/` | Recoverable original Sites Git history |
| `docs/DEVELOPMENT_HISTORY.md` | Earlier implementation notes and limitations |
| `docs/ROADMAP.md` | Proposed clinic workflow; explicitly not implemented |

The UI uses HTML/CSS and JavaScript ES modules with vendored Three.js. Asset preparation uses Python and Node.js; the photo rendering script uses Blender. Runtime assets are checked in, so Blender is not needed to run the app.

## Validate

Use Node.js 20 or newer. The project has no npm dependencies to install.

```sh
npm test
node tests/static-check.mjs
```

Latest verification: 88 automated tests passed. Tests cover state, geometry and workflows; they do not establish clinical accuracy or real-device GPU appearance. Final WebGL rendering still needs verification on presentation devices.

Rebuild the standalone photo edition with Python 3:

```sh
python3 scripts/build-offline.py
```

## Assets and access

See `dist/assets/ATTRIBUTION.md`, `dist/assets/credits.html` and `dist/assets/vendor/LICENSE.txt` for source and third-party terms. Demonstration photographs are fictional generated imagery; research scans have their own attribution. This repository does not grant new rights over third-party assets.

This GitHub repository and the deployed Site remain private. GitHub is a source backup; pushing here does not automatically redeploy the Site. `.openai/hosting.json` identifies the existing private deployment and must not be reused to register an unrelated Site.

This synchronization copies deployed source commit `0db6b6a993c8667c421f0d3d614cf3d5297749be` without changing its runtime files. Repository documentation, the portable offline builder, the offline output and the history bundle are included separately. The broader clinic workspace discussed in the project conversation is a roadmap, not a shipped feature set or an institutional endorsement.
