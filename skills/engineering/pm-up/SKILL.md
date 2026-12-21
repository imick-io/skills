---
name: pm-up
description: Put a PM agent in charge of the agent loop while you're away (asleep, a weekend, busy) - it keeps the loop running flawlessly and busy, takes the decisions that keep work shipping, runs on your Mac what the sandboxes can't, and reports to you like to a boss. Asks first which version, until when, and how much it decides alone (full control, or ask for important decisions). Use when the user says they're leaving, going to bed, away until a time, wants the PM on, or types /pm-up; /pm-down ends it.
---

# PM up

The agent loop stops for things nobody is around to fix: it dies, a job keeps failing, it sleeps beside ready work, a question waits on you all night. `/pm-up` puts a **PM** in charge of it: a watcher script ([scripts/pm.mjs](./scripts/pm.mjs)) that runs next to the loop until `/pm-down` or an end time. Its job is to **ship fast**: keep the loop running without a hitch and take the decisions that would otherwise wait on you.

How it works, so you can answer the user's questions about it:

- **Two levels**, chosen at start:
  - **Full control**: the PM decides everything it can, product calls included, and only reports. It answers the loop's `ready-for-human` questions itself, picks the scope of a test run, and spends on AI and model calls (evals, benches, agent runs) without asking.
  - **Ask for important decisions**: it decides technical calls and product calls that can be undone, and asks you, in Slack, the big product calls.
  - In both: it ships fast, skips test runs that aren't needed yet (a small UI change doesn't re-run the UI, device or visual suites; those run once before the release), runs on your Mac what the loop's Linux sandboxes can't (an iOS simulator or Android emulator check, a Mac-only tool, e.g. `/verify-epic <PR>`), and may spend on AI and model calls: your provider's spending limit is the cap. It never touches credentials or personal data, deletes data, publishes to a store or production, or goes against the Brief; those are always asked.
- **Cheap by default.** The script checks every `PM_CHECK_MINUTES` (2) with no model: the loop's status file, its process, GitHub. It restarts a loop that died, with the same `--version` scope: in the loop's tmux session, or as a background process on a machine without tmux. Only when something needs judgment does it wake a small model (`PM_SORT_MODEL`, Haiku) to pick what to hand on, then the PM model (`PM_MODEL`, Opus) to act, with the prompt in [scripts/pm-prompt.md](./scripts/pm-prompt.md). Wakes are capped: one per `PM_WAKE_MIN_MINUTES` (15), `PM_WAKES_PER_DAY` (40), and `PM_ATTEMPTS_PER_ITEM` (3) tries per item before it asks the user and parks it.
- **What wakes the PM:** the loop dying 3 times within an hour; a job failing 3 times (the loop's backoff); a PR the loop opened that is red or conflicting; a `ready-for-human` question unanswered for `PM_ANSWER_WAIT_MINUTES` (30) (in fast and supersonic, only after the loop's own unblock agent asked; in Full control, after `PM_FULL_ANSWER_WAIT_MINUTES` (10)); free slots while the loop sleeps for `PM_IDLE_MINUTES` (30), where it works `/why-sleeping`'s agent-work list (stale claims, stale worktrees, a sleep that should have been a retry, a stuck verify or merge gate). A loop scoped with `--version`, `--epic`, `--tickets` or `--area` keeps the PM to the same scope. A question the PM already looked at and left to the user doesn't wake it again until someone comments after it.
- **What it decides:** each decision is an issue comment starting `> 🧭 *PM decision*`, which the loop reads as an answer. The user's own comment always wins. It never changes the loop's mode or settings, never takes work out of `backlog`, never starts a version the user didn't scope it to. It writes no code itself: it works through issues, labels, comments and PRs, and the loop's sandboxes build; what only the Mac can run it hands to a host run (`claude -p` on the Mac, one at a time, up to `PM_HOST_MAX_MINUTES` (90), its output in `.sandcastle/logs/pm-host.log`).
- **What it asks:** in Slack, starting `🧭 PM:` and mentioning the user. With the loop's two-way Slack set up, a reply in the thread lands on the issue as the user's comment; otherwise they comment on the issue. The item waits; everything else keeps moving.
- **When it ends** (`/pm-down` or the end time): it files a report as a closed issue labelled `pm-report` and posts a short summary in Slack, written for a boss: what it did and which decisions it took and why, in a few plain bullets, the details linked. The loop keeps running. A scoped loop that finished its scope is left stopped, and the PM says so.

## Steps

1. **Check the setup.** From the repo root:
   - `.sandcastle/main.mts` exists. Without the agent loop there is nothing to mind: point to `/setup-imick-skills`.
   - `tmux -V` works. tmux is optional: with it the loop and the PM run in sessions the user can attach to; without it they run in the background and are watched through their logs, and the steps below say what changes. When it's missing, say so in one line and carry on; install it (`brew install tmux` on macOS, the system package manager elsewhere) only if the user asks.
   - `claude --version` works: the PM's models run through it.
   - Read `.sandcastle/.env` for names only, never values: `SLACK_USER_ID` (without it the PM's questions don't notify the user: say so), and `SLACK_BOT_TOKEN` with `SLACK_CHANNEL_ID` (without them, answers go on GitHub only). A PM already running (`.git/pm.pid` holds a live pid): say so, and stop.
2. **Ask, in one go** (AskUserQuestion when available, else one short message; take what the user already said instead of asking it again):
   1. **Version**: "Scope the loop to a version?" Options: the loop's current scope (`scope` in `.git/agent-loop-status.json`, or the `--version=` in its command line: `ps -o command= -p <pid>`), each open `version:*` label (`gh label list --search version:`), and "everything". Default: the current scope.
   2. **Until**: "When should the PM stop?" Options: until `/pm-down`, or an end time ("Monday 8am"). Turn an end time into an ISO time in their timezone (`date` gives it).
   3. **Level**: "How much does the PM decide alone?" **Full control** (it decides everything it can, product calls and AI spend included, and only reports) or **Ask for important decisions** (it asks you the big product calls). Default: Ask for important decisions.
3. **The loop.** Read `.git/agent-loop-status.json` and check its `pid` is alive.
   - Not running: the PM starts it on its first check (with `--version` when one was chosen), in tmux session `loop`, or in the background without tmux.
   - Running in tmux session `loop` already (the pid is a descendant of `tmux list-panes -t loop -F '#{pane_pid}'`) with the chosen scope: nothing to do. With another scope: add `--move-loop` in step 4; the loop finishes the tickets it's building, and the PM starts it again with the chosen scope.
   - Running anywhere else (a plain terminal tab): the PM restarts a loop that dies, but a restart it asks for itself (to clear backoffs) stops this one too, and the new loop comes back where the PM starts it, not in that tab. Ask: "Hand the loop to the PM now? It finishes the tickets it's building first, then comes back in tmux session `loop`." (without tmux: "…then comes back in the background, its output in `.sandcastle/logs/loop-console.log`."). On a yes, add `--move-loop` in step 4. On a no, say the loop stays in its tab until it dies or the PM restarts it.
   - A stop requested (`.sandcastle/STOP`): delete it, since the user is handing the loop to the PM.
4. **Start the PM**, with caffeinate on macOS so the Mac stays awake as long as the PM runs (the screen may go dark). `--level` is `full` or `ask`; `--version` is left out for "everything". With tmux, in its own session:

   ```sh
   tmux new-session -d -s pm -c "$PWD" "caffeinate -is node --env-file-if-exists=.sandcastle/.env <this skill>/scripts/pm.mjs --level=<full|ask> [--version=<v>] [--until=<ISO>] [--move-loop]"
   ```

   Without tmux, in the background, cut loose from this terminal so it outlives the session:

   ```sh
   mkdir -p .sandcastle/logs
   nohup caffeinate -is node --env-file-if-exists=.sandcastle/.env <this skill>/scripts/pm.mjs --level=<full|ask> [--version=<v>] [--until=<ISO>] [--move-loop] >> .sandcastle/logs/pm-console.log 2>&1 < /dev/null &
   ```

   Off macOS, drop `caffeinate -is` (and on Linux, wrap the command in `systemd-inhibit --what=idle:sleep` when available). Wait a few seconds and check `.git/pm.pid` is alive and the first log line printed (`tmux capture-pane -p -t pm`, or `tail .sandcastle/logs/pm.log`).
5. **Tell the user**, in a few lines: the PM is on duty, at which level, on which version, until when; `tmux attach -t pm` and `tmux attach -t loop` to watch (Ctrl-b d to leave), or without tmux `tail -f .sandcastle/logs/pm.log` and `tail -f .sandcastle/logs/loop.log`; `/pm-down` when they're back. On a Mac: keep it plugged in, and the lid open (closing it sleeps the Mac unless a display is connected). Mention anything missing from step 1.

To try it without acting: `node --env-file-if-exists=.sandcastle/.env <this skill>/scripts/pm.mjs --once --dry-run` prints what the PM would look at, starts nothing, calls no model.
