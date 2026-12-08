# TASK

Verify pull request #{{PR}}, the PR of epic #{{EPIC}}, at commit {{SHA}}.

You run inside the agent loop, on branch `{{BRANCH}}`, a copy of the epic branch: in a sandbox without the user's Chrome, so drive the app with `agent-browser` (installed in the sandbox). When the project has a `docs/agents/design-capture.md`, run the app and sign in as it says.

Read `.claude/skills/verify-epic/SKILL.md` and follow it fully for PR #{{PR}}: file the gaps as tickets, post the report, and set the `verify-epic` status on {{SHA}}. Make no commits.

**The test suites are CI's.** The project's lint, type and test suites run on this commit apart from you (in the PR's CI run, or by the loop itself), and a red one holds the merge without you. Your part is what they can't see: the running app against the tickets, the spec and the screens. Run a single test only when it settles a verdict, never a whole suite.

The sandbox's dependencies are installed, and when the project has a `.sandcastle/sandbox-env`, its services (database, cache) are already running: `source .sandcastle/sandbox-env` before running tests. Don't install or start your own (no `apt-get`, `sudo`, `embedded-postgres` or the like).

**A broken sandbox is not the epic's failure.** When you can't reach or drive the app because the sandbox fails you (a service that isn't running, the app killed for memory, `.sandcastle/sandbox-env` missing what the app needs) and the skill's preview route doesn't apply, file nothing and post no report: leave the `verify-epic` status `pending` with the description "sandbox failed: <what, in a few words>". The loop takes a pending check for dead after an hour and runs it again.

Before you signal completion, stop every process you started (dev servers, watchers, databases): one left running keeps the sandbox from closing.

Once done, output <promise>COMPLETE</promise>.
