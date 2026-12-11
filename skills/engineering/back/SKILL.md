---
name: back
description: End the PM's watch that /away started - it stops the PM, files its "while you were away" report, and shows what it decided, fixed and asked, and what waits on you. The agent loop keeps running. Use when the user says they're back, or types /back.
---

# Back

Ends the PM that [/away](../away/SKILL.md) put on duty. The loop keeps running.

## Steps

1. **Stop the PM.** From the repo root, if `.git/pm.pid` holds a live pid, create `.git/pm-stop`. The PM sees it within seconds, files its report and exits. Wait for the pid to end (up to 5 minutes: filing the report takes a few `gh` calls), then close its tmux session if there is one (`tmux kill-session -t pm`; a PM started without tmux has none).
   - No live PM, but `.git/pm-state.json` has no `finishedAt` (the PM died, or the Mac rebooted): write the report from what it saved, `node --env-file-if-exists=.sandcastle/.env <the away skill>/scripts/pm.mjs --report`.
   - No state at all: nothing was on duty. Say so.
2. **Show the report.** Read `reportUrl` from `.git/pm-state.json` and the report issue (`gh issue view <url>`); without a URL, `.sandcastle/logs/pm-report.md`. Reply in this shape, and nothing else:

   ```markdown
   **While you were away** (<start> → <end>): <link>

   **Needs you**, most held first:
   1. #<n> <what it asks, in a few words>

   **Decided for you**, reverse any with a comment on the issue:
   - #<n> <the decision>

   **Fixed**: <count>, **restarts**: <count>, **loop busy**: <the report's line>
   ```

   Put a gap first when the report warns of one (the Mac slept). Keep each list to five lines, and say how many more.
3. **Offer the next move**: the first item that needs the user, or `/why-sleeping` when the loop sits idle.
