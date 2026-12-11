---
"imick-skills": minor
---

`/away` no longer needs tmux. On a machine without it, the PM runs in the background and restarts the loop as a background process of its own, which keeps running after `/back` as it does in tmux.

- Watch them through their logs: `tail -f .sandcastle/logs/pm.log` and `tail -f .sandcastle/logs/loop.log`. What the loop would print in its terminal goes to `.sandcastle/logs/loop-console.log`.
- A loop running in a terminal tab can be handed to the PM the same way as before: it finishes its tickets, then comes back in the background.
- With tmux installed nothing changes: the PM and the loop still run in the `pm` and `loop` sessions. `/away` no longer offers to install tmux; it says in one line that it's missing and carries on.

Reinstall the `away` and `back` skills. No new setting.
