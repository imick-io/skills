# TASK

Review the work for issue #{{ISSUE}} on branch `{{BRANCH}}` before it lands on `{{BASE}}`.

## Diff

!`git diff {{BASE}}...{{BRANCH}}`

## Commits

!`git log {{BASE}}..{{BRANCH}} --oneline`

# REVIEW

Call the Skill tool with "code-review", reviewing this branch against `{{BASE}}` and against issue #{{ISSUE}} as the spec.

When the project has a `docs/agents/done-means.md`, go through its lines, and the issue's "Done means" list, for what this branch changed: a line it can reach and doesn't meet is a missing requirement.

Fix what it finds on this branch that must be fixed, preserving behaviour: correctness bugs, what the issue asked for that is missing or built wrong, missing tests for changed behaviour, and breaches of a standard the project documents. Leave the review's judgement calls as they are (the baseline smells: a name, a duplication, a shape you'd have drawn differently), unless one hides a bug: a refactor here is reviewed by nobody, and it lands in files the tickets building beside this one are editing. List the ones you left in your last message, a line each. Run the typecheck and the tests your fixes can reach (the test files of the changed code, and those that import it: with Vitest, `vitest related --run <changed files>`), in the foreground with a time limit. Then run the lint and format checks CI runs (the project's CI workflow and `package.json` name them) on every file this branch changed, not only the ones you fixed (pass the files when the tool takes paths), and fix what they report: this is the last look before the work lands, and a lint or format error fails the epic's whole CI run. Commit the fixes. Don't run the whole suite: the epic's PR runs it in CI. If the work is already sound, change nothing.

Don't push, open PRs or touch the issue.

The sandbox's dependencies are installed, and when the project has a `.sandcastle/sandbox-env`, its services (database, cache) are already running: `source .sandcastle/sandbox-env` before running tests. Don't install or start your own (no `apt-get`, `sudo`, `embedded-postgres` or the like); if a service is missing, say so in your comment.

Before you signal completion, stop every process you started (dev servers, watchers, databases): one left running keeps the sandbox from closing.

Once done, output <promise>COMPLETE</promise>.
