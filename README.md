# SERP-ZING · ProsthoSmile

Dental consultation and visual simulation MVP commissioned for Dr Zing Salomon. The source includes the phone photo studio, optional 3D scan studio, demonstration assets, rendering tools, tests and standalone offline photo edition.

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

For the whole app in one file, open `offline/SERP-ZING_Complet_Hors_Ligne.html` in Chrome. It bundles the photo studio, the bridge case study and the 3D studio, and the links between them work inside the file. To run the app from the folder instead, double-click `LANCER-WINDOWS.bat` (Windows) or run `lancer-mac-linux.sh` (Mac, Linux). They serve `dist/` on `http://localhost:8080` and need Python or Node. On a computer with only Node, the Windows launcher downloads the small `serve` package the first time, which needs internet.

## What works now

- French/English phone photo capture or import, front/intraoral/upper-arch views, original-versus-preview comparison and local case/report export.
- Manually placed visual crown, bridge, implant, veneer, composite, PAP and flexible-partial previews. Photo restorations use mesh-derived transparent renders with adjustable anchors and enamel matching. For front crowns and veneers the matching follows the neighbouring teeth's colour and light from gum to biting edge, so the preview does not look pasted on; this is checked by eye and by unit tests, and has not been measured on clinic cases (see `docs/CALIBRATION.md`, section 6).
- **Broken-tooth repair.** The dentist taps three points on a chipped front tooth (where the break starts, the corner tip, where it ends) and the studio rebuilds only the missing corner on the real photograph, from the same tooth's own enamel, with a rounded edge. Nothing else in the photo changes and no crown is drawn. It is not automatic: a first automatic version (two taps on the gum line) was measured and dropped because it was right too rarely. On 106 simulated breaks in public photographs the rebuilt part was about 4 to 6 ΔE00 from the real tooth where the broken photo was 16 to 38, and 9 in 100 runs on held-out teeth were refused; it has not been tested on real chipped teeth, and a dentist must check every picture. Numbers, method and limits: `docs/BROKEN_TOOTH_REPAIR.md`.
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
| `dist/assets/edge-repair.mjs` | Broken-tooth repair: rebuilds only the missing corner of a tooth in a photo from three taps (see `docs/BROKEN_TOOTH_REPAIR.md`) |
| `dist/studio.html`, `dist/assets/app.mjs` | Interactive Three.js scan studio |
| `dist/assets/repair.mjs`, `crown.mjs`, `prosthesis.mjs`, `bridge-ridge.mjs` | Restoration and demonstration geometry |
| `dist/assets/planning.mjs`, `planner-ui.mjs`, `consultation.mjs` | Options, estimates, notes and reports |
| `dist/assets/bridge-inspection.mjs` | Shared in-place, lifted and section inspection |
| `scripts/` | Scan preparation, mesh export, rendering and offline packaging |
| `scripts/build-single.mjs` | Builds the complete one-file offline edition (needs esbuild in the folder given as its first argument) |
| `LANCER-WINDOWS.bat`, `lancer-mac-linux.sh` | Launchers that serve `dist/` on localhost:8080 and open the app |
| `scripts/calibrate-cases.py` | Measures the app's simulated tooth against the real after photo (colour, size, gum line) |
| `scripts/check-repo-hygiene.mjs`, `.githooks/pre-commit` | Refuses patient photos, exported cases and credentials before they are committed |
| `tools/marks-picker.html` | Offline page for marking teeth on a photo; writes the marks files the calibration tool reads |
| `calibration/cases/` | Where consented, anonymised calibration cases are kept on a clinic computer; never committed |
| `tests/` | Geometry, workflow, capture, case validation, calibration and repository-hygiene checks |
| `docs/MISSING_TOOTH.md` | How the missing-tooth tool works, what was measured and its limits |
| `docs/TREATMENT_STEPS.md` | Scaling, composite and crown steps: use, method and limits |
| `offline/` | Downloadable standalone editions: photo only, and the complete one-file edition |
| `reference/` | Original ProsthoSmile prototype |
| `history/` | Recoverable original Sites Git history |
| `docs/DEVELOPMENT_HISTORY.md` | Earlier implementation notes and limitations |
| `docs/ROADMAP.md` | Proposed clinic workflow; explicitly not implemented |
| `docs/CALIBRATION.md` | How to compare the simulation with real after photos, and what that does and does not show |
| `CONTRIBUTING.md` | Branch and pull-request rules, the patient-data rule, installing the commit hook |

The UI uses HTML/CSS and JavaScript ES modules with vendored Three.js. Asset preparation uses Python and Node.js; the photo rendering script uses Blender. Runtime assets are checked in, so Blender is not needed to run the app.

## Validate

Use Node.js 20 or newer. The project has no npm dependencies to install.

```sh
npm test
node tests/static-check.mjs
```

Latest verification: 158 automated tests passed, and the broken-tooth demo and the three-tap flow were run in a real browser on the web app and on both offline files. Tests cover state, geometry, workflows, the calibration tool's arithmetic and the repository's patient-data guard; they do not establish clinical accuracy or real-device GPU appearance. Final WebGL rendering still needs verification on presentation devices.

The calibration tool needs Python 3 with numpy and Pillow; its tests skip themselves when those are missing.

```sh
node scripts/check-repo-hygiene.mjs        # no patient data or credentials in tracked files
python3 scripts/calibrate-cases.py --selftest
```

## Calibration and patient data

How close the preview colour, size and gum line come to the real result is measured, not assumed: `docs/CALIBRATION.md` describes the protocol (about ten consented, anonymised cases, with a grey card in frame) and how to read the report. Until real cases have been measured, the colour match is a visual aid and nothing more.

Patient photographs, exported case files (`serp-zing-dossier-photo*.json`), scans and keys must never be committed to this repository. `.gitignore` blocks them, `scripts/check-repo-hygiene.mjs` checks every tracked file, and `.githooks/pre-commit` runs the same check before each commit. Turn the hook on once per clone with `git config core.hooksPath .githooks`. See `CONTRIBUTING.md`. Cameroon's Law 2024/017 on personal data applies to clinic photographs; this repository is not legal advice.

Rebuild the standalone photo edition with Python 3:

```sh
python3 scripts/build-offline.py
```

## Assets and access

See `dist/assets/ATTRIBUTION.md`, `dist/assets/credits.html` and `dist/assets/vendor/LICENSE.txt` for source and third-party terms. Demonstration photographs are fictional generated imagery; research scans have their own attribution. This repository does not grant new rights over third-party assets.

This GitHub repository is public: everything committed here is visible to anyone, so no patient photographs, exported cases, scans, keys or tokens may ever be committed (see "Calibration and patient data"). No open-source licence is granted by this repository. Hosting is separate from the source. A Vercel project (`serp-zing`) and a Netlify site (`serpzing`) are both connected to this repository, and each builds a preview for every pull request. Both served the repository root, which has no `index.html`, so their addresses answered 404; `vercel.json` and `netlify.toml` now tell each of them to serve the `dist/` folder. Whether a merge to `main` also updates each main address depends on the production branch set in that dashboard, so check it there instead of assuming. `.openai/hosting.json` identifies the original hosted deployment and must not be reused to register an unrelated Site.

This synchronization copies deployed source commit `0db6b6a993c8667c421f0d3d614cf3d5297749be` without changing its runtime files. Repository documentation, the portable offline builder, the offline output and the history bundle are included separately. The broader clinic workspace discussed in the project conversation is a roadmap, not a shipped feature set or an institutional endorsement.

## Credits

Tooth finder trained on the [Dentalai](https://datasetninja.com/dentalai) photos (CC BY 4.0), starting from MobileNetV3-small weights of [timm](https://github.com/huggingface/pytorch-image-models) (Apache-2.0). See `tools/teeth-net/README.md`.
