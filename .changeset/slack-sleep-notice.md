---
"imick-skills": minor
---

**The loop tells you in Slack when it falls asleep, with the moves that restart it, and you can make them there.** When a pass finds nothing the loop may do, it posts one message listing what waits on you, the move that frees the most first. Each move says three things: what is asked of you (the question as the agent last worded it), what closing it frees (the tickets it holds back, by name, and the epic whose PR can't open until then), and the exact reply that unblocks it. A verified PR that is yours to merge is listed the same way. Before, the loop slept silently and you found out when you looked.

- **Once per change.** The notice is sent when the list of what waits on you changes, and again after 12 hours, not at every idle wait. A step of yours that holds nothing back is counted, not listed. With nothing waiting, it says the queue is empty.
- **Reply in its thread** (needs the Slack bot, `SLACK_BOT_TOKEN`):
  - `#12 <your answer>` puts your answer on issue 12, and an agent goes on from it, in every mode. This works for anything in the list, including questions asked before the bot existed.
  - `#12 done` closes a step that was planned as yours (`human-step`).
  - `#12 run` or `#12 skip` settles a Run ticket.
  - `wake` starts a pass now; `status` says what the loop is doing.
- A reply that changes something (an answer, `done`, `run`, `skip`, `wake`) ends the sleep: the loop passes again as soon as it reads it, within `AGENTS_POLL_MINUTES`. Replies under the three notices before the newest are read too.
- With only the alerts webhook, the notice still arrives, one way.
- `AGENTS_SLEEP_NOTICE=0` turns it off.

**Existing setups:** `/update-imick-skills` brings over the loop's `main.mts`. Restart the loop.
