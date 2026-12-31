---
name: update-imick-skills
description: Upgrade a project to the latest release of imick-io/skills in one pass - the installed skills, new skills on offer, the agent loop's files in .sandcastle/ (merged with the project's own changes), the tracker, new triage labels, every "Existing setups" step the release notes ask for, and a check of the project's CI against the epic flow - then a branch and a PR. Use when the user wants to update, upgrade or sync the imick skills, or /whats-next reports skills or loop files behind upstream.
disable-model-invocation: true
argument-hint: "[--to vX.Y.Z] [--yes] [--dry-run]"
---

# Update imick-skills

One command to take a project from the release of [imick-io/skills](https://github.com/imick-io/skills) it is on to the newest one. The skills CLI updates the skill folders but nothing else: the agent loop's files, the tracker, new labels and the manual steps in each release's notes have always been copied by hand from the changelog. This skill does all of it, shows the plan first, and lands it as a PR.

[scripts/update-imick-skills.mjs](./scripts/update-imick-skills.mjs) does the deterministic half; run it from the project's repo root as `node <this skill>/scripts/update-imick-skills.mjs <command>`. Below, `update` means that.

## 1. Where the project stands

`update plan` (add `--to vX.Y.Z` for a release other than the newest) prints JSON and changes nothing.

- **`installed: null`**: the project has no `docs/agents/imick-skills.md` yet. Ask the person which release they are on. A good answer is the newest release whose "Existing setups" steps are all already applied; show them the changelog's version list if they are unsure. Then `update record --version X.Y.Z` and plan again. Without a version, customized loop files can only be copied or merged by hand, since there is no old template to merge from.
- **`upToDate: true`**: say so. Then look at `ci` (below) before stopping: the project's own workflows are checked whatever its version.

## 2. Show the plan, ask once

Read the plan and present it as one message, in this order:

1. **Skills.** `skills.changed`: reinstalled in the layout the repo uses (`layout`: `copies` or `symlinks`, never mixed). `skills.new`: list each with its description and ask which to add; mark the ones an installed skill names (grep the installed `SKILL.md`s for the name). Nothing new is added unasked. `skills.renamed`: each `from` → `to` is installed under its new name and the old one removed (its folder, its link, its `skills-lock.json` entry); say the slash command changes, e.g. `/away` is now `/pm-up`. `skills.goneUpstream`: say they stay as they are.
2. **Loop files** (`loop`): per file, the state and the action: `copy` (missing, or equal to the installed version's template, so it carries no project change), `merge3` (customized: a three-way merge between the installed template, the new template and the project's file), `merge-outside-block` (the Dockerfile: the new template with the project's `# --- project additions ---` block kept), `ask` (`.env.example`: list `newKeys` and ask which lines to bring over; typically the generic ones, never project secrets' names the project already has), `by-hand` (customized and no installed version to merge from: you diff and port the change yourself after `apply`).
3. **Tracker** files to copy, **labels** to add (row plus `gh label create`), the **test suites** README (`suites`: `test-suites/README.md` for a project that has the loop or the epic workflow and no such folder yet; the suite files themselves are the project's to write, offer to draft one per slow suite CI shows, as `/setup-imick-skills` Section I does), and the **changelog steps** (`changelog.steps`): say which the script does itself (copies, labels, record) and which stay for the person (a new secret, an env flag, an image rebuild).
4. **CI** (`ci`, present when the repo uses the epic workflow): the project's own workflows that run more CI than the epic flow needs. Ticket branches merge into the epic branch without a PR, and only PRs into `main` need checks. Per workflow, list each issue's `why` and `fix`:
   - `pr-any-base`: limit `pull_request` to `branches: [main]`.
   - `push-epic` or `push-any-branch`: stop running on pushes to epic branches. Each ticket the loop lands would run the whole suite, and an open epic PR runs it a second time.
   - `push-main-full`: a merge re-runs what its PR passed. When the workflow saves caches (`caches: true`), keep `push: main` and gate the expensive jobs to PRs with a job-level `if: github.event_name == 'pull_request'`, so `main` keeps the caches that new PRs read. Otherwise drop `push: main`.
   - `lint-pr-only`: a lint or format job gated to PRs. A commit pushed straight to `main` skips it, and the errors it brings fail every later PR. Drop its PR-only `if:`; lint is cheap.
   - `no-cancel`: add `concurrency: { group: <workflow>-${{ github.ref }}, cancel-in-progress: true }`.
   - `no-change-gate`: expensive, uncached steps (services, database setup, Playwright, an emulator) run on every PR with nothing deciding whether the PR touched what they test. The fix is a rewrite along `setup-imick-skills/ci-change-gates.md`: a `changes` job, the expensive steps gated on its outputs, one `ci-ok` aggregator. Read that file before drafting the diff, and check the Turbo graph for links it misses (a test that spawns another package's process, or reads its migrations, with no `workspace:*` dependency): with `--affected` those tests would be skipped. Name any you find as a bug to file, separate from the CI change.
   - `paths-on-required`: a workflow-level `paths:` filter; when nothing matches, the required checks it holds stay pending. Move the filter into the `changes` job.
   - `no-aggregator`: several jobs and no `if: always()` aggregator, so each job is a required check to list by name. Add `ci-ok`, and update the branch protection, or the loop's `merge-gate.mts` where the project has one, to require it alone (beside `epic-gate`).

   These files are the project's, not the release's, so offer them separately: "Also fix CI? (shows the diff per file)". On a yes, edit each file, show its diff, and keep everything else in it as it was. Never touch a workflow that deploys (`deploys: true` is already left out), and say what changes for them: a PR into a branch other than `main` gets no checks, and a run replaced by a newer push shows as cancelled.
5. **Versions** (`unversioned`, present when the repo uses the epic workflow): the epics with no `version:*` label, which the tracker's roadmap can't place. Ask once: "Which version is the work so far? (v1)". Apply then labels every one of them with it; list them in the PR so the person can move the ones that are really later work (`gh issue edit <n> --remove-label version:v1 --add-label version:v2`). A person who declines gets the roadmap's banner instead.
6. **Local CI**, when the project has the loop and local CI is off (`grep -c '^AGENTS_CI=' .sandcastle/.env` prints 0; it shows no value). Ask: "Turn on local CI? The loop then runs your CI command itself, once per finished epic, in a sandbox on this machine, and GitHub Actions stays off the epic branches. It saves the wait and the Actions minutes; it costs one more sandbox for as long as your CI takes. (recommended when CI on epic branches is slow or billed)". Say first when it doesn't fit: `main` requires an Actions check and epics merge straight into `main` (no `AGENTS_SUITES=version`). On a yes, after the apply:
   1. Draft the command from the CI workflow's jobs (the lint, type, unit and integration steps; never a deploy or an image build), as one `ci:local` script in `package.json` when the project has none, or as steps cut with ` ;; ` when it has more than one test suite (`.env.example` shows how), and show it.
   2. Try it: `npm run agents -- --ci="<command>"` (with the project's package manager). It runs the command once in a sandbox on `main` and changes nothing; it takes as long as the CI does, and runs beside a live loop.
   3. Green: add the `AGENTS_CI` line to `.env.example`, and tell the person to put `AGENTS_CI=<command>` in their own `.sandcastle/.env` and restart the loop. Red: read the output. A failure that GitHub's run of `main` also shows is the code's; one it doesn't show is the sandbox's (a service `sandbox-setup.sh` doesn't start, a tool missing from the Dockerfile's project block, a variable not in `sandbox-env`): fix that, try again, and leave local CI off until it is green.
7. If `loopRunning`, say the loop picks `main.mts` up on its next start; never stop it.

Then ask once: proceed? `--yes` on the invocation skips the question; `--dry-run` stops here.

## 3. Apply

Save the plan to a file and run `update apply <plan.json> --skills <chosen,new,skills> --env-keys <chosen,keys> --epic-version <answer>` (`--no-labels` to skip the GitHub side; omit `--epic-version` when the person declined). Read the result:

- **`conflicts`**: files where the three-way merge left markers (`<<<<<<< project`). Resolve each by hand: keep the project's customization and take the template's change, as a careful maintainer would; then re-read the file top to bottom. The loop's `main.mts` must stay valid TypeScript: `node --check` won't parse `.mts` with types, so run the project's typecheck if it covers `.sandcastle/`, else read carefully.
- **`manual`**: things the script couldn't do; do them or list them.
- **`imageRebuild`**: the Dockerfile changed. Offer `npx sandcastle docker build-image`; run it only on a yes (it takes minutes and needs Docker).
- **`steps`**: the changelog's manual steps; tick off what `done` covers and list the rest for the person. A step that sets up something outside the repo (a Slack app, an account, a token) is the person's to do: offer to walk them through it now with the `wizard` skill, one step at a time, and name the keys that go in their own `.sandcastle/.env` (the script only writes `.env.example`). They paste each value themselves; never ask for or handle one.

## 4. Land

On a branch `chore/imick-skills-<version>`: commit everything the apply touched (`.claude/skills` or `.agents/skills`, `skills-lock.json`, `.sandcastle/`, `tracker/`, `docs/agents/`, and `.github/workflows/` when the CI fixes were accepted, in a commit of their own), push, and open a PR whose body is the changelog entries between the versions (from the plan's `changelog.versions`, read in the release's `CHANGELOG.md`) plus what was merged by hand and what the person still has to do. If the loop runs, say in the PR that it picks the new `main.mts` up on restart.

## Rules

- **Never overwrite a customization.** A loop file that differs from the installed version's template is merged, never replaced; the Dockerfile's project block is kept verbatim; `.env.example` only gains lines the person chose.
- **One layout.** Copies stay copies, symlinks stay symlinks; the bare CLI's default (symlinks into `.agents/skills/`) is applied only to a repo already on it.
- **The record is the truth.** `docs/agents/imick-skills.md` names the version; the skill updates it at the end of every apply, and `/setup-imick-skills` writes it on install.
- **No commits by the script, no loop stops, no image builds** without the person's yes.
- **The project's workflows are the person's.** The script only reports on them; edit one only after a yes, and only what an issue names.
