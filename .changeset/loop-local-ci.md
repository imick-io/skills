---
"imick-skills": minor
---

**Local CI: the loop can run your CI itself instead of waiting on GitHub Actions.** Set `AGENTS_CI` in `.sandcastle/.env` to one command that runs what your CI workflow runs (lint, types, unit and integration tests), and for epics the loop takes CI over:

- **One run per finished epic, on your machine.** When an epic's last ticket lands, the loop runs the command in a sandbox on the epic's head commit and posts the result on the PR as the `ci-local` status. The whole output is kept in `.sandcastle/logs/ci-<epic>-<sha>.log`.
- **Green**: the epic is verified, then merged or handed to you as its mode says.
- **Red** (or past `AGENTS_CI_MAX_MINUTES`, 60 by default): a bug is filed under the epic with the command and its last lines, an agent fixes it, and the command runs on the new head. The epic isn't verified on a red head. A ticket closed because the failure didn't reproduce gets one more run on the same commit; red again, you are asked.
- **GitHub Actions stays off the epic branches**: every push the loop makes there says `[skip ci]`, so no workflow starts and no minutes are billed. A version's PR to `main` and a ticket's own PR run your workflows as before, and so do deploy and image jobs.
- **The verify step no longer runs test suites**, with or without local CI: its prompt now says the suites are CI's and its part is the running app. On one epic, verification took about 100 minutes, most of it integration suites CI had already passed on the same commit.

Unset, nothing changes: CI runs on GitHub, batched as before.

**Before you turn it on:**

- The command must pass in the sandbox: it runs after `.sandcastle/sandbox-setup.sh`, with `.sandcastle/sandbox-env` sourced. Try it on `main` first.
- It runs on your machine, as one more sandbox, for as long as your CI takes.
- If `main` requires an Actions check, an epic PR into `main` can't merge without it. Local CI fits `AGENTS_SUITES=version`, where epics merge into the version branch and Actions runs once on the version's PR to `main`; otherwise drop the requirement.

**Existing setups:** `/update-imick-skills` brings over `.sandcastle/main.mts`, `verify-prompt.md` and `.env.example`. Add `AGENTS_CI=<command>` to `.sandcastle/.env` and restart the loop.
