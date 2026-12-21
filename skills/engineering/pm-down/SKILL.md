---
name: pm-down
description: End the PM that /pm-up put in charge - it stops the PM, files its report, and shows what it did and decided, and what waits on you. The agent loop keeps running. Use when the user says they're back, wants the PM off, or types /pm-down.
---

# PM down

Ends the PM that [/pm-up](../pm-up/SKILL.md) put in charge. The loop keeps running.

## Steps

1. **Stop the PM.** From the repo root, if `.git/pm.pid` holds a live pid, create `.git/pm-stop`. The PM sees it within seconds, files its report and exits. Wait for the pid to end (up to 5 minutes: filing the report takes a few `gh` calls), then close its tmux session if there is one (`tmux kill-session -t pm`; a PM started without tmux has none). A host run the PM started (`hostRun` in `.git/pm-state.json`) keeps going to its end; say so.
   - No live PM, but `.git/pm-state.json` has no `finishedAt` (the PM died, or the Mac rebooted): write the report from what it saved, `node --env-file-if-exists=.sandcastle/.env <the pm-up skill>/scripts/pm.mjs --report`.
   - No state at all: nothing was on duty. Say so.
2. **Show the report.** Read `reportUrl` from `.git/pm-state.json` and the report issue (`gh issue view <url>`); without a URL, `.sandcastle/logs/pm-report.md`. Reply as a PM reporting to their boss: plain language, high level, the details behind the link. In this shape, and nothing else:

   ```markdown
   **PM report** (<start> → <end>, <level>, <version or "all versions">): <link>

   - <what moved: what shipped or landed, in a line>
   - <each decision that matters, and why, in a line>
   - <what it fixed in the loop (restarts, stuck gates), in a line>

   **Needs you**, most held first:
   1. #<n> <what it asks, in a few words>
   ```

   Five bullets at most; put a gap first when the report warns of one (the Mac slept). Reverse a decision with a comment on its issue.
3. **Offer the next move**: the first item that needs the user, or `/why-sleeping` when the loop sits idle.
