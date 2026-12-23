# Missing tooth: a copy of the patient's own matching tooth

`dist/assets/tooth-copy.mjs` fills a gap in a photo with the matching tooth from the other side of the mouth. It runs on the device, offline, with no AI service and no cost per picture.

## Use

1. **Add the missing tooth**, then tap both edges of the gap at the gum line and the middle of the matching tooth.
2. Drag the tooth to move it. Adjust width, height and brightness; switch the mirror or the gum border off if needed.
3. Repeat for other gaps (up to 8). A tooth already added, or a repaired one, can serve as the matching tooth of the next gap.

It can also cover a badly broken or stained tooth with its healthy twin.

## How it works

- The width of the gap gives the scale. The outline of the matching tooth is the closed path around its middle that follows the strongest edges without crossing gum or dark lines.
- The tooth is mirrored, scaled to the gap and placed on the gum line. A thin border of the gum around its neck comes with it.
- If no clear tooth is found under the third tap, nothing is drawn and the reason is shown.

## What was measured

Public Dentalai intraoral photos (CC BY 4.0, not stored here) with hand-drawn tooth outlines: 21 photos, a pair of neighbouring twin front teeth in each, each tooth copied onto the other (42 runs), with taps moved at random to imitate a finger. The pairs were chosen by eye and the teeth were present, so these are not real gaps.

| | |
|---|---|
| Runs that drew a tooth | 40 of 42 (both refusals on one pink, low-quality photo) |
| Outline of the matching tooth overlaps the hand-drawn one by 85 % or more | 37 of 42 |
| Median overlap between the placed copy and the real tooth, before any adjustment | 85 % and 90 % in the two halves of the set |

Matching the brightness automatically from the neighbouring teeth was tried and gave no clear gain, so brightness is a slider.

## Limits

- It needs a healthy matching tooth, seen from the front. With most teeth missing there is nothing to copy.
- Defects of the matching tooth (chips, stains, glare) are copied too.
- A long gap, a strong side view, or a lower tooth hidden behind the upper ones will need adjusting or will look wrong.
- It has not been tested on photographs of real extraction or avulsion sites.
- The picture shows a possible appearance. It is not a prosthesis design, and the gum border is not a prediction of healing. A dentist checks every picture before a patient sees it.

The demo photo with a gap (`dist/assets/demo-gap.webp`) is the fictional demo photo with tooth 21 painted out.
