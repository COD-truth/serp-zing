# Working on SERP-ZING

## The short version

1. Branch from `main` (`git switch -c your-topic`). One topic per branch.
2. Run the checks before you push:
   ```sh
   npm test
   node tests/static-check.mjs
   ```
3. Open a pull request into `main`. Do not push straight to `main`.

## Patient data never goes in this repository

Photographs of patients, exported cases (`serp-zing-dossier-photo.json` holds the photographs as text), intraoral scans, and keys or tokens must stay on your own computer.

- `.gitignore` blocks the usual file types and the `calibration/cases/` folder.
- `scripts/check-repo-hygiene.mjs` is the real rule. `npm test` runs it over every tracked file, and CI repeats it on each pull request.
- Turn on the commit-time check once per clone, so a bad file is stopped before it is ever committed:
  ```sh
  git config core.hooksPath .githooks
  ```
- If something sensitive was committed or pushed, tell the repository owner straight away. Deleting the file in a later commit does not remove it from history, and a public repository can be copied within minutes.

Real calibration cases go in `calibration/cases/<anonymous-code>/` and need the patient's written consent (see `docs/CALIBRATION.md`).

## Honest claims

The app is a visual communication aid. Keep that wording in the interface, reports and README: no claim of clinical accuracy, diagnosis or manufacturing-ready design unless it has been validated. Third-party assets and scans keep their own licences (`dist/assets/ATTRIBUTION.md`).

## Where things are

See the code map in `README.md`. Runtime files are plain ES modules in `dist/`; there is nothing to build or install to run or test the app.
