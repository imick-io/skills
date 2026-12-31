# Running a new project

The practical checklist: from an empty repo to agents shipping your epics. For the *why* behind each step, see [How work flows](workflow.md); for the always-on machine, see [Always-on Mac](mac-setup.md).

Commands run in the project's folder unless said otherwise. `/something` means typing it in a Claude Code session opened in that folder.

> **Adding the skills to a project that already runs?** Setup is the same (`/setup-imick-skills` reads your CI, tests and docs, and every part after the labels is optional). Then file issues for triage, or run `/scope-decomposer "<the feature>"`: it reads the code first, so epics cover only what is missing, with no stack question and no local-first v1. A product with screens and no `DESIGN.md` gets `/brand` and a Design system epic ahead of the new screen epics only. The [handbook](https://imick.io/skills#start) puts the two paths side by side.

## The short version

```text
1. Create the repo, install the skills, run /setup-imick-skills         (once, ~20 min)
2. /scope-decomposer "<your idea>"            → the stack, initiative + epics  (you + agent)
   /brand                                     → the look, as DESIGN.md       (once, you + agent)
3. /brief                                      → per epic: intent, design first or not, manual or autopilot
   /product-design <epic>                     → epics labelled needs-design: agree the screens first
4. Manual epics: /wayfinder <epic>             Autopilot epics: the loop plans them
5. Approve specs (label spec-approved)         → tickets
6. npm run agents                              → agents build, fix, verify
7. Review the epic PR when epic-gate is green  → merge → everything closes
```

## 1. Set up the project (once)

**Prerequisites on your machine**: `git`, `gh` logged in (`gh auth status`), Node 22+, Docker Desktop, Claude Code. Global skills `grilling`, `grill-me`, `handoff`, `teach`, `research` and `dig` are already linked in `~/.claude/skills/`.

**1.1 Create the repo** on GitHub (in the Concreo org for client work, so secrets can be shared at the org level) and clone it.

**1.2 Install the skills into the project**, as copies so they're committed: agents in the loop's Docker sandboxes only see the repo.

```bash
npx skills@latest add imick-io/skills --agent claude-code --copy -y --skill \
  setup-imick-skills ask-imick triage scope-decomposer brief wayfinder dig research grilling \
  domain-modeling codebase-design prototype brand product-design to-spec to-tickets implement tdd \
  code-review debug-and-fix diagnosing-bugs verify-epic
```

Commit `.claude/skills/`. Update them later with `npx skills@latest update -p`, then commit again.

**1.3 Run `/setup-imick-skills`** and answer its sections:

| Section | What to answer |
| --- | --- |
| A. Issue tracker | GitHub |
| B. Triage labels | Keep the defaults |
| C. Domain docs | Single-context (unless it's a monorepo) |
| D. Team and areas | The apps and parts, who owns each (`area:app:dashboard` …), each person's GitHub handle; "single area" for a one-person project |
| E. Automatic triage | Yes if others will file issues; pin `v1` |
| F. Agent loop | Yes |
| G. Epic PRs | Yes; say where previews live (Vercel → `github-deployments`, Coolify → a URL pattern, none → `local`); confirm making `epic-gate` a required check |

It writes `docs/agents/*`, the workflows, `.sandcastle/` and the labels. Commit and push to `main`: workflows only run from the default branch.

**1.4 Secrets.** GitHub never shows a secret again, so keep the values in your password manager.

| Secret | Where | How |
| --- | --- | --- |
| `CLAUDE_CODE_OAUTH_TOKEN` (triage) | Repo or org secret | `claude setup-token` in a regular terminal, copy it, then `pbpaste \| tr -d '[:space:]' \| gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo <owner>/<repo>` |
| `SLACK_ALERTS_WEBHOOK_URL` (optional) | Repo or org secret | Slack incoming webhook for `#triage-alerts`, same `gh secret set` |
| `.sandcastle/.env` (the loop) | The file, never committed | `cp .sandcastle/.env.example .sandcastle/.env`, then fill `CLAUDE_CODE_OAUTH_TOKEN` and `GH_TOKEN` with the `sed … pbpaste` commands in the [README](../README.md#agent-loop) |

`GH_TOKEN` is a fine-grained token for this repo only: Issues read/write, Metadata read, Commit statuses read/write, Deployments read, Pull requests read.

**1.5 Check it.** Open a test issue: within minutes it's labelled and commented (triage works). Then `npm run agents -- --once`: it should log "nothing ready" (the loop works). Close the test issue.

## 2. Scope the idea

```text
/scope-decomposer Build a budgeting app for couples: ...
```

A high-level interview, then a proposal of epics in build order. Push back until the cut feels right. It creates an **initiative** issue and the **epics** under it, each with its milestone (`NN: Initiative / Epic`), branch (`epic/NN-slug`), area, and blocking links. Every epic starts labelled `needs-briefing` + `ready-for-human`.

**The stack and the look.** For a new product the interview asks the stack once (it recommends one; the answer becomes an ADR) and, when the product has screens, adds a **Design system** epic ahead of every epic that builds screens. Then run `/brand`: a few questions on who uses it and how it should feel, three radically different looks of one preview screen to react to, then the shell around every screen (navigation, a list, a detail and a form page), and your picks written as `DESIGN.md`. It also briefs the Design system epic, which puts the tokens, the shared components and a lint guard in code. Every screen after that is built from `DESIGN.md` and reviewed against it.

Vague parts land in the initiative's **Not yet scoped** list; run `/scope-decomposer #<initiative>` again later to turn them into epics.

## 3. Brief each epic

```text
/brief            # the next epic waiting for one, in build order
/brief #12        # a specific epic
```

A few rounds of high-level questions: who it's for, must-haves, no-gos, the big product calls. Reply `ok` to accept every recommendation at 90%+. It writes the epic's **Brief** section (plus `GLOSSARY.md` and ADRs) and ends with:

- **Autopilot**: the epic gets the `autopilot` label and the agent loop plans it.
- **Manual**: you plan it yourself in step 4. With the `manual` label you also build it yourself, with whatever tools or models you like: the loop never plans it, never queues its tickets and never opens its PR. Without the label, the loop builds the tickets you cut.

Brief every epic now, or just before each is planned; either works. To skip a brief, remove `needs-briefing` and `ready-for-human` from the epic yourself (and add `autopilot` if you want the agent to plan it).

## 4. Plan each epic

**Manual epics**: `/wayfinder #<epic>`. It charts a map of decision tickets starting from your brief, then works through them with you, one per session (`/dig Q3` researches a question you can't settle). When the way is clear it hands off to `/to-spec`, then `/to-tickets` cuts the tickets. Run them yourself when wayfinder says the map is done.

**Autopilot epics**: nothing to run. The loop (step 6) charts the map, decides on its own (your brief's lines as given, 75%+ answers directly, the rest after `dig` or marked *assumed*), and writes the spec.

**The UI, first**: an epic you chose to design first carries `needs-design`, and the loop plans and builds nothing on it until its screens are agreed. `/product-design #<epic>` builds the real screens on mock data with you; say "we agree" when it looks right: it writes a UI spec and production tickets, and removes the label. On any other epic it can run before, during or after the map.

## 5. Approve autopilot specs

When an autopilot spec is ready, Slack pings you and the spec issue is labelled `spec` + `ready-for-human`. Read its **Decided on autopilot** section, least confident first.

- **Approve**: add the `spec-approved` label. The next loop pass cuts the tickets.
- **Change something**: comment what to change. The next pass revises the spec and pings you again.

## 6. Run the agents

```bash
npm run agents                    # until you stop it: plans autopilot epics, builds, fixes, verifies
npm run agents -- --once          # a single pass
npm run agents -- --no-planning   # build only
npm run agents -- --dry-run       # what the next pass would do, changing nothing
npm run agents -- --ci            # try the local CI command (AGENTS_CI) once, on main, changing nothing
npm run agents -- --epic=12,14    # only these epics; stops once they're closed
npm run agents -- --version=v1.1  # only the epics labelled version:v1.1, those added later included
npm run agents -- --tickets=31,32 # only these tickets; stops once none is left to build
npm run agents -- --area=mobile   # only this area's epics and tickets: one area per machine
npm run agents:awake              # the loop, keeping your laptop awake while it runs (macOS)
```

On your laptop while you work, and on the [always-on Mac](mac-setup.md) the rest of the time; they never take the same ticket. Each pass:

- plans `autopilot` epics and cuts tickets from approved specs,
- builds every ready ticket (`ready-for-agent`), fixes every ready bug (`ready-for-agent-debugging`),
- lands epic work on the epic branch; other work arrives as PRs,
- opens an epic's PR to `main` once its milestone is empty, and verifies it in the running app.

### Sandbox speed on a Mac

Each ticket's sandbox installs the project's dependencies first. By default the sandbox bind-mounts the ticket's worktree, and on Docker Desktop for Mac writing a `node_modules` folder across that bind mount is slow: a large pnpm install measured **10½ minutes**, against 12 s natively, enough to hit the loop's 10-minute install limit.

Set `AGENTS_SANDBOX=isolated` in `.sandcastle/.env` to avoid it. Sandboxes on a branch then get the repo copied in (a git bundle) and send their commits back as patches, with nothing of the checkout mounted. The same install takes **about 15–25 s** on a quiet machine (longer the very first time, while the shared cache volume fills), and a sandbox can't touch your own checkout. With many sandboxes running test suites at once, every sandbox start slows to minutes, whichever provider: Docker's VM is the bottleneck then, and `AGENTS_MAX_PARALLEL` is the lever. The job that resolves `main` into an epic branch keeps the bind mount, because patches can't carry a merge commit. Agents are told not to merge other branches.

It works with any Docker-compatible runtime. [OrbStack](https://orbstack.dev) also speeds up plain bind mounts, if you'd rather keep the default (free for personal use, paid for commercial). The measurements and the alternatives considered are in [research/mac-container-runtimes-file-io.md](research/mac-container-runtimes-file-io.md) and [research/cloud-sandboxes-for-agent-loop.md](research/cloud-sandboxes-for-agent-loop.md).

### Local CI on a second machine

Local CI and the agents compete for the same memory, so the loop runs an epic's CI first and its check after. Another machine on your network (a Mac mini, an old laptop with Linux) can take the CI, and then the two run at the same time. The loop stays where it is and drives that machine's Docker over SSH: the repo is copied in and the output comes back, so it needs no clone and no secrets of its own.

1. On that machine: install Docker (or OrbStack), and turn on remote login (macOS: System Settings → General → Sharing → Remote Login).
2. From the loop's machine, log in with a key, without a password prompt: `ssh-copy-id you@mini.local`, then `docker -H ssh://you@mini.local ps` has to answer.
3. Give it the sandbox image, now and after each rebuild: `docker save <image> | docker -H ssh://you@mini.local load` (`docker images | grep sandcastle` names it). Both machines need the same kind of processor; otherwise build the image there.
4. In `.sandcastle/.env`: `AGENTS_CI_DOCKER_HOST=ssh://you@mini.local`. Try it with `npm run agents -- --ci`, then restart the loop.

With enough memory for both on one machine, `AGENTS_VERIFY_WITH_CI=1` runs them side by side without a second one.

## 7. Review and merge

An epic's PR is ready when **`epic-gate`** is green: no open tickets, no `mocks/` left, `verify-epic` passed. Failures `verify-epic` found are already tickets the loop is fixing. Review the PR and merge it: the epic closes, then its milestone, then the initiative when it was the last epic (or it comments, if parked areas remain).

## Your daily check

| Look for | Means | Do |
| --- | --- | --- |
| `ready-for-human` assigned to you | You're the next step | Read the comment: answer, decide, or do the task |
| `spec` + `ready-for-human` | An autopilot spec to review | Approve (`spec-approved`) or comment |
| `needs-briefing` | Epics waiting for a brief | `/brief` |
| `ready-for-human` + `human-step` | Your planned steps (a device session, an account, a suite only you can run): teal on the tracker | Do them when they're due; they turn red once they hold work up |
| `needs-design` | Epics waiting for their screens to be agreed | `/product-design #<epic>` |
| `ready-for-review` | A fix PR waiting | Review and merge |
| A green `epic-gate` | An epic ready to ship | Review and merge |
| `#triage-alerts` in Slack | A failed run, a stuck issue, or a token expiring | Follow the message |
| A question from the loop in Slack | Something only you can decide or give | Reply in its thread (with the Slack bot), or comment on the issue |
| "The loop is asleep" in Slack | Nothing the loop may do; the moves that restart it, with what each frees | Reply in the thread: `#12 <your answer>`, `#12 done`, `wake` |

`/ask-imick` answers "which skill now?" at any point.

## When something's off

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| A new issue isn't labelled | Triage token missing or expired | Check `#triage-alerts` or the Actions tab; renew with `claude setup-token` |
| `npm run agents` fails at once | Docker isn't running, or `.sandcastle/.env` incomplete | Start Docker Desktop; fill the `.env` |
| Tickets time out installing dependencies, or take minutes to start | Docker Desktop's bind mounts are slow to write `node_modules` on a Mac | `AGENTS_SANDBOX=isolated` in `.sandcastle/.env`, then restart the loop ([Sandbox speed on a Mac](#sandbox-speed-on-a-mac)) |
| The loop says "nothing ready" but tickets exist | They're assigned, blocked, or lack `ready-for-agent` | Unassign, close the blocker, or add the label |
| An autopilot epic never gets planned | It still has `needs-briefing` or `needs-design`, lacks `autopilot`, or is blocked by another epic | Brief it, agree its design, add the label, or finish the blocker |
| A UI ticket's "Design review" comment says it landed with findings "not re-checked" | Its screens still had must-fix findings of its own after the last round; they were fixed once more and the ticket landed | Nothing: they are listed on the epic, and `verify-epic` checks each on the finished branch and files what still shows as a bug |
| Tickets fail with "the sandbox couldn't do the work", or tests time out in code no ticket touched | The machine is short of memory: too many sandboxes at once, across every loop on it | Set `AGENTS_MACHINE_MAX` in each project's `.sandcastle/.env`, and write `.sandcastle/sandbox-check.sh` so a sandbox that can't start the app fails before an agent runs in it |
| An epic has "Design findings outside #n" comments | A design critic saw them on screens its ticket didn't ask for or change, so they weren't fixed there | Nothing: `verify-epic` checks each on the finished epic and files what still shows. File one yourself to have it fixed sooner |
| Every UI ticket says its screens were "not reviewed" | The app doesn't start in the sandbox, so nothing could be photographed | Write `docs/agents/design-capture.md` (how to run the app, sign in as a seeded person and screenshot a route) and make `sandbox-setup.sh` start what the app needs; `AGENTS_DESIGN_ROUNDS=0` turns the rounds off |
| An epic is paused | Merging `main` into its branch conflicts; an agent tries to resolve it first, in every mode | Wait for the agent, or, once it has asked you on the "Resolve conflicts" issue (`agent:asked`), resolve it on the epic branch |
| `epic-gate` stays red | Its description says why | Close the tickets, remove `mocks/`, or wait for verification |
