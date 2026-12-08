---
"imick-skills": minor
---

**The loop tells you in Slack when it falls asleep, and you can answer it there.** When a pass finds nothing the loop may do, it posts one message: that it is asleep, and what waits on you, most held up first (each `ready-for-human` issue with how many issues it holds back, and the verified PRs that are yours to merge). Before, the loop slept silently and you found out when you looked.

- **Once per change.** The notice is sent when the list of what waits on you changes, and again after 12 hours, not at every idle wait. A step of yours that holds nothing back is counted, not listed. With nothing waiting, it says the queue is empty.
- **Reply in its thread** (needs the Slack bot, `SLACK_BOT_TOKEN`):
  - `#12 <your answer>` puts your answer on issue 12, and an agent goes on from it, in every mode. This works for anything in the list, including questions asked before the bot existed.
  - `#12 done` closes a step that was planned as yours (`human-step`).
  - `#12 run` or `#12 skip` settles a Run ticket.
  - `wake` starts a pass now; `status` says what the loop is doing.
- With only the alerts webhook, the notice still arrives, one way.
- `AGENTS_SLEEP_NOTICE=0` turns it off.

**Existing setups:** `/update-imick-skills` brings over the loop's `main.mts`. Restart the loop.
