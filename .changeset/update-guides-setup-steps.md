---
"imick-skills": patch
---

**`/update-imick-skills` walks you through a release's setup steps instead of only listing their first line.** For a release that asks for something outside the repo (the Slack app for answering the loop from Slack, say), the update now reads the numbered steps under "Existing setups", offers to take you through them one at a time, and names the keys to add to your own `.sandcastle/.env`. A key you choose to bring into `.env.example` now arrives with the comment above it, which says what it is for and how to get its value.
