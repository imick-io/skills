---
"imick-skills": minor
---

**The slow suites can run once per version, not in every epic.** With `AGENTS_SUITES=version` in `.sandcastle/.env`, an epic never waits for a suite in `test-suites/`: its PR opens as soon as its build tickets are closed. For a product that is live and ships version by version, where the suites' hours on every epic cost more than finding a regression a version late.

- **No epic runs a suite.** `/to-tickets` cuts no Run ticket, the loop files none for an epic's diff, and a Run ticket it finds under an epic is closed as not planned.
- **The suites run when a version is finished.** When the last epic carrying a `version:<v>` label is closed, the loop files a suites epic, "Slow suites on main after <v>", in its own milestone, with one Run ticket for each suite that is stale on `main`. Nothing is filed when no suite is stale.
- **They run on `main`.** The suites epic has no branch: green closes a Run ticket, red files bugs in the same milestone that it then waits on, and the loop closes the suites epic once every run is closed. Release a version after that, not before.
- **Nothing changes unless you set it.** The default stays `AGENTS_SUITES=epic`: every epic that touches what a suite covers gets a Run ticket, and its PR waits for it.

To turn it on: add `AGENTS_SUITES=version` to `.sandcastle/.env` and restart the loop. Run tickets already open under an epic are closed on the next pass. `/update-imick-skills` brings the loop's `main.mts` and the `.env.example` line over; a project that already has a `test-suites/README.md` copies the new section "Once per version, not in every epic" from the template by hand.
