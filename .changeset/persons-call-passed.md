---
"imick-skills": patch
---

**An epic no longer waits forever after its person's call is closed.** When `/verify-epic` found no failure but filed "Verify-epic: needs a person's call", it set the `verify-epic` status to `failure`. Closing that ticket as done pushes no commit, so the status never changed and the epic's PR stayed open with every ticket closed. The loop now sets the status to `success` when every ticket closed since the check is a person's call closed as done, then merges or hands the PR over as its mode says. A call closed as not planned, or a failure closed without a commit, leaves the failure standing.

**Existing setups:** `/update-imick-skills` brings the loop's `main.mts` over. Restart the loop.
