# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use the `gh` CLI for all operations.

## Conventions

- **Create an issue**: `gh issue create --title "..." --body "..."`. Use a heredoc for multi-line bodies.
- **Read an issue**: `gh issue view <number> --comments`, filtering comments by `jq` and also fetching labels.
- **List issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` with appropriate `--label` and `--state` filters.
- **Comment on an issue**: `gh issue comment <number> --body "..."`
- **Apply / remove labels**: `gh issue edit <number> --add-label "..."` / `--remove-label "..."`
- **Close**: `gh issue close <number> --comment "..."`

Infer the repo from `git remote -v`; `gh` does this automatically when run inside a clone.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the `gh pr` equivalents:

- **Read a PR**: `gh pr view <number> --comments` and `gh pr diff <number>` for the diff.
- **List external PRs for triage**: `gh pr list --state open --json number,title,body,labels,author,authorAssociation,comments` then keep only `authorAssociation` of `CONTRIBUTOR`, `FIRST_TIME_CONTRIBUTOR`, or `NONE` (drop `OWNER`/`MEMBER`/`COLLABORATOR`).
- **Comment / label / close**: `gh pr comment`, `gh pr edit --add-label`/`--remove-label`, `gh pr close`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh pr view 42` and fall back to `gh issue view 42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Run `gh issue view <number> --comments`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `gh issue create --label wayfinder:map`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (`gh api` on the sub-issues endpoint). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST repos/<owner>/<repo>/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-db-id>`, where `<blocker-db-id>` is the blocker's numeric **database id** (`gh api repos/<owner>/<repo>/issues/<n> --jq .id`, _not_ the `#number` or `node_id`). GitHub reports `issue_dependencies_summary.blocked_by` (open blockers only, the live gate). Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Frontier query**: list the map's open children (`gh issue list --state open`, scoped to the map's sub-issues / task list), drop any with an open blocker (`issue_dependencies_summary.blocked_by > 0`, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh issue edit <n> --add-assignee @me`, the session's first write.
- **Resolve**: `gh issue comment <n> --body "<answer>"`, then `gh issue close <n>`, then append a context pointer (gist + link) to the map's Decisions-so-far.

## Initiatives and epics

Used by `/scope-decomposer`, and by every skill that creates an issue under an epic. An **initiative** is a big idea; its **epics** are the bounded scopes under it, each planned by one wayfinder map and shipped as one PR from its own branch.

- **Initiative**: an issue labelled `initiative`.
- **Epic**: an issue labelled `epic` (plus `needs-briefing` and `ready-for-human` until `/brief` has run, `needs-design` and `ready-for-human` until `/product-design` has agreed its screens, and `autopilot` when its planning is left to the agent loop), linked to its initiative as a sub-issue: `gh api --method POST repos/<owner>/<repo>/issues/<initiative>/sub_issues -F sub_issue_id=<epic-db-id>` (the epic's database id, as for blocking). Its branch is `epic/NN-<slug>`, recorded in its body.
- **Epic order**: native blocking between epics, as in Wayfinding operations.
- **Version**: every epic carries one `version:<v>` label (`version:v1`, `version:v1.1`, `version:v2`…), set by `/scope-decomposer` from the initiative's version and moved by hand when an epic slips. The tracker's roadmap shows one version at a time and flags an epic without one, or one blocked by an epic of a later version. Tickets don't carry it; they follow their epic. Create a new version's label with `gh label create version:<v> --color 0e8a16 --description "<Title>: <what it ships, in a line>" --force`: the tracker shows that title and description in its version picker (100 characters at most; `gh label edit version:<v> --description "…"` changes it).
- **Milestone**: one per epic, titled `NN: <Initiative> / <Epic>`. `NN` is repo-wide, zero-padded, never reused: the next number is one above the highest `NN:` across all milestones, open and closed (`gh api "repos/<owner>/<repo>/milestones?state=all" --paginate --jq '.[].title'`). Create with `gh api --method POST repos/<owner>/<repo>/milestones -f title="<title>"`.
- **Map for an epic**: the map `/wayfinder` charts for an epic is a sub-issue of that epic.

**Inheritance.** Every issue created anywhere under an epic (its map, the map's tickets, the spec, build tickets, bugs) gets the epic's milestone (`gh issue edit <n> --milestone "<title>"`) and the epic's `area:*` label (see `docs/agents/team.md`; skip when the repo has a single area).

**Run tickets.** The slow suites in `test-suites/` (see its `README.md`) run through issues titled `Run <suite>`, labelled `suite-run` plus `ready-for-agent` (or `ready-for-human` for a suite a person runs). Under an epic: its milestone and area, blocked by every other ticket so it runs last; `/to-tickets` cuts them, and the agent loop adds any the epic's diff calls for before it opens the PR. Outside an epic: a run against `main`, started from the tracker when a suite is stale. With `AGENTS_SUITES=version` (`.sandcastle/.env`) the epics of a version get none and merge into a version branch, `version/<v>`: the loop files the version's **suites epic** ("\<v\>: the slow suites, then main", labelled `epic` and `version:<v>`, in its own milestone, its body naming `version/<v>` and carrying `<!-- agents:version-suites -->`), files the Run tickets under it when the version's last epic is closed, and opens the version branch's PR to `main` once they are all closed. Green closes the ticket with `Ran <suite> on <sha>: green.`; red files `bug` tickets and blocks the Run ticket on them.

**Assignment.** The assignee means *claimed*: someone is working on it now.

- Initiatives and epics are assigned to their owner (from `docs/agents/team.md`).
- `ready-for-human` work is assigned to the person who will do it.
- Map tickets and `ready-for-agent` tickets stay unassigned until a session claims them; claiming assigns `@me`.
