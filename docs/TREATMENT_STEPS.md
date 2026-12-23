# Treatment steps: scaling, composite, crown

`dist/assets/treatment.mjs` shows a patient each step on their own photo: today, after scaling, after fillings, after crowns or veneers. It runs on the device, offline, with no AI service.

## Use

1. In **Treatment steps**, tick **Scaling** if wanted and set its effect.
2. Press **Treat a tooth**, choose the tooth (13 to 23) and the treatment, then tap the middle of the neck at the gum and the middle of the biting edge.
3. Drag the four dots to fit the tooth, or the tooth to move it.
4. Move through the steps with the buttons under the photo. The report prints every step.

## How it works

- Enamel texture and tooth shapes come from three healthy teeth of the app's own fictional photo (11, 12, 13), mirrored for the left side. No patient or AI-service picture is used.
- **Scaling** takes deposits off: their colour, relief and edges are removed and the clean enamel around them is continued underneath. Brown tissue touching a dark cavity is left, because a photo cannot tell tartar from decay there. If it is tartar, press **Remove leftover tartar** and tap it.
- The neck of a filled or crowned tooth sits behind the gum edge, with the soft shadow of the gum on it.
- **Composite** covers only what is dark, brown, blue-grey or missing inside the marked outline, and takes the light and colour of the healthy part of the same tooth.
- **Crown** covers the whole tooth, in the enamel colour of the teeth beside it. Healthy gum stays as photographed.

## Limits

- Checked by eye on one real public photo with severe decay and on the fictional demo. There is no measured accuracy, and no dentist has reviewed the results yet.
- Decay and gum are recognised relative to the gum and enamel colour of each photo. This was checked on one light and one darker gum; heavily pigmented (brown or black) gum has not been tested.
- Scaling and tartar removal cover all visible teeth. Fillings and crowns: upper front teeth only, seen from the front. Lower and back teeth are not included.
- The clean surface under a deposit is estimated from the enamel nearby. It does not predict gum healing, recession, or how much stain comes off.
- It cannot tell whether a tooth can be kept, or whether it needs a filling, root treatment, crown or extraction. The dentist decides and sets each tooth.
- The pictures show a possible appearance. A dentist checks every one before a patient sees it.

`dist/assets/demo-plan.webp` is the fictional demo photo with deposits, decay and a gap painted on.
