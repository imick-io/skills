---
name: away
description: Put a PM agent on duty while you're away (asleep, a weekend) - it keeps the agent loop running and busy, decides what can be undone, sends stuck work back to the agents, and asks you in Slack only what it can't settle, then reports when you're back. Use when the user says they're leaving, going to bed, away until a time, or types /away; /back ends it.
---

# Away

The agent loop stops for things nobody is around to fix: it dies, a job keeps failing, a question waits on you all night. `/away` puts a **PM** on duty for that: a watcher script ([scripts/pm.mjs](./scripts/pm.mjs)) that runs next to the loop until `/back` or an end time.

How it works, so you can answer the user's questions about it:

- **Cheap by default.** The script checks every `PM_CHECK_MINUTES` (2) with no model: the loop's status file, its process, GitHub. It restarts a loop that died, in the loop's tmux session. Only when something needs judgment does it wake a small model (`PM_SORT_MODEL`, Haiku) to pick what to hand on, then the PM model (`PM_MODEL`, Opus) to act, with the prompt in [scripts/pm-prompt.md](./scripts/pm-prompt.md). Wakes are capped: one per `PM_WAKE_MIN_MINUTES` (15), `PM_WAKES_PER_DAY` (40), and `PM_ATTEMPTS_PER_ITEM` (3) tries per item before it asks the user and parks the item.
- **What wakes the PM:** the loop dying 3 times within an hour; a job failing 3 times (the loop's backoff); a PR the loop opened that is red or conflicting; a `ready-for-human` question unanswered for `PM_ANSWER_WAIT_MINUTES` (30) (in fast and supersonic, only after the loop's own unblock agent asked); free slots while the loop sleeps for `PM_IDLE_MINUTES` (30), where it works `/why-sleeping`'s agent-work list.
- **What it decides:** technical calls, and product calls that can be undone, each as an issue comment starting `> 🧭 *PM decision*`, which the loop reads as an answer. The user's own comment always wins. It never decides money, credentials, personal data, deleting, publishing, or anything against the Brief, never changes the loop's mode or settings, never takes work out of `backlog`, never starts a version. It never writes code: it works through issues, labels, comments and PRs, and the loop's sandboxes build.
- **What it asks:** in Slack, starting `🧭 PM:` and mentioning the user. With the loop's two-way Slack set up, a reply in the thread lands on the issue as the user's comment; otherwise they comment on the issue. The item waits; everything else keeps moving.
- **When it ends** (`/back` or the end time): it files a "while you were away" report as a closed issue labelled `pm-report` (decisions, fixes, questions, what waits on the user, how busy the loop was, model time) and posts a short summary in Slack. The loop keeps running.

## Steps

1. **Check the setup.** From the repo root:
   - `.sandcastle/main.mts` exists. Without the agent loop there is nothing to mind: point to `/setup-imick-skills`.
   - `tmux -V` works. If not, offer to install it (`brew install tmux` on macOS, the system package manager elsewhere), and run it on a yes. tmux keeps the loop and the PM in sessions the PM can restart and the user can watch.
   - `claude --version` works: the PM's models run through it.
   - Read `.sandcastle/.env` for names only, never values: `SLACK_USER_ID` (without it the PM's questions don't notify the user: say so), and `SLACK_BOT_TOKEN` with `SLACK_CHANNEL_ID` (without them, answers go on GitHub only). A PM already running (`.git/pm.pid` holds a live pid): say so, and stop.
2. **The end time.** If the user gave one ("until Monday 8am"), turn it into an ISO time in their timezone (`date` gives it); otherwise it runs until `/back`.
3. **The loop.** Read `.git/agent-loop-status.json` and check its `pid` is alive.
   - Not running: the PM starts it in tmux session `loop` on its first check.
   - Running in tmux session `loop` already (the pid is a descendant of `tmux list-panes -t loop -F '#{pane_pid}'`): nothing to do.
   - Running anywhere else (a plain terminal tab): the PM can't restart it there. Ask: "Move the loop into tmux so I can restart it? It finishes the tickets it's building first, then comes back in tmux session `loop`." On a yes, add `--move-loop` in step 4. On a no, warn that a loop that dies stays dead.
   - A stop requested (`.sandcastle/STOP`): delete it, since the user is handing the loop to the PM.
4. **Start the PM** in its own tmux session, with caffeinate on macOS so the Mac stays awake as long as the PM runs (the screen may go dark):

   ```sh
   tmux new-session -d -s pm -c "$PWD" "caffeinate -is node --env-file-if-exists=.sandcastle/.env <this skill>/scripts/pm.mjs [--until=<ISO>] [--move-loop]"
   ```

   Off macOS, drop `caffeinate -is` (and on Linux, wrap the command in `systemd-inhibit --what=idle:sleep` when available). Wait a few seconds and check `.git/pm.pid` is alive and the session's first log line printed (`tmux capture-pane -p -t pm`).
5. **Tell the user**, in a few lines: the PM is on duty, until when; `tmux attach -t pm` and `tmux attach -t loop` to watch (Ctrl-b d to leave); `/back` when they're back. On a Mac: keep it plugged in, and the lid open (closing it sleeps the Mac unless a display is connected). Mention anything missing from step 1.

To try it without acting: `node --env-file-if-exists=.sandcastle/.env <this skill>/scripts/pm.mjs --once --dry-run` prints what the PM would look at, starts nothing, calls no model.
