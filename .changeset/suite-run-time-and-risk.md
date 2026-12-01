---
"imick-skills": minor
---

**A slow test suite no longer takes the agent loop for the day without you choosing it.** A `Run <suite>` ticket now says what the run costs and what skipping it risks, and the loop stops starting long suites on its own.

- **A time limit on suite runs.** The loop only starts a suite that takes up to `AGENTS_SUITE_MAX_MINUTES` (60 by default, `0` for no limit, in `.sandcastle/.env`). A longer one is handed to you (`ready-for-human`) when its turn comes, with three ways on: run it yourself and close the ticket, relabel it `ready-for-agent` to have the loop run it however long it takes, or close it as not planned to skip it. Before, the loop started every `sandbox`, `host` and `workflow` suite, and an 8-hour suite held a slot for 8 hours. **After updating:** restart the loop, and set `AGENTS_SUITE_MAX_MINUTES` if 60 minutes is not your limit (a suite of 75 minutes is now handed to you).
- **The last recorded time.** A green report now reads `Ran <name> on <sha>: green in 39m.`. The loop and the tracker go by that measured time; the suite file's `takes` only stands in until a run has recorded one.
- **A risk level on every Run ticket.** `/to-tickets` writes `Risk: low|medium|high` with its reason when it cuts the ticket, from what the slices are meant to change. When the ticket's turn comes, the loop comments what the epic's branch really changed in what the suite covers (source files and lines; tests and docs counted apart) and the level that gives, and says so when it differs from the planned one. A Run ticket the loop files itself carries both from the start.
- **On the tracker.** A Run ticket's line in the roadmap shows the time (`~` in front when it is still the suite file's figure) and the risk, and a finished one shows what it took. The Test suites tab shows each suite's last recorded time and the risk of its open run.

`test-suites/README.md` has a new section, "Time and risk: should it run?"; copy it from the template if your project's README is older.
