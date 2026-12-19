# Real cases go here, and only here

This folder is for **consented, anonymised** calibration cases on your own computer. Everything in it except this file is ignored by Git and refused by `scripts/check-repo-hygiene.mjs`, so photographs can never reach GitHub from this folder.

One sub-folder per case, named with an anonymous code (`c01`, `c02`, ...), never a patient's name, initials or file number:

```
calibration/cases/c01/
  sim.png            preview exported from the app (the simulation)
  after.jpg          real photograph after treatment, same view as the simulation
  before.jpg         optional: the original photograph
  sim.marks.json     points marked on sim.png   (made with tools/marks-picker.html)
  after.marks.json   points marked on after.jpg
```

The full protocol (consent, how to photograph, what to mark, how to read the report) is in `docs/CALIBRATION.md`.
