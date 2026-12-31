# imick-skills

## 1.42.0

### Minor Changes

- [#167](https://github.com/imick-io/skills/pull/167) [`9383651`](https://github.com/imick-io/skills/commit/9383651c1fb1c934d5be98b46b02d4e4699ffa69) Thanks [@imick-io](https://github.com/imick-io)! - **Finished epics merge sooner.** The slow part of an epic was its last mile: check, find two bugs, fix, check it all again, many times over.
  
  - **The first check finds everything.** `verify-epic` runs as four agents side by side (acceptance criteria, API and data, screens, trying to break it), each working through a written list with a verdict on every item; what one leaves unchecked, a second run takes. After the fixes, one agent checks what they changed, then the whole epic is checked once more. A part that dies runs again alone, soon after, instead of the whole check an hour later. `AGENTS_VERIFY_PARALLEL` sets how many run at once.
  - **Only what matters holds the merge**: wrong numbers, security, lost data, broken flows, missed criteria. The rest goes on one "Polish after epic #n" ticket that starts once the epic is merged. `AGENTS_VERIFY_BLOCKS=all` keeps the old behaviour.
  - **Repeat bugs are caught while building.** A new `docs/agents/done-means.md` lists the cases your bugs come from (roles, languages, phone, empty and failed states). `/to-tickets` puts the ones that apply in each ticket, and the build, bug and review agents go through them.
  - **CI can run on a second machine.** `AGENTS_CI_DOCKER_HOST=ssh://you@mini.local` runs local CI on that machine's Docker, and the epic's check runs beside it. `AGENTS_VERIFY_WITH_CI=1` does the same on one machine with the memory for both.
  - **Conflicts show up early.** `main` is merged into an epic before its CI and check, and at least once a day while nothing builds on it (`AGENTS_MERGE_BASE_HOURS`). A finished epic that conflicts with `main` now gets its conflict ticket too. `/to-tickets` and `/scope-decomposer` propose cutting an epic past about 15 tickets.
  - **One design review on a bug fix** instead of up to three (`AGENTS_DESIGN_ROUNDS_BUG`).
  - **No fix run for lint errors a ticket didn't cause.** When `AGENTS_CHECK` is red on no file the ticket changed, it lands without one.
  - **Fixes.** Sandboxes no longer "time out" at start when the loop is busy talking to GitHub, and a CI sandbox that doesn't start is tried again. CI or a check cut short by a restart runs again at once. The PM no longer retries the same red commit forever. `/update-imick-skills` installs skills in projects that only allow pnpm.
  
  **Existing setups:** run `/update-imick-skills`. By hand: copy `main.mts`, `isolated-docker.mts`, the new `freeze-safe-timers.mts`, `verify-prompt.md`, `implement-prompt.md`, `bug-prompt.md` and `review-prompt.md` from `agent-loop/` into `.sandcastle/`, update the `verify-epic`, `to-tickets`, `scope-decomposer` and `pm-up` skills, then restart the loop. Write `docs/agents/done-means.md` from `setup-imick-skills/done-means.md`, keeping the lines that fit your product. For the second machine, follow "Local CI on a second machine" in `docs/new-project.md`.

## 1.41.0

### Minor Changes

- [#165](https://github.com/imick-io/skills/pull/165) [`8905427`](https://github.com/imick-io/skills/commit/8905427d0474ae2e2c93930673383ae43c0eb9a0) Thanks [@imick-io](https://github.com/imick-io)! - **Local CI finds every failure in one run.** A CI command that stops at its first red suite costs a full run per failure: fix one, wait an hour, find the next.
  
  - **Steps.** Cut `AGENTS_CI` with ` ;; ` (`AGENTS_CI="pnpm lint ;; pnpm test:unit ;; pnpm test:e2e"`) and each step runs even when one before it is red. The "CI is red" ticket shows the end of each red step's output, and asks the agent to fix them all and run only the tests that failed: the loop runs the whole command once, after. A command with no ` ;; ` works as before.
  - **Flaky tests.** Have your test runners try a failed test once more (Vitest: `--retry=1 --reporter=verbose`, Playwright: `--retries=1`). A test that passes the second time no longer stops the epic: the loop lists it on one "Flaky tests in epic #n's local CI" ticket, which starts once the epic is merged.
  
  **Existing setups:** copy `main.mts` from `agent-loop/` into `.sandcastle/`, cut your `AGENTS_CI` into steps in `.sandcastle/.env`, and restart the loop.

## 1.40.0

### Minor Changes

- [#162](https://github.com/imick-io/skills/pull/162) [`ccf3f31`](https://github.com/imick-io/skills/commit/ccf3f31d54e57bb0529c40fa1898c0706b4b28cc) Thanks [@imick-io](https://github.com/imick-io)! - `/away` and `/back` are now **`/pm-up`** and **`/pm-down`**, and the PM is repositioned to ship fast: it takes the decisions, runs on your Mac what the sandboxes can't, keeps the loop running without a hitch, and reports to you like to a boss.
  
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

## 1.39.1

### Patch Changes

- [#160](https://github.com/imick-io/skills/pull/160) [`d9eda0f`](https://github.com/imick-io/skills/commit/d9eda0f0d48ba49e99eac87ef0e81a3b6a8192bb) Thanks [@imick-io](https://github.com/imick-io)! - `/away`'s PM keeps to the loop's scope and stops re-waking on what it left to you.
  
  - A loop started with `--version`, `--epic`, `--tickets` or `--area` works only on that scope, and now so does the PM: a `ready-for-human` question or a red loop PR outside it no longer wakes it.
  - When the PM looked at a question and left it to you (it wasn't its to decide), it woke on the same issue again every 15 minutes and starved everything else. It now leaves that issue alone until someone comments after its note.
  
  Reinstall the `away` skill. No new setting.

## 1.39.0

### Minor Changes

- [#158](https://github.com/imick-io/skills/pull/158) [`dfad314`](https://github.com/imick-io/skills/commit/dfad314b59f477bf96f4ffba825fbd87f232af9e) Thanks [@imick-io](https://github.com/imick-io)! - The agent loop spends less time per ticket, from a week of one project's loop log (282 tickets): the median ticket changed about 60 lines and still took half an hour of build and review, and the review ran twice.
  
  - **`/to-tickets` cuts fewer, larger tickets.** New rule, "prefer few over many": a slice that edits the same files as its neighbour, is a small follow-on to it, or can't be verified without it is folded into it. A context window is the ceiling of a ticket, not its target, and a contract ticket is for three or more tickets waiting on one shape.
  - **A loop build no longer runs `/code-review` itself.** The loop's review stage, in a fresh sandbox, is the one review. `/implement` by hand is unchanged.
  - **The loop's review fixes what must be fixed** (bugs, what the issue asked for and didn't get, missing tests, breaches of a documented standard) and lists the judgement-call smells instead of refactoring them.
  - **A standalone ticket whose branch is still on origin from an earlier try lands.** Its push was refused on every retry, each after a whole build and review. With no open PR on the branch, the loop now replaces it (`--force-with-lease`, pinned to the commit it read).
  - **New `AGENTS_RETRY_MODEL`** (unset by default): the model that builds a ticket again after its last try failed or changed nothing, e.g. `claude-opus-5-5`, so the stronger model is paid for only where the worker already fell short.
  
  The tracker's roadmap, version by version:
  
  - **A version has a title and a description**: the description of its `version:<v>` label, written `Title: description` (`gh label edit version:v1.2 --description "Voice assistant: reps dictate a recap and the assistant files it"`, 100 characters at most). `/scope-decomposer` writes it when it creates the label.
  - **The version picker shows them**, one entry per version, and stays at the top of the window as the roadmap scrolls. The version in view is spelled out under it.
  - **Progress follows the picker**: the epics of the version in view, not every version at once.
  - **Decided for you is a tab of its own**, with a badge for the calls made since you last opened it, instead of a folded strip on the roadmap.
  
  The hosted tracker's token needs nothing new (labels read with **Issues: read**); without it the picker shows the version names alone. Copy the new `build.mjs` to `tracker/` (`/tracker` offers it).
  
  To take it in a project: `/update-imick-skills`. The prompts (`implement-prompt.md`, `review-prompt.md`) and `main.mts` in `.sandcastle/` are merged from the templates.

## 1.38.0

### Minor Changes

- [#156](https://github.com/imick-io/skills/pull/156) [`bd1ce42`](https://github.com/imick-io/skills/commit/bd1ce428ddc726d3be60c90fe885d8951a10b22a) Thanks [@imick-io](https://github.com/imick-io)! - `/away` no longer needs tmux. On a machine without it, the PM runs in the background and restarts the loop as a background process of its own, which keeps running after `/back` as it does in tmux.
  
  - Watch them through their logs: `tail -f .sandcastle/logs/pm.log` and `tail -f .sandcastle/logs/loop.log`. What the loop would print in its terminal goes to `.sandcastle/logs/loop-console.log`.
  - A loop running in a terminal tab can be handed to the PM the same way as before: it finishes its tickets, then comes back in the background.
  - With tmux installed nothing changes: the PM and the loop still run in the `pm` and `loop` sessions. `/away` no longer offers to install tmux; it says in one line that it's missing and carries on.
  
  Reinstall the `away` and `back` skills. No new setting.

## 1.37.0

### Minor Changes

- [#154](https://github.com/imick-io/skills/pull/154) [`baf7139`](https://github.com/imick-io/skills/commit/baf71394a5ac9ea5f673370c615feba0e54288e7) Thanks [@imick-io](https://github.com/imick-io)! - New `/away` and `/back` skills: a PM minds the agent loop while you're gone (asleep, a weekend).
  
  - **Keeps it running.** A watcher script checks the loop every 2 minutes with no model. It restarts a loop that died, in a tmux session named `loop` (`/away` offers to install tmux), and keeps the Mac awake with `caffeinate` while it runs.
  - **Wakes a model only for judgment.** When the loop dies 3 times in an hour, a job keeps failing, a PR it opened is red or conflicting, a question waits on you, or slots sit idle, Haiku picks what to hand on and Opus acts. Wakes are capped by `PM_WAKE_MIN_MINUTES`, `PM_WAKES_PER_DAY` and `PM_ATTEMPTS_PER_ITEM`, listed in `.sandcastle/.env.example`.
  - **Decides what can be undone.** Technical calls and reversible product calls go on the issue as `> 🧭 *PM decision*`, which the loop reads as an answer. Your own comment still wins. It never writes code, merges, deletes, or touches money, credentials, personal data or publishing.
  - **Asks the rest in Slack.** Messages start with `🧭 PM:`, and with two-way Slack your thread reply lands on the issue.
  - **Reports when you're back.** `/back`, or the end time, files a closed `pm-report` issue and posts a summary in Slack.
  
  Reinstall the loop files for the new `unblock-prompt.md` line, which applies a PM decision like your own answer.

## 1.36.0

### Minor Changes

- [#151](https://github.com/imick-io/skills/pull/151) [`287d5bd`](https://github.com/imick-io/skills/commit/287d5bd363289634454db42a6a9fc39f6d0dcd73) Thanks [@imick-io](https://github.com/imick-io)! - Supersonic mode now merges a standalone ticket's PR by itself, as it already did for verified epics. Each pass, the loop takes every PR it opened with "Fixes #n" whose ticket waits in `ready-for-review`. A PR behind `main` gets `main` merged in, so CI reruns on today's code. A green PR then merges and closes its ticket. A red check, a conflict with `main`, or a merge GitHub refuses is asked of you in Slack, once per commit. Before this, these PRs waited for you in every mode.
  
  The tracker has a new **Pull requests** tab: every open PR and whether it can merge now. Its badge counts the PRs ready to merge, like the Specs tab's. Reinstall the loop files and `tracker/build.mjs` to get both.

- [#152](https://github.com/imick-io/skills/pull/152) [`051641f`](https://github.com/imick-io/skills/commit/051641f88323a04b25e7fd8873d0cd1f2c1c05d2) Thanks [@imick-io](https://github.com/imick-io)! - The tracker's roadmap now shows a version's tickets to scope. A ticket labelled `needs-scoping`, in no epic, with that version's `version:` label, gets a card in a last, dashed **To scope** column, parked or not. Before, a version whose next work wasn't scoped yet looked empty or finished on the roadmap. Reinstall `tracker/build.mjs` to get it.

## 1.35.1

### Patch Changes

- [#149](https://github.com/imick-io/skills/pull/149) [`d216bcb`](https://github.com/imick-io/skills/commit/d216bcbd66605da325df0179bd1d7b3e7434854b) Thanks [@imick-io](https://github.com/imick-io)! - **Agent loop: one `git worktree prune` inside a sandbox no longer breaks every worktree.**
  
  A bind-mounted sandbox sees the host's `.git` but not the loop's worktrees, so an agent that ran `git worktree prune` there dropped the entry of every worktree: the epics' and the ones of tickets building beside it. Those tickets then failed with `fatal: not a git repository: .../.git/worktrees/agent-issue-N` and lost the commits of the run that was finishing, every pass stopped on a false "`epic/…` and `origin/epic/…` both moved and conflict", and a ticket whose conflicts an agent had just resolved had its branch deleted to be rebuilt.
  
  - The sandbox now mounts `.sandcastle/worktrees` read-only at its host path, so git finds every worktree and prunes nothing. The two conflict prompts also tell the agent to leave the worktrees alone.
  - If it happens anyway, the loop registers an epic's worktree again by itself (files untouched) and removes a ticket's orphaned sandbox folder, where it used to fail until you repaired `.git/worktrees` by hand.
  - A merge that fails for another reason than a conflict now says what git said, and a ticket's resolved branch is kept for the next try instead of being deleted.
  
  Nothing to do after updating beyond restarting the loop. No new setting.

## 1.35.0

### Minor Changes

- [#147](https://github.com/imick-io/skills/pull/147) [`2b341b8`](https://github.com/imick-io/skills/commit/2b341b8eaaa4ebc1ef89c1d4b7d917392093f726) Thanks [@imick-io](https://github.com/imick-io)! - **One Slack sender: the loop's alerts come from the bot, and the triage feed is gone.**
  
  - **Alerts are posted by the bot.** With the Slack bot set up (`SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID`, `SLACK_USER_ID`), the loop's alerts (a failed pass, the usage limit, a spec ready for review, a stop) are posted by the bot in the same channel as its questions and its sleep notice. Before, questions came from the bot and alerts from the incoming webhook, as two senders. `SLACK_ALERTS_WEBHOOK_URL` is now the fallback: used without the bot, or when the bot's post fails.
  - **`/run-ticket` and `/run-epic` post through the bot too**, when `.sandcastle/.env` has the token and the channel; otherwise through the alerts webhook. Their "landed" and "epic is built" lines, which went to the feed webhook, now go to the same channel, without a mention. `notify feed` is now `notify info`; the old name still works.
  - **The triage feed is removed.** `SLACK_FEED_WEBHOOK_URL` posted one line per triage decision, which the issue's labels and triage comment already say. The loop and the shared triage workflow no longer read it. The workflow still accepts the secret, so a caller that passes it by name keeps working.
  
  **Existing setups:** `/update-imick-skills` brings over the loop's `main.mts`, `.env.example` and the skills. Restart the loop. Then, to clean up:
  
  1. Remove `SLACK_FEED_WEBHOOK_URL` from `.sandcastle/.env` and from the repo's or organization's secrets (`gh secret delete SLACK_FEED_WEBHOOK_URL`).
  2. In the Slack app's Incoming Webhooks page, remove the feed channel's webhook, and archive the channel if nothing else posts there.
  3. Keep `SLACK_ALERTS_WEBHOOK_URL`: the triage and token-check workflows still post through it, and the loop falls back to it.

## 1.34.0

### Minor Changes

- [#144](https://github.com/imick-io/skills/pull/144) [`6ebc48b`](https://github.com/imick-io/skills/commit/6ebc48b4d31bc57e7b361242341f80499977d197) Thanks [@imick-io](https://github.com/imick-io)! - **Try local CI before you turn it on, and the upgrade now asks about it.**
  
  - **`npm run agents -- --ci`** runs your `AGENTS_CI` command once, in a sandbox on `main`, and says whether it is green. It posts no status, files no ticket, and runs beside a live loop. `--ci="pnpm ci:local"` tries a command that isn't in `.env` yet. Before, the first test of the command was the first epic to finish, and a failure caused by the sandbox (a service not started, a tool missing from the image) arrived as a "CI is red" bug for an agent to fix in the code.
  - **`/update-imick-skills` asks "Turn on local CI?"** on a project that has the loop and no `AGENTS_CI` yet. On a yes it drafts the command from your CI workflow, tries it with `--ci`, and tells you to set the variable only once it is green. `/setup-imick-skills` tries it the same way.
  
  **Existing setups:** `/update-imick-skills` brings over the loop's `main.mts` and asks the question.

- [#143](https://github.com/imick-io/skills/pull/143) [`e4ea00d`](https://github.com/imick-io/skills/commit/e4ea00d2f40e2885cb1c35453d264efda0f7a286) Thanks [@imick-io](https://github.com/imick-io)! - **The loop tells you in Slack when it falls asleep, with the moves that restart it, and you can make them there.** When a pass finds nothing the loop may do, it posts one message listing what waits on you, the move that frees the most first. Each move says three things: what is asked of you (the question as the agent last worded it), what closing it frees (the tickets it holds back, by name, and the epic whose PR can't open until then), and the exact reply that unblocks it. A verified PR that is yours to merge is listed the same way. Before, the loop slept silently and you found out when you looked.
  
  - **Once per change.** The notice is sent when the list of what waits on you changes, and again after 12 hours, not at every idle wait. A step of yours that holds nothing back is counted, not listed. With nothing waiting, it says the queue is empty.
  - **Reply in its thread** (needs the Slack bot, `SLACK_BOT_TOKEN`):
    - `[#12](https://github.com/imick-io/skills/issues/12) <your answer>` puts your answer on issue 12, and an agent goes on from it, in every mode. This works for anything in the list, including questions asked before the bot existed.
    - `[#12](https://github.com/imick-io/skills/issues/12) done` closes a step that was planned as yours (`human-step`).
    - `[#12](https://github.com/imick-io/skills/issues/12) run` or `[#12](https://github.com/imick-io/skills/issues/12) skip` settles a Run ticket.
    - `wake` starts a pass now; `status` says what the loop is doing.
  - A reply that changes something (an answer, `done`, `run`, `skip`, `wake`) ends the sleep: the loop passes again as soon as it reads it, within `AGENTS_POLL_MINUTES`. Replies under the three notices before the newest are read too.
  - With only the alerts webhook, the notice still arrives, one way.
  - `AGENTS_SLEEP_NOTICE=0` turns it off.
  
  **Existing setups:** `/update-imick-skills` brings over the loop's `main.mts`. Restart the loop.

## 1.33.0

### Minor Changes

- [#140](https://github.com/imick-io/skills/pull/140) [`5d6c1c9`](https://github.com/imick-io/skills/commit/5d6c1c96cabfa400fd6d4a66cae24a4e0ed10746) Thanks [@imick-io](https://github.com/imick-io)! - **Local CI: the loop can run your CI itself instead of waiting on GitHub Actions.** Set `AGENTS_CI` in `.sandcastle/.env` to one command that runs what your CI workflow runs (lint, types, unit and integration tests), and for epics the loop takes CI over:
  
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

- [#139](https://github.com/imick-io/skills/pull/139) [`b61ffb4`](https://github.com/imick-io/skills/commit/b61ffb4438c418e6a07b315fa6ce4af55f4287e5) Thanks [@imick-io](https://github.com/imick-io)! - **Run the loop on a version: `npm run agents -- --version=v1.1`.** It works only on the epics labelled `version:v1.1`, and exits once every one is closed. Before, a version meant listing its epics by number with `--epic=`, and an epic added to the version later, or the suites epic the loop files itself, was left out until you restarted with a longer list. The version's epics are read again on every pass, so both are picked up. A name no open epic carries is said at the start and in `--dry-run`. It combines with `--epic`, `--tickets` and `--area`, and works with `agents:awake` too.
  
  **Existing setups:** `/update-imick-skills` brings over the loop's `main.mts`. Restart the loop.

- [#137](https://github.com/imick-io/skills/pull/137) [`442b5a7`](https://github.com/imick-io/skills/commit/442b5a7cc713fd2011fba79841230e8c662a1781) Thanks [@imick-io](https://github.com/imick-io)! - **Answer the loop from Slack.** With a Slack bot token, the loop's questions are posted by the bot, and your reply in a question's thread is your answer. The loop copies it onto the issue as your comment and an agent goes on from it, so a question asked at night no longer holds its epic until you are back at a terminal.
  
  - **Every mode.** In normal mode, a ticket an agent hands back to you is now asked in Slack too, with the agent's "Needs you" line, and your answer is applied by an agent. Before, a hand-back in normal mode reached Slack not at all, and an answer waited for you to relabel the ticket.
  - **Long suites are asked, not parked.** A Run ticket over `AGENTS_SUITE_MAX_MINUTES` is asked in Slack: reply `run` and the loop runs it however long it takes, `skip` and it is closed as not planned.
  - **Only your replies count** (`SLACK_USER_ID`): a reply can start a build. The loop reads the threads every `AGENTS_POLL_MINUTES`, so it needs no public address. Questions stay open for 14 days.
  - Without the bot token nothing changes: questions go out through the alerts webhook, one way.
  
  **Existing setups.** `/update-imick-skills` brings over `.sandcastle/main.mts` and `.env.example`. Then, to turn it on:
  
  1. Create a Slack app at https://api.slack.com/apps (From scratch) with the bot scopes `chat:write` and `channels:history` (`groups:history` for a private channel), and install it to your workspace.
  2. Invite it to the channel the questions go to: `/invite @<app>`.
  3. In `.sandcastle/.env`: `SLACK_BOT_TOKEN=xoxb-…`, `SLACK_CHANNEL_ID=<the channel's ID>`, and `SLACK_USER_ID` if it isn't set yet.
  4. Restart the loop.

### Patch Changes

- [#138](https://github.com/imick-io/skills/pull/138) [`340b6a1`](https://github.com/imick-io/skills/commit/340b6a17748fb85dcbeb0e135217d5dc8a00c914) Thanks [@imick-io](https://github.com/imick-io)! - **Four ways an epic stalled with nothing wrong in it.** From one night of a loop building a version, where a person had to step in each time:
  
  - **No more "CI is red" ticket for the loop's own gate.** On a verified epic PR whose only red check was `epic-gate`, the loop filed a bug to "fix CI". No job had failed: the gate was red because that ticket was open, and it stayed open because no commit could turn the gate green. The loop now leaves `epic-gate` and `verify-epic` out of what counts as CI, waits for the gate to be evaluated, and asks you once when it is still red after 30 minutes, with the gate's reason. `/why-sleeping` no longer lists such a PR as "fix the failing checks", and no longer says a PR is "being verified" when no loop is running.
  - **An epic held only by your steps is said.** When every ticket left open in a built epic's milestone is a `human-step`, the loop tells you in Slack which steps hold its PR, once. `/to-tickets` now puts a step that can only be done after the epic ships (on the deployed app, say) in the go-live epic's milestone, or in none.
  - **A checkout left on an epic branch no longer fails every pass.** Git gives a branch to one worktree, so `git worktree add` failed while the main checkout sat on the epic's branch. A clean checkout with nothing unpushed is detached at the same commit, with a line in the log; otherwise the error says what to commit or push.
  - **An approved spec whose tickets exist isn't cut twice.** The ticket-cutting agent first lists the milestone's tickets and cuts only the slices that have none. `/product-design` closes its UI spec after cutting the tickets.
  
  **Existing setups:** `/update-imick-skills` brings over the loop's `main.mts` and the skills. Restart the loop.

- [#142](https://github.com/imick-io/skills/pull/142) [`b12a176`](https://github.com/imick-io/skills/commit/b12a176d0a0be3c50319f7a5aa082b81c7ee6170) Thanks [@imick-io](https://github.com/imick-io)! - **`/update-imick-skills` walks you through a release's setup steps instead of only listing their first line.** For a release that asks for something outside the repo (the Slack app for answering the loop from Slack, say), the update now reads the numbered steps under "Existing setups", offers to take you through them one at a time, and names the keys to add to your own `.sandcastle/.env`. A key you choose to bring into `.env.example` now arrives with the comment above it, which says what it is for and how to get its value.

## 1.32.0

### Minor Changes

- [#134](https://github.com/imick-io/skills/pull/134) [`125f8a1`](https://github.com/imick-io/skills/commit/125f8a1cde12ecfdb92b8cfee9b5d8c5d610c8af) Thanks [@imick-io](https://github.com/imick-io)! - **The loop decides more, stops less, and no longer hands you a broken sandbox.** From three weeks of loop logs, issue comments and CI runs on four projects: from just under half to four fifths of the tickets handed to a person needed no person. They were design findings that already named their fix, bug diagnoses with a recommended option, and sandboxes where the app wouldn't start.
  
  - **Design rounds never hand a ticket back.** A must-fix finding still open after the last round is fixed once more and the ticket lands. The finding is listed on the epic, and `/verify-epic` checks it on the finished branch and files what still shows as a bug. The same goes for a round that couldn't photograph the screens. Before, the ticket went to `ready-for-human` asking "what to do" about a finding whose fix was written beside it. The fix prompt now has the agent look at the other width too (phone for a desktop finding): a fix for one that broke the other was the usual way a round was lost.
  - **Agents decide what can be undone.** A build agent that meets an open call (a UI or copy choice, a default, a library, two readings of a criterion, a missing seed record) makes it and records it on the issue as `**Decided by the loop** (<confidence>%)`, in every mode. A bug agent whose diagnosis ends on a choice between sound fixes takes the one it would recommend. A person is asked only for money, real credentials or personal data, deleting, publishing, a call against the Brief or an ADR, or access the agent doesn't have. `/verify-epic` settles what it can (creates the missing test account, reads the spec for an ambiguous criterion) before calling a check "unsure".
  - **A broken sandbox is retried, not handed to you.** An agent that can't work because a service is down, the app was killed for memory or `sandbox-env` is incomplete ends with `<sandbox-failure>`; the loop releases the ticket, backs off and tries again, with a Slack alert at the third failure. A project can also write `.sandcastle/sandbox-check.sh`: the loop runs it in every sandbox after the setup, and a red check fails the sandbox before an agent spends a run in it.
  - **`AGENTS_MACHINE_MAX`**: the most sandboxes on the machine, every project's loop counted. Two loops on one machine, each within its own `AGENTS_MAX_PARALLEL`, were enough to run it out of memory, and the kills and timeouts that followed looked like failing tickets.
  - **`AGENTS_CHECK`**: the project's lint command, run by the loop itself in the sandbox on each ticket after its code review. Red goes to one fix run; the ticket lands either way. The prompts already ask agents to lint, and a red lint step was still a common way for an epic's CI run to fail.
  - **`agent-browser` is in the sandbox image**, running on the Chromium already there. The prompts named it, the image didn't have it, so agents fetched it on every run or wrote their own Playwright sign-in script first. The build, bug and verify prompts now point at `docs/agents/design-capture.md` for running the app and signing in.
  - **The loop keeps its own log**, `.sandcastle/logs/loop.log`: every line it prints, with the time, and how long each agent run took. `/why-sleeping` points at it for what happened earlier.
  - **`/run-design-epic` no longer waits or runs the slow suites per ticket.** A checkpoint ticket shows you its screens and lands; changes you ask for become a follow-up ticket taken next. The whole browser or device suite runs once for the epic, not in each ticket's code review, where it took hours and failed on screens other tickets owned. Open findings after round 3 are fixed once more and the ticket lands, as in the loop. `/run-epic` starts without asking about permissions or services.
  - **`/brand` and `/product-design` build their recommendation** instead of asking about it: a call the agent is 80% sure of goes into the screen, named in a line for you to overrule.
  - **`/brand`'s lint guard no longer makes every ticket conflict.** On a codebase that already has screens, files that fail carry a "design guard: pending" disable comment that their ticket deletes, instead of every ticket editing one list in the linter's config.
  - **Triage puts an issue about an unmerged epic's screens in that epic's milestone**, so the loop builds it on the epic's branch. Without the milestone such tickets were built from `main`, where the code didn't exist, and came back to you.
  
  **Existing setups.** Run `/update-imick-skills`: it brings over `.sandcastle/main.mts`, the `Dockerfile` (your project block is kept), `.env.example` and the changed prompts (`implement`, `bug`, `suite`, `verify`, `design-fix`). Then:
  
  1. Rebuild the image for `agent-browser`: `npx sandcastle docker build-image`.
  2. Restart the loop.
  3. Optional, in `.sandcastle/.env`: `AGENTS_CHECK=<your lint command>`, and `AGENTS_MACHINE_MAX=<n>` in each project when two loops share a machine.
  4. Optional: write `.sandcastle/sandbox-check.sh` (exit non-zero with one line when `sandbox-env` lacks a variable the app needs, the database doesn't answer, or the app doesn't come up).
  
  A ticket an older loop handed back for its design review picks up with a re-check when you relabel it, and lands under the new rule. If you relied on normal mode to ask you about every open product call, read the `**Decided by the loop**` comments instead: nothing is asked for a call that can be undone.

- [#135](https://github.com/imick-io/skills/pull/135) [`ba95869`](https://github.com/imick-io/skills/commit/ba958699648d076b99429ee18a96e328d92ea382) Thanks [@imick-io](https://github.com/imick-io)! - **The tracker's roadmap is rebuilt around what you look at, and the page builds in seconds.** The roadmap now answers three more questions without leaving it: what is stuck on you and why, what the loop decided in your place, and how each epic's build is going.
  
  - **Waiting on you, first.** A bar at the top of the roadmap lists what is stuck on you, most held up first, each with its reason: `money`, `access`, `your call`, `verify call`, `suite`, `your step`. Three reasons are the loop's own business (`sandbox`, `design`, `conflict`) and are marked in amber: such a ticket can usually go back to the agents. The same reason shows on the ticket's line, after "Stuck".
  - **Decided for you.** Every call the loop made instead of asking (`**Decided by the loop**`, `**Assumed by the loop**`) in the last 14 days, in one list, newest first, with its confidence, the ticket and the epic. The ones made since you last opened the list are bold. A ticket with such a call carries a `decided` tag, and hovering it shows the call.
  - **Only what is still open.** Done epics leave the columns (one folded line; "Show done epics" brings them back), so the first column is what is being built now, with the epics that need you at its top. An open epic's done tickets fold under one "N done" line. The key and the list of what blocks the queue are folded until you open them. The roadmap uses the window's width. On one project the five open epics now fit side by side in one screen; before, they were spread down about 4,300 pixels of page, behind thirteen done epics and a sideways scroll.
  - **How each epic is going.** Each epic shows what is left by who acts (stuck on you, building, queued, blocked), its PR and whether CI is green, the calls decided for you, tickets handed back, bugs its verify step filed, and design findings that landed unchecked.
  - **Time, on the loop's machine.** With the loop's new log (`.sandcastle/logs/loop.log`), a ticket shows its agents' time once it passes an hour and a half (hover for build, design, fix and review apart), an epic its total, and the Loop panel the last 24 hours: tickets landed, agent hours, retries, how many were a broken sandbox, and the slowest run. The hosted page shows the parts that come from GitHub.
  - **Builds in seconds.** A build after the first reads the open issues and the closed ones updated since, side by side, and keeps the rest in `.git/tracker-cache.json`: 28 s to 4 s on a repo of 760 issues, 68 s to 6.5 s on one of 2,000. The loop rebuilds the page around every pass, so this was a minute of each pass. `node tracker/build.mjs --full` reads everything again.
  - A page whose script doesn't parse is no longer written: the build fails instead of leaving a blank tracker.
  
  **Existing setups.** `/update-imick-skills` copies the tracker's `build.mjs`. A hosted tracker needs `vercel deploy --prod` from `tracker/` once more; for the CI mark on an epic's PR, give its `GITHUB_TOKEN` **Commit statuses: read** (without it the mark is left out). Times and the last-24-hours figures need the loop from the previous release.

## 1.31.1

### Patch Changes

- [#132](https://github.com/imick-io/skills/pull/132) [`dd3c8fa`](https://github.com/imick-io/skills/commit/dd3c8fa59a71df5eaa8cab53c0ee48654a9581a9) Thanks [@imick-io](https://github.com/imick-io)! - **An epic no longer waits forever after its person's call is closed.** When `/verify-epic` found no failure but filed "Verify-epic: needs a person's call", it set the `verify-epic` status to `failure`. Closing that ticket as done pushes no commit, so the status never changed and the epic's PR stayed open with every ticket closed. The loop now sets the status to `success` when every ticket closed since the check is a person's call closed as done, then merges or hands the PR over as its mode says. A call closed as not planned, or a failure closed without a commit, leaves the failure standing.
  
  **Existing setups:** `/update-imick-skills` brings the loop's `main.mts` over. Restart the loop.

## 1.31.0

### Minor Changes

- [#130](https://github.com/imick-io/skills/pull/130) [`c0ec926`](https://github.com/imick-io/skills/commit/c0ec926e6beaaf173ac228d51f7e5f93aabb25a0) Thanks [@imick-io](https://github.com/imick-io)! - **A version can be built on its own branch and reach `main` only after the slow suites ran on it.** With `AGENTS_SUITES=version` in `.sandcastle/.env`, the epics of a version (one `version:<v>` label) stop running the suites of `test-suites/` and stop merging into `main` one by one. For a product that is live and ships version by version.
  
  - **A version branch.** For a version with open epics and none closed yet, the loop cuts `version/<v>` from `main` and files the version's suites epic, "<v>: the slow suites, then main". Every epic of the version then branches from `version/<v>` and its PR merges into it. The loop keeps the version branch on top of `main`.
  - **No epic runs a suite.** `/to-tickets` cuts no Run ticket, the loop files none for the epic's diff, and a Run ticket it finds under an epic of the version is closed as not planned.
  - **The suites run once, when the version's last epic is closed**, on the version branch: one Run ticket under the suites epic for each suite that is stale there. Red runs file bugs that are fixed on the version branch.
  - **Then `main`.** When every run is closed, the loop opens the PR from `version/<v>` to `main` and asks you to merge it. It never merges it by itself, in any mode.
  - **Nothing changes unless you set it.** The default stays `AGENTS_SUITES=epic`, and a version that already has a closed epic stays on `main` with per-epic runs.
  
  To turn it on: make the project's pull-request workflows run on `version/**` as well as `main`, add `AGENTS_SUITES=version` to `.sandcastle/.env` and restart the loop. Nothing of a version is on `main` until its PR is merged, so a step that waits for an epic to be deployed waits for the version. `/update-imick-skills` brings the loop's `main.mts` and the `.env.example` line over; a project that already has a `test-suites/README.md` copies the new section "Once per version, on a version branch" from the template by hand.

## 1.30.1

### Patch Changes

- [#128](https://github.com/imick-io/skills/pull/128) [`9c8a11f`](https://github.com/imick-io/skills/commit/9c8a11f892bc5fede6015a2cd8c7a03df2b5eba3) Thanks [@imick-io](https://github.com/imick-io)! - `/why-sleeping` no longer says the loop is building a ticket just because the ticket is assigned and a loop process is alive. It now reads what this project's loop holds (its status and claims files), and reports a ticket that is assigned while the running loop doesn't hold it as what it is: a claim the loop skips on every pass, with the command that clears it and the facts to judge by (when it was assigned, what the loop holds, where the ticket's branch stands). The same goes for an `agent:planning` label the running loop isn't planning under.
  
  It also reads the right project: started from a subfolder or a worktree, it reads the main checkout's loop and status files, and where a process's working folder can't be read it falls back on the checkout's lock file instead of reporting no loop.
  
  Existing setups: nothing to do beyond updating the skill.

## 1.30.0

### Minor Changes

- [#126](https://github.com/imick-io/skills/pull/126) [`f70c04f`](https://github.com/imick-io/skills/commit/f70c04f28fcc06acfc334c8614fd187ac82c14ab) Thanks [@imick-io](https://github.com/imick-io)! - **Design rounds stop redesigning the app one ticket at a time.** A ticket's design review now holds it only for what is the ticket's own, reviews it in full once, and re-checks its fixes after that. From the logs of one design epic: 6 of 16 tickets landed in 42 hours, a tokens ticket was photographed 330 times a round and grew to 119 commits fixing other tickets' screens, and a ticket about a test was held for findings the loop itself then said belonged elsewhere.
  
  - **Findings are sorted.** The critic still says everything it sees, and marks each finding as the ticket's own (the ticket asked for it, or its commits caused it) or seen `elsewhere` (already so before the ticket, or a change to what a screen does). Only a must-fix of the ticket's own holds the ticket and goes to the fix.
  - **What is seen elsewhere is passed on, not fixed in place.** It is commented on the open ticket of the epic that owns the screen, or listed on the epic issue as "Design findings outside #n". Work an open ticket is already going to build (the new shell, while the shell's ticket is open) is no longer a finding at all.
  - **One review, then re-checks.** Round 1 judges the ticket's screens in full. Rounds 2 and 3 photograph only the findings' screens and what the fix touched, and can only close a finding, keep it open, or report what the fix broke. Before, every round was a new full review that found new things, so three rounds rarely converged.
  - **The ticket's own screens.** The critic photographs the screens the ticket names. A ticket that names none (tokens, a shared component, a refactor) is judged on the preview route, or on up to four screens, not on every screen its diff reaches.
  - **The whole epic is still judged, once.** `/verify-epic` looks at every screen the epic changed against `DESIGN.md`, in each theme and at phone width, and checks each "outside #n" finding on the finished branch: one that still shows is filed like any other failure.
  - **A ticket that comes back picks up where it stopped.** After a design hand-back and your answer, the next round re-checks the open findings against what you said, where it used to start three new rounds. The same holds for a ticket whose rounds a loop restart cut short, when the machine still has its record in `.sandcastle/design/`.
  - **Fix agents keep to the list.** The fix prompt now says to fix only the findings it was given, and to change how a screen looks, not what it does: a finding that needs a change of behaviour is left and handed to a person.
  - **Less time on the camera.** The critic and the fix agent use the capture recipe's own command and the browser already in the sandbox; they no longer write their own harness or download a browser unless a screen can't be reached otherwise.
  
  `/run-design-epic` follows the same rules: its reviewer sorts findings, `design verdict` passes on the ticket's own, a later round's shared-component change is re-photographed on the gallery or two screens (not every screen), and `design publish` posts the findings seen elsewhere to their ticket or the epic.
  
  **Existing setups.** Run `/update-imick-skills`: it brings over `.sandcastle/main.mts`, the changed `design-review-prompt.md` and `design-fix-prompt.md`, and the new `design-recheck-prompt.md` (the loop fails a re-check without it). Then restart the agent loop. `AGENTS_DESIGN_ROUNDS` still caps the rounds (3: one review and two re-checks). A ticket already stuck in rounds under the old rules is not sorted after the fact: say on it what to land, or reset its branch.

## 1.29.0

### Minor Changes

- [#123](https://github.com/imick-io/skills/pull/123) [`60188b3`](https://github.com/imick-io/skills/commit/60188b3c027e0af49bfeb856b1b6b0087c31351c) Thanks [@imick-io](https://github.com/imick-io)! - **A slow test suite no longer takes the agent loop for the day without you choosing it.** A `Run <suite>` ticket now says what the run costs and what skipping it risks, and the loop stops starting long suites on its own.
  
  - **A time limit on suite runs.** The loop only starts a suite that takes up to `AGENTS_SUITE_MAX_MINUTES` (60 by default, `0` for no limit, in `.sandcastle/.env`). A longer one is handed to you (`ready-for-human`) when its turn comes, with three ways on: run it yourself and close the ticket, relabel it `ready-for-agent` to have the loop run it however long it takes, or close it as not planned to skip it. Before, the loop started every `sandbox`, `host` and `workflow` suite, and an 8-hour suite held a slot for 8 hours. **After updating:** restart the loop, and set `AGENTS_SUITE_MAX_MINUTES` if 60 minutes is not your limit (a suite of 75 minutes is now handed to you).
  - **The last recorded time.** A green report now reads `Ran <name> on <sha>: green in 39m.`. The loop and the tracker go by that measured time; the suite file's `takes` only stands in until a run has recorded one.
  - **A risk level on every Run ticket.** `/to-tickets` writes `Risk: low|medium|high` with its reason when it cuts the ticket, from what the slices are meant to change. When the ticket's turn comes, the loop comments what the epic's branch really changed in what the suite covers (source files and lines; tests and docs counted apart) and the level that gives, and says so when it differs from the planned one. A Run ticket the loop files itself carries both from the start.
  - **On the tracker.** A Run ticket's line in the roadmap shows the time (`~` in front when it is still the suite file's figure) and the risk, and a finished one shows what it took. The Test suites tab shows each suite's last recorded time and the risk of its open run.
  
  `test-suites/README.md` has a new section, "Time and risk: should it run?"; copy it from the template if your project's README is older.

- [#124](https://github.com/imick-io/skills/pull/124) [`5695fe4`](https://github.com/imick-io/skills/commit/5695fe44a800df4fec30c5dbb2aa5c3b95ef5ccf) Thanks [@imick-io](https://github.com/imick-io)! - **The tracker shows what the loop is doing, above the roadmap.** A new Loop panel lists what the agents are working on, what is next in the queue, and what they can't start, grouped by what holds it.
  
  - **Why it sleeps.** Every ticket for an agent that can't start is followed down its blocked-by chain to the issue the chain ends on: a ticket stuck on you, an epic waiting for its design or its merge, a hand-run epic. Each of those is listed with the tickets it holds, most held first, red when the move is yours. With nothing building and nothing ready, the panel reads "Nothing it can start" and that list is the answer.
  - **The loop's own state**, when the page is built on the machine the loop runs on: building, asleep until when, waiting out a usage limit, backed off after a failure, a stop requested, or not running. It comes from the loop's status file (`.git/agent-loop-status.json`), so the hosted tracker shows the queue without it.
  - Tickets that only wait on work an agent is already building or about to take are folded under "Later", not counted as blocked.

## 1.28.0

### Minor Changes

- [#121](https://github.com/imick-io/skills/pull/121) [`69f10d8`](https://github.com/imick-io/skills/commit/69f10d8f2d69e267792782406a5d57176371d6e7) Thanks [@imick-io](https://github.com/imick-io)! - **The agent loop and the epic gate use far fewer GitHub Actions minutes.** From a month of runs on five projects on the loop: most CI minutes went to runs that ended red or cancelled, and on open epic PRs around half of them went to a branch the next fix was about to change.
  
  - **CI on an epic's PR waits for the epic's last ticket.** Once the PR is open, a push from the loop says `[skip ci]` while the epic still has open tickets for agents (`ready-for-agent` or `ready-for-agent-debugging`: building, ready or blocked), and the last one to land runs CI. Before, only tickets building at that moment counted, so fixes that landed one after the other each ran the whole suite. A ticket handed to a person doesn't hold CI back, and when the last ticket pushes nothing (a Run ticket, a hand-back) the loop still pushes the empty commit that runs CI once. Merges of `main` after a resolved conflict follow the same rule. To run CI sooner on such a branch, re-run it from the PR or push to the branch yourself.
  - **Agents lint and format before they commit.** The build, bug, review and both conflict prompts now run the lint and format checks CI runs, on the files the branch changed. Nothing checked this before CI: a lint or format error was the most common failing step in three of the five projects, and each one cost a whole run.
  - **`epic-gate` no longer starts for commit statuses it doesn't read.** Only `verify-epic` is one of its inputs, but every status started the job, billed a minute each: a preview deployment's status on every push, for one. Projects pinned to `@v1` get this with the release, with nothing to change.
  - **`ci-change-gates.md`** adds two points: keep the cheap checks first and the job count low (each job is billed rounded up to a minute and repeats the install, and jobs side by side all run to the end when the lint fails), and read `runs-on` from a repository variable (`${{ vars.CI_RUNNER || 'ubuntu-latest' }}`) so CI can move to a cheaper runner and back with one command. `/setup-imick-skills` offers the first with its other CI changes.
  - **`test-suites/README.md`** says what `confirm-via` costs: a second, paid run of a suite that just passed locally. Add it only where CI catches what the local run can't.
  
  **Existing setups.** Run `/update-imick-skills`: it brings over `.sandcastle/main.mts` and the five prompts (merging them with your own changes). Then restart the agent loop. A project whose own `test-suites/README.md` exists keeps it; the `confirm-via` note is in the template only.

## 1.27.1

### Patch Changes

- [#119](https://github.com/imick-io/skills/pull/119) [`4ce6adf`](https://github.com/imick-io/skills/commit/4ce6adf8bf25e3eb3fe6b1ab6f73676adf7ca58b) Thanks [@imick-io](https://github.com/imick-io)! - **Fixes from a review of the whole repo.**
  
  - **`/update-imick-skills` no longer deletes a project's `.agents` folder.** Its cleanup of a stray `.agents` (left by the skills CLI in a project that keeps copies in `.claude/skills`) also fired in projects whose skills live in `.agents/skills`, removing the skills it had just installed, and could stop the update halfway. It now removes only a folder that this run created and that holds nothing but skills already copied into `.claude/skills`.
  - **`epic-gate` survives any milestone title.** An apostrophe in an epic's name ("User's profile") broke the check on every ticket close; the title now reaches the script as a variable.
  - **Agents' hand-back comments are recognised as theirs.** The loop's build, bug and suite prompts had the agent open a hand-back with `**Needs you:**`, without the AI disclaimer the loop uses to tell its own comments from yours, so such a comment could count as your answer. They now open with the disclaimer, then the `**Needs you:**` line; the tracker still shows that line.
  - **Setup copies `isolated-docker.mts`.** `/setup-imick-skills` and the README's by-hand steps left it out of the list of loop files, though `main.mts` imports it.
  - The README, `mac-setup.md` and the plugin's descriptions say what is there now: the full `GH_TOKEN` permissions `verify-epic` needs, every loop file, and what the plugin contains.
  
  **Existing setups.** Run `/update-imick-skills`: it brings the three prompts over. Nothing else to do.

## 1.27.0

### Minor Changes

- [#117](https://github.com/imick-io/skills/pull/117) [`2526b3f`](https://github.com/imick-io/skills/commit/2526b3f388e6c7f0b809204f2d97848efd2d4f57) Thanks [@imick-io](https://github.com/imick-io)! - **Red means stuck.** On the tracker, every ticket labelled `ready-for-human` used to be red, whether an agent had stopped on it or it was a device session planned for you weeks ago. Now the two are told apart.
  
  - **New label `human-step`**, beside `ready-for-human`: a step planned as yours from the start (a device session, an account to open, a go-live run). `/to-tickets` sets it. Without it, `ready-for-human` on a ticket means an agent stopped and handed it over.
  - **The tracker shows three things where it showed one.**
    - **Red, "Stuck":** an agent handed the ticket back or asked a question, or a fix waits for your review.
    - **Teal, "Your step":** a `human-step`, a suite only you can run, an issue to scope, a manual epic's ticket. Nothing has stopped on it.
    - A step turns red once work has stopped on it: an agent's ticket waits on it alone, or nothing is left for an agent in its epic. The hover says which.
    - The actions tab lists stuck items first and counts them apart, and the board has a "Your steps" lane.
  - **Every ticket that waits on you says what it needs in one line.** Hand-backs and questions from the loop, `/run-epic`, `debug-and-fix` and `verify-epic`, and human steps cut by `/to-tickets`, open with `**Needs you:** <the one decision or action>`. The tracker shows that line on hover, on the board and in the actions tab.
  - **Fast mode leaves your planned steps alone.** The loop no longer spends a run asking a question on a `human-step` ticket that already says what to do.
  - `/whats-next` and `/why-sleeping` list stuck tickets and your steps apart.
  
  **Existing setups.** Run `/update-imick-skills`: it copies the tracker's `build.mjs`, the loop's `main.mts` and its prompts, and creates the `human-step` label (`gh label create human-step --color 0e7480`). Then label what is already open, once: for each open `ready-for-human` ticket that a spec planned as a person's step (its title or body says so: "H1:", "Human step", "Founder:", "Runs via: human"), run `gh issue edit <n> --add-label human-step`. Leave tickets an agent handed back or filed with a question as they are. Until then every such ticket stays red.

## 1.26.0

### Minor Changes

- [#114](https://github.com/imick-io/skills/pull/114) [`21687a9`](https://github.com/imick-io/skills/commit/21687a9a369de67838acdfe056ad93baf072cad5) Thanks [@imick-io](https://github.com/imick-io)! - **Design comes first.** Until now the loop built whole epics on the stock theme, and the look was repaired afterwards in a redesign epic. This release puts the stack, the look and each epic's screens in front of the build, with you in the loop.
  
  - **New skill `/brand`**, once per product: a few questions on who uses it and how it should feel, three radically different looks of one preview screen to react to, then your pick written as `DESIGN.md` (tokens, type, components, do's and don'ts). It adds a pointer to `DESIGN.md` in `CLAUDE.md` and briefs the Design system epic, which puts the tokens, the shared components and a lint guard in code. The guard fails CI on a raw `<button>` or `<h1>`, a colour literal or an arbitrary utility value outside the shared components.
  - **`/scope-decomposer` asks a new product's stack once**, recommends one from the idea itself (with its reason and the strongest alternative, to make you think), and records it as an ADR and in the initiative's new **Stack** line. A product with screens gets a **Design system** epic ahead of every epic that builds screens.
  - **New label `needs-design`.** `/brief` asks, on an epic that changes what people see, whether to design its screens with you first. If so the epic keeps `ready-for-human`, and the loop plans and builds nothing on it until `/product-design` reaches "we agree", in every mode. On supersonic, `/scope-decomposer` asks once for the whole set: the look is never assumed. `/whats-next`, `/why-sleeping` and the tracker page show these epics as yours to design.
  - **Screens are reviewed as pictures.** In the loop, the builder of a ticket that changes what people see composes from `DESIGN.md` and looks at its screens before finishing; a critic that didn't build them then photographs and judges them (the design rounds, in this release's other entry). `/run-design-epic`'s critic reads `DESIGN.md` too.
  - **`verify-epic` no longer skips the screens of an epic with no agreed screenshots.** It judges them against `DESIGN.md`; with neither, it asks a person to look.
  - Autopilot planning takes an epic's agreed screens as your decisions, at 100%.
  
  **Existing setups.** Run `/update-imick-skills`: it reinstalls the skills, offers `brand`, copies the loop's `main.mts`, `implement-prompt.md` and `review-prompt.md` and the tracker's `build.mjs`, and creates the `needs-design` label (`gh label create needs-design --color 5319e7`). Then, by hand:
  
  1. On a product that has screens and no `DESIGN.md`, run `/brand`, then `/scope-decomposer <initiative>` to add the Design system epic.
  2. Add `needs-design` and `ready-for-human` to any open epic whose screens you want to agree first: the loop then plans and builds nothing under it, tickets already cut included, until `/product-design` takes the label off.

- [#116](https://github.com/imick-io/skills/pull/116) [`b93085a`](https://github.com/imick-io/skills/commit/b93085ae21626d85a4ae18d0a9006456ad14d10f) Thanks [@imick-io](https://github.com/imick-io)! - **The loop reviews screens for real, and `needs-design` now holds building too.**
  
  - **Design rounds in the agent loop.** In a project with a `DESIGN.md`, a ticket whose diff touches screen files goes through `/run-design-epic`'s rounds between its build and its code review. A fresh agent that didn't build the screens photographs them in the sandbox and lists what's wrong; a must-fix finding goes to a fix and another round, three at most. A ticket that passes gets a "Design review" comment saying so. One with a must-fix finding still open after the last round is not landed: it goes to `ready-for-human` with the findings, its work kept on its branch. When the app won't start in the sandbox the ticket lands on its code review alone, and its issue says the screens were not reviewed. Until now the review was one paragraph in the reviewer's prompt, which nothing checked.
  - **You can see what the critic saw.** Each round's screenshots are copied out of the sandbox to `.sandcastle/design/<ticket>/round-<n>/` on the loop's machine (never committed), and the issue's comment names the folder. `index.html` there is a review page: every ticket's verdict, findings and pictures, latest first. A ticket that passed keeps its last round only, one handed back keeps them all, and a ticket closed for a week (`AGENTS_DESIGN_KEEP_DAYS`) loses its folder at the loop's next start.
  - **Fast mode retries a failed design review once.** Its unblocking may send the first hand-back to be built again; a second one gets `agent:asked` and a Slack ping, and waits for your comment.
  - **`/brand` settles the shell too.** After the look, you agree the navigation and one page of each kind (list, detail, form), so no epic invents its own; `DESIGN.md` gains a **Shell and navigation** section and the Design system epic builds it as layout components.
  - **The Design system epic makes the screens photographable.** Its must-haves now include the capture recipe (`docs/agents/design-capture.md`) and a `sandbox-setup.sh` that starts the app, which the loop's critic needs.
  - **`needs-design` holds building as well as planning.** The loop no longer builds tickets that already sit under an epic labelled `needs-design` (an epic planned before you chose to design it). Its `--dry-run` says why such a ticket waits.
  - **The tracker's roadmap shows the design hold.** An epic labelled `needs-design` has a colour of its own, pink, and reads "Needs design". A ticket the loop would take next shows as waiting (grey) while its epic is `needs-design`, with the reason on hover.
  - The three flowcharts on the handbook page show `/brand` and `/product-design`.
  
  **Existing setups.** Run `/update-imick-skills`: it copies the tracker's `build.mjs`, the loop's `main.mts`, the trimmed `review-prompt.md` and the two new prompts, `design-review-prompt.md` and `design-fix-prompt.md`, into `.sandcastle/`. Then:
  
  1. The critic needs the app running in the sandbox. A product briefed with `/brand` from now on gets this from its Design system epic; on an existing one, if `.sandcastle/sandbox-setup.sh` doesn't start what the app needs, add it, and write `docs/agents/design-capture.md` (how to run the app, sign in as a seeded person and screenshot a route) for anything that isn't obvious from the dev script.
  2. Optional, in `.sandcastle/.env`: `AGENTS_DESIGN_ROUNDS` (3; `0` turns the rounds off, for a mobile app the sandbox can't run) and `AGENTS_DESIGN_FILES` (the changed files that mean a ticket changes screens; `*.tsx,*.jsx,*.vue,*.svelte,*.astro,*.css,*.scss`).
  
  A UI ticket now costs one to three extra agent runs for the critic (on the planner model) and up to two for fixes.

## 1.25.1

### Patch Changes

- [#112](https://github.com/imick-io/skills/pull/112) [`b216d37`](https://github.com/imick-io/skills/commit/b216d371e9a8027811866b566ec39fa4b037fcd9) Thanks [@imick-io](https://github.com/imick-io)! - `/setup-imick-skills` and `/update-imick-skills` keep lint running on pushes to `main`. Gating the slow jobs to pull requests had also gated lint, so a commit pushed straight to `main` (a doc, a design board, a hotfix) skipped it, and its lint errors then failed every later PR. `/update-imick-skills` now flags such a job as `lint-pr-only`.

## 1.25.0

### Minor Changes

- [#110](https://github.com/imick-io/skills/pull/110) [`2428ef7`](https://github.com/imick-io/skills/commit/2428ef75c20cb01e73ecadf977c1201e28760c53) Thanks [@imick-io](https://github.com/imick-io)! - `/run-design-epic` is faster. Rounds 2 and 3 are re-checks: they re-photograph only the pictures the last review named and the screens the fixes changed (every screen again when a fix reaches shared components), and the review page shows each screen's latest picture across rounds. And a project whose `docs/agents/design-capture.md` has a `Lanes` section (a second copy of the app's stack, with its own ports, database and queue) can run two tickets at once, paired so they don't collide; `design check` reports `lanes`. Without that section, a run is one ticket at a time, as before.

## 1.24.0

### Minor Changes

- [#108](https://github.com/imick-io/skills/pull/108) [`29ef825`](https://github.com/imick-io/skills/commit/29ef825b976391e0716361625a4737357ba6050d) Thanks [@imick-io](https://github.com/imick-io)! - `/run-design-epic` takes less time per ticket. Capture now photographs every viewport in light and only the phone in dark (a project's capture recipe can still ask for dark at more), which cuts the pictures in a round by about a quarter. Fix subagents run only the tests their change reaches; the whole slow browser suite runs once per ticket, in the code review.

## 1.23.0

### Minor Changes

- [#106](https://github.com/imick-io/skills/pull/106) [`ad2bf80`](https://github.com/imick-io/skills/commit/ad2bf80d6fcce4a526d4de049a19d6957cfc1f81) Thanks [@imick-io](https://github.com/imick-io)! - New skill `/run-design-epic <epic>`: `/run-epic` for an epic whose tickets change what people see. Each ticket's screens are photographed after the build, a fresh agent that never saw the builder's reasoning reviews the pictures, and the builder fixes its findings, for up to three rounds, before the usual code review and landing. A ticket with a `## Design checkpoint` heading waits for your yes before it lands. The findings go on the issue; the pictures stay on your machine under `.claude/design-runs/`, with one review page per epic. It needs a capture recipe at `docs/agents/design-capture.md` (how to run the app from a worktree, sign in as a seeded person and screenshot a route); the skill stops and writes one with you when it's missing.

## 1.22.1

### Patch Changes

- [#104](https://github.com/imick-io/skills/pull/104) [`837cd0f`](https://github.com/imick-io/skills/commit/837cd0ff1635cd29dbea760126fb77ad046343c5) Thanks [@imick-io](https://github.com/imick-io)! - The tracker page loads again. Since v1.22.0 it stopped on load with `ReferenceError: Cannot access 'outsideTickets' before initialization`, so the roadmap never rendered. Copy the new `tracker/build.mjs` into your project to pick up the fix ([#103](https://github.com/imick-io/skills/issues/103)).

## 1.22.0

### Minor Changes

- [#101](https://github.com/imick-io/skills/pull/101) [`e7913a3`](https://github.com/imick-io/skills/commit/e7913a33490bbd865a83ad33db4f5e2b8431bbdc) Thanks [@imick-io](https://github.com/imick-io)! - In fast and supersonic mode, the agent loop now reads a verified epic PR's checks before merging. If any check is red, it files a `ready-for-agent` bug under the epic (once per head commit) with the failing checks, so an agent fixes CI on the epic branch and the epic then re-verifies and merges. Before, the loop tried to merge, GitHub refused, and the loop pinged you once and then waited. The epic sat verified but unmerged until someone noticed. While a check is still pending, the loop waits. A merge GitHub refuses for any other reason, such as a required review, is still asked of you.

## 1.21.0

### Minor Changes

- [#99](https://github.com/imick-io/skills/pull/99) [`8c62501`](https://github.com/imick-io/skills/commit/8c62501b7e9e5cff9039170f52a7c6e85c13eb1e) Thanks [@imick-io](https://github.com/imick-io)! - A test suite can now run on the agent loop's own machine instead of in GitHub Actions. Give a suite that needs an emulator or a device `runs-via: host` and the loop runs its `command` on the host itself, one host suite at a time, then hands the result to the agent. Add `confirm-via: workflow <file> [-f key=value…]` to any `host` or `sandbox` suite to run its workflow once after a green local run, never after a red one, so fixing a red suite no longer costs a CI run per attempt. Existing `runs-via: workflow` suites work as before. Restart the agent loop after updating: the new `suite-prompt.md` needs the new `main.mts`, and an old loop fails its Run tickets on the missing `{{HOST_EXIT}}` argument.

## 1.20.4

### Patch Changes

- [#97](https://github.com/imick-io/skills/pull/97) [`f2e87bf`](https://github.com/imick-io/skills/commit/f2e87bf2301c215faaba72cc6c371166d47b3b46) Thanks [@imick-io](https://github.com/imick-io)! - The agent loop now files missing "Run <suite>" tickets for an epic whose PR is already open, not only before the PR opens. A suite added to `test-suites/` after the PR opened, or a fix that touches files a suite covers with no run yet, used to be skipped and the epic could merge without it; now the PR waits for the run ([#96](https://github.com/imick-io/skills/issues/96)).

## 1.20.3

### Patch Changes

- [#94](https://github.com/imick-io/skills/pull/94) [`448d532`](https://github.com/imick-io/skills/commit/448d532ca6509913513bb26eaddeab743510fb15) Thanks [@imick-io](https://github.com/imick-io)! - Suite runs no longer stall the agent loop or lose their results.
  
  - The agent loop's `.sandcastle/.env.example` sets `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`, so Claude Code no longer moves a long command into the background and leaves the agent waiting for a notification the sandbox never delivers.
  - `suite-prompt.md` waits for a run in foreground steps of at most 8 minutes, under the loop's 10-minute idle timeout. Before, an agent waiting on a CI workflow went quiet, was stopped at 10 minutes, and the retry started a fresh workflow run, so the result was never reported. A `workflow` suite now reuses a run already started on the commit under test, and a `sandbox` suite longer than 8 minutes runs detached with its output in a file.
  
  Existing projects: add `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1` to `.sandcastle/.env` (every key there reaches the sandboxes), and take the new `.sandcastle/suite-prompt.md` with `/update-imick-skills`.

- [#93](https://github.com/imick-io/skills/pull/93) [`3b62b7b`](https://github.com/imick-io/skills/commit/3b62b7bd228802c525bfca2f8b6dca1d01ff7413) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop: a "Resolve conflicts" ticket the loop files into an epic's milestone no longer makes the epic look planned (so its map still gets charted) or, once closed, look complete (so its PR isn't opened on an unplanned branch). An epic is complete only when its milestone holds a map or a spec.

## 1.20.2

### Patch Changes

- [#90](https://github.com/imick-io/skills/pull/90) [`671dd0b`](https://github.com/imick-io/skills/commit/671dd0b31f8632298a67bcdfbb4665225aece56b) Thanks [@imick-io](https://github.com/imick-io)! - **`/update-imick-skills` keeps a symlinks repo's layout.** In a repo whose `.claude/skills` holds links into `.agents/skills`, the update reinstalled each changed or new skill as a plain folder in `.claude/skills`, over its link, and left the old version in `.agents/skills`. It now moves the new folder into `.agents/skills` and puts the link back. Existing setups updated by an earlier version: for each skill that is a plain folder in `.claude/skills` but a link in the rest of the repo, move it over the old copy in `.agents/skills` and link it back (`ln -s ../../.agents/skills/<name> .claude/skills/<name>`).

## 1.20.1

### Patch Changes

- [#88](https://github.com/imick-io/skills/pull/88) [`d905f05`](https://github.com/imick-io/skills/commit/d905f05efdb563a709fcfe6bf3ba95ea1f45268a) Thanks [@imick-io](https://github.com/imick-io)! - **The tracker no longer renders empty.** Since 1.20.0, the page's script called the version comparison from the Progress table before defining it, so the first render threw `Cannot access 'verCmp' before initialization` and every tab stayed blank, locally and on Vercel. Existing setups: copy `skills/engineering/tracker/build.mjs` to `tracker/build.mjs` (`/update-imick-skills` does it), then rebuild the page or redeploy the hosted tracker.

## 1.20.0

### Minor Changes

- [#86](https://github.com/imick-io/skills/pull/86) [`6018bd5`](https://github.com/imick-io/skills/commit/6018bd5447a5e5830b869a70cdeb9f0bd5dc6c36) Thanks [@imick-io](https://github.com/imick-io)! - **Slow test suites run through tickets, not on every PR.** A repo's `test-suites/` folder holds one file per slow or special suite (a 30-minute backtest, an Android e2e that needs an emulator): its command, the paths it covers, how long it takes, and who can run it (`sandbox`, a GitHub `workflow`, or a `human`). `/to-tickets` adds a **Run \<suite\>** ticket to an epic whose slices touch what a suite covers, blocked by every other ticket so it runs last; the agent loop adds any the epic's real diff calls for before it opens the PR. The loop runs the ticket (or starts the workflow and waits): green closes it with the commit tested, red files bugs it then waits on. The epic's PR opens only once its suites passed. The tracker gains a **Test suites** tab: each suite, its last green run, and whether it's **stale** (commits to `main` touched what it covers since), with the command to file a run against `main`; a stale suite is also an action item. New label `suite-run`; `/setup-imick-skills` gets a Section I for it.
  
  **CI that skips what didn't change.** `setup-imick-skills/ci-change-gates.md` documents the shape for a Turbo monorepo: a `changes` job (`turbo --affected` plus `dorny/paths-filter`), the expensive steps (services, e2e, browsers) gated on its outputs, and one always-running `ci-ok` job as the single required check, with the pitfalls (a shallow checkout or missing `TURBO_SCM_BASE` silently runs everything; a workflow-level `paths:` filter leaves a required check pending forever; a Turbo graph missing a cross-package link skips tests that should run). `/update-imick-skills` reports three new CI issues with fixes: `no-change-gate`, `paths-on-required` and `no-aggregator`, and copies `test-suites/README.md` into projects on the loop or the epic workflow.
  
  **Epics have a version, and the roadmap shows one at a time.** Every epic carries a `version:<v>` label (`version:v1`, `version:v1.1`, `version:v2`…), set by `/scope-decomposer` from the initiative's version and moved by hand when an epic slips. The tracker's roadmap gets a version picker (remembered per viewer, defaulting to the lowest version with open epics), with **Backlog** (parked epics and tickets) and **No version** as entries of their own; the standalone bugs and small changes move from the bottom of the first column to a strip above the roadmap. Arrows now always run left to right one column at a time: a link that skips columns runs under the cards with a dot where it passes each column, instead of piling into the lane above. A blocker from another version is a dashed stub in a first column, amber when that version is later, and the Progress table groups epics by version. An open epic without a version, or one waiting on a later version's epic, is flagged in a banner and as an action item until fixed.
  
  Existing setups: `/update-imick-skills` asks which version the work so far is and labels every unlabelled epic with it (by hand: `gh label create version:v1 --color 0e8a16` and `gh issue edit <n> --add-label version:v1` per epic). For the rest, `/update-imick-skills` does it (new `main.mts`, `suite-prompt.md` and `plan-prompt.md` in `.sandcastle/`, `tracker/build.mjs`, the `suite-run` label and row, `test-suites/README.md`), then restart the loop. By hand: copy those files, add the `suite-run` row to `docs/agents/triage-labels.md` and `gh label create suite-run --color 0052CC`. For a suite run via a workflow, give the loop's `GH_TOKEN` **Actions: read and write**; for the hosted tracker's new tab, give its `GITHUB_TOKEN` **Contents: read**. Then write one `test-suites/<name>.md` per slow suite (the README says how) and, if that suite ran on every PR until now, drop its `pull_request` trigger.

## 1.19.1

### Patch Changes

- [#84](https://github.com/imick-io/skills/pull/84) [`d1b1486`](https://github.com/imick-io/skills/commit/d1b14868beda9294e6d681198864f4536cddf743) Thanks [@imick-io](https://github.com/imick-io)! - A ticket the agent found blocked (no commits) no longer stays stuck on a stale branch. The loop kept the ticket's branch between retries to preserve progress, so when the block was fixed on the epic branch meanwhile (another epic merged in, a dependency landed), each retry still read the old code and blocked again. A branch with no commits of its own is now reset to the epic tip; one with commits keeps them.

## 1.19.0

### Minor Changes

- [#81](https://github.com/imick-io/skills/pull/81) [`2e344fe`](https://github.com/imick-io/skills/commit/2e344fe4b59cb5bae07dd56887b378abd90fad0a) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop tickets finish much faster: the implement, review, bug and conflict agents now run the typecheck and only the tests their change can reach (`vitest related` with Vitest), in the foreground with a time limit, instead of the whole suite. The full suite still runs in CI on the epic's PR. Running every package's tests in several sandboxes at once overloaded the machine. Tests timed out on load, agents re-ran them, and then polled background runs for hours. The planner is also stricter about running tickets side by side: it holds a ticket back when it would edit the same files as one building, beyond a registration line or a list entry, because a conflict rebuilds the later ticket from scratch. Projects that changed the test line in `.sandcastle/implement-prompt.md` should merge the new rules into their own wording by hand.

- [#82](https://github.com/imick-io/skills/pull/82) [`fe67161`](https://github.com/imick-io/skills/commit/fe67161a95b0ac9e0b8193fb9855910089409f6d) Thanks [@imick-io](https://github.com/imick-io)! - When a built and reviewed ticket conflicts with its epic branch (other tickets landed meanwhile), the agent loop no longer throws the work away and rebuilds the ticket from scratch. It merges the epic branch into the ticket's branch, hands the conflict markers to an agent (`ticket-conflicts-prompt.md`, new) and lands the resolved result as one clean merge commit. Rebuilding stays the fallback when the agent can't resolve it or needs a product decision. Projects update by copying `main.mts` and the new prompt into `.sandcastle/`; the loop picks them up on restart.

## 1.18.1

### Patch Changes

- [#79](https://github.com/imick-io/skills/pull/79) [`ed4d9a2`](https://github.com/imick-io/skills/commit/ed4d9a2bd69328f0d1f12435638975c492a2df4b) Thanks [@imick-io](https://github.com/imick-io)! - The agent loop no longer gets stuck when an epic branch is pushed to from outside the loop while the loop still holds landed tickets it hasn't pushed. Each pass used to fail with `Not possible to fast-forward` and retry every 5 minutes. Now the loop merges the remote epic branch into its own, pushes, and carries on. If that merge conflicts, it stops with a message saying which worktree to merge in by hand.

## 1.18.0

### Minor Changes

- Run one agent loop per area, on as many machines as you like, without them colliding.
  
  - **`--area=mobile,crm`** scopes the loop to the epics labelled `area:mobile` or `area:crm` (an `area:mobile:<part>` counts as `mobile`) and to the tickets outside epics with those labels; `--area=none` takes what has no area label. It runs on like an unscoped loop instead of stopping, and doesn't triage. Give each machine its own areas, say `npm run agents:awake -- --area=mobile` on one and `--area=crm,api,none` on another, and the loops never share an epic branch, a planning run, a PR or a ticket. Don't run an unscoped loop beside them, since it takes everything. `--dry-run` shows the scope and warns when no open epic carries an area you named, and `/why-sleeping` says which areas the running loop has.
  - **The tracker shows each epic's area** as a pill on the roadmap and the epic board.
  
  Run `/update-imick-skills` in a project to get the new `.sandcastle/main.mts` and `tracker/build.mjs`. Areas come from the `area:*` labels your epics already carry (see `docs/agents/team.md`).

## 1.17.0

### Minor Changes

- [#76](https://github.com/imick-io/skills/pull/76) [`d066ca1`](https://github.com/imick-io/skills/commit/d066ca19ad00ecc98282a51fcb3ad47504d7854a) Thanks [@imick-io](https://github.com/imick-io)! - Point the agent loop at specific epics or tickets, and build a single ticket in a session.
  
  - **Scoped loop runs: `--epic=12,14` and `--tickets=31,32`.** The loop then works only on what you name: an epic brings everything under it (its planning, tickets, conflicts with `main`, its PR and the `verify-epic` check), a ticket is built and nothing more. No triage, no other epic or ticket. It still follows the usual rules (a `manual` epic, or a blocked, assigned or unlabelled ticket isn't taken) and says at start which named items it won't work and why. It exits once nothing in scope is left: every ticket landed, in a PR or handed to a person, every epic closed. The flags combine with each other and with `--once` and `--dry-run`, and `/why-sleeping` says when the running loop is scoped. With pnpm: `pnpm agents:awake --epic=12`. With npm: `npm run agents:awake -- --epic=12`.
  - **New skill: `/run-ticket <n>`.** `/run-epic` for one ticket, with no Docker or Sandcastle: it claims the ticket, branches, builds and reviews it with the loop's own prompts in subagents, and lands it the way the loop would. A ticket under an epic merges onto the epic branch and closes, and the epic's PR goes up when it was the last open ticket. Any other ticket (a bug, a small enhancement) arrives as a PR to `main` with `Fixes #n`, labelled `ready-for-review`. Install it with `npx skills@latest add imick-io/skills --skill run-ticket`.
  
  Run `/update-imick-skills` in a project to get the new `.sandcastle/main.mts`. **npm projects:** change the `agents:awake` script to `"caffeinate -i npm run agents --"`, so npm passes the flags through to the loop. pnpm and yarn projects need no change.

## 1.16.0

### Minor Changes

- [#74](https://github.com/imick-io/skills/pull/74) [`26e4107`](https://github.com/imick-io/skills/commit/26e4107283e24688b6b05d30aa144e7a9b94916b) Thanks [@imick-io](https://github.com/imick-io)! - The tracker's roadmap is easier to read at a glance.
  
  - **Done epics are green.** They stay folded to one line, now with a green edge and tint and "✓ Done · N tickets" in green, instead of grey.
  - **New colours:** blue is an agent on it (a ticket being built or fixed, an epic being built), and purple is an agent next (a ticket queued, an epic being planned). Green now means done everywhere: done epics, struck-through done tickets, progress bars, approved specs. Red still means you, amber not sorted, grey waiting.
  - **Tickets in no epic are grouped by kind** instead of in one "Outside epics" card: Bugs, Small changes, To scope, Waiting on the reporter, Not doing, Not sorted, and Backlog last. Each group is its own card at the bottom of the first column, showing only when it has tickets, and is outlined in red when one of its tickets needs you.
  - **Two legends:** one for epics (needs you, building, planning, waiting, done) and one for tickets (you, agent on it, agent next, not sorted, waiting, done, backlog), each saying what the colour asks of you.
  
  Run `/update-imick-skills` in a project to get the new `tracker/build.mjs`.

## 1.15.0

### Minor Changes

- [#72](https://github.com/imick-io/skills/pull/72) [`324309f`](https://github.com/imick-io/skills/commit/324309f26ca9759b0e1c07e1aeca4bcd1d5b24cc) Thanks [@imick-io](https://github.com/imick-io)! - The tracker's roadmap shows every ticket, and its links are easier to follow. It's now the page the tracker opens on.
  
  - **Outside epics:** a card at the bottom of the roadmap's first column lists the tickets in no epic. Those are standalone bugs and small changes from triage, including the children of a split email, each shipped as its own PR to `main`. They used to show nowhere until their PR waited for your review. They now appear with the same chips: blue while queued, green while an agent fixes them, red with "YOU" when it's your turn. Tickets closed in the last two weeks stay listed, and the backlog comes last. The Epic board's menu has the same "Outside epics" entry, with its lanes and blocking graph.
  - **Clearer links between epics:**
    - An arrow is solid while the epic still holds the next one back, and dashed once it's done.
    - Lines are drawn above the cards, with a dot at the start and an arrow at the end. A link that skips a column runs along a lane above the cards instead of across them.
    - Hover an epic to see only its links, in blue, with the other epics dimmed.
    - Each card says it in words: "after [#7](https://github.com/imick-io/skills/issues/7)" and "then [#11](https://github.com/imick-io/skills/issues/11)".
  - **Order:** backlog tickets come last everywhere on the roadmap.
  - **Roadmap first:** it's the first tab and opens by default, unless you last left the tracker on another tab.
  
  Run `/update-imick-skills` in a project to get the new `tracker/build.mjs`.

## 1.14.0

### Minor Changes

- [#70](https://github.com/imick-io/skills/pull/70) [`cf928aa`](https://github.com/imick-io/skills/commit/cf928aad20002299fb9f53d5d65680650cef3a3b) Thanks [@imick-io](https://github.com/imick-io)! - Triage now splits an issue that bundles several asks into one issue per ask. You can paste a client's long email into an issue as is, without reading it.
  
  - **What it does:** when an issue asks for several separate things (three bugs, a bug plus two small changes, feedback mixed with requests), triage creates one child issue per ask. Each child quotes the client's own words, says `Split from #n`, and is triaged on its own:
    - a bug goes to the debugging queue, where the loop reproduces and fixes it;
    - a small change gets an agent brief;
    - a big feature becomes `needs-scoping`;
    - an unclear ask becomes `needs-info`.
  - **The original issue** gets a summary comment: a task list of its children, plus any feedback with nothing to act on. It's labelled `split`, a new role that, like `backlog`, sits in nobody's inbox. You close it once the children are done.
  - **Limits:**
    - Only separate asks are split. Two sentences about the same problem stay one issue, and a single big ask still goes to `needs-scoping`.
    - With more than ten asks, the whole issue goes to `needs-scoping` instead.
    - In manual `/triage`, the split is recommended first and waits for your go.
  - **Workflow:** the triage workflow (and the loop's triage) may now run `gh issue create`, and creates the `split` label. No new secret, and the caller workflow is unchanged.
  - **Other skills:** the tracker and `/why-sleeping` treat a split issue as a summary, not a ticket.
  
  For a project already set up, `/update-imick-skills` adds the `split` row to `docs/agents/triage-labels.md` and creates the label.

## 1.13.0

### Minor Changes

- [#65](https://github.com/imick-io/skills/pull/65) [`326c9cb`](https://github.com/imick-io/skills/commit/326c9cba76924fe0c2ebf74bb511ee604ecc375b) Thanks [@imick-io](https://github.com/imick-io)! - CI runs far less often on projects that use epics ([#62](https://github.com/imick-io/skills/issues/62)).
  
  - **The agent loop and `/run-epic` batch their pushes to an open epic PR.** While more of the epic's work is coming, a push says `[skip ci]`: main merged in before a ticket starts, or a fix landing while others are still building (`/run-epic`: still ready). The batch's last push runs CI, once, on the branch with every fix in. If the batch ends on a skipped push, because its last ticket failed or was handed back, the loop (or `/run-epic finish`) pushes an empty commit so CI still runs. That commit changes no files, so the epic's `verify-epic` status carries over.
  - **`/verify-epic` and `/run-epic` say not to re-run failed CI jobs by hand** while fixes are open or building: the batch's last push runs CI anyway.
  - **`/setup-imick-skills`, Section G (Epic PRs), offers CI settings that fit the flow**, for the project's own workflows:
    - `pull_request: branches: [main]`
    - `concurrency` with `cancel-in-progress`, so a newer push cancels the run it replaces
    - no full suite on `push: main`: the push to `main` keeps only the cheap jobs that save caches, so new PRs don't start cold
  
    For a project already set up, ask an agent to apply step 4 of Section G of `/setup-imick-skills` to its workflows.
  
  To get the loop change, run `/update-imick-skills` in each project, then restart the loop.

- [#66](https://github.com/imick-io/skills/pull/66) [`a121082`](https://github.com/imick-io/skills/commit/a121082c5621bd8b24c3a855279ad6d5242bd166) Thanks [@imick-io](https://github.com/imick-io)! - The agent loop now resolves conflicts between `main` and an epic branch in every mode, not just fast and supersonic.
  
  When merging `main` into an epic branch conflicts, the epic still pauses and gets a "Resolve conflicts" issue. An agent then resolves the merge on the epic branch, checks that no conflict markers are left, pushes and closes the issue with the list of files it resolved. Only when it can't does it ask you on the issue (`agent:asked`), with a Slack ping. Before, a normal-mode epic waited for you to merge by hand.
  
  The resolved merge reaches `main` only through the epic's PR, so you review it there. A `manual` epic's conflicts stay yours. `npm run agents -- --dry-run` lists the conflicts the next pass would take.

- [#64](https://github.com/imick-io/skills/pull/64) [`6c79729`](https://github.com/imick-io/skills/commit/6c797296dbe016e0957fcf4553cfbbebbee178ea) Thanks [@imick-io](https://github.com/imick-io)! - The agent loop no longer sleeps through work it could do.
  
  - **It wakes when GitHub changes.** While it waits (with nothing to do, or for a busy slot), the loop looks at your issues and PRs every 2 minutes. When one changed, for example you approved a spec, answered a question, merged an epic PR, or a ticket became ready, it runs a pass at once instead of sleeping out its 45 minutes. Changes on the tickets it's building don't count. Set `AGENTS_POLL_MINUTES` to change how often it looks, or to `0` for the old behaviour.
  - **It cleans up after a loop that died.** A crash, a power cut or `kill -9` used to leave tickets claimed and epics labelled `agent:planning` or `agent:unblocking`, so every later loop skipped them until you fixed them by hand. The loop now records what it holds (in `.git/agent-loop-held.json`). On start, it releases what a dead loop in the same folder left, and alerts you when it did. It doesn't release a claim made again since, such as one made with `/claim`. It also frees ticket, planning and check branches that dead sandboxes left checked out in `.sandcastle/worktrees/`; the commits on them are kept.
  - **A job that keeps failing no longer keeps the loop spinning.** A build, planning run, unblock, follow-up or conflict resolution that failed, or ran and changed nothing, used to count as work. The next pass then started at once and paid for the same model run again, so the loop never slept. Now that job backs off: it's tried again after 5 minutes (`AGENTS_RETRY_MINUTES`), then 10, 20 and so on, up to every 4 hours. You get one Slack alert at its third strike instead of one each time, and the rest of the queue goes on. A planning run counts as progress only when it changed the epic's issues (new tickets, a closed decision, an edited spec), not when it only commented. Restarting the loop clears the backoff.
  - **Ready tickets no longer wait for a planner that picks none.** With nothing building, there's nothing to clash with, so the oldest ready ticket starts. Each pass now logs why ready tickets didn't start: held back by the planner, an epic paused on a conflict, a claim lost to someone else. A lost claim is tried again after 5 minutes instead of 45.
  - **`npm run agents -- --dry-run`** prints what the next pass would do (build, plan, verify, triage, unblock), and what is backed off and why, changing nothing. It's safe to run beside a running loop; add `--json` for scripts.
  - **The loop keeps a status file** (`.git/agent-loop-status.json`): what it's doing, asleep until when, what it's building, what's backed off and why the last pass started nothing. `/why-sleeping` reads it, so it knows the loop's state even when you started the loop by hand.
  
  To get it, run `/update-imick-skills` in each project, then restart the loop.

- [#69](https://github.com/imick-io/skills/pull/69) [`80e7dd0`](https://github.com/imick-io/skills/commit/80e7dd0ad3f04211d7dac37802148df7da49c565) Thanks [@imick-io](https://github.com/imick-io)! - `/update-imick-skills` now checks the project's own CI against the epic flow on every run, even when the project is already on the newest release.
  
  When the repo uses the epic workflow, it reads each workflow in `.github/workflows/`, except deploys and the skills' own callers. It reports where CI runs more often than the flow needs:
  - PRs into any branch, instead of only `main`;
  - pushes to epic branches, which means one full run per ticket the loop lands;
  - the full suite on `push: main`;
  - no `cancel-in-progress` for runs a newer push replaces.
  
  For each finding, it offers the fix as a diff, applied only on your yes and committed on its own in the update PR. If a workflow saves caches, it keeps `push: main` and limits the expensive jobs to PRs, so `main` still saves the caches new PRs read.
  
  This replaces the hand step from the last release: an already-set-up project gets the CI settings from [#62](https://github.com/imick-io/skills/issues/62) the next time you run `/update-imick-skills`.

- [#63](https://github.com/imick-io/skills/pull/63) [`ee526b6`](https://github.com/imick-io/skills/commit/ee526b648ab4e07f325ebccf046ad6149095709a) Thanks [@imick-io](https://github.com/imick-io)! - `/why-sleeping` now answers in two lists: **agent work** and **your work**, each ranked by how much held work a move frees.
  
  - **Agent work** is what an agent can do: build a ready ticket, triage, cut tickets from an approved spec, work a map, verify an epic PR or fix its checks, resolve an epic's conflicts with `main`, clear a stuck label or claim. A `[loop]` mark means the loop's next pass would do it anyway. Say "do the agent work" and the agent makes the moves in order, running the check again after each.
  - **Your work** is what only you can do. Each line quotes the loop's last comment, so you see what is asked without opening the issue.
  
  It also flags the loop when it's asleep (or not running) with agent work waiting, and lists what is already being built and the tickets it holds back.
  
  With a loop that has the new status file and dry run (update the project's loop), it asks the loop directly. It shows the loop's real state, even when you started the loop by hand. A `[loop]` mark then means the loop's own next pass would take that move. A job the loop backed off after repeated failures shows up as agent work, with its last error.
  
  A "Resolve conflicts" issue counts as the loop's work in every mode now, matching the loop. Once the loop has asked you about it, or when the epic is `manual`, it shows as your work.

### Patch Changes

- [#67](https://github.com/imick-io/skills/pull/67) [`3dbf7b9`](https://github.com/imick-io/skills/commit/3dbf7b91fdc51d5d80985ff23d608b605fb2ffca) Thanks [@imick-io](https://github.com/imick-io)! - The tracker page makes what waits on you impossible to miss, and its roadmap is easier to scan.
  
  - **Red means you, everywhere:**
    - A ticket on your turn or for your review is a solid red chip with a "You" tag on the roadmap, a red card on the epic board and a filled red box in the blocking graph.
    - An epic is outlined in red when anything in it waits on you. Its status turns red when the epic itself does: a brief, a spec to approve, a PR to merge.
    - "Needs triage", which used to be red, is now amber.
  - **One plain colour key** replaces the two legends. It says what each colour asks of you: red you, green agent on it, blue agents next, amber not sorted, grey waiting, faded done.
  - **Done epics fold to one line** on the roadmap ("✓ Done · 26 tickets"). Click one to see its tickets.
  - The epic board's six lanes now fit on one row.
  
  Run `/update-imick-skills` in a project to get the new `tracker/build.mjs`.

## 1.12.0

### Minor Changes

- [#32](https://github.com/imick-io/skills/pull/32) [`6801da7`](https://github.com/imick-io/skills/commit/6801da73ed914bff85ea7b2ce8bca0872f673cd4) Thanks [@imick-io](https://github.com/imick-io)! - New `why-sleeping` skill: ask "why are the agents sleeping?" (or `/why-sleeping`) and it answers with what you must do so the agent loop has work again, and nothing else. It follows every held ticket and autopilot epic down its blocked-by chain to the action only you can take (merge a verified epic PR, approve a spec, answer an `agent:asked` question, decide a `ready-for-human` item, brief an epic), and ranks those actions by how much each frees. It puts loop problems first (Docker down, the loop not running, a label stuck on `agent:planning`) and leaves out what fast or supersonic mode handles itself. It only reads.
  
  To add it to a project: `npx skills@latest add imick-io/skills --skill why-sleeping`.

## 1.11.1

### Patch Changes

- [#59](https://github.com/imick-io/skills/pull/59) [`0c79c7c`](https://github.com/imick-io/skills/commit/0c79c7c961317356cf1951ecbcf67e2a6f168668) Thanks [@imick-io](https://github.com/imick-io)! - `/update-imick-skills` fix: a loop file whose template did not change between the installed version and the target is now left alone, whatever the project did to it; and the Dockerfile's block-only merge is used only when every project change sits inside the `# --- project additions ---` block. A Dockerfile customized outside the block (an extra apt package, a pinned Playwright version) is three-way merged instead, so those edits survive. Found on the first real run: the block merge had dropped two such lines. Also, an `.env.example` key brought over now comes with the comment lines that continue its note.

## 1.11.0

### Minor Changes

- [#57](https://github.com/imick-io/skills/pull/57) [`fceedde`](https://github.com/imick-io/skills/commit/fceeddede8010bc7b90a75a005a68574cf00dee5) Thanks [@imick-io](https://github.com/imick-io)! - A new skill, **`/update-imick-skills`**: upgrade a project to the latest release of these skills in one pass, with a plan first and a PR at the end. Until now `npx skills update` refreshed the skill folders and everything else in a release was copied by hand from the changelog's "Existing setups" lines.
  
  - **Skills**: reinstalls the ones that differ upstream in the layout the repo already uses (real folders or symlinks, never mixed), and offers the upstream skills the project doesn't have, each with its description; nothing new is added unasked.
  - **Agent loop files** (`.sandcastle/`): a file equal to the installed version's template is copied; a customized one is three-way merged (installed template, new template, the project's file) with conflicts left for the agent to resolve; the Dockerfile takes the new template with the `# --- project additions ---` block kept; `.env.example` only gains the lines you pick.
  - **Tracker** (`build.mjs`, the Vercel files when hosted), **new triage-label rows** (with `gh label create`), and the **release notes' steps** between the installed version and the target: the mechanical ones done, the rest listed for you (a new secret, an image rebuild offered, never run unasked).
  - **A version record**, `docs/agents/imick-skills.md` (`Version:`, `Layout:`), written by this skill and now by `/setup-imick-skills` on install; it is what makes the three-way merge and the changelog slice possible. On a project without it, the skill asks once which release you are on.
  - `/whats-next` now points its drift rung at `/update-imick-skills`.
  
  Existing projects: `npx skills add imick-io/skills --skill update-imick-skills` (add `--copy -a claude-code` in a repo that keeps skills as real folders), then run `/update-imick-skills`; it asks for your current version the first time.

## 1.10.1

### Patch Changes

- [#55](https://github.com/imick-io/skills/pull/55) [`4725474`](https://github.com/imick-io/skills/commit/4725474f1034f98f8765006e8c164f363eebf21c) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop fixes:
  
  - **A landed ticket's branch is now really deleted.** After merging a ticket into its epic branch, the loop deleted the ticket's branch without freeing the sandbox's worktree, and git refuses to delete a branch checked out in a worktree. The ticket was already closed and landed, so nothing was lost, but `land()` threw after landing (logging an error and releasing an already-closed ticket), and every ticket's branch and worktree stayed in `.sandcastle/worktrees` for good. The same fix as for a conflicting ticket ([#50](https://github.com/imick-io/skills/issues/50)): `freeBranch` first.
  - **The job that merges `main` into an epic branch gets 30 minutes to install,** up from 10. It keeps the bind mount even with `AGENTS_SANDBOX=isolated`, because patches can't carry its merge commit, and on Docker Desktop for Mac an install across the bind mount can outlast 10 minutes.
  
  Existing setups: copy the new `main.mts` into `.sandcastle/` (or add `freeBranch(t.branch);` before the `git branch -D` in `land()`'s success path, and pass a 30-minute install hook to the conflict job's `createSandbox`), then restart the loop. Worktrees already left behind can be removed with `git worktree remove` once no sandbox uses them.

## 1.10.0

### Minor Changes

- [#52](https://github.com/imick-io/skills/pull/52) [`006c61d`](https://github.com/imick-io/skills/commit/006c61de9b5baa58d57e585c105f6ad5120314e9) Thanks [@imick-io](https://github.com/imick-io)! - **Agent loop: an isolated Docker sandbox, opt-in with `AGENTS_SANDBOX=isolated`.** On Docker Desktop for Mac, a sandbox's dependency install writes `node_modules` across the worktree's bind mount, which can take over 10 minutes (one project measured 10 min 35 s for a pnpm install, 12 s natively) and hit the loop's install timeout. With `AGENTS_SANDBOX=isolated`, sandboxes on a branch get the repo copied in as a git bundle and send their commits back as patches, with nothing of the checkout mounted. The install runs on the container's own disk (about 15–25 s on a quiet machine), and a sandbox can't touch your checkout.
  
  - **`isolated-docker.mts`** (new, copy it into `.sandcastle/`): a Sandcastle isolated provider on the `docker` CLI, using Sandcastle's public API only. The package caches live in one Docker volume shared by every sandbox, at the same path as before, so install commands and environment don't change. Containers are labelled, and each pass removes those a failed or interrupted run left behind (Sandcastle doesn't close a sandbox whose setup failed).
  - **`main.mts`**: the `AGENTS_SANDBOX` switch, defaulting to the bind mount as before. The job that resolves `main` into an epic branch keeps the bind mount, because patches can't carry a merge commit. pnpm installs pass the store explicitly (`--store-dir`), matching the environment.
  - **Fix, either mode:** the unblock and follow-up jobs run on your own checkout and only read, but they carried the install hook. So they installed Linux dependencies into your host `node_modules`, several at once, breaking `npm run agents` (see mattpocock/sandcastle#745). They no longer install.
  - **Fix:** a type gap in `planJobs` from the `manual` label (`manual: false`, since manual epics are skipped just above).
  - **Prompts:** implement and bug agents are told not to merge other branches into theirs.
  - **Docs:** "Sandbox speed on a Mac" in `new-project.md`, a troubleshooting row, and the research behind it in `docs/research/` (Mac container runtimes, cloud sandboxes).
  
  Existing setups: copy `main.mts`, `isolated-docker.mts`, `implement-prompt.md` and `bug-prompt.md` into `.sandcastle/` (keeping your own changes), then set `AGENTS_SANDBOX=isolated` in `.sandcastle/.env` and restart the loop to try it.

## 1.9.0

### Minor Changes

- [#53](https://github.com/imick-io/skills/pull/53) [`87c0502`](https://github.com/imick-io/skills/commit/87c0502a0cbf167dfb2a4385a468b84441ecbe53) Thanks [@imick-io](https://github.com/imick-io)! - A new skill, **`/run-epic <epic>`**: build every ticket of one epic inside a Claude Code session, the way the agent loop would, without Docker. For an epic labelled `manual` (the loop never touches it) when you would rather watch it being built in a session than build each ticket by hand with `/claim`.
  
  - **The loop's pipeline, one ticket at a time.** Claim, `main` merged into the epic branch, `agent/issue-<n>` off it in its own worktree with dependencies installed, a subagent on the loop's own `implement-prompt.md` (or `bug-prompt.md`), a second on `review-prompt.md`, then landed on the epic branch and closed with the loop's wording. The frontier is re-read after each landing, so unblocked tickets follow. Tickets of a `manual` epic carry `ready-for-human`; the skill takes those as well as `ready-for-agent` and `ready-for-agent-debugging`.
  - **Unattended.** No questions once it starts: a build with no commits is handed to a person (label, comment with the reason, assignee removed) and the run goes on; a merge conflict at landing rebuilds the ticket once on the latest epic branch, as the loop does, then hands back. The tracker is rebuilt after each ticket, and the loop's Slack webhooks (`.sandcastle/.env`) get one message per landed or handed-back ticket.
  - **Refuses what the loop could also be building:** the epic must be `manual` (it asks you to add the label, and stops if you refuse); `--force` only when you say the loop is off. Before starting it asks whether the session's permissions let tool calls run unprompted, and whether to start the project's services if they aren't running.
  - **At the end** it opens the epic's PR to `main` when every ticket is closed, and reports what landed, what was handed back and why.
  
  Existing projects: `npx skills update -p -y` installs it (or `npx skills add imick-io/skills --skill run-epic`). It reads the project's `.sandcastle/*-prompt.md`; without them it uses this repo's templates.

### Patch Changes

- [#50](https://github.com/imick-io/skills/pull/50) [`620f266`](https://github.com/imick-io/skills/commit/620f2661a08dc9365738af8558ee25dce55160e8) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop fix: a ticket whose work conflicts with its epic branch is now actually retried on top of the latest epic branch. The loop meant to delete the ticket's branch and rebuild it, but the sandbox's worktree still held the branch, and git refuses to delete a branch checked out in a worktree (`cannot delete branch … used by worktree`). The stale branch survived, so every retry found the work "already done", added a review commit, and conflicted again, forever, spending tokens each round. The loop now frees the worktree first (`freeBranch`), as it already does before resetting a branch elsewhere.
  
  Existing setups: copy the new `main.mts` into `.sandcastle/` (or add `freeBranch(t.branch);` before `git(undefined, "branch", "-D", t.branch);` in `land()`), and restart the loop. A ticket already stuck this way is unstuck by its next landing attempt.

## 1.8.0

### Minor Changes

- [#49](https://github.com/imick-io/skills/pull/49) [`a1f893d`](https://github.com/imick-io/skills/commit/a1f893df62bb9dbc8655a795f61f5a5b07593a0f) Thanks [@imick-io](https://github.com/imick-io)! - A new skill, **`/claim`**: take a ticket out of the agent queue to build it yourself, with its branch set up the way the agent loop would. `/claim` takes the next available ticket (the loop's own queue, in build order, plus a `manual` epic's tickets); `/claim 42` takes [#42](https://github.com/imick-io/skills/issues/42).
  
  - **Claims it**: assigns you (the loop only takes unassigned tickets), re-reads, and backs off if the loop claimed it at the same moment.
  - **Branches like the loop.** Under an epic: merges `main` into the epic branch and pushes it, in a temporary worktree, since the loop may hold the epic branch in its own; then `agent/issue-<n>` off it. Otherwise `feat/<n>` (`fix/<n>` for a bug) off `main`. A branch the loop already started is reused.
  - **Switches you to it** and lists the next steps for that ticket: services, `/implement` or `/debug-and-fix`, `/code-review` against the right base, the checks, and the commands to land it.
  - **Says why when nothing is free**: how many tickets are in development, blocked, held back by their epic or left in a loop worktree, and the blockers that would free the most, with where each stands.
  - **Stops instead of guessing**: uncommitted changes, untracked files the branch would overwrite, a blocked ticket (`--force` to build it anyway), a ticket the loop looks to be building (it claims with your account), a merge conflict between `main` and the epic. `--dry-run` shows what it would do.
  
  **Building a ticket yourself** (`docs/build-a-ticket-yourself.md`) now starts with `/claim`, and its by-hand commands update and land on the epic branch without checking it out, which failed while the loop held that branch in a worktree. The handbook's *A ticket, by hand* flow and journey use `/claim`.
  
  Existing projects: `npx skills update -p -y` installs it.

- [#46](https://github.com/imick-io/skills/pull/46) [`ce53bdc`](https://github.com/imick-io/skills/commit/ce53bdc4194541b13e00afe91644a278f9b2abba) Thanks [@imick-io](https://github.com/imick-io)! - A `manual` label for epics a person plans **and** builds, with other tools or models: the agent loop never plans the epic, never queues or unblocks its tickets whatever they're labelled, and never opens or verifies its PR. Until now the only way to keep the loop off an epic was `backlog`, which means "parked", so the tracker showed the epic as dormant and anyone removing the label handed it to the loop. Also closes a gap: the loop's epic-PR step ran for a `backlog` epic once its milestone emptied.
  
  - **Agent loop (`main.mts`).** `LABEL.manual` (`AGENTS_LABEL_MANUAL`). A `manual` epic is skipped by planning, by the epic PR and verification pass (as is a `backlog` epic now), and by fast-mode unblocking; a ticket whose milestone belongs to a `manual` epic never enters the queue, even labelled `ready-for-agent`, and its `ready-for-human` questions are never answered by the loop.
  - **`/brief`** ends with a three-way choice: autopilot, manual (the label: you plan and build it), or neither (you plan it, the loop builds its tickets). **`/scope-decomposer`** asks once whether any epic is yours to run by hand and publishes it with `manual`. **`/wayfinder`** cuts a `manual` epic's tickets as `ready-for-human`. **`/whats-next`** names a `manual` epic's tickets as your moves.
  - **Tracker.** A `manual` epic shows a `manual` pill on the roadmap and in the epic table, with its statuses worded for you ("You are building it") in your colour instead of the agent's.
  - **Docs.** `triage-labels.md`, `workflow.md`, `new-project.md` and the setup skill's label list.
  
  Existing setups: copy the new `main.mts` into `.sandcastle/` and `tracker/build.mjs` into `tracker/`, add the `manual` row to `docs/agents/triage-labels.md`, and create the `manual` label (`gh label create manual --color 5319E7`).

### Patch Changes

- [#44](https://github.com/imick-io/skills/pull/44) [`4eb4c9a`](https://github.com/imick-io/skills/commit/4eb4c9af820f40f7f6c1f3b7558fff53a61cd55b) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop fix, pnpm projects: `pnpm <script>` in the sandbox no longer fails after the install. Since v1.6.0 the shared package store was passed only to the install (`--store-dir`). pnpm 11 checks the dependencies before every script, saw a different store, tried to reinstall, and stopped on a confirmation the sandbox can't give (`set "confirmModulesPurge" to "false"`). So `pnpm test`, `pnpm typecheck`, and the migrations in `sandbox-setup.sh` all failed. The store is now set in the sandbox's environment (`pnpm_config_store_dir` for pnpm 11, `npm_config_store_dir` for pnpm 9 and 10), so the install and every later command use the same one.
  
  Existing setups: copy the new `main.mts` into `.sandcastle/`, or make the same change there: drop `--store-dir …` from the pnpm install command, and add both variables to the `env` passed to `docker()`.

## 1.7.0

### Minor Changes

- [#42](https://github.com/imick-io/skills/pull/42) [`997868a`](https://github.com/imick-io/skills/commit/997868a5811c6a6ba16da29530cceae1306a391b) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop: more tickets at once, and the real fix for the idle-timeout failure.
  
  - **A rolling pool instead of batches.** The loop used to start a batch of tickets and wait for the slowest one, then run every epic check, before starting anything new. Now each ticket is its own job: when one lands, its slot is refilled at once, and epic checks run beside the tickets instead of in front of them. `npm run agents:stop` and `--once` still wait for running tickets and checks to land. The planner sees the tickets already building and fills only the free slots. It no longer installs dependencies, since it only reads.
  - **The planner holds fewer tickets back.** Small edits to a shared file (a route, an export, a config line) no longer keep two tickets apart. Only large overlapping rewrites, or a real dependency, do; a ticket whose merge does conflict is redone on top of the other, as before.
  - **Contract-first tickets.** `/to-tickets` now suggests cutting a thin first ticket that lands the shared shape (types, migration, stubbed routes), so the rest fan out from it instead of forming a chain.
  - **`AGENTS_EPIC_GATE=ticket` (opt-in).** By default an epic blocked by other epics holds back all its tickets. With `ticket`, only tickets with blockers of their own wait, and autopilot planning of a blocked epic goes ahead. `/to-tickets` now links each ticket that needs another epic to that epic, which is what makes this safe; use it for tickets cut that way.
  - **Only one loop per checkout** ([#33](https://github.com/imick-io/skills/issues/33)). The "finished run fails on the idle timeout" turned out to be two loops running in the same folder: one started an epic check the other was already running, and deleted the worktree the first one's agent was working in. That agent went silent until the idle timeout. A second loop started in the same folder now refuses to start (`.sandcastle/loop.pid`). Loops on other machines are still fine, and a check another loop is running (`verify-epic` pending, less than an hour old) is no longer started twice. v1.6.0's workaround, which counted an idle timeout as success when the run's log had the completion signal, is removed: two runs share a log file, so it could count a dead run as done.
  
  Existing setups: copy the new `main.mts`, `plan-prompt.md` and `.env.example` into `.sandcastle/`, and add `loop.pid` to `.sandcastle/.gitignore`. Before starting the new loop, stop every loop already running in that folder: loops started before this change don't write `loop.pid`, so the lock can't see them.

## 1.6.0

### Minor Changes

- [#41](https://github.com/imick-io/skills/pull/41) [`6166681`](https://github.com/imick-io/skills/commit/61666811ba45de4b6f5d050127695e6d3149c42a) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop: faster, with less waiting between and inside tickets ([#40](https://github.com/imick-io/skills/issues/40)).
  
  - **A run that finished no longer counts as failed** ([#33](https://github.com/imick-io/skills/issues/33)). When an agent prints its completion signal and then hangs until the idle timeout (usually a server it left running), the loop counts the run as done and moves on. Agents are now told to stop every process they started before finishing. One ticket that can't land, or one epic check that fails, no longer stops the rest of the pass, and a failed check's leftover worktree is cleaned up.
  - **A failed pass is retried in 5 minutes, not 45** ([#34](https://github.com/imick-io/skills/issues/34)). The wait doubles with each failure in a row, up to `AGENTS_IDLE_MINUTES`; set it with `AGENTS_RETRY_MINUTES`.
  - **Fast installs in the sandbox** ([#35](https://github.com/imick-io/skills/issues/35)). The install command follows the lockfile (`pnpm install --frozen-lockfile`, `yarn install --immutable` or `npm ci`) with a 10-minute limit, and every sandbox shares one package store in `.sandcastle/cache/`, so a warm install only links packages. The host's `node_modules` is no longer copied in. The image moves to Node 24 with corepack enabled, so pnpm and yarn work without agents setting them up.
  - **Services ready before the agent starts** ([#36](https://github.com/imick-io/skills/issues/36)). A project whose tests need a database or a cache installs it in the Dockerfile's new `# --- project additions ---` block and starts it in `.sandcastle/sandbox-setup.sh`, which writes its exports to `.sandcastle/sandbox-env`. Agents source that file instead of installing their own Postgres or Redis. `/setup-imick-skills` now asks about this.
  - **No new check for loop or docs changes** ([#37](https://github.com/imick-io/skills/issues/37)). A new commit on a verified epic PR that only changes files matching `AGENTS_VERIFY_SKIP` (default `.sandcastle/**,.claude/**,docs/**,*.md,tracker/**`) keeps the green `verify-epic` status, without a 10–15 minute run.
  - **More tickets side by side** ([#38](https://github.com/imick-io/skills/issues/38)). `/to-tickets` prefers wide batches with few `blocked by` links, reports each batch's shape ("7 tickets, at most 4 at once, longest chain 3"), and suggests a wider split when one chain covers more than half the tickets. `/verify-epic` files its gaps as independent tickets. The planner says in its log why it picked fewer tickets than `AGENTS_MAX_PARALLEL` allows.
  
  Existing setups: copy the new `main.mts`, the prompts and the `Dockerfile` into `.sandcastle/` (keep your own Dockerfile changes inside the project-additions block), add `cache/` and `sandbox-env` to `.sandcastle/.gitignore`, and rebuild the image with `npx sandcastle docker build-image`. If you had replaced the install hook by hand (e.g. for pnpm), the new `main.mts` does that for you.

- [#28](https://github.com/imick-io/skills/pull/28) [`95ad776`](https://github.com/imick-io/skills/commit/95ad776a01daef1ae2fecdd8ab4f75f8d4885243) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop: stop it nicely, and Ctrl-C no longer breaks the next run.
  
  - `npm run agents:stop` (new script, see `setup-imick-skills` section F) asks a running loop to start nothing new, let its in-flight tickets land, then exit and post to Slack, so you can close the machine once the message arrives. Starting the loop clears a leftover stop request.
  - Ctrl-C still quits at once, but the loop first releases the tickets it had claimed and the `agent:planning` / `agent:unblocking` labels it had set, so the next start picks the work back up instead of skipping it as "someone's on it".
  - The loop now runs on Node's own type stripping instead of `tsx`: tsx ran it in a child process and hard-killed that child on Ctrl-C whenever the loop was inside a `gh` or `git` call, which is why claims kept being left behind. Existing setups: change the `agents` script to `node --env-file-if-exists=.sandcastle/.env .sandcastle/main.mts`, add `agents:stop`, add `STOP` to `.sandcastle/.gitignore`, and copy the new `main.mts`.
  - Tracker: a finished epic (every ticket closed, nothing left to plan) now shows as "Built and verified; merge its PR" instead of "Building", and appears in your action items with a link to its PR.

- [#30](https://github.com/imick-io/skills/pull/30) [`d020054`](https://github.com/imick-io/skills/commit/d020054c8dff38c51fe8d0535d95e9ac548af38b) Thanks [@imick-io](https://github.com/imick-io)! - Triage can now run inside the agent loop instead of GitHub Actions. `/setup-imick-skills` asks where automatic triage runs: **GitHub Actions** (reacts within a minute, around the clock, with the triage agent limited to `gh issue` commands, but uses Actions minutes) or **the agent loop** (no Actions minutes or billing, but issues are only triaged while the loop runs, up to its idle wait later, with the sandbox's full permissions, so keep it to repos where only trusted people file issues).
  
  With `AGENTS_TRIAGE=1` in `.sandcastle/.env`, each pass starts by triaging, before it builds:
  
  - new issues with no triage label, filed by the repo's own people,
  - `needs-info` issues whose newest comment is a reply from the reporter or a collaborator, or that were edited after the last triage note,
  - anything on `needs-triage`: a triage that didn't finish, or one you ask for by adding the label.
  
  It skips what the workflow skips: epics, initiatives, specs, wayfinder issues, backlog, and tickets under an epic. It needs no state between passes, so it also catches what was filed or answered while the loop was off. With `SLACK_FEED_WEBHOOK_URL` set, every decision goes to the feed channel, like the workflow's. A triage that ends without a decision and a comment is alerted once and left alone until the loop restarts.
  
  In a project already running the loop: copy `agent-loop/main.mts` over `.sandcastle/main.mts` (keeping local changes) and `agent-loop/triage-prompt.md` into `.sandcastle/`, make sure the `triage` skill is committed in the repo, add `AGENTS_TRIAGE=1` to `.sandcastle/.env`, and strip `.github/workflows/triage.yml` down to its `workflow_dispatch` trigger so the two never triage the same issue. Restart the loop.

- [#31](https://github.com/imick-io/skills/pull/31) [`2ab4101`](https://github.com/imick-io/skills/commit/2ab4101f616a113bf7021a39e4577f2d909d8cce) Thanks [@imick-io](https://github.com/imick-io)! - The tracker page can be hosted on Vercel. Instead of a snapshot on your machine, it is built from GitHub on every visit, behind a password, so it's current even while the agent loop is off and anyone you give the login can follow the work. `/setup-imick-skills` now asks whether the tracker stays **local only** or is also hosted on **Vercel**, and the `tracker` skill walks through the setup: copy its `vercel/` folder into `tracker/`, link a Vercel project from `tracker/`, and add a read-only GitHub token (`GITHUB_TOKEN`) and a login (`TRACKER_USER`, `TRACKER_PASSWORD`) as Vercel environment variables.
  
  `tracker/build.mjs` works as before locally (`node tracker/build.mjs`, and the loop's rebuild every pass). It now also exports `render()`, which calls GitHub's GraphQL API directly when `GITHUB_TOKEN` is set, and reads an epic's open PR from one query instead of a `gh` call per finished epic.
  
  In a project that already has the tracker: copy `build.mjs` over `tracker/build.mjs`. To host it, ask for a hosted tracker or run the `tracker` skill's **Hosting on Vercel** steps.

- [#26](https://github.com/imick-io/skills/pull/26) [`e1f1c65`](https://github.com/imick-io/skills/commit/e1f1c6506ef285f9c4c914de41a3e91dc2b06db5) Thanks [@imick-io](https://github.com/imick-io)! - New `whats-next` skill: ask "what's next?" (or `/whats-next`) in a project using these skills, and it reads where the project stands and names your next one to three moves, each with its command or link. It checks setup, whether your skills and `.sandcastle/` files are behind upstream, the agent loop (config by key name only, mode, Docker, whether it's running, its last log), uncommitted or unpushed work the loop's agents can't see, and what waits on you on GitHub: `agent:asked` questions, specs to approve, `ready-for-human` items ordered by what they block, epics to brief, reviews and open PRs. It only reads, and offers to do the first move when an agent can.
  
  To add it to a project: `npx skills@latest add imick-io/skills --skill whats-next`.

### Patch Changes

- [#29](https://github.com/imick-io/skills/pull/29) [`9568b53`](https://github.com/imick-io/skills/commit/9568b53b22c13a3a5436396188d12029c5ab3635) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop fix: finished work interrupted before it landed is now reviewed and landed on the next pass, instead of being handed to a person. If the loop stopped or restarted between a ticket's build and its landing, the rerun found the work already committed, made no new commits, and the loop moved the ticket to `ready-for-human` with no comment. The loop now checks for commits on the ticket's branch that its base doesn't have yet, not just the latest run's commits.
  
  In a project already running the loop, port the change to `.sandcastle/main.mts`, or copy `agent-loop/main.mts` over it while keeping any local changes, and restart the loop.

## 1.5.0

### Minor Changes

- [#23](https://github.com/imick-io/skills/pull/23) [`0cb71b9`](https://github.com/imick-io/skills/commit/0cb71b980748d1b05b149aad06d77dc94abcd733) Thanks [@imick-io](https://github.com/imick-io)! - A `backlog` label parks an issue for later. It keeps its **what** role and drops its **who** role, so it's in nobody's inbox:
  - the agent loop never builds a backlog ticket and never plans a backlog epic, and a backlog issue under an epic doesn't hold the epic's PR back;
  - triage skips it, both the workflow and `/triage` ("backlog [#42](https://github.com/imick-io/skills/issues/42)" parks one);
  - the tracker gives the backlog its own tab (initiatives, epics and issues, with what each is, its area and its epic), shows backlog tickets in their own lane on the epic board, and keeps them out of action items.
  
  In a project already running the loop: add the `backlog` row to `docs/agents/triage-labels.md`, create the label (`gh label create backlog --force`), and copy `agent-loop/main.mts` over `.sandcastle/main.mts` (keeping local changes) and `tracker/build.mjs` over `tracker/build.mjs`.

- [#23](https://github.com/imick-io/skills/pull/23) [`0cb71b9`](https://github.com/imick-io/skills/commit/0cb71b980748d1b05b149aad06d77dc94abcd733) Thanks [@imick-io](https://github.com/imick-io)! - Local-first v1: build the product before the infrastructure, so the agent loop stops stalling on accounts and secrets only you can set up.
  
  - `/scope-decomposer` now asks, for a new product, whether v1 is **local first**, recommending yes. Every product epic then runs on your machine with local stand-ins: SQLite or Docker Postgres, local storage, a dev login, console email, test-mode payments. Cloud accounts, domains, secrets and deploys go into one **Go live** epic, last and blocking nothing, or stay in Not yet scoped until you decide to go live. The exception is a product whose core is an integration (e.g. Stripe Connect): it gets one narrow human task for that service, not an infrastructure epic up front.
  - `/brief` records local first as an already-decided line in the epic's brief.
  - Wayfinder on autopilot, on a local-first epic, uses a local stand-in instead of parking a human task, and notes the real service for Go live.
  
  Existing initiatives keep their current order. To move one to local first, re-run `/scope-decomposer <initiative>`: it can only change epics that have no map yet.

- [#23](https://github.com/imick-io/skills/pull/23) [`0cb71b9`](https://github.com/imick-io/skills/commit/0cb71b980748d1b05b149aad06d77dc94abcd733) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop: **fast mode**, for projects where speed beats review (personal projects, MVPs). Turn it on for a whole project with `AGENTS_MODE=fast` in `.sandcastle/.env`, or for one epic with the `fast` label. The loop then stops waiting on you wherever it can:
  
  - **Issues waiting on you** (`ready-for-human`): an agent answers it when it's at least 70% confident (`AGENTS_FAST_THRESHOLD`), writes the decision into the issue and sends it back to the agents, or closes it for a wayfinder task. When the issue needs an action only you can take, it uses a local stand-in if one serves. Otherwise it asks you one precise question on the issue, labels it `agent:asked` and pings you in Slack. Your comment on the issue is the answer, applied on the next pass. It always asks before spending money, handling real credentials or personal data, deleting or publishing, and after it has guessed twice on the same issue.
  - **Autopilot specs**: approved by the loop when every decision is at or above the threshold. Otherwise you're asked only about the ones below it.
  - **Conflicts between `main` and an epic branch**: an agent resolves the merge. It keeps what both sides meant, runs the typecheck and tests, and the loop lands a clean merge commit on the epic branch. When a conflict needs a product decision, the agent explains it on the conflict ticket and you're pinged.
  - **Epic PRs**: merged to main once `verify-epic` passes, which frees the epics it blocks. A merge GitHub refuses is pinged to you.
  
  Fast mode never touches the backlog: a `backlog` issue is never answered, and nothing under a `backlog` epic is answered, approved, resolved or merged.
  
  Set `SLACK_USER_ID` (your Slack member ID) so these pings mention you.
  
  In a project already running the loop, copy `agent-loop/main.mts` over `.sandcastle/main.mts` (keeping local changes such as pnpm commands), add the new `agent-loop/unblock-prompt.md` and `agent-loop/conflicts-prompt.md` to `.sandcastle/`, make sure the repo has the `dig` and `wayfinder` skills, and restart the loop.

- [#24](https://github.com/imick-io/skills/pull/24) [`7fe5b8d`](https://github.com/imick-io/skills/commit/7fe5b8dc9de0a3c10e818a26e3ad26e9617c471f) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop: **supersonic mode**, for throwaway MVPs where waiting costs more than a wrong guess. Turn it on with `AGENTS_MODE=supersonic` in `.sandcastle/.env`, or the `supersonic` label on one epic. It does everything fast mode does, and:
  
  - **One interview.** `/scope-decomposer` drafts every epic's brief during its interview, asks only what the drafts are missing, and publishes the epics on autopilot. No `/brief` sessions follow, and the loop starts planning straight away.
  - **Assumes instead of asking.** Below the threshold, a call that can be undone (a product or UI call, a default, copy) is assumed: the loop goes on with its best guess, labels the issue `agent:assumed`, and leaves the question on the issue. Specs are always approved, with their low-confidence decisions standing as assumed.
  - **A daily digest** in Slack lists what was assumed (`AGENTS_DIGEST_HOURS`, 24 by default) instead of a ping per question. Comment on an assumed issue to change the call: the loop edits what isn't built yet, or files a follow-up ticket for what is.
  - **Still waits for you** before spending money, handling real credentials or personal data, deleting or publishing, and never touches `backlog`.
  
  The confidence threshold is now `AGENTS_THRESHOLD` (70 by default) for both modes; `AGENTS_FAST_THRESHOLD` still works. When it's set, wayfinder's autopilot uses it too, instead of its own 75.
  
  In a project already running the loop: copy `agent-loop/main.mts` over `.sandcastle/main.mts` (keeping local changes), add the new `agent-loop/followup-prompt.md` and the updated `unblock-prompt.md` to `.sandcastle/`, add `.sandcastle/digest.json` to `.gitignore`, and restart the loop.

- [#17](https://github.com/imick-io/skills/pull/17) [`4e1be3e`](https://github.com/imick-io/skills/commit/4e1be3e951374f1edc93972202dc674f3ec11264) Thanks [@imick-io](https://github.com/imick-io)! - New `tracker` skill: `/tracker` builds and opens an issue tracker page for the current GitHub repo, with what waits on you next (and how much each item holds up), specs to approve, the epics' roadmap, and each epic's board and blocking diagram. The agent loop now rebuilds it before and after every pass when `tracker/build.mjs` exists, and `/setup-imick-skills` offers it as a yes/no step (Section H). In a project already running the loop, copy the new `syncTracker` hook from `agent-loop/main.mts` into `.sandcastle/main.mts`, then run `/tracker` once to install the page.

### Patch Changes

- [#21](https://github.com/imick-io/skills/pull/21) [`3e644e7`](https://github.com/imick-io/skills/commit/3e644e70eee85952b0dea3ae8950cb91895eb7af) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop: a second script, `agents:awake` (`caffeinate -i npm run agents`), runs the loop without letting a Mac idle-sleep. A laptop that sleeps pauses the loop, and an agent run cut off mid-way can fail and leave its epic labelled `agent:planning`.
  
  In a project already running the loop, add `"agents:awake": "caffeinate -i npm run agents"` to `package.json` (with its package manager in place of `npm run`).

- [#20](https://github.com/imick-io/skills/pull/20) [`381bbb8`](https://github.com/imick-io/skills/commit/381bbb853eccaf80f01821b8f47626d766d1fa11) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop fixes:
  - A run that died no longer blocks the next one: the loop removes a leftover sandbox worktree before resetting a planning or verify branch, instead of failing with "cannot force update the branch … used by worktree".
  - An epic that hasn't been planned yet is no longer taken for finished: its milestone must hold at least one issue, all closed, before the loop opens the epic's PR. Before, an empty milestone passed, the loop tried to open a PR with no commits, and the failure aborted the whole pass.
  
  In a project already running the loop, copy `agent-loop/main.mts` over `.sandcastle/main.mts`, keeping any local changes (such as pnpm commands), and restart the loop.

- [#19](https://github.com/imick-io/skills/pull/19) [`7d44fb8`](https://github.com/imick-io/skills/commit/7d44fb804e5fee069eadbef49f10401e2b5c17a5) Thanks [@imick-io](https://github.com/imick-io)! - Agent loop fixes:
  - A ticket now waits while its epic is still blocked by other epics, instead of being built on missing foundations.
  - The loop recognises its agents' comments even when they word the AI disclaimer their own way, so it no longer takes its own comment on a spec for your reply. The autopilot prompt also gives agents the exact disclaimer to use.
  - A spec waiting for your approval is announced once per version, not on every pass.
  
  In a project already running the loop, copy `agent-loop/main.mts` and `agent-loop/autopilot-prompt.md` over `.sandcastle/`.

## 1.4.0

### Minor Changes

- [#14](https://github.com/imick-io/skills/pull/14) [`8015b85`](https://github.com/imick-io/skills/commit/8015b859f2899ef116160df4e071ba63111037d2) Thanks [@imick-io](https://github.com/imick-io)! - **Briefs, and autopilot per epic.** New **`brief`** skill: a short, high-level grill-with-docs session on one epic (must-haves, no-gos, the big product calls), saved as the epic's **Brief** section plus glossary and ADRs; it suggests a new epic when a must-have doesn't fit, and ends by choosing **manual or autopilot**. `/brief` alone takes the next epic labelled `needs-briefing`.
  
  - `scope-decomposer` creates epics with `needs-briefing` + `ready-for-human`, and hands off to `/brief`.
  - `wayfinder` starts from the Brief in both modes (its lines are settled decisions). The epic's **`autopilot` label** is now the switch for autopilot; `/wayfinder <epic> autopilot` adds it.
  - **Agent loop**: plans every epic labelled `autopilot` (and briefed) on any pass, so the **`--autopilot` flag is gone**; `--no-planning` makes a loop build only. Projects using the loop: re-copy `.sandcastle/main.mts` from `setup-imick-skills/agent-loop/`, and label the epics you want planned `autopilot`.

## 1.3.0

### Minor Changes

- [#12](https://github.com/imick-io/skills/pull/12) [`b322d11`](https://github.com/imick-io/skills/commit/b322d113fc205154476efa1bbcdb2b63a1ab5ee3) Thanks [@imick-io](https://github.com/imick-io)! - **Wayfinder autopilot.** `/wayfinder <epic> autopilot` (or `Mode: autopilot` in a map's Notes, with an optional threshold, 75 by default) resolves the map without asking: each decision in its own subagent, decided when at or above the threshold, researched with `dig` when below, and decided as **assumed** if still unsure. Prototypes are judged by the agent; tasks that need a person are parked. The spec it writes lists every decision least confident first, waits on `ready-for-human`, and is approved with the new **`spec-approved`** label; review comments make it revise. The agent loop's new **`--autopilot`** flag does this unattended: it charts untouched epics, resolves autopilot maps, pings Slack when a spec is ready, and cuts tickets once you approve.
  
  **Fix**: skills marked manual-only (`implement`, `debug-and-fix`, `verify-epic`, `to-spec`, `to-tickets`, `wayfinder`, `dig`) can't be called through the Skill tool, so the agent loop's prompts and `product-design` now read and follow those skills' files instead. UI specs from `product-design` are labelled `spec`, so they're never built directly.

## 1.2.0

### Minor Changes

- [#7](https://github.com/imick-io/skills/pull/7) [`fdc8e23`](https://github.com/imick-io/skills/commit/fdc8e237d9d0b841206bb4fd82fcd6d4144377f9) Thanks [@imick-io](https://github.com/imick-io)! - **Agent loop**: `setup-imick-skills` gains Section F, which installs a Sandcastle loop (`npm run agents`, or `-- --once`) that works the repo's `ready-for-agent` and `ready-for-agent-debugging` tickets in Docker sandboxes. It plans which tickets can run in parallel, claims each (assignee = claimed, safe with two machines running), merges `main` into the epic branch first (a conflict opens a `ready-for-human` ticket and pauses that epic), runs `implement` or `debug-and-fix` then a `code-review` pass, lands epic tickets on the epic branch (standalone ones as PRs), opens the epic's PR to `main` once its milestone has no open tickets, skips specs, sleeps when idle and backs off on usage limits. The template (main loop, prompts, a browser-enabled Dockerfile) lives in `setup-imick-skills/agent-loop/`.

- [#10](https://github.com/imick-io/skills/pull/10) [`bdec962`](https://github.com/imick-io/skills/commit/bdec962fe55483c10ae9483094e761dc1b28397b) Thanks [@imick-io](https://github.com/imick-io)! - **Epic PRs, end to end.** New **`verify-epic`** skill: tests an epic's PR in the running app (preview from GitHub deployments, a URL pattern such as Coolify's, or a local start) against each ticket's acceptance criteria, the spec's stories, the API contracts and the agreed screens; files each failure as a `bug` + `ready-for-agent-debugging` ticket under the epic and doubtful results as one `ready-for-human` ticket; keeps one report on the PR and sets a `verify-epic` status. The agent loop now opens an epic's PR when its milestone is empty and verifies each new commit once.
  
  New shared **`epics.yml`** workflow: the **`epic-gate`** check (no open tickets, no `mocks/`, `verify-epic` passed; non-epic PRs pass) and the **closing chain** (epic closed → milestone closed → initiative closed, or a nudge when parked areas remain). `setup-imick-skills` Section G installs it and `docs/agents/preview.md`. Projects with the loop: give `GH_TOKEN` the Commit statuses (read/write), Deployments (read) and Pull requests (read) permissions.

## 1.1.0

### Minor Changes

- [#6](https://github.com/imick-io/skills/pull/6) [`c4db274`](https://github.com/imick-io/skills/commit/c4db2746b53349229e2d4237a41c13740ccdeb79) Thanks [@imick-io](https://github.com/imick-io)! - New **`debug-and-fix`** skill: works one bug from the `ready-for-agent-debugging` queue end to end. It claims the bug, branches (`fix/<n>-<slug>`, or the epic's branch for bugs under an epic), runs `diagnosing-bugs` (browser reproduction for UI bugs), and fixes it with a regression test when the diagnosis is clean: a PR with `Fixes #n`, or a commit on the epic branch. Otherwise it leaves a full diagnosis for a person. The issue ends labelled by outcome: `bug` + `ready-for-review` (fixed), `bug` + `ready-for-human` (diagnosed), `needs-info` (can't reproduce) or `wontfix`.
  
  Adds the **`ready-for-review`** label ("a fix PR waits for review") to the triage vocabulary and `triage-labels.md`. Projects already set up: create it with `gh label create ready-for-review`.

- [#5](https://github.com/imick-io/skills/pull/5) [`75b5a09`](https://github.com/imick-io/skills/commit/75b5a098a6fdfc265ad38abcf9e8b97c555317d1) Thanks [@imick-io](https://github.com/imick-io)! - `diagnosing-bugs` reproduces UI bugs in a real browser before scripting them. A new `BROWSER.md` covers picking a browser (Claude in Chrome first, then `agent-browser`, then the Playwright MCP), running the app or opening the preview URL with test accounts only, following the reporter's steps while watching screenshots, console and network, capturing the evidence, and freezing the steps into a Playwright script that becomes the Phase 1 feedback loop.

- [#3](https://github.com/imick-io/skills/pull/3) [`afb4b6e`](https://github.com/imick-io/skills/commit/afb4b6eb866d615330815b52adc3a14a07184a73) Thanks [@imick-io](https://github.com/imick-io)! - Sync Matt Pocock's skills up to his 1.3.1 (and later unreleased fixes).
  
  - **`implement-spec`**, **`pr`** and **`retro`** graduate from `in-progress` to `engineering`, so they ship in the plugin. `ask-imick` routes them: `/implement-spec` builds a whole spec in one run on an integration branch, `/pr` shapes PR bodies, `/retro` closes the main flow.
  - **`resolving-merge-conflicts` is removed**, as upstream: the agent works through conflicts without a dedicated skill.
  - **`CONTEXT.md` is now `GLOSSARY.md`** (and `CONTEXT-MAP.md` is `GLOSSARY-MAP.md`) in every skill that reads or writes it, including `product-design` and `setup-imick-skills`. In a project set up before this, run `git mv CONTEXT.md GLOSSARY.md` (and the same for `CONTEXT-MAP.md`).
  - `diagnosing-bugs` no longer hands off to `improve-codebase-architecture` from its post-mortem; cross-skill calls use the more reliable "Call the Skill tool" wording.
  - `update-from-upstream`: detaching a skill now declines its upstream original, so it never comes back as a "new" skill.

## 1.0.0

### Major Changes

- First versioned release. iMick's own skills (`scope-decomposer`, `product-design`, `dig`, `plan-work`, `do-work`, `review-work`, `update-from-upstream`, and a rewritten `triage` with an unattended mode), Matt Pocock's skills (customized where noted in `sources.json`), and Cursor's `thermo-nuclear-code-quality-review`. Ships the shared automatic-triage and token-check workflows, pinned by projects as `@v1`.
- `update-from-upstream` shows each source's changelog entries since the last sync (for sources with a `changelog_path`), and quotes them alongside every question about a new, moved or deleted skill.
