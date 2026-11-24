# Focused bridge 46 teaching case

Open case-study.html from the existing private Site or serve dist through a local static server. The photo home page links to this case.

This deliberately limited case replaces missing 46 with a visual three-unit bridge supported by 45 and 47. The Poseidon3D 000099 geometry supplies tooth positions and occlusal reference anatomy. The source JSON is unchanged. The teaching model reconstructs cervical contours and missing gingiva, adds closed pontic geometry, hollow visual retainer shells, connectors and schematic prepared supporting teeth. These are illustrative exterior/cavity shapes, not clinically fitted preparations or manufacturing data.

The page offers before/after comparison, oblique/gumline/occlusal views, isolated and lifted bridge inspection, FR/EN, an enlarged view and PNG export. It has one fixed illustrative ceramic A2 option. The underlying 3D meshes can be manipulated on WebGL-capable devices. Computed images remain available if WebGL is unavailable; the interface identifies the current mode.

Reproduce with Node.js, Blender 4+ and Python with Pillow:

    node scripts/build-bridge-study.mjs
    blender -b -t 8 -P scripts/render-bridge-study.py -- after-hero-A2 after-gumline-A2 after-top-A2 before-hero-A2 before-gumline-A2 before-top-A2 isolated-hero-A2 isolated-gumline-A2 isolated-top-A2 lifted-hero-A2 lifted-gumline-A2 lifted-top-A2
    python3 scripts/pack-bridge-study.py

Intermediate PNGs and per-image metadata go to the ignored tmp directory. Each runtime image is packaged only if its recorded geometry hash matches model.json.gz. The interactive route loads the same compressed mesh asset on demand. There is no image-generation API at runtime.

Tests verify attribution, missing-site identity, crown/retainer surface closure, prepared-core containment, sampled pontic-to-teaching-ridge separation and all twelve image/model hash associations. Software checks are not clinical validation. Final GPU rendering must be checked on the actual presentation device.
