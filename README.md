# Skills

My agent skills: the ones I wrote and the ones I use from other authors, with the workflows and agent loop built on them.

## Documentation

- **[Running a new project](docs/new-project.md)**: the step-by-step checklist, from an empty repo to agents shipping epics, plus the daily check and troubleshooting.
- **[How work flows](docs/workflow.md)**: the whole path from idea to merged code, who does each step, and the labels and branches involved.
- **[Building a ticket yourself](docs/build-a-ticket-yourself.md)**: what the agent loop does with a ticket, and how to run the same steps by hand in Claude Code.
- **[Always-on Mac](docs/mac-setup.md)**: a spare Mac that never sleeps, runs the agent loop, and lets you use Claude on it from your phone.
- The sections below are the reference for each piece: installation, the skills, automatic triage, the agent loop, epic PRs, and releasing.

## Installation

### Claude Code (plugin)

```
/plugin marketplace add imick-io/skills
/plugin install imick-skills@imick
```

### Any agent (skills.sh)

```bash
npx skills@latest add imick-io/skills
```

## Skills

My own skills plus the ones I use from other authors, such as [Matt Pocock](https://github.com/mattpocock/skills) and [Cursor](https://github.com/cursor/plugins). The Source column says which is which; licenses are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

<!-- skills:start -->

### Engineering

| Skill | Source | What it does |
| --- | --- | --- |
| [`ask-imick`](skills/engineering/ask-imick/SKILL.md) | Matt Pocock | Ask which skill or flow fits your situation. |
| [`brand`](skills/engineering/brand/SKILL.md) | iMick | Choose a product's look with the user, from a few radically different looks on one preview screen to the DESIGN.md every screen is built and reviewed against. |
| [`brief`](skills/engineering/brief/SKILL.md) | iMick | Brief an epic before it's planned - a short, high-level grill-with-docs session that captures what you already have in mind, then choose whether wayfinder runs on it manually or on autopilot. |
| [`claim`](skills/engineering/claim/SKILL.md) | iMick | Claim a ticket to build it yourself - the next available one, or a given number - and set up its branch the way the agent loop would, then say what to do next. |
| [`code-review`](skills/engineering/code-review/SKILL.md) | Matt Pocock | Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes: Standards (does the code follow this repo's documented coding standards?) and Spec (does the code match what the originating issue/spec asked for?). |
| [`codebase-design`](skills/engineering/codebase-design/SKILL.md) | Matt Pocock | Shared vocabulary for designing deep modules. |
| [`debug-and-fix`](skills/engineering/debug-and-fix/SKILL.md) | iMick | Take a bug from the ready-for-agent-debugging queue, diagnose it with diagnosing-bugs (reproducing UI bugs in the browser), fix it with a regression test when the diagnosis is clean, and report the outcome on the issue with the right labels. |
| [`diagnosing-bugs`](skills/engineering/diagnosing-bugs/SKILL.md) | Matt Pocock | Diagnosis loop for hard bugs and performance regressions. |
| [`do-work`](skills/engineering/do-work/SKILL.md) | iMick | Implements the approved plan from the same Claude Code session, executing per the plan's declared Approach (RGR or direct). |
| [`domain-modeling`](skills/engineering/domain-modeling/SKILL.md) | Matt Pocock | Build and sharpen a project's domain model. |
| [`grill-with-docs`](skills/engineering/grill-with-docs/SKILL.md) | Matt Pocock | A relentless interview to sharpen a plan or design, which also creates docs (ADR's and glossary) as we go. |
| [`implement`](skills/engineering/implement/SKILL.md) | Matt Pocock | Implement a piece of work based on a spec or set of tickets. |
| [`implement-spec`](skills/engineering/implement-spec/SKILL.md) | Matt Pocock | Implement the result of /to-spec and /to-tickets in code. |
| [`improve-codebase-architecture`](skills/engineering/improve-codebase-architecture/SKILL.md) | Matt Pocock | Scan a codebase for deepening opportunities, present them as a visual HTML report, then grill through whichever one you pick. |
| [`plan-work`](skills/engineering/plan-work/SKILL.md) | iMick | Read-only planning for an issue on the project issue tracker. |
| [`pm-down`](skills/engineering/pm-down/SKILL.md) | iMick | End the PM that /pm-up put in charge - it stops the PM, files its report, and shows what it did and decided, and what waits on you. |
| [`pm-up`](skills/engineering/pm-up/SKILL.md) | iMick | Put a PM agent in charge of the agent loop while you're away (asleep, a weekend, busy) - it keeps the loop running flawlessly and busy, takes the decisions that keep work shipping, runs on your Mac what the sandboxes can't, and reports to you like to a boss. |
| [`pr`](skills/engineering/pr/SKILL.md) | Matt Pocock | Use when writing a PR body. |
| [`product-design`](skills/engineering/product-design/SKILL.md) | iMick | Build an epic's real UI with the user, from a fast mockup on mock data to production tickets, so human and agent share one vision of the product. |
| [`prototype`](skills/engineering/prototype/SKILL.md) | Matt Pocock | Build a throwaway prototype to answer a design question. |
| [`research`](skills/engineering/research/SKILL.md) | Matt Pocock | Investigate a question against high-trust primary sources and capture the findings as a Markdown file in the repo. |
| [`retro`](skills/engineering/retro/SKILL.md) | Matt Pocock | Conduct a retrospective on a coding session. |
| [`review-work`](skills/engineering/review-work/SKILL.md) | iMick | Refactor-only review pass over a recent commit. |
| [`run-design-epic`](skills/engineering/run-design-epic/SKILL.md) | iMick | Build every ticket of one UX/UI epic inside this Claude Code session, like /run-epic, with design rounds on each ticket (screenshots, an independent design review, fixes) and the screens shown to the user at checkpoint tickets. |
| [`run-epic`](skills/engineering/run-epic/SKILL.md) | iMick | Build every ticket of one epic inside this Claude Code session, the way the agent loop would (claim, branch, implement, review, land, next), one ticket at a time until the epic is built and its PR is open. |
| [`run-ticket`](skills/engineering/run-ticket/SKILL.md) | iMick | Build one ticket inside this Claude Code session, the way the agent loop would (claim, branch, implement, review, land), without Docker or Sandcastle. |
| [`scope-decomposer`](skills/engineering/scope-decomposer/SKILL.md) | iMick | Break a big idea, product, feature, existing project or broad issue into an initiative of epics on the issue tracker, each one ready for /brief and then /wayfinder. |
| [`setup-imick-skills`](skills/engineering/setup-imick-skills/SKILL.md) | Matt Pocock | Configure this repo for the engineering skills: set up its issue tracker, triage label vocabulary, and domain doc layout. |
| [`tdd`](skills/engineering/tdd/SKILL.md) | Matt Pocock | Test-driven development. |
| [`thermo-nuclear-code-quality-review`](skills/engineering/thermo-nuclear-code-quality-review/SKILL.md) | Cursor | Run an extremely strict maintainability review for abstraction quality, giant files, and spaghetti-condition growth. |
| [`to-spec`](skills/engineering/to-spec/SKILL.md) | Matt Pocock | Turn the current conversation into a spec and publish it to the project issue tracker: no interview, just synthesis of what you've already discussed. |
| [`to-tickets`](skills/engineering/to-tickets/SKILL.md) | Matt Pocock | Break a plan, spec, or the current conversation into a set of tracer-bullet tickets, each declaring its blocking edges, published to the configured tracker (edges as text in one file per ticket locally, or native blocking links on a real tracker). |
| [`tracker`](skills/engineering/tracker/SKILL.md) | iMick | Build and open the issue tracker page, a snapshot of the repo's GitHub issues showing what you act on next, the epics' roadmap and each epic's board and blocking graph. |
| [`triage`](skills/engineering/triage/SKILL.md) | iMick | Classify incoming issues (and optionally external PRs) by what they are and who acts next, split an issue that bundles several asks (a pasted client email) into one issue per ask, write agent-ready briefs, and route big asks to scoping. |
| [`update-imick-skills`](skills/engineering/update-imick-skills/SKILL.md) | iMick | Upgrade a project to the latest release of imick-io/skills in one pass - the installed skills, new skills on offer, the agent loop's files in .sandcastle/ (merged with the project's own changes), the tracker, new triage labels, every "Existing setups" step the release notes ask for, and a check of the project's CI against the epic flow - then a branch and a PR. |
| [`verify-epic`](skills/engineering/verify-epic/SKILL.md) | iMick | Test an epic's PR against its tickets, spec and agreed screens in the running app, file each failure as a bug ticket under the epic, and set the verify-epic status the merge gate requires. |
| [`wayfinder`](skills/engineering/wayfinder/SKILL.md) | Matt Pocock | Plan a huge chunk of work (more than one agent session can hold) as a shared map of decision tickets on your issue tracker, and resolve them one at a time until the way to the destination is clear. |
| [`whats-next`](skills/engineering/whats-next/SKILL.md) | iMick | What's next in a project using these skills - reads where it stands (setup, the agent loop, what waits on you on GitHub, local changes) and names the next one to three moves, each with its command. |
| [`why-sleeping`](skills/engineering/why-sleeping/SKILL.md) | iMick | Why is the agent loop sleeping? Splits what stands between the agents and their next work into agent work (what the loop takes on its next pass, or an agent here does when told) and your work (the merge, approval, answer or brief only you can give), each ranked by how much it frees. |
| [`wizard`](skills/engineering/wizard/SKILL.md) | Matt Pocock | Generate an interactive bash wizard that walks a human through steps only they can perform. |

### Productivity

| Skill | Source | What it does |
| --- | --- | --- |
| [`dig`](skills/productivity/dig/SKILL.md) | iMick | Dig into one grilling question in the background (why it matters, the options, what competitors do) and come back with a sharper recommendation. |
| [`grill-me`](skills/productivity/grill-me/SKILL.md) | Matt Pocock | A relentless interview to sharpen a plan or design. |
| [`grilling`](skills/productivity/grilling/SKILL.md) | Matt Pocock | Grill the user relentlessly about a plan, decision, or idea. |
| [`handoff`](skills/productivity/handoff/SKILL.md) | Matt Pocock | Compact the current conversation into a handoff document for another agent to pick up. |
| [`teach`](skills/productivity/teach/SKILL.md) | Matt Pocock | Teach the user a new skill or concept, within this workspace. |
| [`to-questionnaire`](skills/productivity/to-questionnaire/SKILL.md) | Matt Pocock | Turn a decision you can't fully answer into a questionnaire for someone else to fill in. |
| [`wait-what`](skills/productivity/wait-what/SKILL.md) | Matt Pocock | Stop. |
| [`writing-for-agents`](skills/productivity/writing-for-agents/SKILL.md) | Matt Pocock | Writing documents for agents. |

### Misc

| Skill | Source | What it does |
| --- | --- | --- |
| [`git-guardrails-claude-code`](skills/misc/git-guardrails-claude-code/SKILL.md) | Matt Pocock | Set up Claude Code hooks to block dangerous git commands (push, reset --hard, clean, branch -D, etc.) before they execute. |
| [`migrate-to-shoehorn`](skills/misc/migrate-to-shoehorn/SKILL.md) | Matt Pocock | Migrate test files from `as` type assertions to @total-typescript/shoehorn. |
| [`scaffold-exercises`](skills/misc/scaffold-exercises/SKILL.md) | Matt Pocock | Create exercise directory structures with sections, problems, solutions, and explainers that pass linting. |
| [`setup-pre-commit`](skills/misc/setup-pre-commit/SKILL.md) | Matt Pocock | Set up Husky pre-commit hooks with lint-staged (Prettier), type checking, and tests in the current repo. |
| [`update-from-upstream`](skills/misc/update-from-upstream/SKILL.md) | iMick | Sync the skills in this repo with their upstream sources, merging upstream changes with local customizations; or `add <github-repo> <skill-path>` to import a skill from a new source. |

### In progress (not in the plugin)

| Skill | Source | What it does |
| --- | --- | --- |
| [`claude-handoff`](skills/in-progress/claude-handoff/SKILL.md) | Matt Pocock | Hand the current conversation off to a fresh background agent that picks up the work immediately. |
| [`loop-me`](skills/in-progress/loop-me/SKILL.md) | Matt Pocock | Grill me about specs for the workflows I want to build, within this workspace. |
| [`setup-ts-deep-modules`](skills/in-progress/setup-ts-deep-modules/SKILL.md) | Matt Pocock | Wire dependency-cruiser into a TypeScript repo so each package is a deep module, with implementation hidden in subfolders and reachable only through its entry-point files. |
| [`writing-beats`](skills/in-progress/writing-beats/SKILL.md) | Matt Pocock | Writing, exploit; assemble raw material into a journey of beats, grounding each term before a beat leans on it. |
| [`writing-fragments`](skills/in-progress/writing-fragments/SKILL.md) | Matt Pocock | Writing, explore: mine raw fragments, no structure yet. |
| [`writing-shape`](skills/in-progress/writing-shape/SKILL.md) | Matt Pocock | Writing, exploit: shape raw material into an article, paragraph by paragraph. |

<!-- skills:end -->

## Adding a skill

- **Your own**: create `skills/<category>/<skill-name>/SKILL.md` and add an entry with `"source": "own"` to [`sources.json`](sources.json).
- **From another author**: run `/update-from-upstream add <github-repo> <skill-path>` from this repo.

The tables above, [`plugin.json`](.claude-plugin/plugin.json) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) are generated from `sources.json`.

## Updating from upstream

Run `/update-from-upstream` from this repo. It pulls the latest from every source in [`sources.json`](sources.json), merges it with the local customizations, and only asks when the two collide.

## Automatic triage

A GitHub workflow that runs the [`triage`](skills/engineering/triage/SKILL.md) skill on every new issue, so incoming work arrives labelled, briefed and assigned. Anyone can use it; nothing in it is specific to this repo's owner.

**What it does.** On each new issue from an org member or collaborator, it labels the issue with what it is and who acts next (`bug` + `ready-for-agent-debugging`, `enhancement` + `ready-for-agent` or `ready-for-human`, `needs-scoping`, `needs-info`, `wontfix`), adds its area, assigns the person who acts next, and comments with its reasoning or an agent brief. An issue that bundles several asks (a client's email pasted as is) is split into one issue per ask, each triaged on its own, and the original keeps a summary with the `split` label. It never closes anything. When a `needs-info` issue gets a reply or an edit, it triages again. Issues created by the planning skills (initiatives, epics, wayfinder maps and everything under an epic) are left alone.

**Install** with `/setup-imick-skills` in your project, or by hand:

1. Add the labels from [`triage-labels.md`](skills/engineering/setup-imick-skills/triage-labels.md) and the `docs/agents/` files the skill reads (`triage-labels.md`, `team.md`).
2. Copy [`triage-caller.yml`](skills/engineering/setup-imick-skills/triage-caller.yml) to `.github/workflows/triage.yml`, replacing `<REF>` with a release tag (`v1`) or `main`.
3. Set the secrets, on the repo or on your organization:
   - `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`, valid one year; runs count against your Claude plan) or `ANTHROPIC_API_KEY` (billed per use). Run `claude setup-token` in a regular terminal (some app-embedded terminals mask the token), copy the token, check it with `pbpaste | tr -d '[:space:]' | cut -c1-13` (expect `sk-ant-oat01-`), then store it without line breaks: `pbpaste | tr -d '[:space:]' | gh secret set CLAUDE_CODE_OAUTH_TOKEN --repo <owner>/<repo>`.
   - Optional: `SLACK_ALERTS_WEBHOOK_URL` (failures, issues stuck on `needs-triage`, token warnings). Every message starts with `[owner/repo]`, so several projects can share a channel.
4. Push to the default branch.

**Token checks.** Once, in one repo that holds the token, copy [`token-checks-caller.yml`](skills/engineering/setup-imick-skills/token-checks-caller.yml) and set the variable `CLAUDE_TOKEN_CREATED` to the token's creation date. It checks the token daily and warns 30 days before it expires.

**Safety.** The run can only read the code and edit issues: its tools are limited to reading files and `gh issue` commands, and issue text is treated as data, never as instructions. Re-run a triage from the Actions tab with the issue number, or run `/triage #<n>` locally.

## Agent loop

Agents that work your tickets while you do something else. A [Sandcastle](https://github.com/mattpocock/sandcastle) loop runs in your project, picks up every issue labelled `ready-for-agent` or `ready-for-agent-debugging`, and works it in a Docker sandbox with the same skills you'd use by hand (`implement`, `debug-and-fix`, `code-review`).

**What one pass does**

1. **Finds the queue**: open, unassigned, unblocked `ready-for-agent` and `ready-for-agent-debugging` issues. Specs (from `to-spec`) are skipped: `to-tickets` turns them into tickets.
2. **Plans**: an agent picks the tickets that can run in parallel without touching the same code (3 at most by default).
3. **Claims** each ticket by assigning it. Two loops (an always-on machine and your laptop) never take the same ticket, and the assignee shows who's on what.
4. **Prepares branches**: a ticket under an epic branches off the epic's branch (`epic/NN-slug`, created from `main` if needed) after `main` is merged into it. If that merge conflicts, the loop opens a "Resolve conflicts" ticket and skips the epic until an agent resolves the merge on the epic branch, in every mode; only if it can't is the ticket asked of you (`agent:asked`). A `manual` epic's conflicts are yours. Other tickets branch off `main`.
5. **Builds and reviews**: one sandbox per ticket runs `implement` (or `debug-and-fix` for bugs), then a `code-review` pass.
6. **Lands the work**:
   - an **epic ticket** merges into the epic branch, which is pushed, and the ticket closes;
   - a **standalone ticket** gets a PR with `Fixes #n`, and the issue moves to `ready-for-review`;
   - a ticket with **no commits** (couldn't be built, or a bug that needs a person) moves to `ready-for-human` with the agent's explanation;
   - an **epic whose milestone has no open tickets left** gets its PR to `main` (`Closes #epic`).

Then it checks again. With nothing ready it sleeps (45 minutes by default); on a usage limit it sleeps an hour and posts once to Slack.

**Install** with `/setup-imick-skills` (Section F) in your project. By hand:

1. `npx @ai-hero/sandcastle init --agent claude-code --sandbox docker --template blank --issue-tracker github-issues --create-label false --build-image false --install-template-deps false`
2. Replace the scaffold's `main.mts`/`main.ts` and `prompt.md` with the files in [`setup-imick-skills/agent-loop/`](skills/engineering/setup-imick-skills/agent-loop/) (the loop `main.mts` and the `isolated-docker.mts` and `freeze-safe-timers.mts` it imports, every `*-prompt.md`, a Dockerfile with a headless Chromium, and `.env.example`), all into `.sandcastle/`.
3. `npm i -D @ai-hero/sandcastle zod` (Node 22.6 or later runs the loop's TypeScript itself; no `tsx`), and add the scripts `"agents": "node --env-file-if-exists=.sandcastle/.env .sandcastle/main.mts"`, `"agents:awake": "caffeinate -i npm run agents --"` (the trailing `--` lets npm pass flags like `--epic=12` through; pnpm and yarn don't need it) and `"agents:stop": "touch .sandcastle/STOP"`; add `STOP` to `.sandcastle/.gitignore`. `npm run agents:stop` lets a running loop finish its in-flight tickets and exit, so you can close the machine once its Slack message arrives.
4. Commit the skills the loop calls into `.claude/skills/` (`implement`, `tdd`, `code-review`, `debug-and-fix`, `diagnosing-bugs`, `verify-epic` and what they use; `/setup-imick-skills` lists the extra ones for autopilot planning, fast mode and triage inside the loop): agents see only the repo.
5. Start Docker, then build the image: `npx sandcastle docker build-image`.

**Secrets** go in `.sandcastle/.env` (gitignored): `cp .sandcastle/.env.example .sandcastle/.env`, then fill each from your clipboard so no line break or masking sneaks in:

```bash
# Claude token (from `claude setup-token`, run in a regular terminal)
sed -i '' "s|^CLAUDE_CODE_OAUTH_TOKEN=.*|CLAUDE_CODE_OAUTH_TOKEN=$(pbpaste | tr -d '[:space:]')|" .sandcastle/.env
# A fine-grained GitHub token for this repo only: Issues read/write, Metadata read,
# and for verify-epic: Commit statuses read/write, Deployments read, Pull requests read
sed -i '' "s|^GH_TOKEN=.*|GH_TOKEN=$(pbpaste | tr -d '[:space:]')|" .sandcastle/.env
```

Agents use `GH_TOKEN` inside the sandbox to read and comment on issues. Pushing branches and opening PRs happen on your machine, with your own `gh` login (or the always-on machine's bot account).

**Run**

```bash
npm run agents                    # loop: plans autopilot epics, works everything ready, sleeps when idle
npm run agents -- --once          # one pass, then exit
npm run agents -- --no-planning   # build only: leave planning to another machine
npm run agents -- --dry-run       # what the next pass would do; changes nothing, safe beside a running loop
npm run agents -- --epic=12,14    # only these epics (planning, tickets, conflicts, PR); stops once they're closed
npm run agents -- --tickets=31,32 # only these tickets; stops once none is left to build
npm run agents -- --area=mobile   # only epics (and tickets outside epics) labelled area:mobile; runs on
npm run agents:awake              # the loop, keeping a laptop awake while it runs (macOS)
npm run agents:awake -- --epic=12 # the same, scoped (pnpm: `pnpm agents:awake --epic=12`)
```

A **scoped run** (`--epic`, `--tickets`, or both) touches nothing else: no triage, no other epic's planning or PR, no other ticket. An epic in scope brings everything under it; a ticket in scope is built and nothing more (its epic's PR opens on a later run that has the epic in scope, or an unscoped one). It still respects the rules: a `manual` epic, a blocked or assigned ticket, a ticket without `ready-for-agent` or `ready-for-agent-debugging` aren't taken, and the run says so at start. It exits once nothing in scope is left. `--dry-run` with the same flags shows what it would do.

**One loop per area, one area per machine.** `--area=mobile,crm` scopes the loop to the epics labelled `area:mobile` or `area:crm` (an `area:mobile:<part>` counts as `mobile`) and to the tickets outside epics labelled so; `--area=none` takes what has no area label. Unlike `--epic`, it doesn't stop: new epics and tickets keep arriving in an area. The tracker shows each epic's area. Give every machine its own areas (`--area=mobile` on one, `--area=crm,api,intel,site,none` on the other) and their loops never share an epic branch, a planning run, a PR or a ticket, so they can't collide. Don't run an unscoped loop beside them: it takes everything. Area loops don't triage, so leave that to the GitHub triage workflow.

**Autopilot planning**, per epic. Every epic from `/scope-decomposer` waits for a **`/brief`**: a short, high-level session where you say what you already have in mind (must-haves, no-gos, the big product calls), saved in the epic's Brief section, the glossary and ADRs. The brief ends with **autopilot or manual?** An epic labelled `autopilot` is planned by the loop: it runs wayfinder on it by itself, takes every Brief line as decided, decides the rest (75% confidence or more directly, below that after researching it with `dig`, still unsure as **assumed**), parks tasks that need you as `ready-for-human`, and writes the spec with a **Decided on autopilot** section (least confident first). The spec waits on `ready-for-human` and Slack pings you: **approve** with the `spec-approved` label and the next pass cuts the tickets; **request changes** with a comment and the next pass revises it. Epics without the label are yours to plan with `/wayfinder <epic>`, and the loop never touches them.

Tune it in `.sandcastle/.env`: `AGENTS_IDLE_MINUTES` (45, the longest it sleeps), `AGENTS_POLL_MINUTES` (2, how often a sleeping loop looks for changes on GitHub and wakes for them; 0 turns it off), `AGENTS_RETRY_MINUTES` (5, after a failed pass), `AGENTS_MAX_PARALLEL` (3, tickets building at once), `AGENTS_MACHINE_MAX` (unset; sandboxes on the machine, every project's loop counted), `AGENTS_CHECK` (unset; the lint command the loop runs on a ticket before it lands), `AGENTS_EPIC_GATE` (`epic`, or `ticket` to let a blocked epic's free tickets start), `AGENTS_VERIFY_SKIP` (the files whose changes keep an epic verified), `AGENTS_PLANNER_MODEL`, `AGENTS_WORKER_MODEL`, `AGENTS_RETRY_MODEL` (a stronger model for a ticket whose last build failed), and `SLACK_ALERTS_WEBHOOK_URL` for usage-limit and failure alerts (with the Slack bot set up, the bot posts them and the webhook is its fallback).

**Good to know**

- The epic branch lives in its own worktree (`.sandcastle/worktrees/`), so the loop never switches the branch you're working on.
- Runs count against the Claude plan behind `CLAUDE_CODE_OAUTH_TOKEN`; an idle loop costs nothing (each check is a `gh issue list`).
- Nothing merges to `main` by itself: standalone work and finished epics arrive as PRs for you.
- Each run leaves a log in `.sandcastle/logs/`.

To run it around the clock on a spare Mac (never sleeping, reachable from your phone with Claude's Remote Control), see [docs/mac-setup.md](docs/mac-setup.md).

## Epic PRs

When the agent loop finishes an epic (every ticket in its milestone closed), it opens the epic's PR to `main` and runs [`verify-epic`](skills/engineering/verify-epic/SKILL.md) on it: in the running app (the PR's preview, per `docs/agents/preview.md`, or started locally) it checks that the app loads cleanly, then each ticket's acceptance criteria, the spec's user stories, the API contracts and the agreed screens. Each failure becomes a `bug` + `ready-for-agent-debugging` ticket under the epic, which the loop fixes on the epic branch; the PR gets one report that updates in place, and a `verify-epic` status. New commits are verified again.

The shared [`epics.yml`](.github/workflows/epics.yml) workflow (installed by `/setup-imick-skills`, Section G, from [`epics-caller.yml`](skills/engineering/setup-imick-skills/epics-caller.yml)) adds:

- **`epic-gate`**, a status check to make required on `main`: green for any PR that isn't an epic's; for an epic PR, green only with no open tickets in its milestone, no `mocks/` folder left, and `verify-epic` passed.
- **The closing chain**: merging the epic PR closes the epic ("Closes #n"), which closes its milestone; when an initiative's last epic closes, the initiative closes too, or gets a comment if its "Not yet scoped" section still lists areas.

## Releasing

Versions follow [semver](https://semver.org) and are managed with [Changesets](https://github.com/changesets/changesets); see [CHANGELOG.md](CHANGELOG.md) for what changed in each release.

Projects pin the shared workflows and the triage skill to a **major tag** (`@v1`), so a change here reaches them only once it's released. A test repo can follow `@main` to try changes first.

1. Every change lands through a pull request with a changeset describing it (`npx changeset`): **patch** for fixes, **minor** for new skills or behaviour, **major** for anything that breaks an existing setup.
2. The release workflow collects pending changesets into a **"chore: version skills"** pull request that bumps the version and writes the changelog.
3. Merging it releases: the workflow tags `vX.Y.Z`, publishes a GitHub Release, and moves `v1` to it. Projects on `@v1` pick it up on their next run.

A **major** release (`v2.0.0`) starts a new `v2` tag and leaves `v1` where it was. Move each project when it's ready: change `@v1` to `@v2` in its `.github/workflows/triage.yml`, or re-run `/setup-imick-skills`.

## License

MIT
