---
"imick-skills": minor
---

**The tracker shows what the loop is doing, above the roadmap.** A new Loop panel lists what the agents are working on, what is next in the queue, and what they can't start, grouped by what holds it.

- **Why it sleeps.** Every ticket for an agent that can't start is followed down its blocked-by chain to the issue the chain ends on: a ticket stuck on you, an epic waiting for its design or its merge, a hand-run epic. Each of those is listed with the tickets it holds, most held first, red when the move is yours. With nothing building and nothing ready, the panel reads "Nothing it can start" and that list is the answer.
- **The loop's own state**, when the page is built on the machine the loop runs on: building, asleep until when, waiting out a usage limit, backed off after a failure, a stop requested, or not running. It comes from the loop's status file (`.git/agent-loop-status.json`), so the hosted tracker shows the queue without it.
- Tickets that only wait on work an agent is already building or about to take are folded under "Later", not counted as blocked.
