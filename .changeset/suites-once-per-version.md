---
"imick-skills": minor
---

**A version can be built on its own branch and reach `main` only after the slow suites ran on it.** With `AGENTS_SUITES=version` in `.sandcastle/.env`, the epics of a version (one `version:<v>` label) stop running the suites of `test-suites/` and stop merging into `main` one by one. For a product that is live and ships version by version.

- **A version branch.** For a version with open epics and none closed yet, the loop cuts `version/<v>` from `main` and files the version's suites epic, "<v>: the slow suites, then main". Every epic of the version then branches from `version/<v>` and its PR merges into it. The loop keeps the version branch on top of `main`.
- **No epic runs a suite.** `/to-tickets` cuts no Run ticket, the loop files none for the epic's diff, and a Run ticket it finds under an epic of the version is closed as not planned.
- **The suites run once, when the version's last epic is closed**, on the version branch: one Run ticket under the suites epic for each suite that is stale there. Red runs file bugs that are fixed on the version branch.
- **Then `main`.** When every run is closed, the loop opens the PR from `version/<v>` to `main` and asks you to merge it. It never merges it by itself, in any mode.
- **Nothing changes unless you set it.** The default stays `AGENTS_SUITES=epic`, and a version that already has a closed epic stays on `main` with per-epic runs.

To turn it on: make the project's pull-request workflows run on `version/**` as well as `main`, add `AGENTS_SUITES=version` to `.sandcastle/.env` and restart the loop. Nothing of a version is on `main` until its PR is merged, so a step that waits for an epic to be deployed waits for the version. `/update-imick-skills` brings the loop's `main.mts` and the `.env.example` line over; a project that already has a `test-suites/README.md` copies the new section "Once per version, on a version branch" from the template by hand.
