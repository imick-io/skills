---
"imick-skills": minor
---

The agent loop spends less time per ticket, from a week of one project's loop log (282 tickets): the median ticket changed about 60 lines and still took half an hour of build and review, and the review ran twice.

- **`/to-tickets` cuts fewer, larger tickets.** New rule, "prefer few over many": a slice that edits the same files as its neighbour, is a small follow-on to it, or can't be verified without it is folded into it. A context window is the ceiling of a ticket, not its target, and a contract ticket is for three or more tickets waiting on one shape.
- **A loop build no longer runs `/code-review` itself.** The loop's review stage, in a fresh sandbox, is the one review. `/implement` by hand is unchanged.
- **The loop's review fixes what must be fixed** (bugs, what the issue asked for and didn't get, missing tests, breaches of a documented standard) and lists the judgement-call smells instead of refactoring them.
- **A standalone ticket whose branch is still on origin from an earlier try lands.** Its push was refused on every retry, each after a whole build and review. With no open PR on the branch, the loop now replaces it (`--force-with-lease`, pinned to the commit it read).
- **New `AGENTS_RETRY_MODEL`** (unset by default): the model that builds a ticket again after its last try failed or changed nothing, e.g. `claude-opus-5-5`, so the stronger model is paid for only where the worker already fell short.

To take it in a project: `/update-imick-skills`. The prompts (`implement-prompt.md`, `review-prompt.md`) and `main.mts` in `.sandcastle/` are merged from the templates.
