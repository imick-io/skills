---
"imick-skills": minor
---

Supersonic mode now merges a standalone ticket's PR by itself, as it already did for verified epics. Each pass, the loop takes every PR it opened with "Fixes #n" whose ticket waits in `ready-for-review`. A PR behind `main` gets `main` merged in, so CI reruns on today's code. A green PR then merges and closes its ticket. A red check, a conflict with `main`, or a merge GitHub refuses is asked of you in Slack, once per commit. Before this, these PRs waited for you in every mode.

The tracker has a new **Pull requests** tab: every open PR and whether it can merge now. Its badge counts the PRs ready to merge, like the Specs tab's. Reinstall the loop files and `tracker/build.mjs` to get both.
