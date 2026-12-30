# Treatment steps: scaling, composite, crown

`dist/assets/treatment.mjs` shows a patient each step on their own photo: today, after scaling, after fillings, after crowns or veneers. It runs on the device, offline, with no AI service.

## Use

1. In **Treatment steps**, tick **Scaling** if wanted and set its effect.
2. Press **Treat a tooth**, choose the tooth (13 to 23) and the treatment, then tap the middle of the neck at the gum and the middle of the biting edge.
3. Drag the four dots to fit the tooth, or the tooth to move it.
4. Move through the steps with the buttons under the photo. The report prints every step.

## How it works

- Enamel texture and tooth shapes come from three healthy teeth of the app's own fictional photo (11, 12, 13), mirrored for the left side. No patient or AI-service picture is used.
- **Scaling** removes tartar and rebuilds the surface under it inwards from the clean enamel at its border, so no seam shows. Natural yellow is not treated as tartar: the colour is only evened a little over all teeth, and the tooth keeps its own light and shine. A yellow root stays a root; gum is not made to grow back.
- A photo cannot tell brown tartar from brown decay. At the necks of lower teeth brown is taken as tartar. Next to a dark cavity in an upper tooth it is left as possible decay. **Correct the scaling** reverses either choice with one tap, and the dentist should check both.
- The neck of a filled or crowned tooth sits behind the gum edge, with the soft shadow of the gum on it.
- **Composite** covers only what is dark, brown, blue-grey or missing inside the marked outline, and takes the light and colour of the healthy part of the same tooth.
- **Crown** covers the whole tooth, in the enamel colour of the teeth beside it. Healthy gum stays as photographed.

## Bridge or removable partial denture

1. Press **Bridge / denture**. Choose the first tooth, the last tooth and the type.
2. Tap three points: one end at the gum, the other end at the gum, then where the biting edge should be in the middle.
3. Drag the four dots to fit, or drag the teeth to move everything. Brightness and, for a denture, the height of the pink base can be changed.

The teeth are drawn together on one gum curve and one biting edge, in the patient's enamel colour, with natural width differences between centrals, laterals and canines. What is left of old teeth inside the span is replaced by gum or dark mouth, taken from around it. A partial denture adds a pink base and two wire clasps, drawn only where a neighbouring tooth is there to hold them.

The pink base takes its colour from the patient's own gum beside it.

The new teeth of a bridge or denture take their surface from a healthy, separate upper tooth of the same patient when the photo shows one; its stains are evened out. Without one, the light of the app's own fictional teeth is used in the patient's colour and contrast, which looks a little less natural.

## Which treatments are possible? (automatic)

1. Add a front photo with the lips held back, then press **Scan the photo**.
2. A small neural network on the device outlines the teeth. Simple rules then separate upper from lower teeth, guess the numbers, and mark gaps and broken teeth.
3. Each possible treatment is drawn as its own picture: implants, small bridge, short bridge, long bridge, partial denture, complete denture.
4. **Check the teeth found.** Tap a tooth to correct it. If the numbers of one side are wrong, move that side. The pictures are drawn again.

Old teeth are replaced by real pieces of the patient's own gum (nearest-patch filling, `fill.mjs`), new teeth stand in the gaps that were found, and teeth outside the treatment are not touched. A photo from above, from the side, too far away or unclear is refused rather than guessed.

The list never ranks or chooses. No root-surface rule (Ante's law) is used: a published critical summary of a systematic review (PubMed 17594371) found no scientific evidence that requires it. X-rays, gum probing, mobility, the bite and the patient's wishes decide. How well the scan works is written in `tools/teeth-net/README.md`.

### Lower teeth, new smile, whitening

- **Lower teeth** scans the lower row of the same photo, with numbers 31 to 47. One row at a time.
- **Smile makeover (veneers)** appears when the upper front teeth are all there and stand in one row. The patient's own teeth are reshaped, not redrawn: the gum line stays, the biting edges of the four incisors come onto one curve, small gaps close, chips fill up, the shade becomes even. Canines only change shade. Crowded or high teeth are not straightened, so the makeover is not offered for them.
- **Whitening** changes only the shade of enamel. Crowns and fillings do not get lighter in real life; the picture cannot tell them apart.
- **Shade**: natural, lighter or very light, for both. These steps are for discussion and are not a shade guide.

Without a scan, teeth can still be marked by hand and a bridge or denture placed with three taps.

## When scaling holds back

- **No gum visible** (molars seen from above): nothing is changed, because a cavity cannot be told from a stain there.
- **Few teeth found** (wide-open mouth): the app asks for a closer front photo.
- Only areas near the gum on recognised teeth are cleaned. Where tartar filled the space between two teeth, a dark space can appear once it is gone.

## Limits

- Checked by eye on one real public photo with severe decay and on the fictional demo. There is no measured accuracy, and no dentist has reviewed the results yet.
- Decay and gum are recognised relative to the gum and enamel colour of each photo. This was checked on one light and one darker gum; heavily pigmented (brown or black) gum has not been tested.
- Scaling and tartar removal cover all visible teeth. Fillings and crowns: upper front teeth only, seen from the front. Lower and back teeth are not included.
- The clean surface under a deposit is estimated from the enamel nearby. Because brown at lower necks is removed automatically, **real decay there can be hidden in the scaling picture**: compare with the original photo. The picture does not predict gum healing, recession, or how much stain comes off.
- It cannot tell whether a tooth can be kept, or whether it needs a filling, root treatment, crown or extraction. The dentist decides and sets each tooth.
- The pictures show a possible appearance. A dentist checks every one before a patient sees it.

`dist/assets/demo-plan.webp` is the fictional demo photo with deposits, decay and a gap painted on.
- Bridge and denture: upper teeth 16 to 26, front view; back teeth are simplified shapes. It is a picture, not a design: it does not check the bite, the strength of the supporting teeth, bone, or where clasps should really go. Checked by eye on one real public photo.
