# The tooth-finding network

`dist/assets/teeth-net.bin` (1 MB) and `teeth-net.json` hold a small network that outlines teeth and decay on a photo. It runs in the browser in plain JavaScript (`dist/assets/tooth-finder.mjs`), without any server.

- Encoder: MobileNetV3-small from `timm` (`mobilenetv3_small_100.lamb_in1k`, Apache-2.0), light decoder, input 384 × 288, weights stored as 8-bit numbers.
- Training photos: [Dentalai](https://datasetninja.com/dentalai), 2,495 photos, **CC BY 4.0**. The photos are not in this repository and must not be added to it.
- 1,813 photos for training, 250 for the test. 39 test photos had a look-alike in the training set; those were removed from training.

## Measured on the 250 test photos (29 December 2026)

| | |
|---|---|
| Overlap with hand-drawn tooth area | 88 % |
| Overlap with hand-drawn decay | 57 % |
| Photos accepted by the scan, lower teeth (30 December) | 125 |
| Photos accepted by the scan | 123 (the others: views from above, side views, far away, or unsure) |
| Teeth found one by one on accepted photos | 82 % (1,128 of 1,381); 18 % of the outlines drawn are not one whole tooth |

Tooth numbers and the marks "weak" and "missing" have **not** been measured: the photos carry no numbers. Looking through the results, healthy side teeth are sometimes marked weak, and numbers can be one off. Skin tones, gum pigmentation and phone cameras common in Cameroon have not been tested. Children's teeth are not supported.

Files: `prepare.py`, `train_stage1.py` (written for a 288 × 216 version of `prepare.py`), `train_stage2.py`, `export.py`, `measure.mjs`. Paths are those of the machine used.
