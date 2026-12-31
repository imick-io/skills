---
"imick-skills": minor
---

**Finished epics merge sooner.** The slow part of an epic was its last mile: check, find two bugs, fix, check it all again, many times over.

- **The first check finds everything.** `verify-epic` runs as four agents side by side (acceptance criteria, API and data, screens, trying to break it), each working through a written list with a verdict on every item; what one leaves unchecked, a second run takes. After the fixes, one agent checks what they changed, then the whole epic is checked once more. A part that dies runs again alone, soon after, instead of the whole check an hour later. `AGENTS_VERIFY_PARALLEL` sets how many run at once.
- **Only what matters holds the merge**: wrong numbers, security, lost data, broken flows, missed criteria. The rest goes on one "Polish after epic #n" ticket that starts once the epic is merged. `AGENTS_VERIFY_BLOCKS=all` keeps the old behaviour.
- **Repeat bugs are caught while building.** A new `docs/agents/done-means.md` lists the cases your bugs come from (roles, languages, phone, empty and failed states). `/to-tickets` puts the ones that apply in each ticket, and the build, bug and review agents go through them.
- **CI can run on a second machine.** `AGENTS_CI_DOCKER_HOST=ssh://you@mini.local` runs local CI on that machine's Docker, and the epic's check runs beside it. `AGENTS_VERIFY_WITH_CI=1` does the same on one machine with the memory for both.
- **Conflicts show up early.** `main` is merged into an epic before its CI and check, and at least once a day while nothing builds on it (`AGENTS_MERGE_BASE_HOURS`). A finished epic that conflicts with `main` now gets its conflict ticket too. `/to-tickets` and `/scope-decomposer` propose cutting an epic past about 15 tickets.
- **One design review on a bug fix** instead of up to three (`AGENTS_DESIGN_ROUNDS_BUG`).
- **No fix run for lint errors a ticket didn't cause.** When `AGENTS_CHECK` is red on no file the ticket changed, it lands without one.
- **Fixes.** Sandboxes no longer "time out" at start when the loop is busy talking to GitHub, and a CI sandbox that doesn't start is tried again. CI or a check cut short by a restart runs again at once. The PM no longer retries the same red commit forever. `/update-imick-skills` installs skills in projects that only allow pnpm.

**Existing setups:** run `/update-imick-skills`. By hand: copy `main.mts`, `isolated-docker.mts`, the new `freeze-safe-timers.mts`, `verify-prompt.md`, `implement-prompt.md`, `bug-prompt.md` and `review-prompt.md` from `agent-loop/` into `.sandcastle/`, update the `verify-epic`, `to-tickets`, `scope-decomposer` and `pm-up` skills, then restart the loop. Write `docs/agents/done-means.md` from `setup-imick-skills/done-means.md`, keeping the lines that fit your product. For the second machine, follow "Local CI on a second machine" in `docs/new-project.md`.
