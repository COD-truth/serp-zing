# Broken-tooth repair (0.23)

When a front tooth has a chipped corner, the photo studio can show the tooth with only the missing part rebuilt. The rest of the photograph is not touched, and no crown is drawn on top. The rebuilt part is taken from the same tooth's own enamel: its colour, its brightness near the edge and its fine grain.

It is a visual aid for a consultation. It is not a diagnosis, a measurement or a promise of what a restoration will look like, and a dentist must look at every picture before it is shown to a patient.

## How to use it

1. Open the mouth photo, then press **Draw the missing edge** (*Dessiner le bord manquant*).
2. Tap three points on the photo, in this order:
   1. the tooth edge **where the break starts**,
   2. the **tip of the corner**, where the corner should be,
   3. the tooth edge **where the break ends**.
3. The app rebuilds the missing corner. **Undo the repair** puts the photo back. Compare before and after with the slider.

The demo button (*Démo dent cassée*) does the same thing on the fictional demo photo with three taps already placed. A saved case keeps the three taps (case file version 4), so reopening it rebuilds the same picture.

If the picture is not good, tap the three points again. A small error in the taps (a few pixels) changes the result a little; a large one gives a different corner.

## What it does, step by step

Everything is in `dist/assets/edge-repair.mjs` (function `repairByEdge`). It is plain JavaScript with no model, no network and no randomness: the same photo and the same taps always give the same pixels.

1. The first and third taps are the two ends of the break on the tooth's intact outline. The second tap is the corner tip. A smooth curve through the three points is the new edge, so the corner comes back **rounded**, in the shape the dentist indicated, not as a square block.
2. It measures the enamel colour just inside the break and checks that the taps really are on a tooth (a tap on gum or in the dark mouth is refused).
3. It collects the intact enamel pixels that are connected to the break and uses them as the known colour around the missing part. Dark leftovers of the break and the brown line along the old chip edge are painted over as part of the missing part.
4. The new part gets the base colour of the enamel by the break, a slightly darker or more translucent tone near the new edge when the intact edge beside the break shows one (measured on both sides of the break), and fine grain copied from the enamel just inside the break (strong edges and highlights are not copied).
5. Its border is anti-aliased and feathered into the old pixels. Nothing farther than a short distance from the break is changed (a test checks this).

It refuses, with a sentence in French and English, when the three taps are too close or too far from a plausible corner (`edge-invalid`), when they are not on a tooth (`tap-off-tooth`), or when it cannot find a missing part (`no-defect`, for example on a whole tooth, or on a chip that is almost the colour of enamel).

## Measured on public photographs

The test photographs are the public Dentalai intraoral photo set (CC BY 4.0). They are **not** stored in this repository. For 106 front teeth, a corner was cut out of the intact photograph and replaced by a simulated break (a dark hole with a thin brown rim), three different breaks per tooth. The three taps were worked out from the true outline of the tooth and then moved by random amounts to imitate a finger: none (`exact`), 3 % of the length of the break (`j1` and `j2`, two different draws) and 6 % (`j3`). That makes 424 runs. The rebuilt picture was compared with the intact photograph.

Numbers below are medians. Colour error is CIEDE2000 (ΔE00) over the area of the simulated break; "before" is the same area with no repair. Shape error is the share of the tooth that the rebuilt outline gets wrong near the break; "before" is the broken tooth, and the outline can only be measured to about 0.023 to 0.026 even on the intact photograph, so values near that are as good as this measurement can show.

The 106 teeth were split in two. Settings were tuned on 60 of them. The other 46 ("held-out") were not used for tuning.

| Taps | Teeth | Rebuilt (not refused) | Colour error after / before | Shape error after / before |
|---|---|---|---|---|
| held-out, exact | 46 | 91 % | 5.54 / 37.5 | 0.023 / 0.091 |
| held-out, 3 % jitter (two draws) | 46 | 91 % | 5.70 and 5.96 / 37.5 | 0.026 and 0.026 / 0.091 |
| held-out, 6 % jitter | 46 | 91 % | 6.35 / 37.5 | 0.031 / 0.091 |
| tuning half, exact | 60 | 78 % | 4.41 / 19.5 | 0.024 / 0.077 |
| tuning half, 3 % jitter (two draws) | 60 | 83 % and 78 % | 4.84 and 4.78 / 16.3 and 19.5 | 0.029 and 0.027 / 0.077 |
| tuning half, 6 % jitter | 60 | 75 % | 4.92 / 22.3 | 0.029 / 0.078 |

What these say, and what they do not:

- The rebuilt corner is much closer to the real tooth than the broken photo (colour error about 4 to 6 against about 16 to 38), and the outline is close to the true one. In the 357 runs that were not refused, nothing was changed far from the break except in one tuning run (75 changed pixels, a dark tooth in a dark mouth).
- A colour error of 4 to 6 is a **small but visible** difference from the real tooth. It is much larger than the 0.8 to 1.8 thresholds quoted for a colour match (see `docs/CALIBRATION.md`), partly because this compares every pixel, including fine detail that a smooth reconstruction cannot copy. It does not mean the picture looks wrong; it means it is not a perfect copy.
- Compared with the first by-hand version (flat colour fill), the colour error is lower in 68 % of the runs both versions handled (80 % of the held-out runs, 57 % of the tuning ones), by 0.55 in the median, and the outline is a little better. Per case it can be worse: on the tuning half the 90th percentile of the colour error is higher than in the first version.
- **67 of the 424 runs were refused** (66 `no-defect`, 1 `edge-invalid`). They are mostly teeth where the simulated break is nearly the colour of enamel, so the engine cannot see what is missing. A refusal is the safe answer: it shows the original photo.
- The breaks are **simulated** on photographs of real teeth, and the taps come from the true outline, not from a real dentist's hand. This has not been tested on real chipped teeth, on a phone camera in a clinic, or on molars. Dark or very low-contrast photographs are the weakest.
- 46 and 60 teeth are small samples; the second digit of these numbers should not be trusted.

## The automatic two-tap mode is not offered

An earlier version found the missing part with two taps on the gum line and filled it by mirroring the neighbouring half of the tooth. It is still in the code (`repairBrokenTooth`, with its tests) but the app does not call it. On the same kind of simulated breaks it accepted 33 % of the cases and was good in 3 %. In 30 % of the cases it accepted a result that was wrong, and on 38 % of the intact photographs it "repaired" a tooth that had nothing wrong. So **the repair does not work automatically on every tooth**: the three taps by a person are what make it reliable, and a dentist's check is what makes it safe to show.

## Limits to remember

- Front teeth seen from the front, with a corner or part of the biting edge missing. A chip that takes away most of the tooth, a tooth that is tilted or rotated, a tooth that overlaps its neighbour, and molars were not tested.
- The photo must show the tooth edge and a few millimetres of its neighbours. A break shorter than about 24 pixels in the photo is refused.
- Small leftovers can remain: a step of a pixel or two where the new edge meets the old one, a faint trace of the old break line, a tiny dark speck at the gum end. They are visible when zoomed in.
- Tap exactly on the outline, and zoom in first. A first and last tap that lie two or three pixels off the real outline leave a small step at that end. Moving the two end taps onto the outline automatically was tried and dropped: on taps that were already exact it moved nearly half of the ends and made about four in ten of them worse, and on shaky taps it helped about as often as it hurt.
- Shine, reflections and surface texture are copied from the tooth itself and are not invented, so a repaired corner can look smoother than the tooth around it.
- All processing is in the browser. The photograph does not leave the device. A saved case file contains the photo and the three taps: keep it as patient data.

## Files

| File | Purpose |
|---|---|
| `dist/assets/edge-repair.mjs` | The engine (`repairByEdge` by hand, `repairBrokenTooth` automatic and not offered). No imports. |
| `dist/assets/phone.mjs` | The three-tap flow, the demo, saving and reopening the taps. |
| `dist/assets/photo-core.mjs` | `validateRepair` and the case file (version 4). |
| `tests/edge-repair-hand.test.mjs`, `tests/edge-repair.test.mjs`, `tests/edge-repair-demo.test.mjs`, `tests/edge-repair-scene.mjs` | 22 tests on a drawn scene and on the fictional demo photo. |
