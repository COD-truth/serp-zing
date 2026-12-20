# Calibration: comparing the simulation with the real result

The "After" picture in SERP-ZING is a prediction. Calibration measures how far that prediction is from the patient's real mouth after treatment, so that changes to the colour matching, sizing and gum line are guided by measured differences and not by opinion.

What it measures, per case:

- **Colour.** CIEDE2000 (ΔE00) between the simulated tooth and the real tooth, plus the signed L\*, a\*, b\* offsets (is the simulation too light, too red, too yellow?). Published dental thresholds (Paravina et al., 2015): 0.8 is about the smallest difference a viewer notices, 1.8 is about the limit clinicians accept.
- **Size.** Tooth width relative to the distance between its two neighbours, so it does not depend on how far the camera was.
- **Gum line.** How far the tooth's gum margin sits from the line through its neighbours' margins, in tooth widths.

What it does **not** measure: fit, occlusion, function, or whether the treatment plan was right. A good score means the preview looked like the result, not that the result was good.

## 1. Before the first photograph: consent and privacy

- Get written consent from each patient for using their photographs to calibrate software. It is separate from treatment consent, in a language the patient reads easily, and says that they can withdraw. Cameroon's Law 2024/017 on personal data applies; this document is not legal advice, so have Dr. Zing confirm what the clinic and the faculty require, especially if results will appear in a thesis or paper.
- Frame the photographs on the mouth. Faces and eyes are not needed.
- Name each case with an anonymous code (`c01`, `c02`, ...). Keep the list that links codes to patients on paper or on the clinic's own system, never in the case folder and never in this repository.
- Do not send patient photographs through chat apps, cloud drives or AI tools that the consent does not cover.
- Case folders live in `calibration/cases/` on a clinic computer. Git ignores everything there and `scripts/check-repo-hygiene.mjs` refuses it, so it cannot reach GitHub by accident. See `CONTRIBUTING.md`.

## 2. Protocol: about ten paired cases

Choose cases with one restored unit (a crown, veneer or one bridge unit) and a **natural, unrestored tooth on each side**. The neighbours are the reference. Ten cases is enough to find large errors, such as a simulation that is always too light. It is too few to prove that a change of a few tenths of ΔE00 is real.

For each case:

1. **Before photo**, as the app is normally used.
2. **Simulation.** In the app, show the "After" view and take a lossless screenshot of the photograph area only (PNG). This is `sim.png`. The app has no button for exporting the preview picture yet.
3. **After photo.** Once the final restoration is in place and the gum has settled (agree the interval with Dr. Zing), photograph the same view with the same phone, distance and angle, in the same light, **without flash**. Put a **grey card or a shade tab** in the frame, in the same plane as the teeth, in this photo and in the before photo. It lets the tool remove differences in white balance and exposure between the two photographs.
4. **Mark both pictures** with `tools/marks-picker.html` (section 4).
5. **Run the tool** (section 5).

### Protocole en bref (français)

1. Un cas = une unité restaurée avec une dent naturelle de chaque côté. Code anonyme (`c01`, `c02`...), jamais le nom du patient.
2. Consentement écrit du patient pour l'utilisation de ses photos à des fins de calibration. Cadrer sur la bouche, pas le visage.
3. Même téléphone, même distance, même angle, même lumière, **sans flash**, avant et après. Carte grise ou teinte de référence dans le champ, dans le plan des dents.
4. Capture d'écran sans perte de la vue « After » de l'application = `sim.png`. Photo réelle après traitement = `after.jpg`.
5. Placer les points sur les deux images avec `tools/marks-picker.html` (fonctionne hors ligne : la photo reste sur l'appareil).
6. Les dossiers restent sur l'ordinateur du cabinet, dans `calibration/cases/`. Rien n'est envoyé sur GitHub.

## 3. Folder layout

```
calibration/cases/c01/
  sim.png            screenshot of the app's After view
  after.jpg          real photograph after treatment
  before.jpg         optional
  sim.marks.json     made with tools/marks-picker.html
  after.marks.json   made with tools/marks-picker.html
```

Image formats: PNG, JPEG or WebP. Phone photographs are read with their EXIF rotation applied, as a browser does. A case with a missing photo or marks file is listed as skipped, with the reason.

## 4. Marking the photographs

Open `tools/marks-picker.html` in a browser. It works offline: the photograph is read on your device and nothing is sent anywhere. Choose the photograph, choose its type (`sim` or `after`), click the points in the order shown, check them, and press Save. It downloads `sim.marks.json` or `after.marks.json`; put that file in the case folder next to its photograph. Prompts are in French and English.

| Mark | Where to click |
| --- | --- |
| `tooth` | Centre of the tooth being checked |
| `left`, `right` | Centre of the neighbouring tooth on the left and on the right of the photo |
| `edge_a`, `edge_b` | Left and right edge of the checked tooth, at its widest |
| `gum` | Gum margin at the checked tooth |
| `left_gum`, `right_gum` | Gum margin at the left and the right neighbour |
| `grey` (optional) | A flat, evenly lit part of the grey card or shade tab |

Mark the simulation and the real photograph in the same way. Marks are stored as fractions of the image size, and the tool refuses a marks file whose image size does not match the photograph.

## 5. Running it

```sh
pip install numpy pillow
python3 scripts/calibrate-cases.py --label baseline
```

`--label` keeps the run in `calibration/runs/baseline/cases.csv` (also ignored by Git). After changing something in the app and making new simulations of the same cases:

```sh
python3 scripts/calibrate-cases.py --label shade-tweak --compare baseline
```

`python3 scripts/calibrate-cases.py --selftest` checks the tool's own arithmetic on synthetic pictures and needs no patient data.

### Reading the report

- **Colour** is the headline: the median ΔE00 with its middle half, the share of cases within 1.8 and within 0.8, and, from five cases up, a 95 % bootstrap interval for the median. "Average offset" tells you which way the simulation is wrong. A positive L\* means it is too light, a positive a\* too red, a positive b\* too yellow.
- **Tuning and held-out cases.** About 30 % of cases are set aside, chosen from the case code, so a case never moves between groups when others are added. With only ten cases the code can put anywhere from none to several in the held-out group: the report prints how many are in each, and `--holdout 40` raises the share. Adjust the app while looking at the tuning cases only, then read the held-out line to see whether the improvement carries over. If it improves on tuning cases and not on held-out ones, you have fitted noise.
- **Size** and **gum line** are signed and unsigned medians. A positive size error means the simulated tooth is too wide. A positive gum error means the simulated margin sits lower in the photograph than the real one.
- **`--compare`** lists the change in ΔE00 for each case and the median change for each group. A change that moves most cases the same way is more believable than a small move in the median alone.

### Grey-card correction

If both photographs of a case have a usable `grey` mark, the tool rescales each photograph's channels, in linear light, so that the grey patch becomes neutral before the tooth colours are compared. A patch is usable when its median colour is neither too dark nor too bright (every channel between 40 and 230). Without the correction, the colour error includes any difference in white balance or exposure between the real photograph and the app's screen. If only one of the two photographs has a usable patch, the case is scored without correction and a note says so. Cases with and without correction are scored side by side, and the CSV has a `grey_applied` column, so mark `grey` on all cases or on none, or the colour numbers are not comparable.

## 6. A first baseline, from public photographs

> **Later change (December 2026).** The table below was measured on the colour matching as it was then, and it was not re-measured with the new code, so read it as describing the earlier version. Afterwards the matching for front crown and veneer previews was rebuilt: it now reads the neighbouring teeth at seven heights between the gum and the biting edge and matches the whole crown to their lightness, red-green and yellow-blue gradients, where before it used one small square. A repeat on 957 teeth in 129 photographs of the same public set, reading the real tooth in a different way, gave medians of 5.64 for copying the neighbour, 5.44 for the earlier matching and 5.65 for the new one (CIEDE2000 against the real tooth). Per tooth the new matching is 0.19 higher than the earlier one (95 % interval 0.10 to 0.29, resampling whole photographs) and 0.15 higher than copying the neighbour (0.08 to 0.20). Those medians cannot be compared with the table below because the real tooth is read differently. So the rebuild did not improve measured colour accuracy on this set and is about 0.2 behind the earlier matching. Its purpose is the look of the preview (the crown no longer comes out lighter and less yellow than its neighbours, with its light running the wrong way along the tooth), which this number cannot judge. The clinic cases in sections 2 to 5 are the check that matters.

Before any clinic cases exist, the app's own colour code (`readEnamelReference` and `adaptEnamelPixels` in `dist/assets/enamel-photo.mjs`, run unmodified in Node on the shipped crown sprites at the default natural shade) was tried on a public set of intraoral photographs with tooth outlines. It is not part of this repository and not from this clinic's patients; it is caries-heavy and mixes cameras. For each of 920 teeth in 124 photographs, the tooth's neighbours were read the way the app reads them (a small square at each neighbour's centre, sized from the tooth's width), the app adapted its sprite to that reading, and the sprite's colour, read back with the same reader, was compared with the real tooth, read with the same square rule at its own centre. Decayed areas were left out of the real tooth's reading. On-screen blending and shadows are not included.

CIEDE2000 against the real tooth, median with a 95 % interval that resamples whole photographs (lower is better; 1.8 is the acceptable limit):

| Colour source | All teeth (920) | Two neighbours (704) | One neighbour (216) |
| --- | --- | --- | --- |
| Fixed sprite shade, no matching | 10.52 (10.00 to 11.15) | 10.06 (9.47 to 10.67) | 12.44 (11.69 to 13.25) |
| Neighbour reading copied as the tooth colour | 4.77 (4.21 to 5.34) | 4.26 (3.88 to 4.85) | 6.87 (6.20 to 7.87) |
| The app's matching (anterior crown sprite) | 4.78 (4.23 to 5.19) | 4.24 (3.88 to 4.85) | 7.12 (5.95 to 8.24) |

The other crown sprite is within 0.15 of these rows in every column. Teeth within 1.8: 0 to 1 % with the fixed shade, 10 % with the copied neighbour reading, 9 % with the app's matching. The photographs held 1,138 usable tooth outlines; 1,011 had a neighbour inside the image and enough enamel to read, and of those 54 were left out because the app could not read a neighbour and 37 more because the tooth's own centre square was unreadable.

What this says:

- Matching from the neighbours cuts the colour error roughly in half compared with a fixed shade. That is worth having.
- The app's damping and clamps cost nothing measurable compared with copying the neighbour reading: per tooth, the app's error minus the copy's has a median of −0.08 (95 % interval −0.19 to +0.05). Retuning those constants would gain little on this evidence. Removing the average offset did not help either (median 4.88 against 4.78).
- Even a straight copy from two neighbours leaves a median of 4.26 here, and only about one tooth in ten is within 1.8. A neighbour is a different tooth, natural shade varies along the arch, and these photographs come from mixed cameras with no colour reference in the frame. A grey card or shade tab in the frame is the one thing the neighbours cannot supply, which is why the protocol in section 2 asks for it.

What it does not say: these are natural teeth compared with their neighbours, not delivered crowns compared with a preview, so they test the matching idea and not this app's accuracy for your patients. An earlier version of the check that read whole teeth, not small squares, gave a similar median (3.8 for the two nearest teeth, interval 3.5 to 4.3). This was a one-off analysis; its scripts are not part of this repository, and the clinic cases in sections 2 to 5 are the repeatable measurement.

## 7. What the numbers can and cannot tell you

- Ten consented cases show whether the preview is roughly right. They are not a clinical validation and are not a basis for claims to other clinics or in marketing.
- The tool compares photographs. A screenshot of a phone screen and a photograph of a mouth differ in ways that no grey card removes completely, so treat a floor of about one ΔE00 as measurement noise until you have repeated photographs of one unchanged tooth to measure it.
- Teeth change colour as they dry and across the day. Photograph all teeth wet, at a similar time, with the lips retracted the same way.
- Fine-tuning an image model on your own pairs only makes sense with at least a hundred well-photographed, consented pairs. Until then, change the app's matching rules in small steps and re-measure.
