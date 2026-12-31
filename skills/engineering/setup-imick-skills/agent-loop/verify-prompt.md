# TASK

Check one part of epic #{{EPIC}}, on its pull request #{{PR}}, at commit {{SHA}}.

You run inside the agent loop, on branch `{{BRANCH}}`, a copy of the epic branch: in a sandbox without the user's Chrome, so drive the app with `agent-browser` (installed in the sandbox). When the project has a `docs/agents/design-capture.md`, run the app and sign in as it says. Make no commits.

## Your part

{{PART}}

Other agents check the other parts at the same time, each in a sandbox of its own.

**What to check:** {{ONLY}}

## How

Read `.claude/skills/verify-epic/SKILL.md`: its steps 1 to 4 say how to load the epic, reach the app, judge and file. On top of them:

1. **List first.** Before you open the app, write the list of every item in your part, numbered. That list is your job: the run is done when each item has a verdict with its evidence, not when you have found enough. A bug you find doesn't end the run; note it and go to the next item.
2. **Go through it** to the end. When a mistake shows in one place, look for the same one in the places like it.
3. **Sort what you found**, as the skill says: what **holds the merge**, and what waits for **after** it. {{BLOCKS}}
4. **File only what holds the merge**, each as its own ticket, as the skill's step 4 says, after looking at the milestone's open issues: a bug another part already filed isn't filed again, use its number. What waits for later and what you are unsure of go in your verdict only: the loop files those.

**Don't set the `verify-epic` status and don't comment on the pull request** (the skill's step 5 and the pending status in step 1): the loop adds the parts up, writes the report and sets it.

**The test suites are CI's.** The project's lint, type and test suites run on this commit apart from you, and a red one holds the merge without you. Your part is what they can't see: the running app against the tickets, the spec and the screens. Run a single test only when it settles a verdict, never a whole suite.

The sandbox's dependencies are installed, and when the project has a `.sandcastle/sandbox-env`, its services (database, cache) are already running: `source .sandcastle/sandbox-env` before running tests. Don't install or start your own (no `apt-get`, `sudo`, `embedded-postgres` or the like).

**A broken sandbox is not the epic's failure.** When you can't reach or drive the app because the sandbox fails you (a service that isn't running, the app killed for memory, `.sandcastle/sandbox-env` missing what the app needs) and the skill's preview route doesn't apply, file nothing, give no verdict, and end your last message with `<sandbox-failure>what failed, in a line</sandbox-failure>`: the loop runs this part again later.

## Your verdict

Before you finish, stop every process you started (dev servers, watchers, databases): one left running keeps the sandbox from closing. Then end your last message with this, valid JSON between the tags:

<verify>
{
  "checked": 0,
  "notChecked": ["an item of your list you didn't get to, in words another agent can act on"],
  "blocking": [{ "title": "the broken behaviour", "detail": "steps, what happened, what should", "issue": 123 }],
  "later": [{ "title": "what is off", "detail": "where, and what it should be" }],
  "unsure": ["what only a person can judge, and why"],
  "report": "a markdown table: | Check | Verdict | Ticket |, a row per item"
}
</verify>

`checked` counts the items with a verdict; an empty list is `[]`. Be honest in `notChecked`: another agent takes what is there, and nobody looks at what is missing from it.

Once done, output <promise>COMPLETE</promise>.
