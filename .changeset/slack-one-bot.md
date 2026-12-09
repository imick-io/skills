---
"imick-skills": minor
---

**One Slack sender: the loop's alerts come from the bot, and the triage feed is gone.**

- **Alerts are posted by the bot.** With the Slack bot set up (`SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID`, `SLACK_USER_ID`), the loop's alerts (a failed pass, the usage limit, a spec ready for review, a stop) are posted by the bot in the same channel as its questions and its sleep notice. Before, questions came from the bot and alerts from the incoming webhook, as two senders. `SLACK_ALERTS_WEBHOOK_URL` is now the fallback: used without the bot, or when the bot's post fails.
- **`/run-ticket` and `/run-epic` post through the bot too**, when `.sandcastle/.env` has the token and the channel; otherwise through the alerts webhook. Their "landed" and "epic is built" lines, which went to the feed webhook, now go to the same channel, without a mention. `notify feed` is now `notify info`; the old name still works.
- **The triage feed is removed.** `SLACK_FEED_WEBHOOK_URL` posted one line per triage decision, which the issue's labels and triage comment already say. The loop and the shared triage workflow no longer read it. The workflow still accepts the secret, so a caller that passes it by name keeps working.

**Existing setups:** `/update-imick-skills` brings over the loop's `main.mts`, `.env.example` and the skills. Restart the loop. Then, to clean up:

1. Remove `SLACK_FEED_WEBHOOK_URL` from `.sandcastle/.env` and from the repo's or organization's secrets (`gh secret delete SLACK_FEED_WEBHOOK_URL`).
2. In the Slack app's Incoming Webhooks page, remove the feed channel's webhook, and archive the channel if nothing else posts there.
3. Keep `SLACK_ALERTS_WEBHOOK_URL`: the triage and token-check workflows still post through it, and the loop falls back to it.
