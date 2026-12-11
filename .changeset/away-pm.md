---
"imick-skills": minor
---

New `/away` and `/back` skills: a PM minds the agent loop while you're gone (asleep, a weekend).

- **Keeps it running.** A watcher script checks the loop every 2 minutes with no model. It restarts a loop that died, in a tmux session named `loop` (`/away` offers to install tmux), and keeps the Mac awake with `caffeinate` while it runs.
- **Wakes a model only for judgment.** When the loop dies 3 times in an hour, a job keeps failing, a PR it opened is red or conflicting, a question waits on you, or slots sit idle, Haiku picks what to hand on and Opus acts. Wakes are capped by `PM_WAKE_MIN_MINUTES`, `PM_WAKES_PER_DAY` and `PM_ATTEMPTS_PER_ITEM`, listed in `.sandcastle/.env.example`.
- **Decides what can be undone.** Technical calls and reversible product calls go on the issue as `> 🧭 *PM decision*`, which the loop reads as an answer. Your own comment still wins. It never writes code, merges, deletes, or touches money, credentials, personal data or publishing.
- **Asks the rest in Slack.** Messages start with `🧭 PM:`, and with two-way Slack your thread reply lands on the issue.
- **Reports when you're back.** `/back`, or the end time, files a closed `pm-report` issue and posts a summary in Slack.

Reinstall the loop files for the new `unblock-prompt.md` line, which applies a PM decision like your own answer.
