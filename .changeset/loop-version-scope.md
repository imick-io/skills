---
"imick-skills": minor
---

**Run the loop on a version: `npm run agents -- --version=v1.1`.** It works only on the epics labelled `version:v1.1`, and exits once every one is closed. Before, a version meant listing its epics by number with `--epic=`, and an epic added to the version later, or the suites epic the loop files itself, was left out until you restarted with a longer list. The version's epics are read again on every pass, so both are picked up. A name no open epic carries is said at the start and in `--dry-run`. It combines with `--epic`, `--tickets` and `--area`, and works with `agents:awake` too.

**Existing setups:** `/update-imick-skills` brings over the loop's `main.mts`. Restart the loop.
