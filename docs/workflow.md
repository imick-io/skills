# How work flows

From an idea, or an issue a teammate files, to merged code: who does each step (you, an agent, or a workflow), which skill or command runs it, and what it leaves behind.

To actually start a project, follow [Running a new project](new-project.md); this page explains how the pieces fit.

```mermaid
flowchart TD
  I[Issue filed] -->|triage workflow| T{Triage}
  T -->|small enhancement| RA[ready-for-agent]
  T -->|bug| RB[ready-for-agent-debugging]
  T -->|too big| NS[needs-scoping]
  T -->|unclear| NI["needs-info: reporter answers, triage re-runs"]
  Idea[Your idea] --> SD
  NS --> SD["/scope-decomposer"]
  SD --> E["Initiative + epics<br/>milestone and branch each"]
  E -->|new product| BR["/brand: the look, written as DESIGN.md"]
  BR --> B
  E --> B["/brief: your intent, design first or not, then manual or autopilot"]
  B -->|manual| W["/wayfinder: decisions with you"]
  B -->|autopilot| WA[["Loop: wayfinder on autopilot"]]
  WA --> SR{"You approve the spec"}
  SR -->|spec-approved| SP
  B -->|needs-design| PD["/product-design: real UI on mock data"]
  W --> SP["/to-spec, then /to-tickets"]
  PD -->|"we agree: planning starts"| SP
  SP --> RA
  RA --> L[[Agent loop]]
  RB --> L
  L -->|epic tickets| EB[epic branch]
  L -->|other tickets| PR1["PR: Fixes #n"]
  EB -->|milestone empty| EPR[Epic PR to main]
  EPR --> V[[verify-epic]]
  V -->|failures| RB
  V -->|passed| G{epic-gate green}
  G -->|you merge| C[Epic, milestone, initiative close]
```

## Who does what

| Step | Who | How |
| --- | --- | --- |
| Classify new issues | Workflow | Automatic triage on every new issue |
| Break a big idea into epics; choose a new product's stack | You + agent | `/scope-decomposer` |
| Choose the product's look | You + agent | `/brand`, once: three looks on a preview screen, then `DESIGN.md` |
| Say what you have in mind for an epic; design its screens first or not; pick manual or autopilot | You + agent | `/brief` |
| Make the decisions an epic needs | You + agent, or agents alone on autopilot | `/wayfinder <epic>` (`/dig Q<n>` for hard questions), or the loop for `autopilot` epics |
| Agree on the UI | You + agent | `/product-design <epic>`: before anything is planned on a `needs-design` epic, at any point on the others |
| Turn decisions into tickets | Agent | `/to-spec`, then `/to-tickets` |
| Build tickets, fix bugs | Agents | The agent loop (`npm run agents`) on your laptop or the always-on Mac; or you, on one ticket: [Building a ticket yourself](build-a-ticket-yourself.md) |
| Test the finished epic | Agent | `verify-epic`, run by the loop |
| Approve and merge | **You** | Review the epic PR once `epic-gate` is green |
| Close what's done | Workflow | The closing chain |

You decide; agents do the legwork; workflows keep the tracker tidy. Nothing reaches `main` without your merge.

## The stages

**1. Intake.** Anyone files an issue. [Automatic triage](../README.md#automatic-triage) labels it with what it is and who acts next, and comments its reasoning: a small `enhancement` goes to agents (`ready-for-agent`, with a brief), a `bug` to agents (`ready-for-agent-debugging`), anything big to `needs-scoping`, anything unclear back to the reporter (`needs-info`). An issue that bundles several asks, such as a client's email pasted as is, is split first into one issue per ask, each triaged on its own; the original keeps a summary and the `split` label. You can always re-run or override it with `/triage #n`.

**2. Scope.** A big idea, yours or a `needs-scoping` issue, goes through `/scope-decomposer`: a high-level interview, then an **initiative** issue with **epics** under it. Each epic has one destination, one area (and so one owner), its own milestone (`NN: Initiative / Epic`) and branch (`epic/NN-slug`), and blocking links to the epics it waits on. Parts too vague to bound stay in the initiative's "Not yet scoped" list until a later run. For a new product it also asks the **stack** once (recorded as an ADR) and, when the product has screens, adds a **Design system** epic ahead of every epic that builds screens. `/brand` then chooses the look with you, on three radically different looks of one preview screen, and writes it as `DESIGN.md`: the tokens, type and components every screen is built from and reviewed against.

**3. Brief.** Every new epic waits for a `/brief` (`needs-briefing` + `ready-for-human`): a short, high-level grilling session where you say what you already have in mind, saved in the epic's Brief section, the glossary and ADRs. A must-have that's really its own epic becomes one through `/scope-decomposer`. When the epic changes what people see, the brief asks whether to **design it first** (the `needs-design` label). It ends with your choice: **autopilot** (the `autopilot` label: the agent loop plans it), **manual** (the `manual` label: you plan and build it, with whatever tools you like; the loop never touches it or its tickets), or neither (you plan it with `/wayfinder`, the loop builds its tickets).

**4. Plan.** For each epic, in build order: `/wayfinder <epic>` charts the decisions it needs and works through them with you, one at a time (`/dig` researches a question you can't settle on instinct). `/product-design <epic>` builds the real UI on mock data until you say "we agree": on a `needs-design` epic that comes first, and the loop plans and builds nothing on the epic until then; on any other epic it can run at any point. Both leave their decisions on the tracker. On an `autopilot` epic the agent loop runs wayfinder alone: the Brief's lines are your decisions, confident answers are taken directly, uncertain ones after `dig`, the rest marked *assumed*. You then review just the spec, which lists every decision the agent took, least confident first, and approve it with the `spec-approved` label.

**5. Tickets.** Once the way is clear, `/to-spec` writes the spec and `/to-tickets` cuts it into tickets labelled `ready-for-agent`, each in the epic's milestone, with its blockers. `/product-design` does the same for the agreed UI.

**6. Build.** The [agent loop](../README.md#agent-loop) picks up every ready, unblocked ticket, plans which can run in parallel, and works each in a Docker sandbox with `implement` (tests first, then `code-review`). In a project with a `DESIGN.md`, a ticket that changes screens gets **design rounds** between the two: an agent that didn't build the screens photographs the ones the ticket names and judges them once, in full. It sorts what it finds: a must-fix that is the ticket's own (the ticket asked for it, or its commits caused it) goes to a fix, and each later round only re-checks those fixes (three rounds at most, `AGENTS_DESIGN_ROUNDS`; one on a bug, `AGENTS_DESIGN_ROUNDS_BUG`); one still open after the last round is fixed once more and the ticket lands, with the finding listed on the epic for `verify-epic` to check. What the critic sees outside the ticket is never fixed in it: it is commented on the open ticket that owns the screen, or listed on the epic for `verify-epic`, which judges every screen of the finished epic once and files what still shows. Epic tickets land on the epic branch and close; other tickets arrive as PRs. Run it on your laptop while you work and on the [always-on Mac](mac-setup.md); assignment keeps them from taking the same ticket. An agent decides what can be undone (a UI or copy choice, a default, a library) and records it on the issue as `**Decided by the loop**`. A ticket that needs what only a person can give (money, credentials, personal data, a call against the Brief or an ADR) goes to `ready-for-human` with a comment that opens with `**Needs you:**` and the one thing it needs. A sandbox that fails (a service down, the app killed for memory) is retried by the loop, not handed over. On the tracker that is the only kind of red ticket: **stuck**. A step planned as yours from the start (`human-step`) is teal, and turns red only when it is the last thing holding work up.

**Fast mode.** For a personal project or an MVP, where speed beats review, set `AGENTS_MODE=fast` in `.sandcastle/.env` (or label one epic `fast`). The loop then works what waits on you: it answers a `ready-for-human` issue when it's at least 70% confident (`AGENTS_THRESHOLD`) and sends it back to the agents, or asks you one precise question on the issue and pings you in Slack (`agent:asked`); your comment there is the answer. It approves an autopilot spec when no decision is below the threshold, asking you only about those that are, and merges an epic's PR once verification passes. Anything that spends money, handles real credentials or personal data, deletes or publishes is always asked.

**Supersonic mode.** For a throwaway MVP, `AGENTS_MODE=supersonic` (or the `supersonic` label) goes further. `/scope-decomposer` writes every epic's brief in its one interview, so the loop starts planning with no `/brief` sessions. Below the threshold, a call that can be undone is **assumed** instead of asked (`agent:assumed`): the loop goes on with its best guess, and the spec is always approved. The assumptions reach you in one Slack digest a day (`AGENTS_DIGEST_HOURS`); comment on an issue to change a call, and the loop edits what isn't built yet or files a follow-up ticket for what is. What can't be undone is still asked, and waited for.

**Answering from Slack.** With a Slack bot (`SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID` and `SLACK_USER_ID` in `.sandcastle/.env`; `.env.example` lists the app's scopes), the loop's questions are messages you answer in their thread: your reply goes on the issue as your comment, and an agent goes on from it, in every mode. A suite over the time limit is asked the same way: reply `run` or `skip`. When the loop falls asleep it posts the moves that restart it, the one that frees the most first, each with what is asked, what it frees and the reply that unblocks it (`#12 <your answer>`, `#12 done` for a step of yours); `wake` starts a pass now and `status` says what the loop is doing. A reply that changes something ends the sleep within `AGENTS_POLL_MINUTES`. Only your replies count, and one bot serves every project. Without the bot, the same messages arrive one way through the alerts webhook.

**Local CI.** `AGENTS_CI=<command>` has the loop run the project's CI itself: once per finished epic, in a sandbox, before `verify-epic`, with the result on the PR as the `ci-local` status. GitHub Actions stays off the epic branches (every push the loop makes there says `[skip ci]`); a red run becomes a bug under the epic. Cut the command into steps with ` ;; ` (`AGENTS_CI="pnpm lint ;; pnpm test:unit ;; pnpm test:e2e"`) and each one runs even when one before it is red, so one run finds every failure and one ticket fixes them all. Tests that pass when their runner tries them again (Vitest's `--retry=1 --reporter=verbose`, Playwright's `--retries=1`) don't stop the epic: they go on a "Flaky tests" ticket that starts once the epic is merged. With a second machine, `AGENTS_CI_DOCKER_HOST=ssh://you@mini.local` runs it on that machine's Docker, and the epic's check runs at the same time instead of after it ([setup](new-project.md#local-ci-on-a-second-machine)). Try the command first with `npm run agents -- --ci`, which runs it once on `main` and changes nothing. A version's PR to `main` and tickets outside epics still run your workflows.

**7. Bugs.** Bugs from triage or from verification are `ready-for-agent-debugging`. The loop runs `debug-and-fix`: reproduce (in a browser for UI bugs), find the cause, fix with a regression test, choosing between sound fixes itself; a fix that needs what only a person can give is left as a diagnosis. Run it by hand with `/debug-and-fix #n`.

**8. Verify and ship.** When an epic's milestone has no open tickets, the loop opens the epic's PR to `main` and runs `verify-epic` in the running app: acceptance criteria, user stories, API contracts, and the screens against the agreed screenshots (or against `DESIGN.md` when the epic had none). The first check covers the whole epic, cut into four parts that run side by side (the criteria, the API and data, the screens, trying to break it), and each part gives a verdict on every item of its list. What would mislead, block, expose or lose data becomes a bug ticket under the epic and holds the merge; the rest goes on one "Polish after epic" ticket that starts once the epic is merged (`AGENTS_VERIFY_BLOCKS=all` makes everything hold it). After the fixes, one agent checks what they changed, then the whole epic is checked once more. `main` is merged into the branch before CI and the check, and at least once a day (`AGENTS_MERGE_BASE_HOURS`), so conflicts show up while they are small. `epic-gate` turns green when nothing is open, no `mocks/` folder is left and verification passed. **You review and merge** (in fast mode, the loop merges once verification passes). The epic closes, then its milestone, then the initiative when it was the last epic (unless parked areas remain).

**9. Upkeep.** `/update-from-upstream` brings in the latest from the skill authors this repo follows, keeping your customizations. Changes to the skills go through PRs with a changeset, and merging the "version skills" PR releases them ([Releasing](../README.md#releasing)).

## Labels

| Label | Means | Next |
| --- | --- | --- |
| `needs-triage` | Triage hasn't finished | Triage, or `/triage #n` |
| `bug` / `enhancement` / `needs-scoping` / `needs-info` / `wontfix` | What the issue is | |
| `split` | Bundled several asks; triage split it into one issue per ask | A person closes it once the children are done |
| `ready-for-agent` | Agents build it | The agent loop |
| `ready-for-agent-debugging` | Agents debug it | The agent loop (`debug-and-fix`) |
| `ready-for-human` | A person acts next | The assignee |
| `ready-for-review` | A fix PR waits | Review the linked PR |
| `initiative` / `epic` | Planning issues from `/scope-decomposer` | |
| `needs-briefing` | An epic waiting for its brief | `/brief` |
| `human-step` | Beside `ready-for-human`: a step planned as yours from the start. The tracker shows it teal, and red only once work has stopped on it | You, when it's due |
| `needs-design` | An epic whose screens you agree first; the loop plans and builds nothing on it until then | `/product-design` |
| `autopilot` | An epic the agent loop plans by itself | The agent loop |
| `manual` | An epic you plan and build yourself; the loop never plans it, queues its tickets or opens its PR | You |
| `fast` | An epic the loop unblocks by itself (fast mode for one epic) | The agent loop |
| `supersonic` | An epic in supersonic mode | The agent loop |
| `agent:asked` | Fast mode asked you on this issue | Comment your answer |
| `agent:assumed` | Supersonic assumed a call here | Comment to change it |
| `spec` | A spec, turned into tickets by `/to-tickets` | |
| `spec-approved` | You approved an autopilot spec | The loop cuts its tickets |
| `wayfinder:*` | A wayfinder map and its decision tickets | `/wayfinder` |
| `backlog` | Parked for later: no triage, no agent, no planning | Remove it (and set a **who** role) to bring the issue back |
| `area:*` | Which part of the product, and so who owns it | `docs/agents/team.md` |

An assignee means **claimed**: someone (or some agent) is working on it now. Agent tickets stay unassigned until claimed.

## Branches

| Branch | Holds | Merges into |
| --- | --- | --- |
| `epic/NN-slug` | Everything for one epic | `main`, through the epic PR |
| `agent/issue-n` | One agent's ticket, briefly | The epic branch |
| `feat/n`, `fix/n` | A ticket outside any epic | `main`, through its PR |
| `design/NN-slug` | The agreed screenshots | Never |

## Where the project's settings live

Written by `/setup-imick-skills`, all editable by hand:

| File | Says |
| --- | --- |
| `DESIGN.md` | The product's look: tokens, type, components, do's and don'ts (written by `/brand`) |
| `docs/agents/issue-tracker.md` | Where issues live and how skills use them |
| `docs/agents/triage-labels.md` | The label strings |
| `docs/agents/team.md` | Areas, owners, people |
| `docs/agents/domain.md` | Where the glossary and ADRs live |
| `docs/agents/done-means.md` | What every ticket has to hold for beyond its criteria: roles, languages, phone, empty and failed states |
| `docs/agents/preview.md` | Where `verify-epic` finds the running app |
| `.github/workflows/triage.yml`, `epics.yml` | Automatic triage; the epic gate and closing chain |
| `.sandcastle/` | The agent loop (secrets in `.sandcastle/.env`, never committed) |
