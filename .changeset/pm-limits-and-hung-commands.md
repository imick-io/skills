---
"imick-skills": patch
---

The PM and the loop recover on their own from two stalls that used to need you:

- **A usage or credit limit.** Claude Code's own messages ("You've hit your weekly limit", "…your org's monthly spend limit", a low credit balance) now count as usage limits: the loop sleeps on them instead of striking its tickets, and the PM tests every `PM_LIMIT_PROBE_MINUTES` (10) with a one-line model call on the loop's credentials, then restarts the loop as soon as the credits are back, clearing its backoffs.
- **A hung sandbox command.** A `docker exec` of the loop that runs 15 min past its own `timeout N`, or past `PM_HUNG_HOURS` (8), is ended by the PM, so the loop no longer waits on it forever (one `pnpm lint` ran 49 hours). The PM's report lists each one.
- The loop's `gh` and `git` calls get a 256 MB output buffer: the default 1 MB overflowed (ENOBUFS) on large `gh issue list` output and failed every pass.

Existing setups: `/update-imick-skills` brings it; restart the loop and the PM to pick it up.
