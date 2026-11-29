---
"imick-skills": minor
---

**The agent loop and the epic gate use far fewer GitHub Actions minutes.** From a month of runs on five projects on the loop: most CI minutes went to runs that ended red or cancelled, and on open epic PRs around half of them went to a branch the next fix was about to change.

- **CI on an epic's PR waits for the epic's last ticket.** Once the PR is open, a push from the loop says `[skip ci]` while the epic still has open tickets for agents (`ready-for-agent` or `ready-for-agent-debugging`: building, ready or blocked), and the last one to land runs CI. Before, only tickets building at that moment counted, so fixes that landed one after the other each ran the whole suite. A ticket handed to a person doesn't hold CI back, and when the last ticket pushes nothing (a Run ticket, a hand-back) the loop still pushes the empty commit that runs CI once. Merges of `main` after a resolved conflict follow the same rule. To run CI sooner on such a branch, re-run it from the PR or push to the branch yourself.
- **Agents lint and format before they commit.** The build, bug, review and both conflict prompts now run the lint and format checks CI runs, on the files the branch changed. Nothing checked this before CI: a lint or format error was the most common failing step in three of the five projects, and each one cost a whole run.
- **`epic-gate` no longer starts for commit statuses it doesn't read.** Only `verify-epic` is one of its inputs, but every status started the job, billed a minute each: a preview deployment's status on every push, for one. Projects pinned to `@v1` get this with the release, with nothing to change.
- **`ci-change-gates.md`** adds two points: keep the cheap checks first and the job count low (each job is billed rounded up to a minute and repeats the install, and jobs side by side all run to the end when the lint fails), and read `runs-on` from a repository variable (`${{ vars.CI_RUNNER || 'ubuntu-latest' }}`) so CI can move to a cheaper runner and back with one command. `/setup-imick-skills` offers the first with its other CI changes.
- **`test-suites/README.md`** says what `confirm-via` costs: a second, paid run of a suite that just passed locally. Add it only where CI catches what the local run can't.

**Existing setups.** Run `/update-imick-skills`: it brings over `.sandcastle/main.mts` and the five prompts (merging them with your own changes). Then restart the agent loop. A project whose own `test-suites/README.md` exists keeps it; the `confirm-via` note is in the template only.
