# 2026-12-28 · ARC-172 · The store workflow passes the archive's name as ARCHIVE and checks the zip in every run

- Decided by: coding agent (ARC-172)
- Why: Info-ZIP reads the environment variable `ZIP` as its default options, so the name passed in `ZIP` became the archive inside `.output/chrome-mv3/`, and v0.3.0's run found no zip to attach. The name now travels as `ARCHIVE`, and a test forbids `ZIP` and `ZIPOPT` in the workflow. A step "Check the package" lists the archive at the repository root, with `manifest.json` at its root, in every run, so a pull request's dry run fails where the release step would
- Instead of: passing the name on the command line only, which the next edit could turn back into `ZIP`; or checking the zip only in the release step, which runs only for a pushed tag
- Topics: chrome, releases
