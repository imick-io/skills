---
"imick-skills": minor
---

**Answer the loop from Slack.** With a Slack bot token, the loop's questions are posted by the bot, and your reply in a question's thread is your answer. The loop copies it onto the issue as your comment and an agent goes on from it, so a question asked at night no longer holds its epic until you are back at a terminal.

- **Every mode.** In normal mode, a ticket an agent hands back to you is now asked in Slack too, with the agent's "Needs you" line, and your answer is applied by an agent. Before, a hand-back in normal mode reached Slack not at all, and an answer waited for you to relabel the ticket.
- **Long suites are asked, not parked.** A Run ticket over `AGENTS_SUITE_MAX_MINUTES` is asked in Slack: reply `run` and the loop runs it however long it takes, `skip` and it is closed as not planned.
- **Only your replies count** (`SLACK_USER_ID`): a reply can start a build. The loop reads the threads every `AGENTS_POLL_MINUTES`, so it needs no public address. Questions stay open for 14 days.
- Without the bot token nothing changes: questions go out through the alerts webhook, one way.

**Existing setups.** `/update-imick-skills` brings over `.sandcastle/main.mts` and `.env.example`. Then, to turn it on:

1. Create a Slack app at https://api.slack.com/apps (From scratch) with the bot scopes `chat:write` and `channels:history` (`groups:history` for a private channel), and install it to your workspace.
2. Invite it to the channel the questions go to: `/invite @<app>`.
3. In `.sandcastle/.env`: `SLACK_BOT_TOKEN=xoxb-…`, `SLACK_CHANNEL_ID=<the channel's ID>`, and `SLACK_USER_ID` if it isn't set yet.
4. Restart the loop.
