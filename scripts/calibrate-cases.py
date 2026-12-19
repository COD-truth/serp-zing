#!/usr/bin/env python3
"""Compare SERP-ZING simulations with the real "after" photographs of the same patients.

  python3 scripts/calibrate-cases.py                    score every case in calibration/cases/
  python3 scripts/calibrate-cases.py --label baseline   keep the run in calibration/runs/baseline/
  python3 scripts/calibrate-cases.py --compare baseline show what changed against that earlier run
  python3 scripts/calibrate-cases.py --selftest         check the maths on synthetic images (no patient data)

Each case is a folder with sim.<png|jpg|webp>, after.<...>, sim.marks.json and after.marks.json
(make the marks files with tools/marks-picker.html). The protocol is in docs/CALIBRATION.md.

What is measured, per case:
  colour     CIEDE2000 between the simulated tooth and the real tooth, plus the signed L*, a*, b* offsets.
             The tooth colour is read the way the app reads a neighbouring tooth (readEnamelReference in
             dist/assets/enamel-photo.mjs): it ignores gum, dark gaps and glare.
  size       tooth width relative to the distance between its two neighbours (independent of camera distance).
  gum line   how far the tooth's gum margin sits from the line through its neighbours' margins, in tooth widths.

Needs Python 3.9+, numpy and Pillow:  pip install numpy pillow
"""
import argparse
import csv
import json
import math
import sys
import tempfile
import zlib
from pathlib import Path

try:
    import numpy as np
    from PIL import Image, ImageDraw, ImageOps
except ImportError:
    sys.exit('This tool needs numpy and Pillow. Install them with:  pip install numpy pillow')

ROOT = Path(__file__).resolve().parents[1]
REQUIRED_MARKS = ('tooth', 'left', 'right', 'edge_a', 'edge_b', 'gum', 'left_gum', 'right_gum')
IMAGE_SUFFIXES = ('.png', '.jpg', '.jpeg', '.webp')
ACCEPTABLE_DE = 1.8  # CIEDE2000 acceptability limit used throughout the docs
PERCEPTIBLE_DE = 0.8
PATCH_FRACTION = 0.35  # sampling square, as a fraction of the tooth width
HOLDOUT_PERCENT = 30


# ---------------------------------------------------------------- colour maths
_D65 = np.array([0.95047, 1.0, 1.08883])
_SRGB_TO_XYZ = np.array([[0.4124564, 0.3575761, 0.1804375],
                         [0.2126729, 0.7151522, 0.0721750],
                         [0.0193339, 0.1191920, 0.9503041]])


def srgb_to_lab(rgb):
    """sRGB (0-255, any leading shape, last axis 3) to CIE L*a*b*, D65 white."""
    c = np.asarray(rgb, dtype=float) / 255.0
    linear = np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
    t = (linear @ _SRGB_TO_XYZ.T) / _D65
    f = np.where(t > 216 / 24389, np.cbrt(t), (24389 / 27 * t + 16) / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], axis=-1)


def delta_e_2000(lab1, lab2):
    """CIEDE2000 colour difference (Sharma, Wu and Dalal 2005), kL = kC = kH = 1."""
    L1, a1, b1 = np.moveaxis(np.asarray(lab1, dtype=float), -1, 0)
    L2, a2, b2 = np.moveaxis(np.asarray(lab2, dtype=float), -1, 0)
    with np.errstate(invalid='ignore', divide='ignore'):
        c_bar = (np.hypot(a1, b1) + np.hypot(a2, b2)) / 2
        g = 0.5 * (1 - np.sqrt(c_bar ** 7 / (c_bar ** 7 + 25.0 ** 7)))
        a1p, a2p = (1 + g) * a1, (1 + g) * a2
        c1p, c2p = np.hypot(a1p, b1), np.hypot(a2p, b2)
        h1p = np.degrees(np.arctan2(b1, a1p)) % 360
        h2p = np.degrees(np.arctan2(b2, a2p)) % 360
        dh = h2p - h1p
        dh = np.where(dh > 180, dh - 360, np.where(dh < -180, dh + 360, dh))
        dh = np.where(c1p * c2p == 0, 0.0, dh)
        d_l, d_c = L2 - L1, c2p - c1p
        d_h = 2 * np.sqrt(c1p * c2p) * np.sin(np.radians(dh) / 2)
        l_bar, c_bar_p = (L1 + L2) / 2, (c1p + c2p) / 2
        h_sum, h_diff = h1p + h2p, np.abs(h1p - h2p)
        h_bar = np.where(c1p * c2p == 0, h_sum,
                         np.where(h_diff <= 180, h_sum / 2, np.where(h_sum < 360, (h_sum + 360) / 2, (h_sum - 360) / 2)))
        t = (1 - 0.17 * np.cos(np.radians(h_bar - 30)) + 0.24 * np.cos(np.radians(2 * h_bar))
             + 0.32 * np.cos(np.radians(3 * h_bar + 6)) - 0.20 * np.cos(np.radians(4 * h_bar - 63)))
        d_theta = 30 * np.exp(-(((h_bar - 275) / 25) ** 2))
        r_c = 2 * np.sqrt(c_bar_p ** 7 / (c_bar_p ** 7 + 25.0 ** 7))
        s_l = 1 + 0.015 * (l_bar - 50) ** 2 / np.sqrt(20 + (l_bar - 50) ** 2)
        s_c, s_h = 1 + 0.045 * c_bar_p, 1 + 0.015 * c_bar_p * t
        r_t = -np.sin(np.radians(2 * d_theta)) * r_c
        x, y = d_c / s_c, d_h / s_h
        return np.sqrt((d_l / s_l) ** 2 + x ** 2 + y ** 2 + r_t * x * y)


# ------------------------------------------------- the app's enamel estimator
def _quantile(sorted_values, q):
    """Same index rule as enamelQuantile() in enamel-photo.mjs (Math.round rounds halves up)."""
    return sorted_values[int(math.floor((len(sorted_values) - 1) * q + 0.5))]


def read_enamel_reference(pixels):
    """Port of readEnamelReference() in dist/assets/enamel-photo.mjs for opaque pixels (N x 3).

    Returns {'y','rg','gb','contrast'} or None when too little enamel is visible. tests/calibration.test.mjs
    runs both versions on the same random patches, so a change to the JavaScript fails the test until
    this port follows it.
    """
    p = np.asarray(pixels, dtype=float).reshape(-1, 3)
    r, g, b = p[:, 0], p[:, 1], p[:, 2]
    y, rg, gb = 0.2126 * r + 0.7152 * g + 0.0722 * b, r - g, g - b
    drop = (y < 80) | (y > 244) | (rg > 61) | (rg < -9) | (gb > 62) | (gb < -9) | (rg + gb > 115) | (rg > gb * 1.7 + 17)
    keep = ~drop
    count = int(keep.sum())
    if count < 16 or count < len(p) * 0.16:
        return None
    ys, rgs, gbs = np.sort(y[keep]), np.sort(rg[keep]), np.sort(gb[keep])
    return {'y': float(_quantile(ys, 0.54)), 'rg': float(_quantile(rgs, 0.5)), 'gb': float(_quantile(gbs, 0.5)),
            'contrast': float(_quantile(ys, 0.9) - _quantile(ys, 0.15))}


def reference_to_rgb(ref):
    """Invert y = .2126 r + .7152 g + .0722 b, rg = r - g, gb = g - b (exact, the weights sum to 1)."""
    g = ref['y'] - 0.2126 * ref['rg'] + 0.0722 * ref['gb']
    return np.clip(np.array([g + ref['rg'], g, g - ref['gb']]), 0, 255)


def reference_lab(ref, gain=None):
    rgb = reference_to_rgb(ref)
    if gain is not None:
        rgb = _apply_gain(rgb, gain)
    return srgb_to_lab(rgb)


def _to_linear(c):
    c = np.asarray(c, dtype=float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _from_linear(v):
    v = np.clip(v, 0, 1)
    return 255.0 * np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)


def _apply_gain(rgb, gain):
    return np.clip(_from_linear(_to_linear(rgb) * gain), 0, 255)


def grey_gain(grey_rgb):
    """Per-channel gain (in linear light) that turns the measured grey patch neutral, keeping its brightness."""
    linear = _to_linear(grey_rgb)
    return linear.mean() / np.maximum(linear, 1e-6)


# -------------------------------------------------------------------- images
def find_image(folder, stem):
    for suffix in IMAGE_SUFFIXES:
        for candidate in (folder / (stem + suffix), folder / (stem + suffix.upper())):
            if candidate.is_file():
                return candidate
    return None


def load_image(path):
    """Upright RGB pixels. Phone photos carry an orientation flag, which browsers apply and so must we."""
    with Image.open(path) as im:
        return np.asarray(ImageOps.exif_transpose(im).convert('RGB'))


def load_marks(path, image_shape):
    data = json.loads(Path(path).read_text(encoding='utf-8'))
    marks = data.get('marks') if isinstance(data, dict) else None
    if not isinstance(marks, dict):
        raise ValueError('no "marks" object')
    missing = [k for k in REQUIRED_MARKS if k not in marks]
    if missing:
        raise ValueError('missing marks: ' + ', '.join(missing))
    out = {}
    for key, point in marks.items():
        if (not isinstance(point, (list, tuple)) or len(point) != 2
                or not all(isinstance(v, (int, float)) and 0 <= v <= 1 for v in point)):
            raise ValueError('mark "%s" must be [x, y] between 0 and 1' % key)
        out[key] = (float(point[0]), float(point[1]))
    size = data.get('image') or {}
    h, w = image_shape[:2]
    if size.get('width') and size.get('height') and (int(size['width']), int(size['height'])) != (w, h):
        raise ValueError('the marks were made on a %sx%s image but this file is %dx%d (rotated or resized?)'
                         % (size['width'], size['height'], w, h))
    return out


def _px(point, shape):
    h, w = shape[:2]
    return np.array([point[0] * w, point[1] * h])


def _patch(img, point, side):
    h, w = img.shape[:2]
    cx, cy = _px(point, img.shape)
    x0, x1 = int(max(0, round(cx - side / 2))), int(min(w, round(cx + side / 2)))
    y0, y1 = int(max(0, round(cy - side / 2))), int(min(h, round(cy + side / 2)))
    return img[y0:y1, x0:x1].reshape(-1, 3)


def measure(img, marks):
    """Everything the harness needs from one photograph."""
    shape = img.shape
    width = float(np.linalg.norm(_px(marks['edge_a'], shape) - _px(marks['edge_b'], shape)))
    if width < 8:
        raise ValueError('the two tooth-edge marks are less than 8 pixels apart')
    side = max(5, int(round(PATCH_FRACTION * width)))
    refs = {name: read_enamel_reference(_patch(img, marks[name], side)) for name in ('tooth', 'left', 'right')}
    grey = None
    if 'grey' in marks:
        pixels = _patch(img, marks['grey'], side)
        rgb = np.median(pixels, axis=0)
        if 40 <= rgb.min() and rgb.max() <= 230:
            grey = rgb
    neighbours = np.linalg.norm(_px(marks['left'], shape) - _px(marks['right'], shape))
    left_gum, right_gum, gum = (_px(marks[k], shape) for k in ('left_gum', 'right_gum', 'gum'))
    line = right_gum - left_gum
    if np.linalg.norm(line) < 8:
        raise ValueError('the two neighbour gum marks are less than 8 pixels apart')
    direction = line / np.linalg.norm(line)
    offset = direction[0] * (gum - left_gum)[1] - direction[1] * (gum - left_gum)[0]  # + = lower in the photo
    return {'refs': refs, 'grey': grey, 'width_px': width, 'width_ratio': width / neighbours, 'gum_offset': float(offset / width)}


def _neighbour_lab(meas, gain=None):
    labs = [reference_lab(meas['refs'][k], gain) for k in ('left', 'right') if meas['refs'][k]]
    return np.mean(labs, axis=0) if labs else None


def score_case(sim, after):
    """Metrics for one case from two measure() results."""
    row = {'colour_ok': False, 'grey_applied': False, 'notes': []}
    gains = (None, None)
    if sim['grey'] is not None and after['grey'] is not None:
        gains, row['grey_applied'] = (grey_gain(sim['grey']), grey_gain(after['grey'])), True
    elif (sim['grey'] is None) != (after['grey'] is None):
        row['notes'].append('grey mark used on one photo only: colours not normalised')
    for label, meas in (('sim', sim), ('after', after)):
        if meas['refs']['tooth'] is None:
            row['notes'].append('no enamel found at the tooth mark on the %s photo' % label)
    if sim['refs']['tooth'] is not None and after['refs']['tooth'] is not None:
        lab_sim, lab_after = reference_lab(sim['refs']['tooth'], gains[0]), reference_lab(after['refs']['tooth'], gains[1])
        row.update(colour_ok=True, dE00=float(delta_e_2000(lab_sim, lab_after)),
                   dL=float(lab_sim[0] - lab_after[0]), da=float(lab_sim[1] - lab_after[1]), db=float(lab_sim[2] - lab_after[2]))
        for label, meas, lab, gain in (('sim', sim, lab_sim, gains[0]), ('after', after, lab_after, gains[1])):
            nb = _neighbour_lab(meas, gain)
            row[label + '_vs_neighbours_dE00'] = float(delta_e_2000(lab, nb)) if nb is not None else float('nan')
    row.update(width_ratio_sim=sim['width_ratio'], width_ratio_after=after['width_ratio'],
               size_error_pct=100 * (sim['width_ratio'] / after['width_ratio'] - 1),
               gum_offset_sim=sim['gum_offset'], gum_offset_after=after['gum_offset'],
               gum_error=sim['gum_offset'] - after['gum_offset'])
    return row


# ------------------------------------------------------------------ the run
def case_group(case_id, holdout_percent=HOLDOUT_PERCENT):
    """Stable split: a case keeps its group when other cases are added or removed."""
    return 'holdout' if zlib.crc32(case_id.encode('utf-8')) % 100 < holdout_percent else 'tune'


def load_cases(cases_dir, holdout_percent=HOLDOUT_PERCENT):
    rows, skipped = [], []
    for folder in sorted(p for p in Path(cases_dir).iterdir() if p.is_dir() and not p.name.startswith('.')):
        try:
            sim_path, after_path = find_image(folder, 'sim'), find_image(folder, 'after')
            if not sim_path or not after_path:
                raise ValueError('needs sim.* and after.* photographs')
            measured = []
            for path, stem in ((sim_path, 'sim'), (after_path, 'after')):
                img = load_image(path)
                marks_file = folder / (stem + '.marks.json')
                if not marks_file.is_file():
                    raise ValueError('missing %s.marks.json' % stem)
                measured.append(measure(img, load_marks(marks_file, img.shape)))
            row = score_case(*measured)
        except (ValueError, OSError, json.JSONDecodeError) as error:
            skipped.append((folder.name, str(error)))
            continue
        row.update(case=folder.name, group=case_group(folder.name, holdout_percent))
        rows.append(row)
    return rows, skipped


COLUMNS = ['case', 'group', 'colour_ok', 'dE00', 'dL', 'da', 'db', 'sim_vs_neighbours_dE00', 'after_vs_neighbours_dE00',
           'grey_applied', 'width_ratio_sim', 'width_ratio_after', 'size_error_pct', 'gum_offset_sim', 'gum_offset_after',
           'gum_error', 'notes']


def write_csv(rows, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, 'w', newline='', encoding='utf-8') as handle:
        writer = csv.DictWriter(handle, fieldnames=COLUMNS, extrasaction='ignore')
        writer.writeheader()
        for row in rows:
            writer.writerow({k: ('; '.join(v) if k == 'notes' else (round(v, 4) if isinstance(v, float) else v))
                             for k, v in row.items()})


def read_csv(path):
    with open(path, newline='', encoding='utf-8') as handle:
        return {r['case']: r for r in csv.DictReader(handle)}


def _bootstrap(values, statistic, rng, rounds=2000):
    values = np.asarray(values, dtype=float)
    if len(values) < 5:
        return None
    samples = [statistic(rng.choice(values, len(values))) for _ in range(rounds)]
    return float(np.percentile(samples, 2.5)), float(np.percentile(samples, 97.5))


def _fmt_ci(ci, digits=1):
    return '' if ci is None else '  [%.*f, %.*f]' % (digits, ci[0], digits, ci[1])


def summarise(rows):
    """Plain-text summary. Colour is the headline; size and gum line follow."""
    rng = np.random.default_rng(12345)
    lines = []
    groups = [('all cases', rows), ('tuning cases', [r for r in rows if r['group'] == 'tune']),
              ('held-out cases', [r for r in rows if r['group'] == 'holdout'])]
    lines.append('Colour: CIEDE2000 between the simulated and the real tooth (lower is better; %.1f = acceptable limit)' % ACCEPTABLE_DE)
    for name, subset in groups:
        de = np.array([r['dE00'] for r in subset if r['colour_ok']])
        if not len(de):
            lines.append('  %-15s no usable cases' % name)
            continue
        q1, q3 = np.percentile(de, [25, 75])
        lines.append('  %-15s n=%-3d median %.1f (middle half %.1f to %.1f), within %.1f: %d%%, within %.1f: %d%%%s' % (
            name, len(de), np.median(de), q1, q3, ACCEPTABLE_DE, round(100 * np.mean(de <= ACCEPTABLE_DE)),
            PERCEPTIBLE_DE, round(100 * np.mean(de <= PERCEPTIBLE_DE)),
            ('; median 95%% interval%s' % _fmt_ci(_bootstrap(de, np.median, rng))) if len(de) >= 5 else ''))
    ok = [r for r in rows if r['colour_ok']]
    if ok:
        lines.append('  Average offset, simulation minus real (positive L* = simulation too light, a* = too red, b* = too yellow):')
        for key, label in (('dL', 'L*'), ('da', 'a*'), ('db', 'b*')):
            v = np.array([r[key] for r in ok])
            lines.append('    %s %+.1f%s' % (label, v.mean(), _fmt_ci(_bootstrap(v, np.mean, rng))))
        worst = sorted(ok, key=lambda r: -r['dE00'])[:3]
        lines.append('  Largest colour gaps: ' + ', '.join('%s (%.1f; L* %+.1f)' % (r['case'], r['dE00'], r['dL']) for r in worst))
    if rows:
        size = np.array([r['size_error_pct'] for r in rows])
        gum = np.array([r['gum_error'] for r in rows])
        lines.append('Size: tooth width against its neighbours. Median error %.1f%% (signed median %+.1f%%; + = simulated tooth too wide)'
                     % (np.median(np.abs(size)), np.median(size)))
        lines.append('Gum line: median error %.2f tooth widths (signed %+.2f; + = simulated margin lower in the photo than the real one)'
                     % (np.median(np.abs(gum)), np.median(gum)))
    return '\n'.join(lines)


def compare_runs(rows, previous):
    """Per-case change in colour error against an earlier cases.csv."""
    lines, deltas = [], []
    for r in rows:
        old = previous.get(r['case'])
        if not old or not r['colour_ok'] or old.get('colour_ok') != 'True':
            continue
        change = r['dE00'] - float(old['dE00'])
        deltas.append((r['case'], r['group'], change))
    if not deltas:
        return 'No cases in common with that run.'
    for case, group, change in sorted(deltas, key=lambda d: d[2]):
        lines.append('  %-10s %-8s %+.2f %s' % (case, group, change, 'better' if change < -0.05 else 'worse' if change > 0.05 else 'same'))
    for group in ('tune', 'holdout'):
        v = [c for _, g, c in deltas if g == group]
        if v:
            lines.append('  median change, %s: %+.2f over %d case(s)' % ('tuning' if group == 'tune' else 'held out', np.median(v), len(v)))
    return 'Colour error compared with the earlier run (negative = closer to the real photograph):\n' + '\n'.join(lines)


# ------------------------------------------------------------------ self-test
def _synthetic_photo(path, tooth_rgb, neighbour_rgb, tooth_dx=0, gum_dy=0, width=120, noise=True):
    """A 800 x 600 mouth-like picture: three teeth in a row on pink gum, with a stray gum and glare patch inside the target."""
    img = Image.new('RGB', (800, 600), (190, 90, 100))
    draw = ImageDraw.Draw(img)
    for cx, rgb in ((250, neighbour_rgb), (400 + tooth_dx, tooth_rgb), (550, neighbour_rgb)):
        draw.rounded_rectangle((cx - width // 2, 220, cx + width // 2, 380), radius=20, fill=rgb)
    if noise:  # must be ignored by the enamel filter: red gum and a clipped highlight inside the sampled square
        draw.rectangle((400 + tooth_dx - 18, 290, 400 + tooth_dx - 8, 330), fill=(170, 75, 69))
        draw.rectangle((400 + tooth_dx + 8, 270, 400 + tooth_dx + 16, 280), fill=(253, 253, 253))
    draw.rectangle((0, 380 + gum_dy, 800, 600), fill=(190, 90, 100))
    img.save(path)


def _synthetic_marks(path, size, tooth_dx=0, gum_dy=0, width=120):
    W, H = size
    n = lambda x, y: [x / W, y / H]
    marks = {'tooth': n(400 + tooth_dx, 300), 'left': n(250, 300), 'right': n(550, 300),
             'edge_a': n(400 + tooth_dx - width / 2, 300), 'edge_b': n(400 + tooth_dx + width / 2, 300),
             'gum': n(400 + tooth_dx, 380 + gum_dy), 'left_gum': n(250, 380), 'right_gum': n(550, 380)}
    Path(path).write_text(json.dumps({'format': 'serp-zing-marks', 'version': 1, 'image': {'width': W, 'height': H}, 'marks': marks}))


# Reference numbers from independent implementations, fixed here so the test needs nothing but numpy and Pillow.
#  - CIEDE2000: Sharma, Wu and Dalal (2005), Table 1, pairs 1, 2, 3, 7 and 9 (Lab1, Lab2, expected).
#  - sRGB to Lab: D65 values for the primaries (Bruce Lindbloom's tables, as in scikit-image).
SHARMA_PAIRS = [((50.0, 2.6772, -79.7751), (50.0, 0.0, -82.7485), 2.0425), ((50.0, 3.1571, -77.2803), (50.0, 0.0, -82.7485), 2.8615),
                ((50.0, 2.8361, -74.0200), (50.0, 0.0, -82.7485), 3.4412), ((50.0, 0.0, 0.0), (50.0, -1.0, 2.0), 2.3669),
                ((50.0, 2.49, -0.001), (50.0, -2.49, 0.0009), 7.1792)]
PRIMARIES_LAB = [((255, 255, 255), (100.0, 0.0, 0.0)), ((255, 0, 0), (53.2408, 80.0925, 67.2032)),
                 ((0, 255, 0), (87.7347, -86.1827, 83.1793)), ((0, 0, 255), (32.2970, 79.1875, -107.8602))]
# Tooth colours for the synthetic cases (an A2-like simulation, a slightly darker real tooth, and their neighbours).
SIM_TOOTH, AFTER_TOOTH, NEIGHBOUR = (226, 210, 181), (214, 197, 166), (219, 203, 174)


def selftest():
    failures = []

    def check(name, ok, detail=''):
        print(('  ok    ' if ok else '  FAIL  ') + name + (' ' + detail if detail and not ok else ''))
        if not ok:
            failures.append(name)

    print('Colour maths')
    for lab1, lab2, expected in SHARMA_PAIRS:
        got = float(delta_e_2000(lab1, lab2))
        check('CIEDE2000 %s vs %s = %.4f' % (lab1, lab2, expected), abs(got - expected) < 5e-5, 'got %.5f' % got)
    for rgb, expected in PRIMARIES_LAB:
        got = srgb_to_lab(rgb)
        check('sRGB %s -> Lab %s' % (rgb, expected), np.allclose(got, expected, atol=0.01), 'got %s' % np.round(got, 4))
    check('identical colours differ by 0', float(delta_e_2000((60, 5, 20), (60, 5, 20))) == 0.0)

    print('Enamel estimator ignores gum, dark gaps and glare (same cases as tests/enamel-photo.test.mjs)')
    tooth, noise = [(213, 183, 141)] * 33, [(170, 75, 69)] * 23 + [(253, 253, 253)] * 15 + [(32, 14, 11)] * 12
    check('noise is rejected', read_enamel_reference(tooth + noise) == read_enamel_reference(tooth))
    check('no enamel gives None', read_enamel_reference(noise) is None)
    ref = read_enamel_reference(tooth)
    check('reference converts back to the exact tooth colour', np.allclose(reference_to_rgb(ref), (213, 183, 141), atol=1e-9))

    print('End to end on synthetic cases (a made-up mouth, no patient data)')
    with tempfile.TemporaryDirectory() as tmp:
        base = Path(tmp)
        cases = {'c01': dict(after_tooth=AFTER_TOOTH, sim_dx=0, after_dx=0, sim_gum=0, after_gum=0, after_width=120),
                 'c02': dict(after_tooth=SIM_TOOTH, sim_dx=0, after_dx=0, sim_gum=12, after_gum=0, after_width=150)}
        for name, c in cases.items():
            folder = base / name
            folder.mkdir()
            _synthetic_photo(folder / 'sim.png', SIM_TOOTH, NEIGHBOUR, c['sim_dx'], c['sim_gum'])
            _synthetic_marks(folder / 'sim.marks.json', (800, 600), c['sim_dx'], c['sim_gum'])
            _synthetic_photo(folder / 'after.png', c['after_tooth'], NEIGHBOUR, c['after_dx'], c['after_gum'], c['after_width'])
            _synthetic_marks(folder / 'after.marks.json', (800, 600), c['after_dx'], c['after_gum'], c['after_width'])
        rows, skipped = load_cases(base)
        by = {r['case']: r for r in rows}
        check('both cases load', len(rows) == 2 and not skipped, str(skipped))
        want = float(delta_e_2000(srgb_to_lab(SIM_TOOTH), srgb_to_lab(AFTER_TOOTH)))
        check('c01 colour gap %.3f' % want, abs(by['c01']['dE00'] - want) < 1e-6, 'got %s' % by['c01']['dE00'])
        check('c01: simulation is lighter than the real tooth', by['c01']['dL'] > 0)
        check('c01 size and gum line agree', abs(by['c01']['size_error_pct']) < 1e-9 and abs(by['c01']['gum_error']) < 1e-9)
        check('c02 identical colours give 0', by['c02']['dE00'] < 1e-6)
        check('c02 simulated tooth is 20 percent narrower than the real one', abs(by['c02']['size_error_pct'] - (120 / 150 - 1) * 100) < 1e-6,
              'got %s' % by['c02']['size_error_pct'])
        check('c02 simulated gum margin is 12 px = 0.1 tooth width lower', abs(by['c02']['gum_error'] - 12 / 120) < 1e-9,
              'got %s' % by['c02']['gum_error'])
        check('groups are stable', all(r['group'] == case_group(r['case']) for r in rows))
        (base / 'c03').mkdir()
        _, skipped = load_cases(base)
        check('a case without photographs is reported, not hidden', [s[0] for s in skipped] == ['c03'])
        csv_path = base / 'run' / 'cases.csv'
        write_csv(rows, csv_path)
        check('csv round-trips', set(read_csv(csv_path)) == {'c01', 'c02'})
        check('summary mentions the colour limit', 'acceptable limit' in summarise(rows))
    print('\n%s' % ('All checks passed.' if not failures else '%d check(s) failed.' % len(failures)))
    return 1 if failures else 0


def parity(path):
    """Used by tests/calibration.test.mjs: estimator results for each patch in a JSON list of RGB triples."""
    patches = json.loads(Path(path).read_text())
    print(json.dumps([read_enamel_reference(p) for p in patches]))
    return 0


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--cases', type=Path, default=ROOT / 'calibration' / 'cases', help='folder of case folders (default: calibration/cases)')
    ap.add_argument('--runs', type=Path, default=ROOT / 'calibration' / 'runs', help='where runs are kept (default: calibration/runs)')
    ap.add_argument('--label', help='keep this run as <runs>/<label>/cases.csv')
    ap.add_argument('--compare', help='an earlier run: its label, or the path to its cases.csv')
    ap.add_argument('--holdout', type=int, default=HOLDOUT_PERCENT, help='percentage of cases held out of tuning (default %d)' % HOLDOUT_PERCENT)
    ap.add_argument('--selftest', action='store_true', help='check the maths on synthetic images and exit')
    ap.add_argument('--parity-json', help=argparse.SUPPRESS)
    args = ap.parse_args(argv)
    if args.selftest:
        return selftest()
    if args.parity_json:
        return parity(args.parity_json)
    if not args.cases.is_dir():
        print('No cases folder at %s.\nSee docs/CALIBRATION.md for how to add cases.' % args.cases)
        return 2
    rows, skipped = load_cases(args.cases, args.holdout)
    print('SERP-ZING calibration: %d case(s) scored, %d skipped\n' % (len(rows), len(skipped)))
    for name, why in skipped:
        print('  skipped %s: %s' % (name, why))
    if skipped:
        print()
    if not rows:
        return 2 if skipped else 0
    print(summarise(rows))
    for r in rows:
        for note in r['notes']:
            print('  note %s: %s' % (r['case'], note))
    if args.compare:
        target = Path(args.compare)
        csv_path = target if target.suffix == '.csv' else (target / 'cases.csv' if target.is_dir() else args.runs / args.compare / 'cases.csv')
        print('\n' + (compare_runs(rows, read_csv(csv_path)) if csv_path.is_file() else 'No earlier run found at %s.' % csv_path))
    if args.label:
        out = args.runs / args.label / 'cases.csv'
        write_csv(rows, out)
        print('\nKept this run as %s' % out)
    return 0


if __name__ == '__main__':
    sys.exit(main())
