---
"imick-skills": minor
---

`/away` and `/back` are now **`/pm-up`** and **`/pm-down`**, and the PM is repositioned to ship fast: it takes the decisions, runs on your Mac what the sandboxes can't, keeps the loop running without a hitch, and reports to you like to a boss.

- **`/pm-up` asks three things first**: the version to scope the loop to (passed to the loop as `--version=<v>` on every start and restart; default, the loop's current scope), when to stop (an end time, or until `/pm-down`), and the level: **Full control** (the PM decides everything it can, product calls and AI spend included, and only reports) or **Ask for important decisions** (today's behaviour: the big product calls go to you). The level and version are kept in `.git/pm-state.json`; `pm.mjs` takes them as `--level=full|ask` and `--version=<v>|all`.
- **Ship fast, at both levels.** The PM decides while it runs instead of waiting for you; in Full control it answers the loop's `ready-for-human` questions itself (after 10 min, `PM_FULL_ANSWER_WAIT_MINUTES`), test-scope calls included. It skips test runs that aren't needed yet: a small UI change doesn't re-run the UI, device or visual suites, which run once before the release; it may close such a `suite-run` ticket with a decision comment.
- **Runs on the Mac what the sandbox can't** (an iOS simulator or Android emulator check, a Mac-only tool): it queues a host run, e.g. `/verify-epic <PR>`, and the script runs it with `claude -p` on the machine, one at a time, in its own worktree under `.git/pm-host`, up to `PM_HOST_MAX_MINUTES` (90). Host runs never publish, merge or delete.
- **AI spend is allowed** without asking: paid evals, benches and agent runs, re-run after a failure until the gate passes or a cap refuses. Your provider's spending limit is the cap. Credentials, personal data, deleting data, publishing (stores, production, merging into `main`) and anything against the Brief are still always asked. The loop's implement, bug and unblock prompts carry the same rule.
- **The loop runs flawlessly.** The PM clears stale claims and stale sandbox worktrees, wakes a sleeping loop through a new `.sandcastle/WAKE` file (and does it on its own when a backed-off job's retry is due), restarts the loop with its version scope (a PM restart used to drop it), and leaves a scoped loop that finished its scope stopped instead of restarting it every check.
- **The loop no longer oversleeps a retry**: "next try in 5 min" followed by a 45-minute sleep is gone; a sleep now ends at the earliest backed-off job's next try. And a stale sandbox worktree holding a ticket's branch no longer fails the whole pass (`prepareBranch` frees the branch first).
- **Reports like to a boss**: the `pm-report` issue and the Slack summary open with a few plain bullets (what moved, the decisions and why, what it fixed, what it ran on the Mac, what needs you), with the detail below and linked.

Existing setups:

1. `/update-imick-skills` installs `pm-up` and `pm-down` and removes `away` and `back` (their folders, links and `skills-lock.json` entries). By hand: `npx skills add imick-io/skills --skill pm-up --skill pm-down`, then delete the `away` and `back` skill folders and their `skills-lock.json` entries. The PM's state files (`.git/pm.pid`, `.git/pm-state.json`, `.git/pm-stop`) are unchanged, so a PM started by `/away` is stopped by `/pm-down`.
2. Add `WAKE` to `.sandcastle/.gitignore`.
3. Restart the loop to pick up the new `main.mts`, and the PM to pick up the new `pm.mjs`.
