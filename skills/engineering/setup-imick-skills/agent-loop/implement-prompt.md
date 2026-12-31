# TASK

Build issue #{{ISSUE}}: {{TITLE}}

You run inside the agent loop, on branch `{{BRANCH}}`, which the loop created for you.

Read `.claude/skills/implement/SKILL.md` and follow it for issue #{{ISSUE}} (tests first), with these loop rules on top:

- **Skip the skill's `/code-review` at the end.** The loop reviews your branch right after you, in a sandbox of its own that hasn't seen your reasoning, and fixes what it finds. A review from inside your own session repeats that one and costs the ticket its time.

- **Commit** your work to `{{BRANCH}}`. Don't create branches, push, open PRs, close the issue or change its labels: the loop lands the work.
- **Don't merge other branches** into yours (`git merge`, `git pull` from another branch): in an isolated sandbox your commits come back to the host as patches, which can't carry a merge. If the ticket needs work that isn't on your branch, make no commits and say so on the issue.
- **Decide what can be undone.** A call the ticket leaves open that can be changed later (a UI or copy choice, a default, a name, a library, which of two readings of a criterion, a fixture or seed record you can add) is yours: make it the way the epic's Brief, `DESIGN.md` and the code around it point, build on it, and record it in a comment on the issue, the disclaimer line then `**Decided by the loop** (<confidence>%): <the call>`, with what would change it. A person reads it afterwards; nobody is waiting to answer.
- **A person is asked only for** a call that would spend money (paid AI and model runs, such as evals, benches and agent runs, inside the project's own caps are pre-approved: run them without asking, and after a failed run keep fixing and re-running, whatever run count a ticket or an earlier decision set, until the gate passes or a cap refuses a run; only then ask), handle real credentials or personal data, delete data, publish something, or contradict the epic's Brief or an ADR; and for access you don't have. Then make no commits and comment on the issue saying exactly what's missing, starting the comment with the disclaimer line below and then `**Needs you:** <the one decision or action, in a line>`. The loop hands it to a person, and that line is what they read first.
- **A broken sandbox is not the ticket's.** When the work can't be built or tested because the sandbox fails you (a service that isn't running, the app killed for memory, `.sandcastle/sandbox-env` missing what the app needs), make no commits, write no comment, and end your last message with `<sandbox-failure>what failed, in a line</sandbox-failure>`: the loop tries the ticket again later and tells the person when it keeps failing. When only looking at the screens failed, commit the tested work and say so in your last message.
- **Test what you changed, not the whole repo.** This replaces the skill's full-suite run at the end. While building, run single test files. Before finishing, run the typecheck and the tests your change can reach: the test files you added or edited, plus the ones that import the code you changed (with Vitest, `vitest related --run <changed source files>`; otherwise those packages' tests). Leave them green. Don't run the whole suite: the epic's PR runs it in CI before it merges, and in a sandbox it takes far longer and times out on load, not on your code.
- **Done means more than the criteria.** When the project has a `docs/agents/done-means.md`, read it before you start, together with the ticket's own "Done means" list: they are the cases this project's bugs come from (a role that may only read, the other language, a phone). Decide which lines your change can reach, cover those with tests while you build, and go through them once more before you finish.
- **Lint and format before you commit.** Run the lint and format checks CI runs (the project's CI workflow and `package.json` name them), on the files you changed when the tool takes paths, and fix what they report in those files; leave files you didn't touch as they are. Nothing else checks this before CI, and a lint or format error there fails the epic's whole run.
- **A ticket that changes what people see** is built from the design system: read `DESIGN.md` (when the project has one) and the screenshots the ticket links, compose from the shared components and tokens, and add to those rather than styling a one-off in the page. Then look at it: run the app and sign in as `docs/agents/design-capture.md` says (when the project has one), open each screen you changed with `agent-browser` (installed in the sandbox), in each theme and at phone width, and fix what looks wrong before you finish.
- **Run tests in the foreground** with a time limit (`timeout 600 <command>`), never in the background: a background run leaves you polling while nothing moves. A test that fails on a timeout in code you didn't touch is load, not your bug: re-run that one file alone before investigating.

The sandbox's dependencies are installed, and when the project has a `.sandcastle/sandbox-env`, its services (database, cache) are already running: `source .sandcastle/sandbox-env` before running tests. Don't install or start your own (no `apt-get`, `sudo`, `embedded-postgres` or the like).

Start every issue comment you write with this line, exactly: `> *This was generated by AI in the agent loop.*` The loop uses it to tell your comments from the human's.

Before you signal completion, stop every process you started (dev servers, watchers, databases): one left running keeps the sandbox from closing.

Once done, output <promise>COMPLETE</promise>.
