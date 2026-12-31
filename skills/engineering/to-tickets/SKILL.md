---
name: to-tickets
description: Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker).
disable-model-invocation: true
---

# To Tickets

Break a plan, spec, or conversation into a set of **tickets**: tracer-bullet vertical slices, each declaring the tickets that **block** it.

The issue tracker and triage label vocabulary should have been provided to you. If not, tell the user to run `/setup-imick-skills`.

## Process

### 1. Gather context

Work from whatever is already in the conversation context. If the user passes a reference (a spec path, an issue number or URL) as an argument, fetch it and read its full body and comments.

### 2. Explore the codebase (optional)

If you have not already explored the codebase, do so to understand the current state of the code. Ticket titles and descriptions should use the project's domain glossary vocabulary, and respect ADRs in the area you're touching.

Look for opportunities to prefactor the code to make the implementation easier. "Make the change easy, then make the easy change."

### 3. Draft vertical slices

Break the work into **tracer bullet** tickets.

<vertical-slice-rules>

- Each slice cuts a narrow but COMPLETE path through every layer (schema, API, UI, tests): vertical, NOT a horizontal slice of one layer
- A completed slice is demoable or verifiable on its own
- Each slice is as large as it can be and still fit in a single fresh context window: that is the ceiling, not the target
- Any prefactoring should be done first

</vertical-slice-rules>

Give each ticket its **blocking edges**: the other tickets that must complete before it can start. A ticket with no blockers can start immediately.

**Prefer few over many.** Every ticket pays a fixed price whatever its size: a sandbox to start, the code to read again from nothing, a review, a merge. And two tickets that edit the same files can't build side by side, so a split along a file is a chain however it's drawn. Cut the fewest tickets that still give the batch its width, and fold a slice into its neighbour when:

- it edits the same functions, components, forms or schema as that neighbour,
- it is a small follow-on to it (copy, an empty state, a flag, one more field through the same layers),
- it can't be demoed or verified without it.

A slice that comes to a few dozen lines of change is a sign it was cut too fine, unless it is a contract ticket (below) or the whole job. Splitting stays right when the parts touch different code and can build at the same time, or when one ticket would outgrow a context window.

**Then prefer wide over deep.** Agents build tickets with no open blockers side by side, so a batch's speed is set by its longest chain, not its size. Give each ticket as few blocking edges as it truly needs. Measure the batch's **shape**: how many tickets, how many can run at once (the widest frontier), and the longest chain of blocking edges.

**Keep the epic small.** An epic is checked and merged as a whole, so its last mile grows faster than its ticket count: more screens to check in each round, more rounds, more conflicts with what landed on `main` meanwhile. Past about 15 tickets, propose cutting it in two along something a user could already use, the second epic blocked by the first, and say in the quiz what each half ships.

**Contract first** is the usual way to turn a chain into a fan. When three or more tickets need a shape another one introduces (a schema, an API's types and routes, a component's props), cut a small first ticket that lands only that shape: the types, the migration, stubbed routes or components that return placeholder data. Every other ticket is blocked by that one alone and fills in its own part, so `A → B → C → D` becomes `A → {B, C, D}`. Keep the contract ticket thin; it is the one everything waits on.

**Blocked by another epic.** When the parent epic is blocked by other epics, give each ticket that needs one of them a blocking edge to that epic's issue (or to the specific ticket it needs), and none to the tickets that don't. A loop running with `AGENTS_EPIC_GATE=ticket` then starts the free ones early instead of holding the whole epic back.

**Wide refactors are the exception to vertical slicing.** A **wide refactor** is one mechanical change (rename a column, retype a shared symbol) whose **blast radius** fans across the whole codebase, so a single edit breaks thousands of call sites at once and no vertical slice can land green. Don't force it into a tracer bullet; sequence it as **expand–contract**. First expand: add the new form beside the old so nothing breaks. Then migrate the call sites over in batches sized by blast radius (per package, per directory), each batch its own ticket blocked by the expand, keeping CI green batch to batch because the old form still exists. Finally contract: delete the old form once no caller remains, in a ticket blocked by every migrate batch. When even the batches can't stay green alone, keep the sequence but let them share an integration branch that all block a final integrate-and-verify ticket; green is promised only there.

### 3a. What done means

When the project has a `docs/agents/done-means.md`, read it: the cases its bugs come from, beyond any one ticket's criteria. Give each ticket a **Done means** list of the lines it can reach, two to five, each made concrete for that ticket ("a bookkeeper with read-only access sees the invoice but no Edit button", not "handles roles"). Leave out the lines it can't reach, and the list itself when none apply. Without the file, do the same from the roles, languages and screen sizes the product has.

A case written here costs a line; found after the epic is built, it costs a bug ticket and another check of the whole epic.

### 3b. Run tickets for the slow suites

**Skip this step when `.sandcastle/.env` sets `AGENTS_SUITES=version`**: there a version's epics merge into a version branch and get no Run ticket; the suites run once on that branch, under a suites epic, when the version's last epic is closed (see `test-suites/README.md`). Say so in the quiz in one line ("no suite runs: they run once at the end of \<version\>"), naming the suites these slices touch.

When the repo has a `test-suites/` folder (read its `README.md`), it holds the suites that don't run on every PR: too slow, or needing a device or an emulator. Read each suite file's frontmatter and compare its `covers` globs with the code the slices will touch (the areas of the codebase you explored for them, not a guess from the titles). For every suite that overlaps, add one **Run \<name\>** ticket to the batch:

- title `Run <name>`, body: the suite file's path, its `command`, `takes` and `runs-via`, and "Runs last, on the finished epic branch; green closes it, red files bugs under this epic"
- in the body too, each on a line of its own, so the tracker and the loop can read them:
  - `- Last run: <duration> (#<ticket>, <date>)`, the suite's last recorded time: the newest closed `Run <name>` ticket whose report reads `Ran <name> on <sha>: green in <duration>` (`gh issue list --state closed --label suite-run --search '"Run <name>" in:title' --json number,closedAt,comments`). When none recorded a time: `- Last run: none recorded; the suite file says it takes <takes>`
  - `- Risk: <low|medium|high>: <why, in a line>`, how likely these slices are to break what the suite checks. High: they change the code the suite exists for (the model a backtest judges, the flow an e2e walks). Medium: they change code that code depends on, or a part of it the suite only touches. Low: they only reach the edge of `covers` (a seed row, a shared type, a rename). It is a forecast from the plan: the loop reads the real diff when the ticket's turn comes and says so when it disagrees
- **blocked by every other ticket in the batch**, so it runs once the epic's code is complete
- labelled `suite-run`, with `ready-for-agent` (or `ready-for-human` and `human-step` when `runs-via` is `human`)

A Run ticket doesn't count in the batch's shape; say it beside it with its time and risk ("+ 1 suite run: android-e2e, ~40 min, medium risk"). A suite that takes more than the loop's limit (`AGENTS_SUITE_MAX_MINUTES`, 60 minutes unless `.sandcastle/.env` says otherwise) is not run by the loop on its own: when its turn comes the ticket is handed to the user, who runs it, sends it back to the loop or skips it. Say that in the quiz for each such suite, so a day-long run is a choice made now, not a surprise later. Skip suites the slices don't reach, and say which you skipped and why in the quiz: the loop checks the epic's real diff before it opens the PR and adds a Run ticket you missed, so a wrong call here costs a run, not a bug on `main`.

### 4. Quiz the user

Present the proposed breakdown as a numbered list, headed by its shape ("7 tickets, at most 4 at once, longest chain 3"). When the longest chain covers more than half the tickets, propose a wider split alongside it before asking. When two tickets would edit the same files, or one is a small follow-on to another, say which you would merge and why you didn't. For each ticket, show:

- **Title**: short descriptive name
- **Blocked by**: which other tickets (if any) must complete first
- **What it delivers**: the end-to-end behaviour this ticket makes work

Ask the user:

- Does the granularity feel right? (too coarse / too fine)
- Are the blocking edges correct: does each ticket only depend on tickets that genuinely gate it?
- Should any tickets be merged or split further?

Iterate until the user approves the breakdown.

### 5. Publish the tickets to the configured tracker

Publish the approved tickets. **How** depends on the tracker `/setup-imick-skills` configured; the tickets are the same either way, only the shape of the blocking edges changes:

- **Local files** → write one file per ticket under `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` in dependency order (blockers first). Each file's "Blocked by" lists the numbers/titles it depends on. Use the per-ticket file template below: one ticket per file, never a single combined file.
- **A real issue tracker (GitHub, Linear, …)** → publish one issue per ticket in dependency order (blockers first) so each ticket's blocking edges can reference real identifiers. Use the platform's native blocking / sub-issue relationship where it has one; otherwise set each ticket's "Blocked by" to the blocking issues. Apply the `ready-for-agent` triage label unless instructed otherwise. A ticket only a person can do (a device session, an account to open, a key to create, a go-live run) is a **human step**: label it `ready-for-human` and `human-step` instead, and start its body with `**Needs you:** <the one decision or action, in a line>` and how long it takes, so the tracker shows it as their planned step, not as stuck work. A human step that can only be done once the epic has shipped (on the deployed app, after a release) goes in the milestone of the go-live or release epic, or in none: an epic's PR opens only when its milestone has nothing open, so such a step in the epic's own milestone holds the epic, and every epic behind it, forever. For the others, the tickets are agent-grabbable by construction. A Run ticket (step 3b) also gets `suite-run`, and is published last, blocked by every other ticket.

Work the **frontier**: any ticket whose blockers are all done. For a purely linear chain that means top to bottom.

When they're published, report the batch's shape with the links ("7 tickets, at most 4 at once, longest chain 3").

Do NOT close or modify any parent issue.

<local-ticket-template>

# <NN>: <Ticket title>

**What to build:** the end-to-end behaviour this ticket makes work, from the user's perspective, not a layer-by-layer implementation list.

**Blocked by:** the numbers/titles of the tickets that gate this one, or "None (can start immediately)".

**Status:** ready-for-agent

- [ ] Acceptance criterion 1
- [ ] Acceptance criterion 2

**Done means:**

- [ ] A case from `docs/agents/done-means.md` this ticket can reach, made concrete

</local-ticket-template>

<issue-template>

## Parent

A reference to the parent issue on the tracker (if the source was an existing issue, otherwise omit this section).

## What to build

The end-to-end behaviour this ticket makes work, from the user's perspective, not layer-by-layer implementation.

## Acceptance criteria

- [ ] Criterion 1
- [ ] Criterion 2

## Done means

- [ ] A case from `docs/agents/done-means.md` this ticket can reach, made concrete

## Blocked by

- A reference to each blocking ticket, or "None (can start immediately)".

</issue-template>

In either form, avoid specific file paths or code snippets: they go stale fast. Exception: if a prototype produced a snippet that encodes a decision more precisely than prose can (state machine, reducer, schema, type shape), inline it and note briefly that it came from a prototype. Trim to the decision-rich parts, not a working demo, just the important bits.
