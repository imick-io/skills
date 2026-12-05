# Test suites

The slow or special test suites of this repo, one file each. They don't run on every PR: an epic that touches what a suite covers gets a **Run \<suite\>** ticket (cut by `/to-tickets`, or by the agent loop from the epic's diff before it opens the PR), and the tracker's **Test suites** tab shows which suites are stale since their last run.

A suite belongs here, not in the per-PR CI, when it takes more than about 5 minutes, needs a device, an emulator or a service CI doesn't have, or burns Actions minutes out of proportion with what it catches. Fast tests that cover the same code stay in CI; a suite here is the final check, not the only one.

## A suite file

`test-suites/<name>.md`, frontmatter first, then a paragraph for people:

```md
---
name: android-e2e
command: pnpm mobile:e2e:android
covers:
  - apps/mobile/**
  - packages/schema/**
  - packages/ui/**
takes: 40m
runs-via: host
confirm-via: workflow mobile-e2e.yml
---
Maestro flows on an Android 34 emulator: navigation, offline sync and the
camera flows that unit tests can't see.
```

- **name**: the file's name without `.md`; a Run ticket is titled `Run <name>`.
- **command**: what runs the suite, from the repo root.
- **covers**: path globs (`**` crosses folders). A change to any of them makes the suite worth running; a Run ticket is cut when an epic touches one, and the tracker marks the suite stale when `main` moved on one since its last run. List what the suite depends on, not only what it tests: a schema package the app imports belongs here too.
- **takes**: how long a run takes, measured. For people and for the planner. Once a run has recorded its own time (see below), that time is what the loop and the tracker go by, and `takes` only stands in for a suite that never ran.
- **runs-via**: who can run it.
  - `sandbox`: an agent runs `command` in its sandbox and reads the result.
  - `host`: the agent loop runs `command` on its own machine, at the commit under test, one host suite at a time, and an agent reads the result. For suites that need an emulator, a device or hardware the sandbox lacks: running them here costs nothing, where each GitHub Actions run costs minutes. A host script on macOS should exit 0 only once it reaches its last line: the system bash (3.2) can hand an `EXIT` trap a 0 after a `set -u` failure, and the loop would read a red run as green.
  - `workflow <file>`: an agent starts that GitHub Actions workflow on the branch under test (`gh workflow run <file> --ref <branch>`) and waits for it. For suites that need an emulator, KVM or hardware the sandbox lacks. The workflow needs a `workflow_dispatch` trigger, and the loop's `GH_TOKEN` needs **Actions: read and write**.
  - `human`: a person runs it. The Run ticket is labelled `ready-for-human`.
- **confirm-via** (optional): `workflow <file> [-f key=value…]`, run once after a green `host` or `sandbox` run, to confirm it in CI. Never after a red one: failures are reproduced and fixed locally, not by re-dispatching the workflow. It runs the suite a second time, on paid minutes, for what just passed locally: add it only where CI catches something the local run can't (another architecture, a clean machine), and leave it out otherwise.

## A Run ticket

Title `Run <name>`, labels `suite-run` plus `ready-for-agent` (or `ready-for-human`), in the epic's milestone when it belongs to one, blocked by every other ticket of the epic so it runs last, on the finished branch. The agent (or person) runs the suite:

- **green**: closes the ticket with a comment naming the commit tested, how long the suite took and the run's link (`Ran <name> on <sha>: green in 39m. <link>`). The tracker reads the commit to tell when the suite goes stale, and the duration is the suite's **last recorded time**.
- **red**: files one `bug` + `ready-for-agent-debugging` ticket per failure, in the same milestone, and marks the Run ticket blocked by each. It stays open and runs again once they're fixed.

### Time and risk: should it run?

A slow suite is not always worth its hours, so a Run ticket says what a run costs and what skipping it risks, in its body and on the tracker (on the ticket's line in the roadmap, and on the Test suites tab):

- **Last run**: the suite's last recorded time, from the newest green report, or `takes` when none recorded one.
- **Risk**: `low`, `medium` or `high`, with the reason in a line. `/to-tickets` writes it when it cuts the ticket, from what the slices are meant to change: a forecast. When the ticket's turn comes (every other ticket of the epic is done), the loop comments what the branch really changed in what the suite covers, counted from the diff: no or little covered source changed is low, ten files or 300 lines is high. Tests and docs are counted apart. The count can't tell a rename from a model change, so read the reason and the files, not only the word.

Then the loop's time limit decides who runs it. A suite that takes more than `AGENTS_SUITE_MAX_MINUTES` (60 by default, 0 for no limit, in `.sandcastle/.env`) is never started by the loop on its own: the Run ticket is handed to you (`ready-for-human`) with its time and risk, and you choose:

- **run it yourself**, when and where you want, then comment `Ran <name> on <sha>: green in <duration>.` and close the ticket (or file the bugs, for a red run);
- **have the loop run it**, however long it takes: `gh issue edit <n> --remove-label ready-for-human --add-label ready-for-agent`;
- **skip it**: `gh issue close <n> --reason "not planned"`. The epic moves on, and the suite stays stale on the tracker until a run is green.

An epic's PR to `main` only opens once no ticket in its milestone is open, so the epic ships only after its suites passed. A Run ticket outside an epic (started from the tracker when a suite is stale) runs against `main`, and its failures become standalone bugs.

## Once per version, not in every epic

Running each suite in every epic finds a regression in the epic that caused it, and costs each epic its suites' hours. Once a product is live and ships version by version, you can trade that for speed: `AGENTS_SUITES=version` in `.sandcastle/.env`.

- **No epic runs a suite.** `/to-tickets` cuts no Run ticket, the loop files none for an epic's diff, and it closes as not planned any Run ticket it finds under an epic. An epic's PR opens as soon as its build tickets are closed.
- **The suites run when a version is finished**: when the last epic carrying its `version:<v>` label is closed (parked `backlog` epics don't count). The loop then files a **suites epic**, "Slow suites on main after \<v\>", in a milestone of its own, with one Run ticket for each suite that is stale on `main` (what it covers moved since its last green run, or it never ran). Nothing is filed when no suite is stale.
- **They run on `main`.** The suites epic has no branch, so its Run tickets work like any Run ticket outside an epic: green closes the ticket, red files bugs in the same milestone that it then waits on. The loop closes the suites epic once nothing else in its milestone is open: that is when the version is checked.
- **The price**: a regression is found after the whole version merged, not in its epic, so it takes longer to trace, and `main` carries a version's epics on the per-PR tests alone until the runs are green. Release a version after its suites epic is closed, not before.

To check sooner, file a Run ticket by hand or from the tracker's Test suites tab: outside an epic it runs at once, whatever the setting. Only the latest finished version gets a suites epic, so turning the setting on doesn't file runs for every version shipped before.
