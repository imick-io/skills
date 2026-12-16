---
"imick-skills": minor
---

The agent loop spends less time per ticket, from a week of one project's loop log (282 tickets): the median ticket changed about 60 lines and still took half an hour of build and review, and the review ran twice.

- **`/to-tickets` cuts fewer, larger tickets.** New rule, "prefer few over many": a slice that edits the same files as its neighbour, is a small follow-on to it, or can't be verified without it is folded into it. A context window is the ceiling of a ticket, not its target, and a contract ticket is for three or more tickets waiting on one shape.
- **A loop build no longer runs `/code-review` itself.** The loop's review stage, in a fresh sandbox, is the one review. `/implement` by hand is unchanged.
- **The loop's review fixes what must be fixed** (bugs, what the issue asked for and didn't get, missing tests, breaches of a documented standard) and lists the judgement-call smells instead of refactoring them.
- **A standalone ticket whose branch is still on origin from an earlier try lands.** Its push was refused on every retry, each after a whole build and review. With no open PR on the branch, the loop now replaces it (`--force-with-lease`, pinned to the commit it read).
- **New `AGENTS_RETRY_MODEL`** (unset by default): the model that builds a ticket again after its last try failed or changed nothing, e.g. `claude-opus-5-5`, so the stronger model is paid for only where the worker already fell short.

The tracker's roadmap, version by version:

- **A version has a title and a description**: the description of its `version:<v>` label, written `Title: description` (`gh label edit version:v1.2 --description "Voice assistant: reps dictate a recap and the assistant files it"`, 100 characters at most). `/scope-decomposer` writes it when it creates the label.
- **The version picker shows them**, one entry per version, and stays at the top of the window as the roadmap scrolls. The version in view is spelled out under it.
- **Progress follows the picker**: the epics of the version in view, not every version at once.
- **Decided for you is a tab of its own**, with a badge for the calls made since you last opened it, instead of a folded strip on the roadmap.

The hosted tracker's token needs nothing new (labels read with **Issues: read**); without it the picker shows the version names alone. Copy the new `build.mjs` to `tracker/` (`/tracker` offers it).

To take it in a project: `/update-imick-skills`. The prompts (`implement-prompt.md`, `review-prompt.md`) and `main.mts` in `.sandcastle/` are merged from the templates.
