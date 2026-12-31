// Agent loop: works this repo's agent queue with Sandcastle, forever or once.
//
//   npm run agents                    loop: plan autopilot epics, work every
//                                     ready ticket, sleep when idle
//   npm run agents -- --once          one pass, then exit
//   npm run agents -- --no-planning   build only: leave epic planning to others
//   npm run agents -- --dry-run       what the next pass would do, changing
//                                     nothing; safe beside a running loop
//                                     (--json for scripts: /why-sleeping)
//   npm run agents -- --ci            try the AGENTS_CI command once, in a
//                                     sandbox on main, changing nothing
//                                     (--ci="<command>" for one not set yet)
//   npm run agents -- --epic=1,2      only these epics: their planning,
//                                     tickets, conflicts with main and PR;
//                                     exits once every one is closed
//   npm run agents -- --version=v1.1  only the epics labelled `version:v1.1`,
//                                     those added later and its suites epic
//                                     included; exits once every one is closed
//   npm run agents -- --tickets=3,4   only these tickets; exits once none is
//                                     left to build (landed, in a PR, or
//                                     handed to a person). Both flags
//                                     combine, with each other and with the
//                                     ones above; a scoped run never triages
//   npm run agents -- --area=mobile   only epics labelled area:mobile (or
//                                     area:mobile:<part>) and the tickets
//                                     outside epics labelled so; `none` is
//                                     what has no area label. Runs on like
//                                     an unscoped loop. Give each machine its
//                                     own areas and their loops never touch
//                                     the same epic branch or ticket
//   npm run agents:awake              the loop under `caffeinate -i`: the Mac
//                                     doesn't idle-sleep while it runs (macOS)
//   npm run agents:stop               ask a running loop to stop nicely: it
//                                     starts nothing new, lets in-flight
//                                     tickets land, then exits. Ctrl-C quits
//                                     at once instead (Sandcastle tears the
//                                     sandboxes down and exits), but releases
//                                     the loop's claims first so the next run
//                                     starts clean
//
// Runs on Node directly (type stripping), not through tsx: tsx runs the script
// in a child process and, on Ctrl-C, SIGKILLs that child when it doesn't
// acknowledge the signal within a few ms, which is whenever the loop is inside
// a `gh` or `git` call. The SIGINT handler below then never runs and tickets
// stay claimed. Keep the syntax erasable (no enums, parameter properties or
// decorators) so Node keeps accepting it.
//
// Planning only touches epics labelled `autopilot` (chosen at the end of their
// /brief): chart and resolve their wayfinder map, write the spec for your
// review, and cut tickets once you approve it. Other epics are planned by hand.
// An epic labelled `needs-design` waits for /product-design: its screens are
// agreed with you before anything is planned or built on it.
// An epic labelled `manual` is planned AND built by hand: the loop never
// plans it, never queues or unblocks its tickets whatever they're labelled,
// and never opens or verifies its PR.
//
// One pass:
//   0. Triage (AGENTS_TRIAGE=1, in place of the GitHub triage workflow): new
//      issues with no triage label, `needs-info` issues the reporter answered
//      since the last triage note, and anything left on `needs-triage` get an
//      unattended /triage run each, after the tickets have started; what
//      comes out ready-for-agent is picked up by the next pass, at once.
//   1. Queue: open, unassigned, unblocked issues labelled ready-for-agent or
//      ready-for-agent-debugging. Specs are skipped (they're read by
//      /to-tickets, never built directly). A `suite-run` ticket ("Run
//      <suite>", for a slow suite in test-suites/) is run, not built: green
//      closes it, red files bugs it then waits on. When its turn comes the
//      loop comments what the branch really changed in what the suite covers
//      (a risk level) and how long its last run took; a suite that takes
//      more than AGENTS_SUITE_MAX_MINUTES (60 by default, 0 for no limit) is
//      handed to you instead of run: run it yourself, relabel it
//      ready-for-agent to have the loop run it anyway, or close it to skip.
//   2. Plan: an agent picks the tickets that can safely run in parallel,
//      beside the ones already building, to fill the free slots.
//   3. Claim each one (assignee = claimed), prepare its branch: tickets under
//      an epic branch off the epic branch, after `main` is merged into it;
//      the others branch off `main`.
//   4. Execute + review: one Docker sandbox per ticket, running /implement or
//      /debug-and-fix, then design rounds when the ticket changes what people
//      see (see DESIGN_ROUNDS: one review of the ticket's own screens, then
//      re-checks of its fixes), then a review pass. Each ticket is its own job: the
//      pass doesn't wait for it, and the loop passes again as soon as one
//      lands, so a free slot is refilled without waiting for a whole batch.
//   5. Land: epic tickets merge into the epic branch and close; the others
//      get a PR with "Fixes #n". An epic with no open tickets left gets its
//      PR to main ("Closes #epic"), unless its diff touches what a suite in
//      test-suites/ covers and no "Run <suite>" ticket ran: that ticket is
//      filed first, and the PR waits for it. With AGENTS_SUITES=version the
//      epics of a version (the `version:*` label) run no suite and merge
//      into a version branch, `version/<v>`, not into main. Once the last of
//      them is closed, the suites run there, and only when every run is
//      closed does the version branch get its PR to main, for you to merge.
//   6. Verify: an epic PR whose milestone is empty is checked with
//      /verify-epic, once per commit, beside the tickets; its failures become tickets that the
//      next pass picks up, and its status feeds the epic-gate merge check. A
//      commit that only changes loop or docs files (AGENTS_VERIFY_SKIP) keeps
//      the last green status instead of running the check again.
//
// Fast mode (AGENTS_MODE=fast for the whole project, or the `fast` label on
// one epic) is for projects that value speed over review: personal projects,
// MVPs. The loop unblocks what would wait on you:
//   - a `ready-for-human` issue gets an agent that answers it when it's
//     confident enough (AGENTS_THRESHOLD, 70 by default) and sends it
//     back to the agents, or asks you on the issue and pings you in Slack;
//     your comment there (or, with two-way Slack, your reply in the Slack
//     thread) is the answer, applied on the next pass,
//   - an autopilot spec is approved when no decision is below the threshold;
//     otherwise you're asked about the ones that are,
//   - an epic PR whose verification passed is merged to main once its
//     checks are green; a red check is filed as a bug under the epic first.
//
// Supersonic mode (AGENTS_MODE=supersonic, or the `supersonic` label) goes
// further for throwaway MVPs: /scope-decomposer writes every epic's brief in
// its one interview, a call below the threshold that can be undone is
// assumed instead of asked (`agent:assumed`), specs are always approved, and
// the assumptions reach you in one Slack digest a day. A standalone ticket's
// PR merges itself once it's up to date with main and CI is green
// (mergeTicketPrs). Your comment on an
// assumed issue becomes a follow-up ticket when it differs. What can't be
// undone (money, credentials, personal data, deleting, publishing) is still
// asked, and waited for.
//
// Waiting (idle, or for a busy slot) the loop looks at GitHub every
// AGENTS_POLL_MINUTES: when an issue or PR changed (you approved, answered,
// merged, labelled; a ticket became ready), it passes again at once instead
// of sleeping out the idle time. Changes on the tickets it's building don't count.
//
// A job that fails, or runs and changes nothing (a build, a planning run,
// an unblock, a follow-up, a conflict resolution), backs off: tried again
// after AGENTS_RETRY_MINUTES, doubling up to 4 h, with a Slack alert at the
// third strike. It no longer counts as work, so the loop can sleep.
//
// With nothing building, a planner that picks none of the ready tickets is
// overruled: the oldest starts. Each pass logs why ready tickets didn't start,
// and a claim lost to someone else is looked at again after AGENTS_RETRY_MINUTES.
//
// In every mode, main conflicting with an epic branch pauses that epic and
// files a "Resolve conflicts" issue; an agent then resolves the merge on the
// epic branch (you review it in the epic's PR), and only when it can't is
// the issue asked of you. A `manual` epic's conflicts stay yours.
//
// Once an epic's PR is open, pushes to its branch are batched for CI: a push
// made while the epic still has tickets for agents (building, ready, or
// blocked) says [skip ci], and the last one (or an empty commit after it)
// runs CI once.
//
// The loop's state (passing, building, asleep until when, the jobs in
// backoff, what the last pass couldn't start) is kept in
// .git/agent-loop-status.json, for /why-sleeping and --dry-run. What it
// logged (every pass, why tickets didn't start, how long each agent run
// took) is kept in .sandcastle/logs/loop.log.
//
// An agent decides what can be undone and records it on the issue; a ticket
// goes to a person only for what a person alone can give (money, credentials,
// personal data, a call against the Brief or an ADR). A sandbox that can't do
// its work (.sandcastle/sandbox-check.sh red, or the agent's
// <sandbox-failure> tag) fails the job, which backs off and is tried again:
// the ticket isn't handed over for it. AGENTS_MACHINE_MAX caps the sandboxes
// on the machine across every project's loop, and AGENTS_CHECK is a lint
// command the loop runs itself on each ticket before it lands. AGENTS_CI is
// the project's whole CI command: set, the loop runs it on each finished
// epic instead of GitHub Actions (see AGENTS_CI below).
//
// On start, it cleans up after a loop in this folder that died without
// cleaning up (a crash, a power cut, kill -9): the claims and agent:planning /
// agent:unblocking labels that loop held (.git/agent-loop-held.json), and the
// ticket, planning and check worktrees its sandboxes left checked out.
//
// Before and after every pass the issue tracker page (tracker/index.html)
// is rebuilt, so an open tracker tab follows the loop.
//
// Adapted from Sandcastle's parallel-planner-with-review template
// (https://github.com/mattpocock/sandcastle, MIT).

import "./freeze-safe-timers.mts";
import * as sandcastle from "@ai-hero/sandcastle";
import { docker } from "@ai-hero/sandcastle/sandboxes/docker";
import { isolatedDocker, sweepContainers } from "./isolated-docker.mts";
import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { hostname } from "node:os";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";

// ---------------------------------------------------------------------------
// Configuration (env overrides, e.g. in .sandcastle/.env or the shell)
// ---------------------------------------------------------------------------

const ONCE = process.argv.includes("--once");
const DRY_RUN = process.argv.includes("--dry-run");
const JSON_OUT = process.argv.includes("--json");
const PLANNING = !process.argv.includes("--no-planning");
// A scoped run (--epic=1,2, --version=v1.1, --tickets=3,4 and/or --area=mobile,crm;
// `--epic 1,2` works too) works only on what it names. An epic in scope brings everything under it:
// its planning, its tickets, its conflicts with main, its PR and its check.
// A ticket in scope is built, and nothing else. Triage is off: new issues are
// out of scope by definition. Fast mode's unblocking keeps to the scope too.
// An --epic/--version/--tickets run exits once nothing in scope is left (scopeLeft);
// one with --area runs on, since new epics and tickets keep arriving in an area.
function flagValues(names: string[]): string[] | undefined {
  const argv = process.argv.slice(2);
  let values: string[] | undefined;
  argv.forEach((arg, i) => {
    const eq = arg.indexOf("=");
    const flag = eq < 0 ? arg : arg.slice(0, eq);
    if (!names.includes(flag)) return;
    values = [...(values ?? []), ...(eq < 0 ? argv[i + 1] ?? "" : arg.slice(eq + 1)).split(",")];
  });
  return values?.map((v) => v.trim()).filter(Boolean);
}
function listFlag(names: string[]): Set<number> | undefined {
  const values = flagValues(names);
  if (!values) return undefined;
  const numbers = values.map((v) => v.replace(/^#/, ""));
  if (!numbers.length || numbers.some((v) => !/^\d+$/.test(v))) {
    console.error(`[agents] ${names[0]} takes issue numbers, comma-separated: ${names[0]}=12,14`);
    process.exit(1);
  }
  return new Set(numbers.map(Number));
}
const SCOPE_EPICS = listFlag(["--epic", "--epics"]);
const SCOPE_TICKETS = listFlag(["--tickets", "--ticket"]);
// Areas as named in docs/agents/team.md, with or without the `area:` prefix.
const SCOPE_AREAS = (() => {
  const values = flagValues(["--area", "--areas"]);
  if (!values) return undefined;
  if (!values.length) {
    console.error("[agents] --area takes area names, comma-separated: --area=mobile,crm (`none`: issues with no area label)");
    process.exit(1);
  }
  return new Set(values.map((v) => v.replace(/^area:/, "")));
})();
// Versions as on the epics' `version:*` label, with or without the prefix.
// A version in scope is its epics, read again on every pass: one labelled
// after the loop started is in, and so is the suites epic the loop files.
const SCOPE_VERSIONS = (() => {
  const values = flagValues(["--version", "--versions"]);
  if (!values) return undefined;
  if (!values.length) {
    console.error("[agents] --version takes version names, comma-separated, as on the epics' `version:*` label: --version=v1.1");
    process.exit(1);
  }
  return new Set(values.map((v) => v.replace(/^version:/, "")));
})();
type VersionEpic = { number: number; labels: { name: string }[] };
let versionEpicsCache: VersionEpic[] | undefined; // cleared at each pass; kept when GitHub can't be asked
function versionEpics(): VersionEpic[] {
  if (!SCOPE_VERSIONS) return [];
  if (versionEpicsCache) return versionEpicsCache;
  const found = new Map<number, VersionEpic>();
  for (const v of SCOPE_VERSIONS) {
    for (const e of ghJson<VersionEpic[]>("issue", "list", "--state", "open", "--label", LABEL.epic, "--label", `version:${v}`, "--json", "number,labels", "--limit", "200"))
      found.set(e.number, e);
  }
  return (versionEpicsCache = [...found.values()]);
}
let versionEpicsKnown = new Set<number>();
function inScopeVersion(n: number): boolean {
  if (!SCOPE_VERSIONS) return false;
  try { versionEpicsKnown = new Set(versionEpics().map((e) => e.number)); } catch { /* gh down: what was last known */ }
  return versionEpicsKnown.has(n);
}
const SCOPED = Boolean(SCOPE_EPICS || SCOPE_TICKETS || SCOPE_AREAS || SCOPE_VERSIONS);
// Runs until its named epics and tickets are done; an area never is.
const SCOPE_ENDS = SCOPED && !SCOPE_AREAS;
const SCOPE_LABEL = [
  SCOPE_AREAS && `area ${[...SCOPE_AREAS].join(", ")}`,
  SCOPE_VERSIONS && `version ${[...SCOPE_VERSIONS].join(", ")}`,
  SCOPE_EPICS && `epic ${[...SCOPE_EPICS].map((n) => `#${n}`).join(", ")}`,
  SCOPE_TICKETS && `ticket ${[...SCOPE_TICKETS].map((n) => `#${n}`).join(", ")}`,
].filter(Boolean).join("; ");
// The areas on an issue: `area:mobile` and `area:mobile:shelf` are both in mobile.
const areasOf = (labels: { name: string }[]) => labels.map((l) => l.name).filter((l) => l.startsWith("area:")).map((l) => l.slice(5));
const areaInScope = (areas: string[]) => Boolean(SCOPE_AREAS) &&
  (areas.length ? areas.some((a) => [...SCOPE_AREAS!].some((s) => a === s || a.startsWith(`${s}:`))) : SCOPE_AREAS!.has("none"));
// Epic-level work (planning, the PR and its check, conflicts with main).
const epicInScope = (epic: { number: number; areas: string[] } | undefined) =>
  !SCOPED || (epic !== undefined && (Boolean(SCOPE_EPICS?.has(epic.number)) || inScopeVersion(epic.number) || areaInScope(epic.areas)));
// An issue: named itself, under an epic in scope, or outside epics with an area in scope.
const inScope = (n: number, epic: Epic | undefined, labels: { name: string }[]) =>
  !SCOPED || Boolean(SCOPE_TICKETS?.has(n)) || (epic ? epicInScope(epic) : areaInScope(areasOf(labels)));
// An epic straight from `gh issue list`, for epicInScope.
const listedEpic = (e: { number: number; labels: { name: string }[] }) => ({ number: e.number, areas: areasOf(e.labels) });
const IDLE_MINUTES = Number(process.env.AGENTS_IDLE_MINUTES ?? 45);
// After a failed pass (not a usage limit) the loop retries soon, doubling the
// wait for each failure in a row, up to AGENTS_IDLE_MINUTES.
const RETRY_MINUTES = Number(process.env.AGENTS_RETRY_MINUTES ?? 5);
// While it waits, how often the loop looks for changes on GitHub; 0 turns it off.
const POLL_MINUTES = Number(process.env.AGENTS_POLL_MINUTES ?? 2);
// A verified epic stays verified when every file changed since then matches
// one of these globs: a merge of loop or docs changes doesn't need a new check.
// What an epic blocked by other epics holds back. `epic` (default): all its
// tickets wait. `ticket`: only tickets with blockers of their own wait, so the
// rest start early; for tickets cut with a `blocked by` link to the other
// epic wherever they need its work (/to-tickets does). Autopilot planning of
// a blocked epic then goes ahead too, so it has tickets to start.
const EPIC_GATE = process.env.AGENTS_EPIC_GATE === "ticket" ? "ticket" : "epic";
// A pending epic check older than this is taken to have died, and run again.
const CHECK_STALE_MINUTES = 60;
// What holds an epic's merge when its check finds it. `serious` (default):
// wrong numbers, security, lost data, a broken flow, a missed acceptance
// criterion; the rest goes on a ticket that starts once the epic is merged.
// `all`: every finding holds it, for a product whose main is live.
const VERIFY_BLOCKS = process.env.AGENTS_VERIFY_BLOCKS === "all" ? "all" : "serious";
// How many hours an epic branch goes without its base merged in. Tickets
// starting merge it anyway; this is for an epic with none building. 0: never.
const MERGE_BASE_HOURS = Number(process.env.AGENTS_MERGE_BASE_HOURS ?? 24);
const VERIFY_SKIP = (process.env.AGENTS_VERIFY_SKIP ?? ".sandcastle/**,.claude/**,docs/**,*.md,tracker/**")
  .split(",").map((g) => g.trim()).filter(Boolean);
// Design rounds, as in /run-design-epic: in a project with a DESIGN.md, a
// ticket whose diff touches AGENTS_DESIGN_FILES is photographed and judged by
// an agent that didn't build it, between its build and its code review.
//   - Round 1 is the review: the screens the ticket names (or a sample, for a
//     ticket that names none), judged in full. The critic sorts each finding:
//     the ticket's own (it asked for it, or its commits caused it), or seen
//     `elsewhere`. Only a `must` of the ticket's own holds the ticket: it goes
//     to a fix, kept to those findings.
//   - Every later round is a re-check: only the findings' screens and the
//     ones the fix touched are photographed again, and it can only close a
//     finding, keep it open, or report what the fix broke. So the list
//     shrinks, where a second full review would start a new one.
//   - Findings seen elsewhere are never fixed in this ticket. One an open
//     ticket of the epic owns is commented there; the rest are listed on the
//     epic (marked DESIGN_ELSEWHERE) for /verify-epic, which judges every
//     screen of the finished epic once and files what still shows.
// AGENTS_DESIGN_ROUNDS caps the rounds (0 turns them off). A must-fix still
// open after the last one is fixed once more and the ticket lands: every
// finding names its fix, so there is no question in it for a person. What
// was open is listed on the epic (marked DESIGN_ELSEWHERE) and /verify-epic
// checks it on the finished branch, where one that still shows becomes a bug.
// A ticket whose rounds a restart cut short (or that an older loop handed
// back) picks up with a re-check of what was open, not a new review (when
// this machine still has its record in DESIGN_SHOTS).
const DESIGN_ROUNDS = Number(process.env.AGENTS_DESIGN_ROUNDS ?? 3);
// A bug fix changes little on a screen: one review, and its must-fixes are
// fixed and left for the epic's check instead of being photographed again.
const DESIGN_ROUNDS_BUG = Math.min(DESIGN_ROUNDS, Number(process.env.AGENTS_DESIGN_ROUNDS_BUG ?? 1));
const DESIGN_FILES = (process.env.AGENTS_DESIGN_FILES ?? "*.tsx,*.jsx,*.vue,*.svelte,*.astro,*.css,*.scss")
  .split(",").map((g) => g.trim()).filter(Boolean);
const NOT_SCREENS = ["*.test.*", "*.spec.*", "*.stories.*"];
// Each round's screenshots are copied out of the sandbox to this folder, on
// the loop's machine only (never committed), so you can see what the critic
// saw: index.html there shows every ticket's verdict, findings and pictures.
// A ticket that passed keeps its review and its last re-check; one that
// landed with findings unchecked keeps every round. A ticket closed for AGENTS_DESIGN_KEEP_DAYS loses its folder at the
// loop's next start.
const DESIGN_SHOTS = ".sandcastle/design";
const DESIGN_PAGE = `${DESIGN_SHOTS}/index.html`;
const DESIGN_KEEP_DAYS = Number(process.env.AGENTS_DESIGN_KEEP_DAYS ?? 7);
// Marks a comment listing design findings left for the epic's check: seen
// outside their ticket, or still open when the ticket landed. /verify-epic
// reads them on the epic and checks each on the finished branch.
const DESIGN_ELSEWHERE = "<!-- design-elsewhere -->";
const LIMIT_SLEEP_MINUTES = Number(process.env.AGENTS_LIMIT_SLEEP_MINUTES ?? 60);
// The longest suite the loop runs on its own (test-suites/README.md). A Run
// ticket whose suite takes more is handed to a person, with its time and
// risk on it: a day-long run holds a slot for the day, and nobody chose it.
// 0 turns the limit off.
const SUITE_MAX_MINUTES = Number(process.env.AGENTS_SUITE_MAX_MINUTES ?? 60);
// When the slow suites run. "epic" (the default): every epic whose diff
// touches what a suite covers gets a Run ticket, and its PR waits for it.
// "version": the epics of a version run no suite and merge into a version
// branch (`version/<v>`), so nothing slow stands between a finished epic and
// its merge, and main only gets a version whose suites ran: they run once,
// on the version branch, when the last epic carrying that `version:*` label
// is closed, and the branch's PR to main opens when every run is closed (see
// versionSuites). For a product that is live and ships version by version.
const SUITES = process.env.AGENTS_SUITES === "version" ? "version" : "epic";
// Marks, in its body, a version's suites epic: the epic whose branch is the
// version branch and whose tickets are the version's suite runs.
const VERSION_SUITES = "<!-- agents:version-suites -->";
// The branch an epic names in its body: its own, or a suites epic's version branch.
const EPIC_BRANCH = /`((?:epic|version)\/[^`]+)`/;
// Marks a Run ticket the loop has checked against the real diff and the
// budget (in the body of one it filed, else in a comment). A ticket that
// comes back to the queue with it runs: it was under the budget, or a person
// relabelled it for the agents after the hand-over.
const SUITE_CHECK = "<!-- agents:suite-check -->";
const MAX_PARALLEL = Number(process.env.AGENTS_MAX_PARALLEL ?? 3);
// The parts of an epic's check that run at once, each in a sandbox of its own.
const VERIFY_PARALLEL = Math.max(1, Number(process.env.AGENTS_VERIFY_PARALLEL ?? Math.min(4, MAX_PARALLEL)));
// Sandboxes on this machine, every project's loop counted: with two loops on
// one machine, each within its own AGENTS_MAX_PARALLEL, the apps and test
// runs of all of them still share its memory, and the out-of-memory kills
// that follow look like failing tickets. Unset: no limit.
const MACHINE_MAX = Number(process.env.AGENTS_MACHINE_MAX ?? 0);
// A command the loop itself runs in the ticket's sandbox after the code
// review (the project's lint and format check, as CI runs it): the prompts
// ask the agents for it, and a red lint step was still a common way for an
// epic's CI run to fail. Red sends the output to one fix run; a check still
// red after it is said on the issue and the ticket lands. Unset: no check.
const CHECK = process.env.AGENTS_CHECK?.trim();
// Local CI: the project's whole CI as one command (what its CI workflow
// runs: lint, types, unit and integration tests). Set, the loop runs it
// itself, once, in a sandbox on a finished epic's head commit, and posts the
// result as the `ci-local` commit status: green lets the epic be verified,
// red files a bug under the epic with the output. GitHub Actions is kept
// off the epic branches meanwhile: every push the loop makes there says
// [skip ci]. Nothing changes for a version's PR to main, or a ticket's own
// PR: they run the project's workflows as before. Unset: CI runs on GitHub.
// ` ;; ` cuts it into steps ("lint ;; unit tests ;; browser tests"): each one
// runs even when one before it is red, so one run finds every failure and the
// bug lists them all, step by step. A single command stops where it stops.
const CI = process.env.AGENTS_CI?.trim();
const CI_MAX_MINUTES = Number(process.env.AGENTS_CI_MAX_MINUTES ?? 60);
const CI_CONTEXT = "ci-local";
// A second machine for local CI: the address of its Docker ("ssh://you@mini").
// The repo is copied in and the output comes back, as in an isolated sandbox,
// so that machine needs Docker, this project's image and an SSH key, nothing
// else. CI then stops competing with the agents for this machine's memory.
const CI_DOCKER_HOST = process.env.AGENTS_CI_DOCKER_HOST?.trim();
// Local CI and the epic's check side by side instead of one after the other.
// It saves the shorter of the two on every round, and needs the memory for
// both: on by default only when CI has a machine of its own.
const VERIFY_WITH_CI = process.env.AGENTS_VERIFY_WITH_CI ? process.env.AGENTS_VERIFY_WITH_CI === "1" : Boolean(CI_DOCKER_HOST);
// Where a sandbox on a branch runs. "bind" (the default) bind-mounts its
// worktree; "isolated" copies the repo in and the commits out, mounting
// nothing of the checkout (isolated-docker.mts): much faster installs on
// Docker Desktop for Mac, and a sandbox can't touch the host checkout.
const SANDBOX = process.env.AGENTS_SANDBOX === "isolated" ? "isolated" : "bind";
const PLANNER = process.env.AGENTS_PLANNER_MODEL ?? "claude-opus-5-5";
const WORKER = process.env.AGENTS_WORKER_MODEL ?? "claude-sonnet-5";
// AGENTS_RETRY_MODEL: a stronger model for the build of a ticket whose last
// try failed or changed nothing (it has a strike). Most tickets are within
// the worker's reach, so paying the stronger model's price on every build
// buys little; the ones that already failed once are where it earns it.
// Unset, a retry runs on the worker like any build. A Run ticket never uses it.
const RETRY_WORKER = process.env.AGENTS_RETRY_MODEL?.trim() || undefined;
const ALERTS = process.env.SLACK_ALERTS_WEBHOOK_URL;
// Triage inside the loop instead of the GitHub Actions workflow: no Actions
// minutes, but issues are only triaged while the loop runs. Don't run both.
const TRIAGE = ["1", "true", "yes"].includes((process.env.AGENTS_TRIAGE ?? "").toLowerCase());
// Graceful stop. `npm run agents:stop` creates this file from any terminal; the
// loop reads it wherever it would start new work, finishes what is in flight
// and removes it on exit. Starting the loop clears any file left behind.
const STOP_FILE = ".sandcastle/STOP";
const stopRequested = () => existsSync(STOP_FILE);

// Ctrl-C can't be graceful: Sandcastle's own SIGINT handler tears every
// sandbox down and exits. What it must not do is leave state behind that
// the next run misreads as "someone is on it": a ticket's assignee, an
// epic's `agent:planning` label or an issue's `agent:unblocking` label. This
// handler runs first (registered before any sandbox exists) and clears them,
// synchronously, before that exit. Work already committed on the ticket
// branch survives; `prepareBranch` resumes from it.
// What this loop holds is also kept in HELD_FILE, so the next start can
// release what a loop that died without that handler left behind. It lives
// in the checkout's git folder: never tracked, and one per checkout, like the loop.
const HELD_FILE = `${execFileSync("git", ["rev-parse", "--absolute-git-dir"], { encoding: "utf8" }).trim()}/agent-loop-held.json`;
class Held<T> extends Set<T> {
  add(value: T) { super.add(value); saveHeld(); return this; }
  delete(value: T) { const had = super.delete(value); saveHeld(); return had; }
}
// What the loop is doing, rewritten at every change of state, for
// /why-sleeping and --dry-run: passing, building, asleep (until when), the
// jobs in backoff, and the ready tickets the last pass couldn't start.
const STATUS_FILE = HELD_FILE.replace(/agent-loop-held\.json$/, "agent-loop-status.json");
const inFlight = new Held<Ticket>();
const planningEpics = new Held<number>();
const unblockingIssues = new Held<number>();
const claimedAt = new Map<number, string>(); // ticket → when this loop claimed it
function saveHeld() {
  try {
    writeFileSync(HELD_FILE, JSON.stringify({
      pid: process.pid,
      claims: [...inFlight].map((t) => ({ number: t.number, at: claimedAt.get(t.number) ?? new Date().toISOString() })),
      planning: [...planningEpics],
      unblocking: [...unblockingIssues],
    }));
  } catch { /* best effort: the next start just has less to clean up */ }
}
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    for (const t of inFlight) { try { release(t, `${signal}: quitting, branch kept for the next run`); } catch { /* best effort */ } }
    for (const n of planningEpics) { try { gh("issue", "edit", String(n), "--remove-label", LABEL.planning); } catch { /* best effort */ } }
    for (const n of unblockingIssues) { try { gh("issue", "edit", String(n), "--remove-label", LABEL.unblocking); } catch { /* best effort */ } }
    const released = inFlight.size + planningEpics.size + unblockingIssues.size;
    rmSync(HELD_FILE, { force: true }); // released above: nothing for the next start to clean up
    console.log(`\n[agents] ${signal}: quitting now${released ? ", claims released" : ""}. For a graceful stop use \`npm run agents:stop\`.`);
    // With a sandbox open, Sandcastle's own handler (registered later) tears
    // it down and exits; with none, nobody else would, so exit here.
    if (process.listenerCount(signal) <= 1) process.exit(128 + (signal === "SIGINT" ? 2 : 15));
  });
}
type Mode = "normal" | "fast" | "supersonic";
const MODE: Mode = process.env.AGENTS_MODE === "supersonic" ? "supersonic" : process.env.AGENTS_MODE === "fast" ? "fast" : "normal";
// One confidence threshold for what the loop decides alone (AGENTS_FAST_THRESHOLD
// is its older name). Unset: fast and supersonic use 70, and wayfinder's
// autopilot keeps its own default (75).
const THRESHOLD_SET = process.env.AGENTS_THRESHOLD ?? process.env.AGENTS_FAST_THRESHOLD;
const THRESHOLD = Number(THRESHOLD_SET ?? 70);
const DIGEST_HOURS = Number(process.env.AGENTS_DIGEST_HOURS ?? 24);
const DIGEST_FILE = ".sandcastle/digest.json";
// Slack mentions need the member ID (profile → ⋮ → Copy member ID), not the name.
const MENTION = process.env.SLACK_USER_ID ? `<@${process.env.SLACK_USER_ID}> ` : "";
const LABEL = {
  build: process.env.AGENTS_LABEL_BUILD ?? "ready-for-agent",
  bug: process.env.AGENTS_LABEL_BUG ?? "ready-for-agent-debugging",
  human: process.env.AGENTS_LABEL_HUMAN ?? "ready-for-human",
  review: process.env.AGENTS_LABEL_REVIEW ?? "ready-for-review",
  epic: "epic",
  spec: "spec",
  approved: "spec-approved",
  map: "wayfinder:map",
  planning: "agent:planning",
  autopilot: "autopilot",
  manual: process.env.AGENTS_LABEL_MANUAL ?? "manual",
  briefing: "needs-briefing",
  design: "needs-design",
  humanStep: "human-step",
  backlog: process.env.AGENTS_LABEL_BACKLOG ?? "backlog",
  suiteRun: "suite-run",
  triage: "needs-triage",
  needsInfo: process.env.AGENTS_LABEL_NEEDS_INFO ?? "needs-info",
  fast: "fast",
  supersonic: "supersonic",
  asked: "agent:asked",
  assumed: "agent:assumed",
  unblocking: "agent:unblocking",
};
const AI_NOTE = "> *This was generated by AI";
// Agents sometimes word the disclaimer their own way ("> 🤖 *This comment was
// written by an AI agent…*"); an italic quote line saying generated/written by
// AI or Claude counts as one.
const isAiComment = (body: string) =>
  body.startsWith(AI_NOTE) || /^>\s*(\S+\s+)?\*[^\n]*\b(generated|written)\b[^\n]*\b(AI|Claude)\b/i.test(body.trimStart());
const WORKTREES = ".sandcastle/worktrees";

// Dependencies are installed inside the sandbox, for Linux, from one package
// store shared by every sandbox: a warm install only links packages. The
// host's node_modules is never copied in (it's built for the host's platform).
// The install command follows the lockfile; corepack (enabled in the image)
// provides pnpm and yarn at the version package.json asks for.
const CACHE = ".sandcastle/cache";
const SANDBOX_CACHE = "/home/agent/.pkg-cache";
mkdirSync(CACHE, { recursive: true });
const install =
  existsSync("pnpm-lock.yaml") ? `CI=true pnpm install --frozen-lockfile --store-dir ${SANDBOX_CACHE}/pnpm-store`
  : existsSync("yarn.lock") ? `YARN_CACHE_FOLDER=${SANDBOX_CACHE}/yarn yarn install --immutable`
  : existsSync("package-lock.json") ? `npm ci --cache ${SANDBOX_CACHE}/npm`
  : `npm install --cache ${SANDBOX_CACHE}/npm`;
// A `runs-via: host` suite installs on the host itself, for the host's
// platform, from the host's own package caches.
const hostInstall =
  existsSync("pnpm-lock.yaml") ? "pnpm install --frozen-lockfile"
  : existsSync("yarn.lock") ? "yarn install --immutable"
  : existsSync("package-lock.json") ? "npm ci"
  : "npm install";
// A project whose tests need services (a database, a cache) starts them in
// .sandcastle/sandbox-setup.sh, after the install. It writes their exports to
// .sandcastle/sandbox-env, which the agents source instead of setting up their own.
// .sandcastle/sandbox-check.sh, when the project has one, proves the sandbox
// can do its work before an agent starts (the env file holds what the app
// needs, the database answers, the app comes up). A red check fails the
// sandbox, not the ticket: the job backs off and is tried again, where an
// agent would spend its run on it and hand the ticket to a person.
const SETUP = ".sandcastle/sandbox-setup.sh";
const SANDBOX_CHECK = ".sandcastle/sandbox-check.sh";
const hooks = {
  sandbox: {
    onSandboxReady: [
      { command: install, timeoutMs: 600_000 },
      { command: `if [ -f ${SETUP} ]; then bash ${SETUP}; fi`, timeoutMs: 600_000 },
      { command: `if [ -f ${SANDBOX_CHECK} ]; then bash ${SANDBOX_CHECK}; fi`, timeoutMs: 300_000 },
    ],
  },
};
// The job that merges main into an epic branch keeps the bind mount (see
// container()), where an install on Docker Desktop for Mac can take over 10
// minutes: give its install 30.
const mergeHooks = {
  sandbox: { onSandboxReady: [{ command: install, timeoutMs: 1_800_000 }, ...hooks.sandbox.onSandboxReady.slice(1)] },
};
// pnpm's store goes in the environment, not on the install's command line:
// pnpm 11 checks the dependencies before every `pnpm <script>`, and a store
// other than the one the install used makes it reinstall, which fails without
// a TTY. pnpm 11 reads only pnpm_config_*, pnpm 9 and 10 only npm_config_*.
const sandboxEnv = {
  COREPACK_HOME: `${SANDBOX_CACHE}/corepack`,
  COREPACK_ENABLE_DOWNLOAD_PROMPT: "0",
  pnpm_config_store_dir: `${SANDBOX_CACHE}/pnpm-store`,
  npm_config_store_dir: `${SANDBOX_CACHE}/pnpm-store`,
};
// A sandbox on a branch (a worktree of its own) runs isolated when
// AGENTS_SANDBOX=isolated, with the caches in a shared Docker volume. A run on
// the host's own checkout (no branch) and a job that merges branches keep the
// bind mount: isolated sandboxes need a branch, and their patches can't carry
// a merge commit.
//
// The bind mount puts the host's .git in the sandbox, with every worktree's
// entry under .git/worktrees, but not the worktrees themselves: to git in
// there they are all gone, and one `git worktree prune` by an agent drops
// every entry, the epic worktrees' and those of the tickets building beside
// it. So the worktrees are mounted too, at their host path and read-only:
// git finds each one where its entry says it is, and prunes nothing.
const bindMounts = () => {
  mkdirSync(WORKTREES, { recursive: true });
  return [
    { hostPath: CACHE, sandboxPath: SANDBOX_CACHE },
    { hostPath: resolve(WORKTREES), sandboxPath: resolve(WORKTREES), readonly: true },
  ];
};
const container = (branch?: string, opts: { merges?: boolean; ci?: boolean } = {}) =>
  branch && opts.ci && CI_DOCKER_HOST
    ? isolatedDocker({ cachePath: SANDBOX_CACHE, env: sandboxEnv, host: CI_DOCKER_HOST })
    : branch && SANDBOX === "isolated" && !opts.merges
    ? isolatedDocker({ cachePath: SANDBOX_CACHE, env: sandboxEnv })
    : docker({ mounts: bindMounts(), env: sandboxEnv });

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// `base` is where the epic's branch merges: main, or its version's branch
// (AGENTS_SUITES=version). `suites` marks a version's suites epic.
type Epic = { number: number; title: string; branch: string; milestone: string; mode: Mode; manual: boolean; design: boolean; areas: string[]; base: string; suites: boolean };
// A `suite` ticket runs one of test-suites/'s slow suites on the finished
// branch instead of building: it's queued by its `ready-for-agent` label like
// a build, and told apart by `suite-run`.
type Ticket = { number: number; title: string; kind: "build" | "bug" | "suite"; epic?: Epic; branch: string };
const whoLabel = (t: Ticket) => (t.kind === "bug" ? LABEL.bug : LABEL.build);

const sh = (cmd: string, args: string[], cwd?: string) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const gh = (...args: string[]) => sh("gh", args);
const ghJson = <T,>(...args: string[]): T => JSON.parse(gh(...args));
const git = (cwd: string | undefined, ...args: string[]) => sh("git", args, cwd);
const tryGit = (cwd: string | undefined, ...args: string[]) => {
  try {
    git(cwd, ...args);
    return true;
  } catch {
    return false;
  }
};
// A run that died leaves its sandbox worktree behind, holding the branch and
// blocking `git branch -f` on the next pass: remove it first.
const freeBranch = (branch: string) => {
  const list = git(undefined, "worktree", "list", "--porcelain");
  for (const block of list.split("\n\n")) {
    const path = block.match(/^worktree (.+)$/m)?.[1];
    if (path && block.split("\n").includes(`branch refs/heads/${branch}`)) tryGit(undefined, "worktree", "remove", "--force", path);
  }
  tryGit(undefined, "worktree", "prune");
  // A sandbox worktree whose entry under .git/worktrees is gone is a folder
  // git no longer lists, so nothing above removes it, and the next sandbox on
  // the branch fails inside it ("not a git repository"). Its commits are on
  // the branch: remove the folder. An epic's worktree is revived instead (see
  // reviveWorktree).
  const orphan = `${WORKTREES}/${branch.replaceAll("/", "-")}`;
  if (!branch.startsWith("epic/") && existsSync(`${orphan}/.git`) && !tryGit(orphan, "rev-parse", "--git-dir")) {
    rmSync(orphan, { recursive: true, force: true });
  }
};
// Every line also goes to .sandcastle/logs/loop.log: the terminal the loop
// runs in is gone when you ask why it slept last night.
// A dry run only reads, so it writes no log; a log over 5 MB at the loop's
// start becomes loop.log.1.
const LOOP_LOG = ".sandcastle/logs/loop.log";
try {
  if (!DRY_RUN && statSync(LOOP_LOG).size > 5_000_000) renameSync(LOOP_LOG, `${LOOP_LOG}.1`);
} catch { /* no log yet */ }
const log = (msg: string) => {
  const line = `[agents ${new Date().toISOString()}] ${msg}`;
  console.log(line);
  if (DRY_RUN) return;
  try {
    mkdirSync(".sandcastle/logs", { recursive: true });
    appendFileSync(LOOP_LOG, `${line}\n`);
  } catch { /* a log that can't be written never stops the loop */ }
};
// One agent run, with how long it took in the loop's log: the agents' own
// logs carry no times, so this is where a slow step shows.
async function timed<T>(what: string, run: () => Promise<T>): Promise<T> {
  const start = Date.now();
  try {
    return await run();
  } finally {
    log(`${what}: ${((Date.now() - start) / 60_000).toFixed(1)} min`);
  }
}
// An agent that found its sandbox broken (a service down, the app killed for
// memory, an env file missing) says so in this tag instead of handing the
// ticket to a person: nothing about the ticket needs one. The job fails and
// backs off like any other failure of the loop's own.
const sandboxFailure = (stdout: string) => stdout.match(/<sandbox-failure>([\s\S]*?)<\/sandbox-failure>/)?.[1]?.trim().slice(0, 300);
// Sandboxes running on this machine now, whichever project's loop started them.
const sandboxesOnMachine = () => {
  try {
    return sh("docker", ["ps", "--format", "{{.Image}}"]).split("\n").filter((image) => image.startsWith("sandcastle:")).length;
  } catch {
    return 0; // docker not answering: the sandbox's own start says so
  }
};
const isLimit = (reason: string) => /usage limit|rate limit|429/i.test(reason);
const repo = gh("repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner");
const me = gh("api", "user", "--jq", ".login");

async function webhook(text: string) {
  if (!ALERTS) return;
  await fetch(ALERTS, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: `[${repo}] ${text}` }),
  }).catch(() => {});
}
// With the Slack bot set up (two-way Slack, below), alerts are posted by the
// bot too, so everything the loop says comes from one sender in one channel.
// The alerts webhook is the fallback: without the bot, or when its post fails.
async function alert(text: string) {
  log(text);
  if (TWO_WAY) {
    try {
      await slack("chat.postMessage", { channel: SLACK_CHANNEL!, text: `[${repo}] ${text}` }, true);
      return;
    } catch (error) {
      log(`Slack bot failed (${String(error).slice(0, 200)}); sent through the alerts webhook instead`);
    }
  }
  await webhook(text);
}

// Two-way Slack: with SLACK_BOT_TOKEN, SLACK_CHANNEL_ID and SLACK_USER_ID
// set, a question about an issue is posted by the bot, and your reply in
// its thread is your answer: the loop copies it onto the issue as your
// comment and an agent goes on from it, in every mode. On a Run ticket over the time
// limit, `run` has the loop run it and `skip` closes it. Only replies from
// SLACK_USER_ID count: a reply can start a build. The loop reads the threads
// every AGENTS_POLL_MINUTES, so it needs no public address. Without the
// three, questions go out through the alerts webhook, one way, as before.
const SLACK_TOKEN = process.env.SLACK_BOT_TOKEN;
const SLACK_CHANNEL = process.env.SLACK_CHANNEL_ID;
const SLACK_USER = process.env.SLACK_USER_ID;
const TWO_WAY = Boolean(SLACK_TOKEN && SLACK_CHANNEL && SLACK_USER);
// The questions still open in Slack, kept across restarts beside the loop's
// other state. `seen` is the last reply applied; `answered` marks an issue
// whose answer an agent has yet to apply.
const ASKS_FILE = HELD_FILE.replace(/agent-loop-held\.json$/, "agent-loop-asks.json");
const ASK_KEEP_DAYS = 14;
type Asked = { ts: string; n: number; suite?: boolean; seen: string; at: string; answered?: boolean; viaNotice?: boolean };
type SlackMessage = { ts: string; user?: string; bot_id?: string; text?: string };
function readAsks(): Asked[] {
  try { return JSON.parse(readFileSync(ASKS_FILE, "utf8")); } catch { return []; }
}
function writeAsks(asks: Asked[]) {
  try { writeFileSync(ASKS_FILE, JSON.stringify(asks)); } catch { /* best effort: a lost question is asked again on the issue */ }
}
async function slack(method: string, params: Record<string, string>, post = false): Promise<{ ts?: string; messages?: SlackMessage[] }> {
  const url = `https://slack.com/api/${method}`;
  const auth = { Authorization: `Bearer ${SLACK_TOKEN}` };
  const res = post
    ? await fetch(url, { method: "POST", headers: { ...auth, "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(params) })
    : await fetch(`${url}?${new URLSearchParams(params)}`, { headers: auth });
  const body = await res.json() as { ok: boolean; error?: string; ts?: string; messages?: SlackMessage[] };
  if (!body.ok) throw new Error(`Slack ${method}: ${body.error ?? res.status}`);
  return body;
}
// Slack sends text with its own escapes and link markup: back to plain text.
const slackText = (text: string) => text
  .replace(/<(https?:[^|>]+)\|[^>]*>/g, "$1").replace(/<(https?:[^>]+)>/g, "$1")
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();

// A question for you: it mentions you, so Slack notifies you. With `on` (the
// issue it is about) and two-way Slack, your reply in its thread answers it.
async function ask(text: string, on?: { n: number; suite?: boolean }) {
  if (!TWO_WAY || !on) return alert(`${MENTION}${text}`);
  log(text);
  const how = on.suite
    ? "Reply in this thread: `run` and the loop runs it, however long it takes; `skip` and it is closed as not planned."
    : "Reply in this thread: the loop puts your answer on the issue and goes on from it.";
  try {
    const sent = await slack("chat.postMessage", { channel: SLACK_CHANNEL!, text: `[${repo}] <@${SLACK_USER}> ${text}\n${how}` }, true);
    if (!sent.ts) throw new Error("Slack chat.postMessage: no message timestamp");
    // One open question per issue: a newer one replaces the older thread.
    writeAsks([...readAsks().filter((a) => a.n !== on.n), { ts: sent.ts, n: on.n, suite: on.suite, seen: sent.ts, at: new Date().toISOString() }]);
  } catch (error) {
    log(`two-way Slack failed (${String(error).slice(0, 200)}); sent through the alerts webhook instead`);
    await webhook(`${MENTION}${text}`);
  }
}

// Your replies in the open questions' threads, applied. Returns how many.
// A question leaves the list when its issue closes, when an agent has
// applied its answer (the issue no longer waits on a person), or after
// ASK_KEEP_DAYS.
async function slackAnswers(): Promise<number> {
  if (!TWO_WAY || DRY_RUN) return 0;
  let applied = await noticeReplies(); // may add answered issues to the list read next
  const asks = readAsks();
  if (!asks.length) return applied;
  const keep: Asked[] = [];
  for (const a of asks) {
    try {
      const issue = ghJson<{ state: string; labels: { name: string }[] }>("issue", "view", String(a.n), "--json", "state,labels");
      const waits = issue.labels.some((l) => l.name === LABEL.human);
      if (issue.state !== "OPEN" || (a.answered && !waits) || Date.now() - Date.parse(a.at) > ASK_KEEP_DAYS * 86_400_000) continue;
      if (a.viaNotice) { keep.push(a); continue; } // answered in the sleep notice's thread: no thread of its own to read
      const { messages = [] } = await slack("conversations.replies", { channel: SLACK_CHANNEL!, ts: a.ts, oldest: a.seen, limit: "50" });
      const replies = messages.filter((m) => Number(m.ts) > Number(a.seen) && m.user === SLACK_USER && !m.bot_id && m.text?.trim());
      let open = true;
      for (const m of replies) {
        const { did, settled } = applyAnswer(a, slackText(m.text!), waits);
        a.seen = m.ts;
        applied++;
        log(`#${a.n}: answered in Slack; ${did}`);
        await slack("chat.postMessage", { channel: SLACK_CHANNEL!, thread_ts: a.ts, text: `Got it: ${did}.` }, true).catch(() => {});
        if (settled) { open = false; break; } // run or skip settles a Run ticket
        a.answered = true;
      }
      if (open) keep.push(a);
    } catch (error) {
      keep.push(a);
      log(`Slack answers for #${a.n} skipped: ${String(error).slice(0, 200)}`);
    }
  }
  // A question asked while the threads were read is in the file, not in `asks`.
  const read = new Set(asks.map((a) => a.ts));
  writeAsks([...keep, ...readAsks().filter((a) => !read.has(a.ts))]);
  return applied;
}

// One reply, applied to its issue. Your words go on the issue without the AI
// line, so every step that waits for "a comment from a person" sees one.
// A Run ticket is settled by `run` or `skip` alone; anything else said on
// one is kept on the issue and the question stays open.
function applyAnswer(a: Asked, text: string, waits: boolean): { did: string; settled?: boolean } {
  const word = text.toLowerCase().replace(/[`*_.!\s]+/g, "");
  if (a.suite && waits && ["run", "yes", "go", "ok"].includes(word)) {
    gh("issue", "comment", String(a.n), "--body", "**Answered in Slack:** run it.");
    gh("issue", "edit", String(a.n), "--remove-label", LABEL.human, "--add-label", LABEL.build);
    return { did: "the loop runs it, however long it takes", settled: true };
  }
  if (a.suite && ["skip", "no"].includes(word)) {
    gh("issue", "close", String(a.n), "--reason", "not planned", "--comment", "**Answered in Slack:** skip it.");
    return { did: "closed as not planned", settled: true };
  }
  gh("issue", "comment", String(a.n), "--body", `**Answered in Slack:**\n\n${text}`);
  return { did: a.suite ? "your words are on the issue; reply `run` or `skip` to settle it" : "your answer is on the issue, and an agent applies it on the next pass" };
}
// The issues whose Slack answer an agent has yet to apply: taken on in
// every mode, since the question is settled and only the applying is left.
const answeredInSlack = () => new Set(TWO_WAY ? readAsks().filter((a) => a.answered && !a.suite).map((a) => a.n) : []);

// The sleep notice. When the loop finds nothing it may do, it says so in
// Slack, with what waits on you, most held up first: the loop asleep while
// tickets are open is the state you otherwise find out about hours later.
// Sent once per change of that list (and again after NOTICE_REPEAT_HOURS),
// not at every idle wait. With two-way Slack its thread takes your replies:
// `#<n> <your answer>` goes on that issue and an agent applies it, `#<n> done`
// closes a step of yours, `wake` passes now, `status` says what the loop is
// doing. AGENTS_SLEEP_NOTICE=0 turns the notice off.
const SLEEP_NOTICE = !["0", "false", "no", "off"].includes((process.env.AGENTS_SLEEP_NOTICE ?? "").toLowerCase());
const NOTICE_FILE = HELD_FILE.replace(/agent-loop-held\.json$/, "agent-loop-notice.json");
const NOTICE_REPEAT_HOURS = 12;
const NOTICE_SHOWN = 8;
// `older`: the few notices before this one, whose threads are still read: a
// reply under yesterday's notice counts like one under today's.
type NoticeThread = { ts: string; seen: string };
type Notice = { key: string; at: string; ts?: string; seen?: string; older?: NoticeThread[] };
const NOTICE_THREADS = 3;
function readNotice(): Notice | undefined {
  try { return JSON.parse(readFileSync(NOTICE_FILE, "utf8")); } catch { return undefined; }
}
function writeNotice(notice: Notice) {
  try { writeFileSync(NOTICE_FILE, JSON.stringify(notice)); } catch { /* best effort: the notice is sent again */ }
}

// What waits on a person, in scope, as moves: for each open
// `ready-for-human` issue, what is asked, what closing it frees, and the
// reply that does it. Then the verified PRs that are theirs to merge (a
// version's PR to main always; an epic's outside fast mode).
type Move = { n: number; title: string; frees: number; step: boolean; suite: boolean; asks?: string; freed: { number: number; title: string }[]; epic?: { number: number; title: string } };
const NEEDS = /(?:\*\*(?:Needs you|What I need from you):?\*\*:?|Question for @[\w-]+:)\s*([^\n]+)/i;
const short = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
function waitingOnYou(): { moves: Move[]; merges: { n: number; title: string }[] } {
  const open = ghJson<{ number: number; title: string; body: string; labels: { name: string }[]; comments: { body: string }[]; milestone: { title: string } | null }[]>(
    "issue", "list", "--state", "open", "--label", LABEL.human, "--json", "number,title,body,labels,comments,milestone", "--limit", "60")
    .filter((i) => !i.labels.some((l) => l.name === LABEL.backlog) && inScope(i.number, epicFor(i.milestone?.title), i.labels));
  const moves = open.map((i): Move => {
    let frees = 0;
    try { frees = Number(gh("api", `repos/${repo}/issues/${i.number}`, "--jq", ".issue_dependencies_summary.total_blocking // 0")) || 0; } catch { /* shown without the count */ }
    // The newest wording of the ask: the last comment that states it, else the body.
    const asks = [...i.comments.map((c) => c.body).reverse(), i.body].map((t) => t.match(NEEDS)?.[1]).find(Boolean);
    const epic = epicFor(i.milestone?.title);
    return { n: i.number, title: i.title, frees, asks: asks?.replace(/\s+/g, " ").trim(), freed: [],
      step: i.labels.some((l) => l.name === LABEL.humanStep), suite: i.labels.some((l) => l.name === LABEL.suiteRun),
      epic: epic && { number: epic.number, title: epic.title } };
  }).sort((a, b) => b.frees - a.frees || Number(a.step) - Number(b.step) || a.n - b.n);
  const merges = SCOPED ? [] : ghJson<{ number: number; title: string; headRefName: string; statusCheckRollup: { context?: string; state?: string }[] | null }[]>(
    "pr", "list", "--state", "open", "--json", "number,title,headRefName,statusCheckRollup", "--limit", "50")
    .filter((p) => (p.headRefName.startsWith("version/") || (p.headRefName.startsWith("epic/") && MODE === "normal"))
      && (p.statusCheckRollup ?? []).some((c) => c.context === "verify-epic" && c.state === "SUCCESS"))
    .map((p) => ({ n: p.number, title: p.title }));
  return { moves, merges };
}

// One move, as three lines: what is asked, what it frees, what to reply.
// Without the bot there is no thread to reply in: the move is made on GitHub.
function moveLines(m: Move, rank: number, replies: boolean): string[] {
  const lines = [`*${rank}. <${issueUrl(m.n)}|#${m.n}> ${short(m.title, 90)}*`];
  if (m.asks) lines.push(`    Asked: ${short(m.asks, 240)}`);
  const named = m.freed.slice(0, 3).map((f) => `#${f.number} ${short(f.title, 50)}`);
  const more = m.frees - named.length;
  const frees = [...named, ...(named.length && more > 0 ? [`${more} more behind ${named.length > 1 ? "them" : "it"}`] : [])];
  if (!named.length && m.frees) frees.push(`${m.frees} ticket(s)`);
  if (m.epic) frees.push(`epic #${m.epic.number} ${short(m.epic.title, 50)}, whose PR opens only once this is closed`);
  lines.push(`    Frees: ${frees.length ? frees.join("; ") : "only itself"}`);
  lines.push(`    To unblock: ${replies
    ? (m.suite ? `reply \`#${m.n} run\` (the loop runs it, however long it takes) or \`#${m.n} skip\``
      : m.step ? `do the step, then reply \`#${m.n} done\``
      : `reply \`#${m.n} <your answer>\`; an agent goes on from it`)
    : (m.suite ? `on the issue, swap \`${LABEL.human}\` for \`${LABEL.build}\` to have the loop run it, or close it as not planned`
      : m.step ? "do the step, then close the issue"
      : "answer in a comment on the issue")}`);
  return lines;
}

async function sleepNotice() {
  if (!SLEEP_NOTICE || DRY_RUN || !(TWO_WAY || ALERTS)) return;
  try {
    const { moves, merges } = waitingOnYou();
    const key = [...moves.map((i) => `#${i.n}`), ...merges.map((m) => `pr${m.n}`)].join(",");
    const last = readNotice();
    if (last && last.key === key && Date.now() - Date.parse(last.at) < NOTICE_REPEAT_HOURS * 3_600_000) return;
    // A step of yours that frees nothing is not why the loop sleeps: counted, not listed.
    const listed = moves.filter((m) => m.frees || m.epic || !m.step);
    const shown = listed.slice(0, NOTICE_SHOWN);
    for (const m of shown) {
      if (!m.frees) continue;
      try { m.freed = ghJson<{ number: number; title: string; state: string }[]>("api", `repos/${repo}/issues/${m.n}/dependencies/blocking`).filter((f) => f.state === "open"); } catch { /* the count stands in */ }
    }
    const quiet = moves.length - listed.length;
    const backedOff = [...strikes.values()].filter((v) => v.until > Date.now()).length;
    const count = listed.length + merges.length;
    const build = (replies: boolean) => {
      const lines = [count
        ? `The loop is asleep: it has nothing it may do. ${count === 1 ? "One move of yours restarts it" : `${count} moves of yours restart it, the one that frees the most first`}:`
        : "The loop is asleep, and nothing waits on you: the queue is empty. Brief the next epic (`/brief <n>`) to give the agents work."];
      shown.forEach((m, i) => lines.push("", ...moveLines(m, i + 1, replies)));
      merges.forEach((m, i) => lines.push("", `*${shown.length + i + 1}. <https://github.com/${repo}/pull/${m.n}|PR #${m.n}> ${short(m.title, 90)}*`,
        "    Verified and ready.", "    To unblock: merge it on GitHub; the loop goes on from the merge."));
      if (listed.length > NOTICE_SHOWN) lines.push("", `…and ${listed.length - NOTICE_SHOWN} more that free less.`);
      const foot: string[] = [];
      if (quiet) foot.push(`${quiet} step(s) of yours free nothing yet and aren't listed.`);
      if (backedOff) foot.push(`${backedOff} job(s) keep failing and are backed off: \`/why-sleeping\` says which.`);
      foot.push(replies
        ? `Reply in this thread. Also: \`wake\` starts a pass now, \`status\` says what the loop is doing. Without a reply it looks again in ${IDLE_MINUTES} min, or when something changes on GitHub.`
        : `The loop looks again in ${IDLE_MINUTES} min, or when something changes on GitHub.`);
      return [...lines, "", foot.join(" ")].join("\n");
    };
    let ts: string | undefined;
    if (TWO_WAY) {
      try { ts = (await slack("chat.postMessage", { channel: SLACK_CHANNEL!, text: `[${repo}] <@${SLACK_USER}> ${build(true)}` }, true)).ts; }
      catch (error) { log(`two-way Slack failed (${String(error).slice(0, 200)}); sleep notice sent through the alerts webhook instead`); }
    }
    if (!ts) await webhook(`${MENTION}${build(false)}`);
    const older = [...(last?.ts ? [{ ts: last.ts, seen: last.seen ?? last.ts }] : []), ...(last?.older ?? [])].slice(0, NOTICE_THREADS);
    writeNotice({ key, at: new Date().toISOString(), ts, seen: ts, older });
    log(`sleep notice sent: ${listed.length} waiting on you${merges.length ? `, ${merges.length} to merge` : ""}`);
  } catch (error) {
    log(`sleep notice skipped: ${String(error).slice(0, 200)}`);
  }
}

// Your replies in the sleep notice's thread. Returns how many should wake
// the loop (an answer put on an issue, or `wake`).
async function noticeReplies(): Promise<number> {
  const notice = readNotice();
  if (!notice) return 0;
  const current: NoticeThread | undefined = notice.ts ? { ts: notice.ts, seen: notice.seen ?? notice.ts } : undefined;
  const threads = [...(current ? [current] : []), ...(notice.older ?? [])];
  let did = 0;
  for (const thread of threads) {
    try {
      const { messages = [] } = await slack("conversations.replies", { channel: SLACK_CHANNEL!, ts: thread.ts, oldest: thread.seen, limit: "50" });
      const say = (text: string) => slack("chat.postMessage", { channel: SLACK_CHANNEL!, thread_ts: thread.ts, text }, true).catch(() => {});
      for (const m of messages.filter((x) => Number(x.ts) > Number(thread.seen) && x.user === SLACK_USER && !x.bot_id && x.text?.trim())) {
        const text = slackText(m.text!);
        thread.seen = m.ts;
        const word = text.toLowerCase().replace(/[`*_.!\s]+/g, "");
        const on = text.match(/^#?(\d+)[\s:,-]+([\s\S]+)$/);
        if (word === "wake") { did++; log("asked to wake in Slack"); await say("Passing now."); }
        else if (word === "status") await say(statusLine());
        else if (on) {
          const said = answerIssue(Number(on[1]), on[2].trim());
          did++;
          log(`#${on[1]}: answered in the sleep notice's thread; ${said}`);
          await say(`Got it: ${said}.`);
        } else await say("Here I read `#<n> <your answer>`, `#<n> done`, `wake` and `status`. A question the loop asked has its own thread: answer it there.");
      }
    } catch (error) {
      log(`Slack replies to the sleep notice skipped: ${String(error).slice(0, 200)}`);
    }
  }
  if (current) notice.seen = current.seen;
  writeNotice(notice);
  return did;
}

// An answer given by issue number. `done` closes a step planned for you;
// `run` and `skip` settle a Run ticket; anything else goes on the issue as
// your comment, and an agent applies it when the issue is one an agent can
// go on from (not a step of yours, an epic or a spec).
function answerIssue(n: number, text: string): string {
  let issue: { state: string; title: string; labels: { name: string }[] };
  try { issue = ghJson("issue", "view", String(n), "--json", "state,title,labels"); } catch { return `#${n} wasn't found, nothing was changed`; }
  if (issue.state !== "OPEN") return `#${n} is already closed, nothing was changed`;
  const labels = issue.labels.map((l) => l.name);
  const waits = labels.includes(LABEL.human);
  const word = text.toLowerCase().replace(/[`*_.!\s]+/g, "");
  if (word === "done" && labels.includes(LABEL.humanStep)) {
    gh("issue", "close", String(n), "--comment", "**Answered in Slack:** done.");
    return `#${n} ${issue.title}: closed as done`;
  }
  if (labels.includes(LABEL.suiteRun))
    return `#${n}: ${applyAnswer({ ts: "", n, suite: true, seen: "", at: "" }, text, waits).did}`;
  gh("issue", "comment", String(n), "--body", `**Answered in Slack:**\n\n${text}`);
  if (!waits || NOT_UNBLOCKED.some((l) => labels.includes(l)))
    return `your words are on #${n} as a comment${labels.includes(LABEL.humanStep) ? "; reply `#" + n + " done` to close it" : ""}`;
  writeAsks([...readAsks().filter((a) => a.n !== n), { ts: `notice-${n}`, n, seen: "", at: new Date().toISOString(), answered: true, viaNotice: true }]);
  return `your answer is on #${n}, and an agent applies it on the next pass`;
}

// What the loop is doing, in a line, from its own status file.
function statusLine(): string {
  try {
    const s = JSON.parse(readFileSync(STATUS_FILE, "utf8")) as { state?: string; until?: string; lastPassAt?: string; building?: number[]; checking?: number[]; backoff?: unknown[] };
    const at = (iso?: string) => iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "?";
    const list = (ns: number[] | undefined, none: string) => ns?.length ? ns.map((n) => `#${n}`).join(", ") : none;
    return `The loop is ${s.state ?? "running"}${s.until ? ` until about ${at(s.until)}` : ""}; last pass at ${at(s.lastPassAt)}. Building: ${list(s.building, "nothing")}. Checking epics: ${list(s.checking, "none")}.${s.backoff?.length ? ` ${s.backoff.length} job(s) backed off.` : ""}`;
  } catch {
    return "The loop is running, but its status couldn't be read.";
  }
}
const issueUrl = (n: number) => `https://github.com/${repo}/issues/${n}`;

function comment(n: number, body: string) {
  gh("issue", "comment", String(n), "--body", `> *This was generated by AI in the agent loop.*\n\n${body}`);
}

// A spec (from /to-spec) describes work that /to-tickets turns into tickets.
function isSpec(labels: string[], body: string) {
  return labels.includes(LABEL.spec) || (/^## Problem Statement/m.test(body) && /^## User Stories/m.test(body));
}

// The mode an issue or epic runs in: the project's, raised by its own label.
// Anything parked (backlog) is normal: neither mode touches it.
function modeOf(labels: string[]): Mode {
  if (labels.includes(LABEL.backlog)) return "normal";
  if (MODE === "supersonic" || labels.includes(LABEL.supersonic)) return "supersonic";
  if (MODE === "fast" || labels.includes(LABEL.fast)) return "fast";
  return "normal";
}
const unblocks = (mode: Mode | undefined) => mode === "fast" || mode === "supersonic";

const epicCache = new Map<string, Epic | undefined>();
const epicBlockedCache = new Map<number, boolean>();

// An epic waiting on other epics holds back its tickets too, even those with
// no blockers inside its milestone: they'd be built on missing foundations
// (unless AGENTS_EPIC_GATE=ticket).
function epicBlocked(epic: Epic): boolean {
  if (!epicBlockedCache.has(epic.number)) {
    const n = Number(gh("api", `repos/${repo}/issues/${epic.number}`, "--jq", ".issue_dependencies_summary.blocked_by // 0"));
    epicBlockedCache.set(epic.number, n > 0);
  }
  return epicBlockedCache.get(epic.number)!;
}

// Everything under an epic carries the epic's milestone, so the milestone
// finds the epic even when a ticket isn't linked as its sub-issue.
function epicFor(milestone?: string): Epic | undefined {
  if (!milestone) return undefined;
  if (epicCache.has(milestone)) return epicCache.get(milestone);
  const [epic] = ghJson<{ number: number; title: string; body: string; labels: { name: string }[] }[]>(
    "issue", "list", "--state", "open", "--label", LABEL.epic, "--milestone", milestone,
    "--json", "number,title,body,labels", "--limit", "1",
  );
  const branch = epic?.body.match(EPIC_BRANCH)?.[1];
  const labels = epic?.labels.map((l) => l.name) ?? [];
  const mode = modeOf(labels);
  const found = epic && branch ? { number: epic.number, title: epic.title, branch, milestone, mode, manual: labels.includes(LABEL.manual), design: labels.includes(LABEL.design), areas: areasOf(epic.labels), base: epicBase(epic.labels, epic.body), suites: epic.body.includes(VERSION_SUITES) } : undefined;
  epicCache.set(milestone, found);
  return found;
}

// AGENTS_SUITES=version: the open suites epics, by version. A version has a
// version branch while its suites epic is open.
type SuitesEpic = { number: number; version: string; branch: string; milestone: string };
let suitesEpicsCache: Map<string, SuitesEpic> | undefined;
const versionOf = (labels: { name: string }[]) => labels.find((l) => l.name.startsWith("version:"))?.name.slice(8);
function suitesEpics(): Map<string, SuitesEpic> {
  if (SUITES !== "version") return new Map();
  if (!suitesEpicsCache) {
    suitesEpicsCache = new Map();
    for (const e of ghJson<{ number: number; body: string; labels: { name: string }[]; milestone: { title: string } | null }[]>(
      "issue", "list", "--state", "open", "--label", LABEL.epic, "--json", "number,body,labels,milestone", "--limit", "200",
    )) {
      const version = versionOf(e.labels), branch = e.body.match(EPIC_BRANCH)?.[1];
      if (e.body.includes(VERSION_SUITES) && version && branch?.startsWith("version/") && e.milestone) suitesEpicsCache.set(version, { number: e.number, version, branch, milestone: e.milestone.title });
    }
  }
  return suitesEpicsCache;
}
// Where an epic's branch merges: its version's branch while that version has
// an open suites epic, else main. A suites epic's own branch merges to main.
function epicBase(labels: { name: string }[], body: string): string {
  if (body.includes(VERSION_SUITES)) return "main";
  const version = versionOf(labels);
  return (version && suitesEpics().get(version)?.branch) || "main";
}

function readyTickets(): Ticket[] {
  const tickets: Ticket[] = [];
  for (const kind of ["build", "bug"] as const) {
    const issues = ghJson<{ number: number; title: string; body: string; labels: { name: string }[]; milestone: { title: string } | null }[]>(
      "issue", "list", "--state", "open", "--label", LABEL[kind], "--search", "no:assignee sort:created-asc",
      "--json", "number,title,body,labels,milestone", "--limit", "100",
    );
    for (const issue of issues) {
      const labels = issue.labels.map((l) => l.name);
      if (isSpec(labels, issue.body) || labels.includes(LABEL.epic) || labels.includes(LABEL.backlog)) continue;
      const blocked = Number(gh("api", `repos/${repo}/issues/${issue.number}`, "--jq", ".issue_dependencies_summary.blocked_by // 0"));
      if (blocked > 0) continue;
      const epic = epicFor(issue.milestone?.title);
      if (!inScope(issue.number, epic, issue.labels)) continue;
      if (epic?.manual) continue; // a hand-run epic: its tickets are never the loop's, whatever their labels
      if (epic?.design) continue; // screens not agreed yet: nothing under it is built until /product-design takes the label off
      if (epic && EPIC_GATE === "epic" && epicBlocked(epic)) continue;
      const suite = kind === "build" && labels.includes(LABEL.suiteRun);
      if (suite && epic && epic.base !== "main") { skipEpicSuite(issue); continue; } // on a version branch: the suites run once, at the end of the version
      if (suite && !suiteTurn(issue, epic)) continue; // over the budget: handed to a person
      tickets.push({
        number: issue.number,
        title: issue.title,
        kind: suite ? "suite" : kind,
        epic,
        branch: epic ? `agent/issue-${issue.number}` : `${suite ? "suite" : kind === "bug" ? "fix" : "feat"}/${issue.number}`,
      });
    }
  }
  return tickets;
}

// Assignment means claimed. Two loops (the always-on machine and a laptop)
// can race: claim, re-read, and back off if someone else got there too.
function claim(t: Ticket) {
  gh("issue", "edit", String(t.number), "--add-assignee", "@me");
  const assignees = ghJson<string[]>("issue", "view", String(t.number), "--json", "assignees", "--jq", "[.assignees[].login]");
  if (assignees.length === 1 && assignees[0] === me) {
    claimedAt.set(t.number, new Date().toISOString());
    return true;
  }
  gh("issue", "edit", String(t.number), "--remove-assignee", "@me");
  return false;
}

function release(t: Ticket, why: string) {
  gh("issue", "edit", String(t.number), "--remove-assignee", "@me");
  log(`#${t.number} released: ${why}`);
}

// The epic branch lives in its own worktree, so the main checkout is never
// switched underneath you. Returns the worktree path, or undefined when the
// epic can't be worked this pass.
// Once an epic's PR is open, every push to its branch runs the project's CI
// again, so the loop batches them. A push made while more of the epic's work
// is on its way (main merged in for a ticket about to start, a ticket landing
// while the epic has other tickets for agents) carries [skip ci]. The batch's
// last landing pushes without it, and runCiOnBatches() pushes an empty commit
// when the batch ended on a skipped push (its last ticket failed, had no
// commits, or was a Run ticket, which pushes nothing), so CI still runs once
// on the batch.
const SKIP_CI = "[skip ci]";
const epicPrOpen = (epic: Epic) =>
  ghJson<unknown[]>("pr", "list", "--state", "open", "--head", epic.branch, "--base", epic.base, "--json", "number", "--limit", "1").length > 0;

// The epic's other open tickets an agent will still build or run: labelled
// for agents, whoever holds them and whatever blocks them. Not only the ones
// building now: fixes that land one after the other each ran the whole suite,
// on a branch the next one was about to change. A ticket handed to a person
// doesn't count, so CI runs on what landed while it waits for them. When
// GitHub can't be asked, none are assumed and CI runs.
function agentWorkLeft(epic: { number: number; milestone: string }, except?: number): number[] {
  try {
    return ghJson<{ number: number; body: string; labels: { name: string }[] }[]>(
      "issue", "list", "--state", "open", "--milestone", epic.milestone, "--json", "number,body,labels", "--limit", "300",
    ).filter((i) => {
      const labels = i.labels.map((l) => l.name);
      if (i.number === epic.number || i.number === except) return false;
      if (labels.includes(LABEL.epic) || labels.includes(LABEL.backlog) || isSpec(labels, i.body)) return false;
      return labels.includes(LABEL.build) || labels.includes(LABEL.bug);
    }).map((i) => i.number);
  } catch (error) {
    log(`couldn't list the open tickets of ${epic.milestone}; CI runs on the next push: ${String(error).slice(0, 200)}`);
    return [];
  }
}

// Whether a push to the epic's branch should skip CI: its PR is open (before
// that, nothing runs on the branch) and more of the epic is still to land.
// With local CI (AGENTS_CI) every push does: the loop is the one running it.
const skipsCi = (epic: Epic, except?: number) => Boolean(CI) || (epicPrOpen(epic) && agentWorkLeft(epic, except).length > 0);

function prepareEpic(epic: Epic, { ticketNext = false } = {}): string | undefined {
  const path = epicWorktree(epic);
  const message = (CI || (ticketNext ? epicPrOpen(epic) : skipsCi(epic))) ? ["-m", `Merge ${epic.base} into ${epic.branch} ${SKIP_CI}`] : ["--no-edit"];
  if (!tryGit(path, "merge", ...message, "--quiet", `origin/${epic.base}`)) {
    tryGit(path, "merge", "--abort");
    conflictTicket(epic);
    return undefined;
  }
  git(path, "push", "--quiet", "-u", "origin", epic.branch);
  return path;
}

// Git gives a branch to one worktree only. A main checkout left on an epic
// branch (a session that looked at it, a merge done by hand) made every pass
// fail at `git worktree add`. A clean checkout is detached where it stands:
// same commit, same files, and the branch is free. A dirty one is yours.
function freeMainCheckout(branch: string, remote: boolean) {
  let current = "";
  try { current = git(undefined, "symbolic-ref", "--short", "-q", "HEAD"); } catch { return; } // detached already
  if (current !== branch) return;
  if (git(undefined, "status", "--porcelain", "--untracked-files=no"))
    throw new Error(`this checkout is on ${branch} with uncommitted changes, and the loop needs that branch for its worktree: commit or stash them, then \`git switch main\``);
  if (remote && !tryGit(undefined, "merge-base", "--is-ancestor", branch, `origin/${branch}`))
    throw new Error(`this checkout is on ${branch} with commits that aren't on origin, and the loop needs that branch for its worktree: push them, then \`git switch main\``);
  git(undefined, "checkout", "--quiet", "--detach");
  log(`this checkout was on ${branch}, which the loop's worktree needs: detached it at the same commit (\`git switch main\` to go back to main)`);
}

// The files a merge in `path` left unmerged; empty when it left none, or when
// git can't say (the worktree is broken).
const unmergedFiles = (path: string) => {
  try {
    return git(path, "diff", "--name-only", "--diff-filter=U");
  } catch {
    return "";
  }
};

// A worktree whose entry under .git/worktrees is gone: a `git worktree prune`
// run where the worktree's path doesn't exist (inside a sandbox that mounts
// the host's .git, before the worktrees were mounted with it) drops the entry
// of every worktree. The worktree is whole on disk and its branch is in the
// repo, only git no longer knows the folder, and every command in it fails
// with "not a git repository". Writing the entry back is all it takes; the
// index is rebuilt from the branch, the files aren't touched.
function reviveWorktree(path: string, branch: string) {
  if (tryGit(path, "rev-parse", "--git-dir")) return;
  let entry: string | undefined;
  try {
    entry = readFileSync(`${path}/.git`, "utf8").match(/^gitdir: (.+)$/m)?.[1];
  } catch { /* no .git file: not a worktree's folder */ }
  if (!entry || existsSync(entry) || !tryGit(undefined, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`)) return;
  mkdirSync(entry, { recursive: true });
  writeFileSync(`${entry}/HEAD`, `ref: refs/heads/${branch}\n`);
  writeFileSync(`${entry}/commondir`, "../..\n");
  writeFileSync(`${entry}/gitdir`, `${resolve(path)}/.git\n`);
  git(path, "reset", "--quiet");
  const changed = git(path, "status", "--porcelain");
  log(`${path}: git had lost this worktree (its entry under .git/worktrees was gone); registered it again on ${branch}`
    + (changed ? `. Its files differ from ${branch} (${changed.split("\n").length} paths): look at \`git -C ${path} status\` before the loop merges there` : ""));
}

// The epic's worktree, created or brought up to its remote branch. When both
// moved (the loop landed tickets it hasn't pushed yet, and someone pushed to
// the epic branch meanwhile), it merges the remote in and pushes, keeping
// both; only a conflict stops it, for you to merge by hand.
function epicWorktree(epic: Epic): string {
  const path = `${WORKTREES}/${epic.branch.replaceAll("/", "-")}`;
  git(undefined, "fetch", "--quiet", "origin");
  const remote = tryGit(undefined, "rev-parse", "--verify", "--quiet", `origin/${epic.branch}`);
  if (existsSync(path)) reviveWorktree(path, epic.branch);
  if (!existsSync(path)) {
    mkdirSync(WORKTREES, { recursive: true });
    freeMainCheckout(epic.branch, remote);
    if (remote) git(undefined, "worktree", "add", "-B", epic.branch, path, `origin/${epic.branch}`);
    else git(undefined, "worktree", "add", "-b", epic.branch, path, `origin/${epic.base}`);
  } else if (remote && !tryGit(path, "merge", "--ff-only", "--quiet", `origin/${epic.branch}`)) {
    try {
      git(path, "merge", "--no-edit", "--quiet", `origin/${epic.branch}`);
    } catch (error) {
      // Only unmerged files are a conflict. Anything else (the worktree
      // broken, uncommitted changes in the way) is said as what git said.
      const conflicted = unmergedFiles(path);
      tryGit(path, "merge", "--abort");
      if (conflicted) throw new Error(`${epic.branch} and origin/${epic.branch} both moved and conflict: merge origin/${epic.branch} into ${epic.branch} in ${path}, then push`);
      throw new Error(`merging origin/${epic.branch} into ${epic.branch} in ${path} failed, and not on a conflict: ${String(error).replace(/\s+/g, " ").slice(0, 300)}`);
    }
    git(path, "push", "--quiet", "origin", epic.branch);
    log(`${epic.branch}: merged in what was pushed to it outside the loop`);
  }
  return path;
}

const conflictTitle = (epic: Epic) => `Resolve conflicts between ${epic.branch} and ${epic.base}`;
// The loop's own housekeeping in a milestone, never the epic's work: a
// conflict ticket before the map is charted must not make the epic look
// planned, nor, once closed, look complete.
const isConflictTicket = (i: { title: string }) => i.title.startsWith("Resolve conflicts between ");
const conflictOpen = (epic: Epic) =>
  ghJson<unknown[]>("issue", "list", "--state", "open", "--search", `in:title "${conflictTitle(epic)}"`, "--json", "number").length > 0;

function conflictTicket(epic: Epic) {
  const title = conflictTitle(epic);
  if (conflictOpen(epic)) return;
  gh("issue", "create", "--title", title, "--label", LABEL.human, "--milestone", epic.milestone, "--body",
    `> *This was generated by AI in the agent loop.*\n\nMerging \`${epic.base}\` into \`${epic.branch}\` conflicts. The loop skips this epic until the conflicts are resolved on the epic branch. An agent tries that first; if it can't, it asks you here.\n\nPart of #${epic.number}.`);
  log(`epic #${epic.number} paused: ${epic.branch} conflicts with ${epic.base}; an agent tries to resolve it next`);
}

// A branch with commits of its own keeps that progress. One without (the
// agent found the ticket blocked and made none) is reset to the base: left
// where it was cut, every retry would re-read the code from before whatever
// landed on the epic branch since, and block on the same gap again.
function prepareBranch(t: Ticket, epicPath?: string) {
  if (tryGit(undefined, "rev-parse", "--verify", "--quiet", t.branch) && unlanded(t) > 0) return;
  freeBranch(t.branch); // an earlier sandbox's worktree can still hold the branch, and `branch -f` then fails the whole pass
  git(undefined, "branch", "-f", t.branch, epicPath ? t.epic!.branch : "origin/main");
}

// Pushes a standalone ticket's branch for its PR. An earlier try can have left
// the branch on origin (its PR closed, the ticket sent back to the agents),
// and the rebuilt branch doesn't contain it: a plain push is refused, on
// every retry, each one after a whole build and review. The branch is the
// loop's own, so with no open PR on it the loop replaces it, pinned to the
// commit it just read: a push made meanwhile still wins. With an open PR the
// push fails as before, and a person decides.
function pushTicketBranch(t: Ticket) {
  const ref = `refs/heads/${t.branch}`;
  let remote = "";
  try { remote = git(undefined, "ls-remote", "origin", ref).split(/\s/)[0] ?? ""; } catch { /* the push below says what's wrong */ }
  if (!remote || tryGit(undefined, "merge-base", "--is-ancestor", remote, t.branch)) {
    git(undefined, "push", "--quiet", "-u", "origin", t.branch);
    return;
  }
  const open = ghJson<{ number: number }[]>("pr", "list", "--head", t.branch, "--state", "open", "--json", "number");
  if (open.length) throw new Error(`origin/${t.branch} has commits ${t.branch} doesn't, under open PR #${open[0]!.number}: merge or close that PR, or delete the remote branch`);
  log(`#${t.number}: origin/${t.branch} holds an earlier try (${remote.slice(0, 7)}) with no open PR; replacing it`);
  git(undefined, "push", "--quiet", "--force-with-lease=" + `${ref}:${remote}`, "-u", "origin", t.branch);
}

// Commits on the ticket's branch that its base doesn't have yet. Not just
// the latest run's commits: a pass interrupted between build and land (the
// loop restarted) leaves finished work on the branch, and the rerun has
// nothing new to commit. That work still needs reviewing and landing.
function unlanded(t: Ticket): number {
  return Number(git(undefined, "rev-list", "--count", `${t.epic ? t.epic.branch : "origin/main"}..${t.branch}`));
}

// ---------------------------------------------------------------------------
// One pass
// ---------------------------------------------------------------------------

const planSchema = z.object({ issues: z.array(z.object({ number: z.number() })) });

// The loop keeps up to AGENTS_MAX_PARALLEL tickets building at once, as a
// pool: each ticket is a job of its own, and when one lands its slot is
// refilled at once, instead of waiting for the slowest ticket of a batch.
// Epic checks run beside them, one per epic. A job never throws: it releases
// its ticket and notes a usage limit for the next pass to act on.
const running = new Map<number, Promise<void>>(); // ticket number → its job
const checking = new Map<number, Promise<void>>(); // epic number → its check
let limitReason: string | undefined;

// A finished job wakes the loop's wait, so a free slot is refilled at once.
let woken = false;
let wakeUp = () => {};
function wake() {
  woken = true;
  wakeUp();
}

function background(what: string, job: () => Promise<void>, done: () => void): Promise<void> {
  return job()
    .catch(async (error) => {
      const reason = String(error);
      if (isLimit(reason)) limitReason = reason;
      else await alert(`${what} failed: ${reason.slice(0, 300)}`);
    })
    .catch(() => {}) // even the alert failing must not reject
    .finally(() => {
      done();
      wake();
    });
}

// A pass talks to git and GitHub synchronously, which freezes every job beside
// it. The sandbox library's start-up limits (30 s for the worktree) keep
// counting meanwhile, so a sandbox started just before two minutes of GitHub
// calls "times out" without having run. The pass waits for a job it started to
// get its sandbox up, or to end, before it goes on.
const START_GRACE_MS = 180_000; // the worktree (30 s) and the copy into the sandbox (120 s), with room
async function letItStart(job: Promise<void> | undefined) {
  if (!job) return;
  let timer: NodeJS.Timeout | undefined;
  await Promise.race([job, new Promise<void>((done) => { timer = setTimeout(done, START_GRACE_MS); })]);
  clearTimeout(timer);
}

// A job that fails, or runs and changes nothing, would run again on the
// next pass, and the pass would count it as work: the loop never sleeps, and
// pays for a model run each time that goes nowhere. Instead the job backs off,
// doubling from AGENTS_RETRY_MINUTES up to STRIKE_MAX_MINUTES, and stops
// counting as work. You hear about it at the third strike. Progress clears it.
const STRIKE_ALERT = 3;
const STRIKE_MAX_MINUTES = 4 * 60;
const strikes = new Map<string, { count: number; until: number; what: string; why: string }>();
const benched = (key: string) => (strikes.get(key)?.until ?? 0) > Date.now();
// Minutes until the earliest backed-off job's next try (at least 1), or
// undefined with none waiting. A sleep never outlasts it: "next try in 5 min"
// must not become a 45-minute sleep.
function nextTryIn(): number | undefined {
  const next = Math.min(...[...strikes.values()].map((s) => s.until).filter((u) => u > Date.now()));
  return Number.isFinite(next) ? Math.max(1, Math.ceil((next - Date.now()) / 60_000)) : undefined;
}
const upToNextTry = (minutes: number) => Math.min(minutes, nextTryIn() ?? minutes);
const cleared = (key: string) => strikes.delete(key);
async function strike(key: string, what: string, why: string) {
  const count = (strikes.get(key)?.count ?? 0) + 1;
  const wait = Math.min(RETRY_MINUTES * 2 ** (count - 1), STRIKE_MAX_MINUTES);
  strikes.set(key, { count, until: Date.now() + wait * 60_000, what, why: why.slice(0, 300) });
  log(`${what}: ${why}; next try in ${wait} min (strike ${count})`);
  if (count === STRIKE_ALERT)
    await alert(`${what} failed or changed nothing ${count} times in a row (${why.slice(0, 300)}). The loop keeps trying, less often: next in ${wait} min, then up to every ${STRIKE_MAX_MINUTES / 60} h. Restarting the loop clears it.`);
}

type LoopState = "passing" | "building" | "asleep" | "limit" | "retrying";
function writeStatus(state: LoopState, minutes?: number) {
  if (DRY_RUN) return;
  try {
    writeFileSync(STATUS_FILE, JSON.stringify({
      pid: process.pid,
      at: new Date().toISOString(),
      state,
      until: minutes ? new Date(Date.now() + minutes * 60_000).toISOString() : undefined,
      lastPassAt,
      mode: MODE,
      scope: SCOPED ? { epics: [...new Set([...(SCOPE_EPICS ?? []), ...versionEpicsKnown])], tickets: [...(SCOPE_TICKETS ?? [])], areas: [...(SCOPE_AREAS ?? [])] } : undefined,
      building: [...inFlight].map((t) => t.number),
      checking: [...checking.keys()],
      unstarted,
      backoff: [...strikes].filter(([, v]) => v.until > Date.now())
        .map(([key, v]) => ({ key, count: v.count, until: new Date(v.until).toISOString(), what: v.what, why: v.why })),
    }, null, 2));
  } catch { /* best effort: only /why-sleeping reads it */ }
}
let lastPassAt: string | undefined;

async function pass(): Promise<number> {
  if (limitReason) {
    const reason = limitReason;
    limitReason = undefined;
    throw new Error(`usage limit: ${reason}`);
  }
  epicCache.clear();
  versionEpicsCache = undefined;
  suitesEpicsCache = undefined;
  epicBlockedCache.clear();
  lastPassAt = new Date().toISOString();
  writeStatus("passing");
  await slackAnswers();
  // Tickets first: their slots are the loop's throughput. What triage,
  // unblocking and planning make ready is picked up by the next pass, which
  // starts at once because they count as work.
  const started = stopRequested() ? 0 : await fill();
  let other = stopRequested() ? 0 : await verifyEpics();
  if (!stopRequested()) other += await mergeTicketPrs();
  if (!stopRequested()) keepEpicsFresh();
  if (!stopRequested()) other += await resolveEpicConflicts();
  if (!stopRequested()) other += await triage();
  if (!stopRequested()) other += await unblock();
  if (PLANNING && !stopRequested()) other += await planEpics();
  runCiOnBatches();
  changedQueue = other > 0;
  return started + other;
}
// The open epic that names this branch in its body, with its milestone.
function epicOnBranch(branch: string): { number: number; milestone: string } | undefined {
  const epic = ghJson<{ number: number; body: string; milestone: { title: string } | null }[]>(
    "issue", "list", "--state", "open", "--label", LABEL.epic, "--json", "number,body,milestone", "--limit", "100",
  ).find((e) => e.body.match(EPIC_BRANCH)?.[1] === branch);
  return epic?.milestone ? { number: epic.number, milestone: epic.milestone.title } : undefined;
}

// An epic branch whose last push carried [skip ci], with none of its tickets
// building any more and none left for agents: nothing else will push, so an
// empty commit runs CI once on the whole batch.
function runCiOnBatches() {
  if (CI) return; // local CI: the loop runs it on the finished epic, no push needed
  if (!existsSync(WORKTREES)) return;
  for (const block of git(undefined, "worktree", "list", "--porcelain").split("\n\n")) {
    const path = block.match(/^worktree (.+)$/m)?.[1];
    const branch = block.match(/^branch refs\/heads\/((?:epic|version)\/.+)$/m)?.[1];
    if (!path || !branch || !path.includes(`/${WORKTREES}/`)) continue;
    if ([...inFlight].some((t) => t.epic?.branch === branch)) continue; // the batch is still landing
    try {
      git(undefined, "fetch", "--quiet", "origin", branch);
      if (git(path, "rev-parse", "HEAD") !== git(undefined, "rev-parse", `origin/${branch}`)) continue; // not this loop's last push
      if (!git(path, "log", "-1", "--format=%B").includes(SKIP_CI)) continue;
      const epic = epicOnBranch(branch);
      if (epic && agentWorkLeft(epic).length) continue; // more of the epic is still to land
      git(path, "commit", "--quiet", "--allow-empty", "--no-verify", "-m", `Run CI on the batch landed on ${branch}`);
      git(path, "push", "--quiet", "origin", branch);
      log(`${branch}: the batch ended on a skipped push; pushed an empty commit so CI runs on it once`);
    } catch (error) {
      log(`couldn't run CI on ${branch}'s batch: ${String(error).slice(0, 200)}`);
    }
  }
}

// Whether the last pass may have made new tickets ready (triage, unblocking,
// planning, a check's gaps): then the next pass runs at once, even with
// every slot busy, instead of waiting for a ticket to land.
let changedQueue = false;

// Ready tickets the last pass left unstarted with slots free, and why. When
// the cause can pass (a claim lost to someone else), `retry` makes the loop
// look again after AGENTS_RETRY_MINUTES instead of sleeping the idle time.
let unstarted: { tickets: number[]; why: string[]; retry: boolean } = { tickets: [], why: [], retry: false };

// Start ready tickets in the free slots. Returns how many started.
async function fill(): Promise<number> {
  unstarted = { tickets: [], why: [], retry: false };
  let free = MAX_PARALLEL - running.size;
  if (free <= 0) return 0;
  const ready = readyTickets().filter((t) => !benched(`build#${t.number}`)); // unassigned only: running tickets are claimed
  if (!ready.length) return 0;
  if (MACHINE_MAX > 0) {
    const onMachine = sandboxesOnMachine();
    free = Math.min(free, MACHINE_MAX - onMachine);
    if (free <= 0) {
      const why = `this machine already runs ${onMachine} sandbox(es), every loop counted (AGENTS_MACHINE_MAX=${MACHINE_MAX})`;
      unstarted = { tickets: ready.map((t) => t.number), why: [why], retry: true };
      log(`started nothing; ${why}`);
      return 0;
    }
  }

  const busy = [...inFlight];
  // One ready ticket and nothing building: nothing to choose between.
  let picked = ready.length === 1 && !busy.length ? ready : await plan(ready, busy, free);
  // Nothing building means nothing to clash with: a planner that picks none
  // would leave the loop asleep beside ready work. Take the oldest instead.
  if (!picked.length && !busy.length) {
    log(`the planner picked none of ${ready.map((t) => `#${t.number}`).join(", ")}; starting the oldest, #${ready[0]!.number}`);
    picked = [ready[0]!];
  }
  const why = new Set<string>();
  const lost: number[] = [];

  const epicPaths = new Map<number, string | undefined>();
  let started = 0;
  for (const t of picked.slice(0, free)) {
    if (t.epic && !epicPaths.has(t.epic.number)) epicPaths.set(t.epic.number, prepareEpic(t.epic, { ticketNext: true }));
    const epicPath = t.epic ? epicPaths.get(t.epic.number) : undefined;
    if (t.epic && !epicPath) { why.add(`epic #${t.epic.number} is paused on a conflict with main`); continue; }
    if (stopRequested()) { why.add("a stop was asked for"); break; }
    if (!claim(t)) { lost.push(t.number); continue; }
    prepareBranch(t, epicPath);
    inFlight.add(t);
    running.set(t.number, background(`#${t.number}`, () => work(t, epicPath), () => {
      inFlight.delete(t);
      claimedAt.delete(t.number);
      running.delete(t.number);
    }));
    await letItStart(running.get(t.number));
    started++;
  }
  const others = busy.length ? ` (already building ${busy.map((t) => `#${t.number}`).join(", ")})` : "";
  const startedNow = [...inFlight].filter((t) => !busy.includes(t)).map((t) => t.number);
  if (lost.length) why.add(`someone else claimed ${lost.map((n) => `#${n}`).join(", ")} first`);
  const heldBack = ready.filter((t) => !picked.includes(t));
  if (heldBack.length && startedNow.length + busy.length < MAX_PARALLEL) why.add(`the planner held back ${heldBack.map((t) => `#${t.number}`).join(", ")}: they'd clash with work building`);
  unstarted = {
    tickets: ready.map((t) => t.number).filter((n) => !startedNow.includes(n)),
    why: [...why],
    retry: lost.length > 0 && !startedNow.length,
  };
  log(`started ${startedNow.length ? startedNow.map((n) => `#${n}`).join(", ") : "nothing"}${others}${why.size ? `; ${[...why].join("; ")}` : ""}`);
  return started;
}

// The planner picks, among the ready tickets, the ones that can be built
// beside each other and beside the tickets already building. It only reads
// tickets and code, so its sandbox skips the install and the services.
async function plan(ready: Ticket[], busy: Ticket[], free: number): Promise<Ticket[]> {
  const line = (t: Ticket) => `- #${t.number} (${t.kind}${t.epic ? `, epic #${t.epic.number}` : ""}): ${t.title}`;
  const run = await sandcastle.run({
    sandbox: container(),
    name: "planner",
    maxIterations: 1,
    agent: sandcastle.claudeCode(PLANNER),
    promptFile: "./.sandcastle/plan-prompt.md",
    promptArgs: {
      MAX_PARALLEL: String(free),
      TICKETS: ready.map(line).join("\n"),
      RUNNING: busy.length ? busy.map(line).join("\n") : "- none",
    },
    output: sandcastle.Output.object({ tag: "plan", schema: planSchema }),
  });
  return planSchema.parse(run.output).issues
    .map((p) => ready.find((t) => t.number === p.number))
    .filter((t): t is Ticket => !!t);
}

// One ticket, from build to landed (or handed to a person, when the agent
// made no commits and said why on the issue).
async function work(t: Ticket, epicPath?: string) {
  let commits: number;
  try {
    commits = await build(t);
  } catch (error) {
    freeBranch(t.branch); // a sandbox that died leaves its worktree; the branch and its commits stay
    release(t, String(error).slice(0, 300));
    if (isLimit(String(error))) limitReason = String(error);
    else await strike(`build#${t.number}`, `Building #${t.number}`, String(error));
    return;
  }
  try {
    if (await settle(t, commits, epicPath)) cleared(`build#${t.number}`);
    else await strike(`build#${t.number}`, `Landing #${t.number}`, "its work conflicts with the epic branch");
  } catch (error) {
    release(t, `after the build: ${String(error).slice(0, 300)}`);
    await strike(`build#${t.number}`, `Landing #${t.number}`, String(error));
    throw error;
  }
  syncTracker();
}

// A ticket its agent handed to a person, asked in Slack with the agent's
// "Needs you" line. Two-way Slack only: without it the hand-back stays on the
// issue, as before. In fast and supersonic mode the unblock step takes the
// ticket on the next pass and does its own asking.
async function askHandedBack(t: Ticket, labels: string[]) {
  const suite = t.kind === "suite"; // never the unblock step's: asked in every mode
  if (!TWO_WAY || (!suite && unblocks(t.epic ? t.epic.mode : modeOf(labels)))) return;
  const last = gh("issue", "view", String(t.number), "--json", "comments", "--jq", '.comments[-1].body // ""');
  const needs = last.match(/\*\*Needs you:?\*\*:?\s*([^\n]+)/)?.[1] ?? "the agent stopped without a fix; its last comment says why.";
  await ask(`Your answer needed on #${t.number} ${t.title}: ${needs.slice(0, 500)} ${issueUrl(t.number)}`, { n: t.number, suite });
}

// Whether the ticket moved on: landed, or handed to a person. A conflict with
// the epic branch sends it back to the queue, to be built again.
async function settle(t: Ticket, commits: number, epicPath?: string): Promise<boolean> {
  if (t.kind === "suite") return settleSuite(t, commits);
  if (!commits) {
    // No commits: a bug diagnosed for a person / not reproducible, or a
    // build the agent couldn't finish. The agent has commented; make sure a
    // person sees it.
    const labels = ghJson<string[]>("issue", "view", String(t.number), "--json", "labels", "--jq", "[.labels[].name]");
    if (labels.includes(whoLabel(t))) {
      gh("issue", "edit", String(t.number), "--remove-label", whoLabel(t), "--add-label", LABEL.human);
    }
    release(t, "no commits; handed to a person");
    await askHandedBack(t, labels);
    return true;
  }
  // A ticket that can't land (a push refused, gh down) is released with its
  // work kept on its branch, and alerted; the next pass lands it.
  return land(t, epicPath);
}

// A Run ticket lands nothing: the agent closed it (green), blocked it on the
// bugs it filed (red: it runs again once they close), or handed it to a
// person. An agent that did none of those is treated like a build with no
// commits. Its branch is only the code under test: dropped either way.
async function settleSuite(t: Ticket, commits: number): Promise<boolean> {
  if (commits) log(`#${t.number}: a suite run made ${commits} commit(s); dropped, a Run ticket changes nothing`);
  freeBranch(t.branch);
  tryGit(undefined, "branch", "-D", t.branch);
  const issue = ghJson<{ state: string; labels: { name: string }[] }>("issue", "view", String(t.number), "--json", "state,labels");
  const labels = issue.labels.map((l) => l.name);
  if (issue.state !== "OPEN") { log(`#${t.number}: suite green, closed by the agent`); return true; }
  const blocked = Number(gh("api", `repos/${repo}/issues/${t.number}`, "--jq", ".issue_dependencies_summary.blocked_by // 0"));
  if (blocked > 0) { release(t, `suite red; waits on the ${blocked} bug(s) it filed`); return true; }
  if (labels.includes(LABEL.human)) { release(t, "handed to a person by the agent"); await askHandedBack(t, labels); return true; }
  if (labels.includes(LABEL.build)) gh("issue", "edit", String(t.number), "--remove-label", LABEL.build, "--add-label", LABEL.human);
  release(t, "the run neither passed, failed nor asked; handed to a person");
  return true;
}

// A `runs-via: host` suite (test-suites/README.md) runs on the loop's own
// machine, not in a sandbox or in GitHub Actions: it needs what a sandbox
// lacks (an emulator, a device), and Actions minutes cost money, so its
// workflow (`confirm-via`) only confirms a green host run, once. The loop runs
// its command in a worktree of its own at the commit under test, one host
// suite at a time (they share the emulator, ports and databases), before the
// agent starts, and the agent reads the result from the prompt.
const HOST_WORKTREE = `${WORKTREES}/host-suite`;
let hostQueue: Promise<unknown> = Promise.resolve();
// A duration ("25m", "1h", "8h42m"; "30s" counts as a minute) in minutes;
// undefined when it says nothing usable.
function minutesOf(text: string): number | undefined {
  const h = text.match(/(\d+)\s*h/), m = text.match(/(\d+)\s*m/);
  if (h || m) return Number(h?.[1] ?? 0) * 60 + Number(m?.[1] ?? 0);
  return /\d\s*s/.test(text) ? 1 : undefined;
}
const durationOf = (minutes: number) => minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${minutes % 60 ? `${minutes % 60}m` : ""}`;
// A suite's `takes` in minutes; 30 when it says nothing usable.
const takesMinutes = (takes: string) => minutesOf(takes) ?? 30;
// Three times `takes`, between 30 minutes and 4 hours: a slow run isn't cut
// off, a hung one is.
const hostLimitMinutes = (takes: string) => Math.min(Math.max(takesMinutes(takes) * 3, 30), 240);
const NO_HOST_RUN = { HOST_EXIT: "", HOST_MINUTES: "", HOST_LOG: "", HOST_LOG_TAIL: "" };
function runOnHost(t: Ticket, suite: Suite, sha: string): Promise<Record<string, string>> {
  const job = hostQueue.then(async () => {
    if (!existsSync(HOST_WORKTREE)) git(undefined, "worktree", "add", "--detach", HOST_WORKTREE, sha);
    git(HOST_WORKTREE, "checkout", "--quiet", "--force", "--detach", sha);
    tryGit(HOST_WORKTREE, "clean", "-ffdq", "-e", "node_modules");
    const logPath = `.sandcastle/logs/host-suite-${t.number}-${sha.slice(0, 8)}.log`;
    const out = createWriteStream(logPath);
    const limit = hostLimitMinutes(suite.takes);
    log(`#${t.number}: running ${suite.name} on the host at ${sha.slice(0, 8)} (up to ${limit} min), log in ${logPath}`);
    const started = Date.now();
    const code = await new Promise<number>((resolve) => {
      const child = spawn("bash", ["-lc", `${hostInstall} && ${suite.command}`], {
        cwd: HOST_WORKTREE, detached: true, stdio: ["ignore", "pipe", "pipe"],
      });
      child.stdout.pipe(out, { end: false });
      child.stderr.pipe(out, { end: false });
      const timer = setTimeout(() => {
        out.write(`\n[host-suite] timed out after ${limit} min; killed\n`);
        try { process.kill(-child.pid!, "SIGTERM"); } catch { /* already gone */ }
      }, limit * 60_000);
      child.on("close", (c) => { clearTimeout(timer); resolve(c ?? 1); });
      child.on("error", (e) => { clearTimeout(timer); out.write(`\n[host-suite] ${e}\n`); resolve(1); });
    });
    await new Promise<void>((resolve) => out.end(resolve));
    const minutes = Math.round((Date.now() - started) / 60_000);
    log(`#${t.number}: ${suite.name} on the host exited ${code} after ${minutes} min`);
    const tail = readFileSync(logPath, "utf8").split("\n").slice(-300).join("\n").slice(-40_000);
    return { HOST_EXIT: String(code), HOST_MINUTES: String(minutes), HOST_LOG: logPath, HOST_LOG_TAIL: tail };
  });
  hostQueue = job.catch(() => {});
  return job;
}

const designSchema = z.object({
  shots: z.number(),
  findings: z.array(z.object({
    screen: z.string(),
    severity: z.enum(["must", "should"]),
    // The ticket's own, or seen elsewhere; a critic that leaves it out, or a
    // record from before the split, means the ticket's own.
    scope: z.enum(["ticket", "elsewhere"]).catch("ticket"),
    owner: z.number().int().positive().nullish().catch(undefined), // the open ticket an `elsewhere` finding belongs to
    issue: z.string(),
    fix: z.string(),
  })),
  summary: z.string(),
});
type DesignReview = z.infer<typeof designSchema>;
type Finding = DesignReview["findings"][number];
const ownFinding = (f: Finding) => f.scope !== "elsewhere";
// What holds a ticket: a must-fix of its own.
const blocking = (f: Finding) => f.severity === "must" && ownFinding(f);
// The critic's last <design> tag, or nothing when it gave none that parses.
function designVerdict(stdout: string): DesignReview | undefined {
  const raw = [...stdout.matchAll(/<design>([\s\S]*?)<\/design>/g)].at(-1)?.[1]?.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n\s*```$/, "$1");
  try {
    return designSchema.parse(JSON.parse(raw ?? ""));
  } catch {
    return undefined;
  }
}
const findingsMd = (findings: Finding[]) =>
  findings.map((f, i) => `${i + 1}. **${f.severity}** · ${f.screen}\n   - What: ${f.issue}\n   - Fix: ${f.fix}`).join("\n");

// The round's pictures, from the sandbox's /tmp to DESIGN_SHOTS on the host:
// as one archive on stdout, which works whether or not the worktree is
// mounted. Returns the host folder, or nothing when there were none; a failed
// copy never holds the ticket up.
async function keepPictures(box: sandcastle.Sandbox, t: Ticket, round: number): Promise<string | undefined> {
  const from = `/tmp/design-${t.number}/round-${round}`;
  const to = `${DESIGN_SHOTS}/${t.number}/round-${round}`;
  try {
    const out = await box.exec(`[ -d ${from} ] && tar -czf - -C ${from} . | base64 | tr -d '\\n'`);
    if (out.exitCode !== 0 || !out.stdout.trim()) return undefined;
    mkdirSync(to, { recursive: true });
    if (!existsSync(`${DESIGN_SHOTS}/.gitignore`)) writeFileSync(`${DESIGN_SHOTS}/.gitignore`, "*\n");
    execFileSync("tar", ["-xzf", "-", "-C", to], { input: Buffer.from(out.stdout.trim(), "base64"), stdio: ["pipe", "ignore", "pipe"] });
    return to;
  } catch (error) {
    log(`#${t.number}: round ${round}'s pictures weren't copied out: ${String(error).slice(0, 200)}`);
    return undefined;
  }
}

// "handed back" is an older loop's: this one lands such a ticket as "unchecked".
type DesignStatus = "passed" | "fixing" | "unchecked" | "handed back" | "not reviewed";
// `head` is the branch's commit when the record was written: where a re-check
// that picks the ticket up later diffs from.
type DesignRecord = { number: number; title: string; round: number; status: DesignStatus; summary: string; findings: Finding[]; at: string; head?: string };
const roundsIn = (dir: string) =>
  readdirSync(dir).map((d) => Number(d.match(/^round-(\d+)$/)?.[1])).filter(Boolean).sort((a, b) => a - b);
const escHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

// Where a ticket's design review stands, written beside its pictures, and the
// page rebuilt. Like the pictures, it never holds the ticket up.
function recordDesign(t: Ticket, round: number, status: DesignStatus, review?: DesignReview, summary = review?.summary ?? "", head?: string) {
  try {
    const dir = `${DESIGN_SHOTS}/${t.number}`;
    mkdirSync(dir, { recursive: true });
    if (!existsSync(`${DESIGN_SHOTS}/.gitignore`)) writeFileSync(`${DESIGN_SHOTS}/.gitignore`, "*\n");
    const record: DesignRecord = { number: t.number, title: t.title, round, status, summary, findings: review?.findings ?? [], at: new Date().toISOString(), ...(head ? { head } : {}) };
    writeFileSync(`${dir}/review.json`, JSON.stringify(record, null, 2));
    // Round 1 holds every screen; a re-check only the ones it photographed again.
    if (status === "passed") for (const k of roundsIn(dir)) if (k > 1 && k < round) rmSync(`${dir}/round-${k}`, { recursive: true, force: true });
    writeDesignPage();
  } catch (error) {
    log(`#${t.number}: design review page not updated: ${String(error).slice(0, 200)}`);
  }
}

// One self-contained page: each ticket's verdict, findings and pictures,
// latest first. Images are linked by relative path.
function writeDesignPage() {
  const records = readdirSync(DESIGN_SHOTS).filter((d) => /^\d+$/.test(d)).flatMap((d) => {
    try { return [JSON.parse(readFileSync(`${DESIGN_SHOTS}/${d}/review.json`, "utf8")) as DesignRecord]; } catch { return []; }
  }).sort((a, b) => b.at.localeCompare(a.at));
  const figures = (n: number, k: number) => readdirSync(`${DESIGN_SHOTS}/${n}/round-${k}`).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort()
    .map((f) => `<figure><a href="${n}/round-${k}/${escHtml(f)}"><img loading="lazy" src="${n}/round-${k}/${escHtml(f)}" alt="${escHtml(f)}"></a><figcaption>${escHtml(f.replace(/\.[a-z]+$/i, "").split(".").join(" · "))}</figcaption></figure>`).join("");
  const sections = records.map((r) => {
    const ks = roundsIn(`${DESIGN_SHOTS}/${r.number}`);
    const last = ks.at(-1);
    const mine = r.findings.filter(ownFinding);
    const must = mine.filter(blocking).length;
    const parked = r.findings.length - mine.length;
    const list = r.findings.map((f) => `<li class="${ownFinding(f) ? f.severity : "should"}"><b>${ownFinding(f) ? f.severity : `elsewhere${f.owner ? ` (#${f.owner})` : ""}`}</b> ${escHtml(f.screen)}: ${escHtml(f.issue)} <span>Fix: ${escHtml(f.fix)}</span></li>`).join("");
    const earlier = ks.slice(0, -1).map((k) => `<details><summary>Round ${k}</summary><div class="grid">${figures(r.number, k)}</div></details>`).join("");
    return `<section id="t${r.number}"><h2><a href="${issueUrl(r.number)}">#${r.number}</a> ${escHtml(r.title)}</h2><p class="meta"><span class="${r.status === "passed" ? "ok" : "bad"}">${r.status}</span> · round ${r.round}${r.findings.length ? ` · ${must} must, ${mine.length - must} should${parked ? `, ${parked} elsewhere` : ""}` : ""} · ${r.at.slice(0, 16).replace("T", " ")} UTC</p>${r.summary ? `<p>${escHtml(r.summary)}</p>` : ""}${list ? `<ul class="findings">${list}</ul>` : ""}<div class="grid">${last ? figures(r.number, last) : "<p>No pictures.</p>"}</div>${earlier}</section>`;
  }).join("\n");
  writeFileSync(DESIGN_PAGE, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Design reviews</title><style>
:root{color-scheme:light dark;--bg:#f6f6f4;--fg:#1c1c1a;--mut:#666;--line:#ddd;--card:#fff;--bad:#b3323f;--ok:#0c7a5c}
@media(prefers-color-scheme:dark){:root{--bg:#121212;--fg:#eee;--mut:#9a9a9a;--line:#333;--card:#1c1c1c;--bad:#f08a95;--ok:#4fd8a8}}
body{margin:0;padding:24px 16px 64px;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}
main{max-width:1280px;margin:0 auto}h1{font-size:24px;margin:0 0 4px}h2{font-size:18px;margin:0}a{color:inherit}
section{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;margin-top:20px}
.meta{color:var(--mut);margin:2px 0 10px}.bad{color:var(--bad);font-weight:600}.ok{color:var(--ok);font-weight:600}
.findings{padding-left:18px}.findings li{margin-bottom:6px}.findings span{display:block;color:var(--mut)}.must b{color:var(--bad)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin-top:12px}details{margin-top:12px}
figure{margin:0}img{width:100%;border:1px solid var(--line);border-radius:6px;display:block}figcaption{font-size:12px;color:var(--mut);margin-top:4px}
</style></head><body><main><h1>Design reviews</h1><p class="meta">${escHtml(repo)} · the agent loop's design rounds, latest first</p>${sections || "<p>No reviews yet.</p>"}</main></body></html>`);
}

// At the loop's start: the folders of tickets closed for DESIGN_KEEP_DAYS go.
// A ticket still open, however long it waits on you, keeps its pictures.
function pruneDesignShots() {
  if (!existsSync(DESIGN_SHOTS)) return;
  let removed = 0;
  for (const d of readdirSync(DESIGN_SHOTS).filter((n) => /^\d+$/.test(n))) {
    try {
      const i = ghJson<{ state: string; closedAt: string | null }>("issue", "view", d, "--json", "state,closedAt");
      if (i.state === "OPEN" || !i.closedAt || Date.now() - Date.parse(i.closedAt) < DESIGN_KEEP_DAYS * 86_400_000) continue;
      rmSync(`${DESIGN_SHOTS}/${d}`, { recursive: true, force: true });
      removed++;
    } catch { /* not found, or gh down: keep it */ }
  }
  if (removed) { writeDesignPage(); log(`design pictures of ${removed} closed ticket(s) removed`); }
}

function changesScreens(t: Ticket): boolean {
  if ((t.kind === "bug" ? DESIGN_ROUNDS_BUG : DESIGN_ROUNDS) < 1 || t.kind === "suite" || !tryGit(undefined, "cat-file", "-e", `${t.branch}:DESIGN.md`)) return false;
  const files = git(undefined, "diff", "--name-only", `${t.epic ? t.epic.branch : "origin/main"}...${t.branch}`).split("\n").filter(Boolean);
  return files.some((f) => DESIGN_FILES.some((g) => matchesGlob(f, g)) && !NOT_SCREENS.some((g) => matchesGlob(f, g)));
}

// The epic's other open tickets: what the critic checks a finding against
// before calling it this ticket's, and where an `elsewhere` finding can go.
function siblingsOf(t: Ticket): Map<number, string> {
  if (!t.epic) return new Map();
  try {
    const open = ghJson<{ number: number; title: string }[]>("issue", "list", "--state", "open", "--milestone", t.epic.milestone, "--json", "number,title", "--limit", "100");
    return new Map(open.filter((i) => i.number !== t.number && i.number !== t.epic!.number).map((i) => [i.number, i.title]));
  } catch {
    return new Map();
  }
}

// Where a ticket's rounds stopped short of a verdict: handed back with
// must-fix findings open, or cut off while fixing them (a loop restart). The
// rounds pick up from there with a re-check. Nothing when this machine has no
// such record, or the branch no longer holds the commit it was written at (it
// was rebuilt from scratch): the ticket then gets a review, as a new one does.
function designResume(t: Ticket): { round: number; status: DesignStatus; findings: Finding[]; head: string } | undefined {
  try {
    const r = JSON.parse(readFileSync(`${DESIGN_SHOTS}/${t.number}/review.json`, "utf8")) as DesignRecord;
    const findings = r.findings.filter(blocking);
    if ((r.status !== "handed back" && r.status !== "fixing") || !r.head || !findings.length) return undefined;
    if (!tryGit(undefined, "merge-base", "--is-ancestor", r.head, t.branch)) return undefined;
    return { round: r.round, status: r.status, findings, head: r.head };
  } catch {
    return undefined;
  }
}

// Findings the critic saw outside the ticket, sent where they'll be acted on
// and never fixed here: on the open ticket that owns the screen when the
// critic named one, else on the epic for /verify-epic (on the ticket itself
// when it has no epic). Each finding once per ticket run; a failed comment
// never holds the ticket up.
function routeElsewhere(t: Ticket, findings: Finding[], siblings: Map<number, string>, routed: Set<string>) {
  const fresh = findings.filter((f) => {
    const key = `${f.screen}\n${f.issue}`;
    if (routed.has(key)) return false;
    routed.add(key);
    return true;
  });
  if (!fresh.length) return;
  try {
    const owned = new Map<number, Finding[]>();
    const rest: Finding[] = [];
    for (const f of fresh) {
      if (f.owner && siblings.has(f.owner)) owned.set(f.owner, [...(owned.get(f.owner) ?? []), f]);
      else rest.push(f);
    }
    for (const [n, list] of owned) {
      comment(n, `## Design findings from #${t.number}'s review\n\nThe design critic saw these while reviewing #${t.number} (${t.title}). They are on screens this ticket owns, so they were left for it:\n\n${findingsMd(list)}`);
    }
    if (rest.length) {
      const where = t.epic
        ? "They were not fixed there. `/verify-epic` checks each one on the finished epic and files what still shows."
        : "They were not fixed here: file the ones worth doing.";
      comment(t.epic?.number ?? t.number, `## Design findings outside #${t.number}\n\nThe design critic saw these while reviewing #${t.number} (${t.title}), on screens or in behaviour that ticket didn't ask for and didn't change. ${where}\n\n${findingsMd(rest)}\n\n${DESIGN_ELSEWHERE}`);
    }
    log(`#${t.number}: ${fresh.length} design finding(s) outside the ticket: ${owned.size ? `${fresh.length - rest.length} to ${[...owned.keys()].map((n) => `#${n}`).join(", ")}` : ""}${owned.size && rest.length ? ", " : ""}${rest.length ? `${rest.length} to ${t.epic ? `epic #${t.epic.number}` : "the ticket"}` : ""}`);
  } catch (error) {
    log(`#${t.number}: findings outside the ticket weren't posted: ${String(error).slice(0, 200)}`);
  }
}

// Must-fix findings still open when their ticket lands, left for the epic's
// check: listed on the epic for /verify-epic like the ones seen elsewhere
// (on the ticket itself when it has no epic: its PR is reviewed by a person).
function leaveForVerify(t: Ticket, open: Finding[], state: string) {
  try {
    const where = t.epic
      ? "`/verify-epic` checks each one on the finished epic and files what still shows as a bug."
      : "Look at them in this ticket's PR.";
    comment(t.epic?.number ?? t.number, `## Design findings to check from #${t.number}\n\n#${t.number} (${t.title}) landed with these must-fix findings ${state}. ${where}\n\n${findingsMd(open)}\n\n${DESIGN_ELSEWHERE}`);
  } catch (error) {
    log(`#${t.number}: its open design findings weren't posted: ${String(error).slice(0, 200)}`);
  }
}

// The design rounds of one built ticket, in its sandbox. They never hand the
// ticket to a person: it goes on to the code review passed, not photographed
// (the app wouldn't run in the sandbox), or with must-fix findings still open
// after the last round, fixed once more and left for verify-epic. Each is
// said on the issue.
async function designRounds(box: sandcastle.Sandbox, t: Ticket): Promise<void> {
  if (!changesScreens(t)) return;
  const base = t.epic ? `origin/${t.epic.branch}` : "origin/main";
  const siblings = siblingsOf(t);
  const args = { ISSUE: String(t.number), TITLE: t.title, BRANCH: t.branch, BASE: base };
  const critics = { ...args, SIBLINGS: siblings.size ? [...siblings].map(([n, title]) => `- #${n} ${title}`).join("\n") : "None." };
  // The branch's commit inside the sandbox, or "" when it can't be read.
  const head = async () => {
    try {
      const out = await box.exec("git rev-parse HEAD");
      return out.exitCode === 0 ? out.stdout.trim() : "";
    } catch {
      return "";
    }
  };
  const resume = designResume(t);
  let open: Finding[] = resume?.findings ?? [];
  let since = resume?.head ?? "";
  const first = resume ? resume.round + 1 : 1;
  // A ticket an older loop handed back gets its re-checks again; one a restart
  // cut short gets what was left of them, and one at least.
  const rounds = t.kind === "bug" ? DESIGN_ROUNDS_BUG : DESIGN_ROUNDS;
  const last = !resume ? rounds : resume.status === "handed back" ? resume.round + Math.max(1, rounds - 1) : Math.max(rounds, first);
  if (resume) log(`#${t.number}: design picks up at round ${first} with a re-check of ${open.length} must-fix finding(s) (${resume.status} at round ${resume.round})`);
  const routed = new Set<string>();
  const fix = (round: number, findings: Finding[]) => timed(`#${t.number} design fix ${round}`, () => box.run({
    name: `#${t.number} design fix ${round}`,
    maxIterations: 20,
    agent: sandcastle.claudeCode(WORKER),
    promptFile: "./.sandcastle/design-fix-prompt.md",
    promptArgs: { ...args, ROUND: String(round), FINDINGS: findingsMd(findings) },
  }));
  for (let round = first; round <= last; round++) {
    const recheck = open.length > 0;
    const dir = `/tmp/design-${t.number}/round-${round}`;
    const critic = await timed(`#${t.number} design ${round}${recheck ? " (re-check)" : ""}`, () => box.run({
      name: `#${t.number} design ${round}`,
      maxIterations: 1,
      agent: sandcastle.claudeCode(PLANNER), // judging pictures is the planner's kind of work; the fixes are the worker's
      promptFile: recheck ? "./.sandcastle/design-recheck-prompt.md" : "./.sandcastle/design-review-prompt.md",
      promptArgs: recheck
        ? { ...critics, ROUND: String(round), DIR: dir, PREVIOUS: findingsMd(open), SINCE: since || base }
        : { ...critics, ROUND: String(round), DIR: dir },
    }));
    const review = designVerdict(critic.stdout);
    const kept = await keepPictures(box, t, round);
    const pictures = kept ? `\n\nThe pictures are on the machine that ran the loop: open \`${DESIGN_PAGE}\` (this ticket's are in \`${kept}/\`).` : "";
    if (!review?.shots) {
      const why = review?.summary ?? "the design critic gave no verdict";
      if (open.length) {
        recordDesign(t, round, "unchecked", { shots: 0, findings: open, summary: `Round ${round} couldn't photograph the screens (${why}); these findings from round ${round - 1} were fixed but not re-checked.` });
        leaveForVerify(t, open, `fixed but never re-checked: round ${round} couldn't photograph the screens (${why})`);
        comment(t.number, `## Design review\n\n**Lands with ${open.length} must-fix finding(s) fixed but not re-checked**: round ${round} couldn't photograph the screens (${why}). ${t.epic ? `They are listed on epic #${t.epic.number}, and the epic's verify step checks each one.` : "They are listed below."}\n\n${findingsMd(open)}`);
        log(`#${t.number}: design round ${round} not photographed; ${open.length} must-fix finding(s) left for verify-epic`);
        return;
      }
      recordDesign(t, round, "not reviewed", undefined, why);
      comment(t.number, `## Design review\n\nThe screens were **not reviewed**: ${why}. The ticket lands on its code review alone; the epic's verify step looks at its screens.`);
      log(`#${t.number}: design not reviewed: ${why.slice(0, 200)}`);
      return;
    }
    const mine = review.findings.filter(ownFinding);
    const parked = review.findings.length - mine.length;
    routeElsewhere(t, review.findings.filter((f) => !ownFinding(f)), siblings, routed);
    open = mine.filter(blocking);
    const rest = mine.length - open.length;
    const aside = parked ? ` ${parked} finding(s) outside this ticket went to ${t.epic ? `the ticket that owns them or epic #${t.epic.number}` : "a comment below"}, and don't hold it.` : "";
    if (!open.length) {
      recordDesign(t, round, "passed", review);
      comment(t.number, `## Design review\n\n**Passed** in round ${round}, on ${review.shots} screenshot(s)${rest ? `, with ${rest} smaller finding(s) left` : ""}. ${review.summary}${aside}${rest ? `\n\n${findingsMd(mine)}` : ""}${pictures}`);
      log(`#${t.number}: design passed in round ${round}`);
      return;
    }
    if (round === last) {
      // Every finding names its fix: one more fix run, then the ticket lands
      // and the epic's check judges the result, instead of a person being
      // asked "what to do" about a fix that is already written down.
      await fix(round, mine);
      recordDesign(t, round, "unchecked", review);
      leaveForVerify(t, open, `fixed once more after round ${round}, the last, and not re-checked`);
      comment(t.number, `## Design review\n\n**Lands with ${open.length} must-fix finding(s) fixed once more but not re-checked**, after ${round} round(s) on ${review.shots} screenshot(s). ${review.summary}${aside} ${t.epic ? `They are listed on epic #${t.epic.number}, and the epic's verify step checks each one.` : ""}\n\n${findingsMd(mine)}${pictures}`);
      log(`#${t.number}: design round ${round}, the last: ${open.length} must still open; fixed once more and left for verify-epic`);
      return;
    }
    since = await head();
    recordDesign(t, round, "fixing", review, undefined, since);
    log(`#${t.number}: design round ${round}${recheck ? " (re-check)" : ""}: ${open.length} must, ${rest} should${parked ? `, ${parked} elsewhere` : ""}; fixing`);
    await fix(round, mine);
  }
}

async function build(t: Ticket): Promise<number> {
  // A Run ticket tests the branch it was cut from: the epic's, or main.
  const base = t.epic ? t.epic.branch : "main";
  const sha = t.kind === "suite" ? git(undefined, "rev-parse", `origin/${base}`) : "";
  const suite = t.kind === "suite" ? suitesAt(`origin/${base}`).find((s) => t.title === `Run ${s.name}`) : undefined;
  const hostArgs = suite?.runsVia === "host" ? await runOnHost(t, suite, sha) : NO_HOST_RUN;
  const box = await sandcastle.createSandbox({ branch: t.branch, sandbox: container(t.branch), hooks });
  try {
    const suiteArgs = t.kind === "suite"
      ? { BASE: `origin/${base}`, REF: base, SHA: sha, REPO: repo, CONFIRM_VIA: suite?.confirmVia ?? "", ...hostArgs }
      : {};
    const retried = t.kind !== "suite" && RETRY_WORKER && (strikes.get(`build#${t.number}`)?.count ?? 0) > 0;
    if (retried) log(`#${t.number}: its last try failed, so this one runs on ${RETRY_WORKER} (AGENTS_RETRY_MODEL)`);
    const built = await timed(`#${t.number} ${t.kind === "suite" ? "suite run" : t.kind}`, () => box.run({
      name: `#${t.number}`,
      maxIterations: 100,
      agent: sandcastle.claudeCode(retried ? RETRY_WORKER! : WORKER),
      promptFile: t.kind === "bug" ? "./.sandcastle/bug-prompt.md" : t.kind === "suite" ? "./.sandcastle/suite-prompt.md" : "./.sandcastle/implement-prompt.md",
      promptArgs: { ISSUE: String(t.number), TITLE: t.title, BRANCH: t.branch, ...suiteArgs },
    }));
    // The sandbox failed, not the ticket: thrown, so the job backs off and is
    // tried again (work() releases the ticket; its commits stay on its branch).
    const broken = sandboxFailure(built.stdout);
    if (broken && (t.kind === "suite" || !unlanded(t))) throw new Error(`the sandbox couldn't do the work: ${broken}`);
    if (t.kind === "suite" || !unlanded(t)) return unlanded(t); // a run has nothing to review
    await designRounds(box, t);
    await timed(`#${t.number} review`, () => box.run({
      name: `#${t.number} review`,
      maxIterations: 1,
      agent: sandcastle.claudeCode(WORKER),
      promptFile: "./.sandcastle/review-prompt.md",
      promptArgs: { ISSUE: String(t.number), BRANCH: t.branch, BASE: t.epic ? `origin/${t.epic.branch}` : "origin/main" },
    }));
    await checkBeforeLanding(box, t);
    return unlanded(t);
  } finally {
    await box.close();
  }
}

// Whether a tool's output names one of these files. Tools run per package print
// paths from the package's folder, so a file counts by its path without its
// first folders too, down to its last two parts; a file at the root by its name.
function namesAny(output: string, files: string[]): boolean {
  const text = plain(output);
  return files.some((f) => {
    const parts = f.split("/");
    return text.includes(parts.length > 3 ? parts.slice(-2).join("/") : parts.at(-1)!);
  });
}

// AGENTS_CHECK, run by the loop in the ticket's sandbox once the review is
// done. Red: one fix run gets the output, and the check runs again. Still
// red: said on the issue, and the ticket lands (CI is the judge from there);
// holding it would trade a red CI run for a ticket waiting on a person.
async function checkBeforeLanding(box: sandcastle.Sandbox, t: Ticket) {
  if (!CHECK) return;
  const run = async () => {
    try {
      const out = await box.exec(`if [ -f .sandcastle/sandbox-env ]; then . .sandcastle/sandbox-env; fi; timeout 900 sh -c '${CHECK.replaceAll("'", `'\\''`)}' 2>&1`);
      return { ok: out.exitCode === 0, tail: out.stdout.split("\n").slice(-60).join("\n"), all: out.stdout };
    } catch (error) {
      return { ok: false, tail: String(error).slice(0, 2000), all: "" };
    }
  };
  let result = await run();
  if (result.ok) return;
  // Red without naming a file this branch changed: the failure was there before
  // (generated files, another ticket's leftovers), and a fix run told to leave
  // other files alone can only come back with it still red.
  const files = git(undefined, "diff", "--name-only", `${t.epic ? `origin/${t.epic.branch}` : "origin/main"}...${t.branch}`).split("\n").filter(Boolean);
  if (result.all.trim() && !namesAny(result.all, files)) {
    comment(t.number, `## Check before landing\n\n\`${CHECK}\` is red, but on no file this ticket changed, so no fix run was started and the ticket lands. Its last lines:\n\n\`\`\`\n${result.tail.slice(-3000)}\n\`\`\``);
    log(`#${t.number}: \`${CHECK}\` is red, on no file this ticket changed; landing without a fix run`);
    return;
  }
  log(`#${t.number}: \`${CHECK}\` is red after the review; one fix run`);
  await timed(`#${t.number} check fix`, () => box.run({
    name: `#${t.number} check fix`,
    maxIterations: 1,
    agent: sandcastle.claudeCode(WORKER),
    prompt: `# TASK\n\nThe project's check, \`${CHECK}\`, fails on branch \`${t.branch}\` (issue #${t.number}), which is about to land. Its last lines:\n\n\`\`\`\n${result.tail}\n\`\`\`\n\nMake the check green by fixing what it reports, preserving behaviour. Keep to what it reports in the files this branch changed (\`git diff --name-only ${t.epic ? `origin/${t.epic.branch}` : "origin/main"}...${t.branch}\`); a failure in a file the branch didn't touch is left alone and said in your last message. Run the check again (\`timeout 900 ${CHECK}\`), in the foreground, until it passes or only such failures are left. Commit to \`${t.branch}\`. Don't push, merge other branches, open PRs or touch the issue.\n\nWhen the project has a \`.sandcastle/sandbox-env\`, \`source\` it first. Stop every process you started.\n\nOnce done, output <promise>COMPLETE</promise>.`,
  }));
  result = await run();
  if (result.ok) return;
  comment(t.number, `## Check before landing\n\n\`${CHECK}\` was still red after a fix run. The ticket landed anyway: the epic's CI run is the judge from here. Its last lines:\n\n\`\`\`\n${result.tail.slice(-3000)}\n\`\`\``);
  log(`#${t.number}: \`${CHECK}\` still red after a fix run; landing anyway`);
}

async function land(t: Ticket, epicPath?: string): Promise<boolean> {
  if (t.epic && epicPath) {
    // More of the epic coming after this one: a ticket building beside it, or
    // any other ticket of the epic still for agents.
    const building = [...inFlight].some((o) => o !== t && o.epic?.number === t.epic!.number);
    const more = epicPrOpen(t.epic) && (building || agentWorkLeft(t.epic, t.number).length > 0);
    // With local CI the landing is always a merge commit, so the branch's head says [skip ci].
    const message = CI || more ? ["--no-ff", "-m", `Merge ${t.branch} into ${t.epic.branch} ${SKIP_CI}`] : ["--no-edit"];
    if (!tryGit(epicPath, "merge", ...message, "--quiet", t.branch)) {
      tryGit(epicPath, "merge", "--abort");
      // Built and reviewed work that conflicts only because other tickets
      // landed meanwhile: an agent merges the epic into the ticket's branch
      // and resolves it. Rebuilding from scratch is the fallback, not the
      // first move: it repeats hours of build and review.
      const resolved = await mergeEpicIntoTicket(t, epicPath);
      if (resolved && tryGit(epicPath, "merge", ...message, "--quiet", t.branch)) {
        log(`#${t.number}: conflicts with ${t.epic.branch} resolved by an agent`);
      } else {
        // Only a conflict sends the ticket back to be rebuilt. A merge that
        // fails some other way after the agent resolved it (the epic's
        // worktree broken, say) keeps the branch, built and reviewed, for the
        // next try.
        const conflicted = unmergedFiles(epicPath);
        tryGit(epicPath, "merge", "--abort");
        if (resolved && !conflicted) throw new Error(`merging ${t.branch} into ${t.epic.branch} failed after an agent resolved its conflicts, and not on a conflict; ${t.branch} is kept`);
        comment(t.number, `The work on \`${t.branch}\` conflicts with \`${t.epic.branch}\` and an agent couldn't resolve it; the loop will rebuild it on top of the latest epic branch.`);
        // The sandbox's worktree still holds the branch, and git won't delete a
        // branch checked out in a worktree: free it first, or the stale branch
        // survives and every retry rebuilds on it and conflicts again.
        freeBranch(t.branch);
        git(undefined, "branch", "-D", t.branch);
        release(t, "merge conflict with the epic branch");
        return false;
      }
    }
    git(epicPath, "push", "--quiet", "origin", t.epic.branch);
    const sha = git(epicPath, "rev-parse", "--short", "HEAD");
    gh("issue", "close", String(t.number), "--comment",
      `> *This was generated by AI in the agent loop.*\n\nLanded on \`${t.epic.branch}\` in ${sha}. It ships with the epic's PR (#${t.epic.number}).`);
    freeBranch(t.branch); // the sandbox's worktree still holds the branch, and git won't delete it
    git(undefined, "branch", "-D", t.branch);
    log(`#${t.number} landed on ${t.epic.branch}${more ? "; CI waits for the epic's other tickets" : ""}`);
    return true;
  }
  pushTicketBranch(t);
  const url = gh("pr", "create", "--base", "main", "--head", t.branch, "--title", t.title, "--body",
    `Fixes #${t.number}\n\n> *This was generated by AI in the agent loop.* See the issue for the reasoning and evidence.`);
  gh("issue", "edit", String(t.number), "--remove-label", whoLabel(t), "--add-label", LABEL.review);
  log(`#${t.number} → ${url}`);
  return true;
}

// The epic branch merged into the ticket's branch, its conflicts resolved by
// an agent: the WIP merge (markers committed) goes to a sandbox that can carry
// a merge commit; the resolved tree then becomes one clean merge commit
// (parents: the ticket's tip and the epic's) replacing the WIP history. True
// when the branch now merges the epic in; false leaves the branch as it was,
// for the caller to rebuild the ticket.
async function mergeEpicIntoTicket(t: Ticket, epicPath: string): Promise<boolean> {
  const epic = t.epic!;
  const epicTip = git(epicPath, "rev-parse", "HEAD");
  const ticketTip = git(undefined, "rev-parse", t.branch);
  const scratch = `${WORKTREES}/${t.branch.replaceAll("/", "-")}-conflicts`;
  freeBranch(t.branch); // the sandbox's worktree still holds the branch
  git(undefined, "worktree", "add", "--quiet", scratch, t.branch);
  let files: string;
  try {
    tryGit(scratch, "merge", "--no-edit", "--quiet", epicTip);
    files = git(scratch, "diff", "--name-only", "--diff-filter=U");
    git(scratch, "add", "-A");
    git(scratch, "commit", "--quiet", "--no-verify", "-m", `WIP: merge ${epic.branch} into ${t.branch}, conflicts unresolved`);
  } finally {
    tryGit(undefined, "worktree", "remove", "--force", scratch);
  }
  log(`#${t.number}: resolving conflicts with ${epic.branch} (${files.split("\n").length} files)`);
  let commits = 0;
  try {
    const box = await sandcastle.createSandbox({ branch: t.branch, sandbox: container(t.branch, { merges: true }), hooks: mergeHooks });
    try {
      const done = await box.run({
        name: `#${t.number} conflicts`,
        maxIterations: 20,
        agent: sandcastle.claudeCode(WORKER),
        promptFile: "./.sandcastle/ticket-conflicts-prompt.md",
        promptArgs: { ISSUE: String(t.number), BRANCH: t.branch, EPIC: String(epic.number), EPIC_BRANCH: epic.branch, FILES: files },
      });
      commits = done.commits.length;
    } finally {
      await box.close();
    }
  } catch (error) {
    if (isLimit(String(error))) throw error;
    log(`#${t.number}: resolving conflicts failed: ${String(error).slice(0, 300)}`);
  }
  const markers = tryGit(undefined, "grep", "-q", "-E", "^(<<<<<<<|>>>>>>>)( |$)", t.branch);
  if (!commits || markers) {
    freeBranch(t.branch);
    git(undefined, "branch", "-f", t.branch, ticketTip);
    return false;
  }
  const tree = git(undefined, "rev-parse", `${t.branch}^{tree}`);
  const merge = git(undefined, "commit-tree", tree, "-p", ticketTip, "-p", epicTip, "-m",
    `Merge ${epic.branch} into ${t.branch}\n\nConflicts resolved by the agent loop (#${t.number}).`);
  freeBranch(t.branch);
  git(undefined, "branch", "-f", t.branch, merge);
  return true;
}

// ---------------------------------------------------------------------------
// Autopilot planning (epics labelled `autopilot`)
// ---------------------------------------------------------------------------

type Issue = { number: number; title: string; state: string; body: string; labels: { name: string }[]; comments?: { body: string }[] };
type PlanJob = { epic: Epic; kind: "chart" | "work" | "revise" | "tickets"; map?: number; spec?: number };

const has = (i: Issue, label: string) => i.labels.some((l) => l.name === label);

// What each autopilot epic needs next. Epics without the `autopilot` label,
// or still waiting for their brief or their design, are planned by hand and
// never touched.
function planJobs(): PlanJob[] {
  const epics = ghJson<Issue[]>("issue", "list", "--state", "open", "--label", LABEL.epic, "--label", LABEL.autopilot, "--json", "number,title,state,body,labels", "--limit", "100");
  const jobs: PlanJob[] = [];
  for (const e of epics) {
    if (!epicInScope(listedEpic(e))) continue;
    if (has(e, LABEL.planning) || has(e, LABEL.briefing) || has(e, LABEL.design) || has(e, LABEL.backlog) || has(e, LABEL.manual)) continue; // another loop is on it, no brief yet, no agreed design yet, parked, or hand-run
    const milestone = ghJson<{ milestone: { title: string } | null }>("issue", "view", String(e.number), "--json", "milestone").milestone?.title;
    const branch = e.body.match(EPIC_BRANCH)?.[1];
    if (!milestone || !branch) continue;
    if (EPIC_GATE === "epic" && Number(gh("api", `repos/${repo}/issues/${e.number}`, "--jq", ".issue_dependencies_summary.blocked_by // 0")) > 0) continue;
    const epic = { number: e.number, title: e.title, branch, milestone, mode: modeOf(e.labels.map((l) => l.name)), manual: false, design: false, areas: areasOf(e.labels), base: epicBase(e.labels, e.body), suites: e.body.includes(VERSION_SUITES) }; // manual and needs-design epics were skipped above
    const items = ghJson<Issue[]>("issue", "list", "--state", "all", "--milestone", milestone, "--json", "number,title,state,body,labels,comments", "--limit", "300")
      .filter((i) => i.number !== e.number && !isConflictTicket(i));
    const specs = items.filter((i) => i.state === "OPEN" && isSpec(i.labels.map((l) => l.name), i.body));
    const maps = items.filter((i) => has(i, LABEL.map));
    const openMap = maps.find((m) => m.state === "OPEN");

    const spec = specs[0];
    if (spec) {
      if (has(spec, LABEL.approved)) jobs.push({ epic, kind: "tickets", spec: spec.number });
      else if (has(spec, LABEL.human) && !isAiComment(spec.comments?.at(-1)?.body ?? AI_NOTE))
        jobs.push({ epic, kind: "revise", spec: spec.number, map: maps[0]?.number });
      continue; // otherwise the spec waits for its review
    }
    if (openMap) {
      jobs.push({ epic, kind: "work", map: openMap.number });
      continue;
    }
    if (!maps.length && !items.length) jobs.push({ epic, kind: "chart" }); // untouched epic
  }
  return jobs;
}

function instructions(j: PlanJob): string {
  const threshold = THRESHOLD_SET ? ` (with a confidence threshold of ${THRESHOLD}, unless the map's Notes set one)` : "";
  const wayfinder = `Read \`.claude/skills/wayfinder/SKILL.md\` and \`.claude/skills/wayfinder/AUTOPILOT.md\` and follow them${threshold}`;
  switch (j.kind) {
    case "chart":
      return `Plan epic #${j.epic.number} (${j.epic.title}) on autopilot. ${wayfinder}: chart the map from the epic and its Brief, resolve it, and hand off the spec for review.`;
    case "work":
      return `Continue map #${j.map} of epic #${j.epic.number} on autopilot. ${wayfinder}: resolve the open decisions, and hand off the spec for review when the way is clear.`;
    case "revise":
      return `The spec #${j.spec} of epic #${j.epic.number} has review comments. ${wayfinder}, following the Revise section for spec #${j.spec}${j.map ? ` and map #${j.map}` : ""}.`;
    case "tickets":
      return `The spec #${j.spec} of epic #${j.epic.number} is approved. Read \`.claude/skills/to-tickets/SKILL.md\` and follow it for spec #${j.spec}: publish the tickets with \`ready-for-agent\` in milestone "${j.epic.milestone}". First list that milestone's tickets, open and closed: a slice of the spec that already has its ticket there (cut by a person, or by a design session) is not cut again, and when every slice has one, publish none. Then remove \`ready-for-human\` from the spec, comment (starting with the AI disclaimer) the tickets created or found, and close the spec.`;
  }
}

// Each spec version is announced once: keyed by spec and its comment count.
const announcedSpecs = new Set<string>();

async function planEpics(): Promise<number> {
  for (const [name, color] of [[LABEL.spec, "c5def5"], [LABEL.approved, "0e8a16"], [LABEL.planning, "fbca04"]] as const) {
    try { gh("label", "create", name, "--color", color, "--force"); } catch { /* exists */ }
  }
  const jobs = planJobs().filter((j) => !benched(`plan#${j.epic.number}`) && !conflictOpen(j.epic)).slice(0, MAX_PARALLEL);
  if (!jobs.length) return 0;
  log(`planning ${jobs.map((j) => `#${j.epic.number} (${j.kind})`).join(", ")}`);

  // Each run says whether it moved the epic on; undefined: it didn't run.
  const runs = jobs.map(async (j): Promise<boolean | undefined> => {
    const before = milestoneState(j.epic);
    gh("issue", "edit", String(j.epic.number), "--add-label", LABEL.planning);
    planningEpics.add(j.epic.number);
    try {
      const epicPath = prepareEpic(j.epic);
      if (!epicPath) return undefined; // paused on a conflict with main: that has its own ticket
      const branch = `agent/plan-${j.epic.number}`;
      freeBranch(branch);
      git(undefined, "branch", "-f", branch, j.epic.branch);
      const box = await sandcastle.createSandbox({ branch, sandbox: container(branch), hooks });
      let commits = 0;
      try {
        const done = await box.run({
          name: `plan #${j.epic.number}`,
          maxIterations: 1,
          agent: sandcastle.claudeCode(PLANNER),
          promptFile: "./.sandcastle/autopilot-prompt.md",
          promptArgs: { INSTRUCTIONS: instructions(j), BRANCH: branch, EPIC_BRANCH: j.epic.branch },
        });
        commits = done.commits.length;
      } finally {
        await box.close();
      }
      if (commits && tryGit(epicPath, "merge", "--no-edit", "--quiet", branch)) git(epicPath, "push", "--quiet", "origin", j.epic.branch);
      else if (commits) tryGit(epicPath, "merge", "--abort");
      git(undefined, "branch", "-D", branch);

      // A spec now waiting for review: tell the human.
      const [spec] = ghJson<Issue[]>("issue", "list", "--state", "open", "--milestone", j.epic.milestone, "--label", LABEL.spec, "--json", "number,title,state,body,labels,comments", "--limit", "5")
        .filter((i) => has(i, LABEL.human) && !has(i, LABEL.approved));
      const key = spec && `${spec.number}:${spec.comments?.length ?? 0}`;
      if (spec && key && j.kind !== "tickets" && !unblocks(j.epic.mode) && !announcedSpecs.has(key)) { // fast: approveSpecs decides
        announcedSpecs.add(key);
        await alert(`Spec ready for review: #${spec.number} ${spec.title} (epic #${j.epic.number}). Add the spec-approved label to approve, or comment what to change.`);
      }
      return commits > 0 || milestoneState(j.epic) !== before;
    } finally {
      gh("issue", "edit", String(j.epic.number), "--remove-label", LABEL.planning);
      planningEpics.delete(j.epic.number);
    }
  });
  const settled = await Promise.allSettled(runs);
  let moved = 0;
  for (const [i, outcome] of settled.entries()) {
    const key = `plan#${jobs[i]!.epic.number}`;
    const what = `Planning epic #${jobs[i]!.epic.number} (${jobs[i]!.kind})`;
    if (outcome.status === "fulfilled") {
      if (outcome.value) { cleared(key); moved++; } else if (outcome.value === false) await strike(key, what, "the run changed nothing");
      continue;
    }
    const reason = String(outcome.reason);
    if (isLimit(reason)) throw new Error(`usage limit: ${reason}`);
    await strike(key, what, reason);
    if ((strikes.get(key)?.count ?? 0) < STRIKE_ALERT) await alert(`${what} failed: ${reason.slice(0, 300)}`);
  }
  return moved;
}

// What a planning run can change in an epic's milestone, the epic itself
// left out (its planning label comes and goes): which issues it holds, and
// their state, labels, title and body. A comment alone isn't progress.
function milestoneState(epic: Epic): string {
  return gh("issue", "list", "--state", "all", "--milestone", epic.milestone, "--limit", "300", "--json", "number,state,title,body,labels",
    "--jq", `map(select(.number != ${epic.number}) | [.number, .state, .title, .body, ([.labels[].name] | sort)]) | sort | tostring`);
}

// An epic is done building when nothing in its milestone is open except the
// epic itself. Then its PR to main goes up (once), and every new commit on it
// is verified once. Returns the number of verifications run.
async function verifyEpics(): Promise<number> {
  if (SUITES === "version") {
    try { versionSuites(); } catch (error) { log(`version suites: ${String(error).slice(0, 300)}`); }
  }
  const epics = ghJson<{ number: number; title: string; body: string; labels: { name: string }[]; milestone: { title: string } | null }[]>(
    "issue", "list", "--state", "open", "--label", LABEL.epic, "--json", "number,title,body,labels,milestone", "--limit", "100",
  );
  let ran = 0;
  for (const e of epics) {
    if (checking.has(e.number)) continue; // its check is still running
    if (!epicInScope(listedEpic(e))) continue;
    if (e.labels.some((l) => l.name === LABEL.backlog || l.name === LABEL.manual)) continue; // parked or hand-run: its PR is a person's too
    try {
      ran += await verifyEpic(e);
      await letItStart(checking.get(e.number)); // its CI or its check, when one just started
    } catch (error) {
      // One epic's check failing (a hung run, gh down) doesn't hold up the others.
      const reason = String(error);
      if (isLimit(reason)) throw error;
      await alert(`Checking epic #${e.number} failed: ${reason.slice(0, 300)}`);
    }
  }
  return ran;
}

const stepsAsked = new Set<string>(); // epic and its open steps, asked once per loop run
async function verifyEpic(e: { number: number; title: string; body: string; labels: { name: string }[]; milestone: { title: string } | null }): Promise<number> {
  const branch = e.body.match(EPIC_BRANCH)?.[1];
  const milestone = e.milestone?.title;
  if (!branch || !milestone || !tryGit(undefined, "ls-remote", "--exit-code", "--heads", "origin", branch)) return 0;
  const base = epicBase(e.labels, e.body); // main, or the version branch
  const suites = e.body.includes(VERSION_SUITES); // a version's suites epic: its branch is the version branch
  const items = ghJson<{ number: number; title: string; state: string; stateReason: string | null; closedAt: string | null; body: string; labels: { name: string }[] }[]>("issue", "list", "--state", "all", "--milestone", milestone, "--json", "number,title,state,stateReason,closedAt,body,labels", "--limit", "300")
    .filter((i) => i.number !== e.number && !i.labels.some((l) => l.name === LABEL.backlog) && !isConflictTicket(i));
  // By version, an epic runs no suite: a Run ticket cut under it (at planning,
  // or for a person) is closed here, so it never holds the epic's PR.
  if (base !== "main") for (const i of items) {
    if (i.state === "OPEN" && i.labels.some((l) => l.name === LABEL.suiteRun)) { skipEpicSuite(i); i.state = "CLOSED"; }
  }
  const open = items.filter((i) => i.state === "OPEN");
  // Built, and held only by steps planned for a person: nothing says so
  // unless the loop does, and every epic behind this one waits meanwhile.
  if (open.length && open.every((i) => i.labels.some((l) => l.name === LABEL.humanStep)) && items.some((i) => i.state !== "OPEN")) {
    const key = `${e.number}:${open.map((i) => i.number).join(",")}`;
    if (!stepsAsked.has(key)) {
      stepsAsked.add(key);
      await ask(`Epic #${e.number} ${e.title} is built; its PR waits only on your step(s): ${open.map((i) => `#${i.number} ${i.title}`).join("; ").slice(0, 600)}. Do them and close them, or move one that can only be done after the merge (on the deployed app, say) out of milestone "${milestone}": https://github.com/${repo}/issues/${e.number}`);
    }
  }
  if (!items.length || open.length) return 0; // not planned yet, or still building (backlog items don't count)
  // Planned means charted or specified. A milestone holding only bugs is an
  // epic nobody planned (its mockup got verified, #12), not one that is done.
  // A suites epic is planned by the loop: its tickets are the version's runs.
  if (!suites && !items.some((i) => i.labels.some((l) => l.name === LABEL.map) || isSpec(i.labels.map((l) => l.name), i.body))) return 0;

  // Checked on every pass, open PR or not: a suite that reached the branch
  // after its PR opened (merged in from main), or a fix that touches a suite
  // with no run yet, still gets its Run ticket before the epic merges (#96).
  if (base === "main" && !suites && suiteRunsFor(e, branch, milestone, items)) return 1; // the epic waits for the Run tickets just filed; they're ready now, so the next pass runs at once
  let [pr] = ghJson<{ number: number; headRefOid: string }[]>("pr", "list", "--state", "open", "--head", branch, "--base", base, "--json", "number,headRefOid");
  if (!pr && base !== "main") {
    // "Closes #n" only closes an issue from the default branch: an epic whose
    // PR was merged into its version branch (by you, or by a loop that
    // stopped right after) is closed here.
    git(undefined, "fetch", "--quiet", "origin", branch, base);
    // The newest merged PR, at the branch's head: nothing was pushed since (a squash leaves the commits off the base, so they can't be counted).
    const [merged] = ghJson<{ number: number; headRefOid: string }[]>("pr", "list", "--state", "merged", "--head", branch, "--base", base, "--json", "number,headRefOid", "--limit", "1");
    if (merged && merged.headRefOid === git(undefined, "rev-parse", `origin/${branch}`)) {
      gh("issue", "close", String(e.number), "--comment", `> *This was generated by AI in the agent loop.*\n\nMerged into \`${base}\` by PR #${merged.number}. It reaches \`main\` with its version, once the version's suite runs are closed.`);
      log(`epic #${e.number} closed: PR #${merged.number} merged it into ${base}`);
      return 1;
    }
  }
  if (!pr) {
    const url = gh("pr", "create", "--base", base, "--head", branch, "--title", e.title, "--body", suites
      ? `Closes #${e.number}\n\nEvery epic of this version is merged into \`${branch}\`, and every suite run in milestone **${milestone}** is closed. Merging this puts the version on \`main\`.`
      : `Closes #${e.number}\n\nEvery ticket in milestone **${milestone}** is done. Verification runs next.`);
    log(`epic #${e.number} complete → ${url}`);
    [pr] = ghJson<{ number: number; headRefOid: string }[]>("pr", "list", "--state", "open", "--head", branch, "--base", base, "--json", "number,headRefOid");
    if (!pr) return 0;
  }
  if (suites) {
    // Nothing of its own to verify: each epic was verified before it merged
    // here, and the runs are closed. The status feeds the epic-gate check;
    // the merge to main is a release, so it is yours, whatever the mode.
    if (verifyStatus(pr.headRefOid).state !== "success") {
      gh("api", `repos/${repo}/statuses/${pr.headRefOid}`, "-f", "state=success", "-f", "context=verify-epic", "-f", "description=Every suite run of the version is closed");
    }
    if (!mergeAsked.has(pr.number)) {
      mergeAsked.add(pr.number);
      await ask(`${e.title}: every suite run is closed. Merge PR #${pr.number} to put the version on main: https://github.com/${repo}/pull/${pr.number}`);
    }
    return 0;
  }
  git(undefined, "fetch", "--quiet", "origin", branch, base);
  // Its base first: what CI and the check judge is what will be merged, and a
  // conflict found after both of them would cost both again.
  const epic = epicFor(milestone);
  if (epic) {
    if (conflictOpen(epic)) return 0; // an agent is on it, or it's asked of you
    if (conflictsWith(`origin/${base}`, `origin/${branch}`)) { conflictTicket(epic); return 1; }
    const judged = [CI ? commitStatus(pr.headRefOid, CI_CONTEXT) : undefined, verifyStatus(pr.headRefOid)]
      .some((x) => x && (x.state === "success" || x.state === "failure" || (x.state === "pending" && !leftBehind(x))));
    if (!judged && !tryGit(undefined, "merge-base", "--is-ancestor", `origin/${base}`, `origin/${branch}`)) {
      if (prepareEpic(epic)) log(`epic #${e.number}: merged ${base} into ${branch} before its checks`);
      return 1; // the next pass reads the new head, or the conflict ticket
    }
  }
  const runBoth = (jobs: { what: string; run: () => Promise<void> }[]) => {
    checking.set(e.number, background(jobs.map((j) => j.what).join(" and "), async () => {
      const failed = (await Promise.allSettled(jobs.map((j) => j.run()))).filter((o) => o.status === "rejected");
      if (failed.length) throw failed.find((o) => isLimit(String(o.reason)))?.reason ?? failed[0]!.reason;
    }, () => checking.delete(e.number)));
    return 1;
  };
  // Local CI first, or beside the check (VERIFY_WITH_CI): one after the other,
  // a head whose tests are red isn't checked for nothing.
  let ciJob: { what: string; run: () => Promise<void> } | undefined;
  let ciPending = false;
  if (CI) {
    const ci = commitStatus(pr.headRefOid, CI_CONTEXT);
    const fresh = Date.now() - Date.parse(ci.updatedAt) < (CI_MAX_MINUTES + 15) * 60_000;
    if (ci.state === "pending" && fresh && !leftBehind(ci)) { // running in another loop
      if (!VERIFY_WITH_CI) return 0;
      ciPending = true;
    }
    if (ci.state === "failure") {
      // Its ticket holds the epic until a fix moves the head. One closed with
      // no new commit (the failure didn't reproduce) gets a second run; red
      // again, it is asked of you in localCi.
      const tickets = ghJson<{ state: string }[]>("issue", "list", "--state", "all", "--search", `in:title "${ciRedTitle(e.number, pr)}"`, "--json", "state");
      if (tickets.some((t) => t.state === "OPEN") || ciRetried.has(pr.headRefOid)) return 0;
      if (tickets.length) ciRetried.add(pr.headRefOid);
    }
    if (ci.state !== "success" && !ciPending) {
      ciJob = {
        what: `Local CI of epic #${e.number}`,
        run: async () => {
          gh("api", `repos/${repo}/statuses/${pr!.headRefOid}`, "-f", "state=pending", "-f", `context=${CI_CONTEXT}`, "-f", `description=Running ${HERE}`);
          log(`running CI locally for epic #${e.number} (PR #${pr!.number} at ${pr!.headRefOid.slice(0, 7)})${CI_DOCKER_HOST ? ` on ${CI_DOCKER_HOST}` : ""}: \`${CI}\``);
          await localCi(e, pr!, branch, milestone);
        },
      };
      if (!VERIFY_WITH_CI) return runBoth([ciJob]);
    }
  }
  const status = verifyStatus(pr.headRefOid);
  let verified = status.state;
  // A check that failed on nothing but a person's call: the call closing as
  // done pushes no commit, so nothing else would ever turn this status, and
  // the epic would wait forever with every ticket closed.
  if (verified === "failure") {
    const calls = callsPassed(items, status.updatedAt);
    if (calls.length) {
      const refs = calls.map((n) => `#${n}`).join(", ");
      gh("api", `repos/${repo}/statuses/${pr.headRefOid}`, "-f", "state=success", "-f", "context=verify-epic", "-f", `description=Nothing failed; the person's call (${refs}) is closed as done`);
      log(`epic #${e.number}: verify-epic passes at ${pr.headRefOid.slice(0, 7)}, its person's call (${refs}) is closed as done`);
      verified = "success";
    }
  }
  if (!verified && carryVerified(branch, pr.headRefOid)) verified = "success";
  const ciAlone = () => (ciJob ? runBoth([ciJob]) : 0);
  if (verified === "success" && !ciJob && !ciPending && unblocks(modeOf(e.labels.map((l) => l.name)))) return mergeEpic(pr, e, branch, milestone, base);
  if (verified === "success") return ciAlone(); // checked; the merge waits for its CI
  if (verified === "failure") return 0; // this commit is done: its fixes come with a new one
  // Pending: another loop is checking it. A check that never finished frees
  // the commit after CHECK_STALE_MINUTES.
  if (verified === "pending" && !leftBehind(status) && Date.now() - Date.parse(status.updatedAt) < CHECK_STALE_MINUTES * 60_000) return ciAlone();
  if (benched(`verify#${e.number}`)) return ciAlone(); // its last try died: backing off

  // Claim the commit before the sandboxes start, so another loop skips it.
  postVerify(pr.headRefOid, "pending", `Verifying ${HERE}`);
  log(`verifying epic #${e.number} (PR #${pr.number} at ${pr.headRefOid.slice(0, 7)})`);
  // The check runs beside the tickets, not before the next pass: tickets in
  // other epics keep building while it runs.
  return runBoth([...(ciJob ? [ciJob] : []), { what: `Checking epic #${e.number}`, run: () => check(e, pr!, branch, milestone, base) }]);
}

// Whether merging `theirs` into `ours` conflicts, tried without a worktree.
// A git too old for it (before 2.38) says no: the merge itself finds out.
function conflictsWith(theirs: string, ours: string): boolean {
  try {
    execFileSync("git", ["merge-tree", "--write-tree", "--name-only", ours, theirs], { stdio: ["ignore", "ignore", "ignore"], maxBuffer: 256 * 1024 * 1024 });
    return false;
  } catch (error) {
    return (error as { status?: number }).status === 1;
  }
}

// An epic branch with nothing building drifts from its base, and the conflicts
// it meets at the end grow with every day. Once in MERGE_BASE_HOURS each one
// that is behind gets its base merged in; a conflict gets its ticket while it
// is still small. One epic a pass: a merge and a push take their time.
const mergedBaseAt = new Map<number, number>();
function keepEpicsFresh() {
  if (!(MERGE_BASE_HOURS > 0)) return;
  const epics = ghJson<{ number: number; body: string; labels: { name: string }[]; milestone: { title: string } | null }[]>(
    "issue", "list", "--state", "open", "--label", LABEL.epic, "--json", "number,body,labels,milestone", "--limit", "100");
  let fetched = false;
  for (const e of epics) {
    if (checking.has(e.number) || !epicInScope(listedEpic(e)) || Date.now() - (mergedBaseAt.get(e.number) ?? 0) < MERGE_BASE_HOURS * 3_600_000) continue;
    if (e.labels.some((l) => l.name === LABEL.backlog || l.name === LABEL.manual)) continue;
    if ([...inFlight].some((t) => t.epic?.number === e.number)) continue; // its tickets bring the base in
    const epic = epicFor(e.milestone?.title);
    if (!epic || epic.suites) continue;
    if (!fetched) { git(undefined, "fetch", "--quiet", "--prune", "origin"); fetched = true; }
    if (!tryGit(undefined, "rev-parse", "--verify", "--quiet", `origin/${epic.branch}`)) continue; // not started
    mergedBaseAt.set(e.number, Date.now());
    if (tryGit(undefined, "merge-base", "--is-ancestor", `origin/${epic.base}`, `origin/${epic.branch}`)) continue;
    // A head that was judged stays as it is until it merges or a fix moves it.
    if (["success", "pending"].includes(verifyState(git(undefined, "rev-parse", `origin/${epic.branch}`)))) continue;
    try {
      if (!conflictOpen(epic) && prepareEpic(epic)) log(`${epic.branch}: merged ${epic.base} in (at most ${MERGE_BASE_HOURS} h behind)`);
    } catch (error) {
      log(`couldn't bring ${epic.branch} up to ${epic.base}: ${String(error).slice(0, 200)}`);
    }
    return;
  }
}

// AGENTS_CI: the project's CI command, run in a sandbox on the epic's head.
// The whole output is kept in .sandcastle/logs; each red step's last lines go
// on the bug a red run files. A sandbox that can't run it at all is not a red run: the
// status stays pending, goes stale, and the next pass tries again.
// The command in a fresh sandbox on one commit, as an agent's sandbox is set
// up (install, .sandcastle/sandbox-setup.sh, sandbox-env sourced).
const ciSteps = (command: string) => command.split(/\s+;;\s+/).map((c) => c.trim()).filter(Boolean);
const ciMark = (i: number, n: number) => `[ci step ${i + 1}/${n}]`;
// One command runs as it is. Several run one after the other, each in its own
// subshell, between two marker lines; the run is red when any of them was.
function ciScript(command: string): string {
  const steps = ciSteps(command);
  if (steps.length < 2) return steps[0] ?? command;
  const quoted = (t: string) => `'${t.replaceAll("'", `'\\''`)}'`;
  return ["red=0", ...steps.flatMap((step, i) => [
    `printf '\\n%s\\n' ${quoted(`${ciMark(i, steps.length)} ${step}`)}`,
    `( ${step}\n)`,
    `code=$?; [ $code -eq 0 ] || red=1; printf '\\n%s\\n' "${ciMark(i, steps.length)} exit $code"`,
  ]), "exit $red"].join("\n");
}
const plain = (text: string) => text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "").replaceAll("\r", "");
// The steps that weren't green, each with its own output. A step with no exit
// line was cut off (the time limit); one with no first line never started.
function ciRed(command: string, output: string): { step: string; how: string; output: string }[] {
  const steps = ciSteps(command), text = plain(output);
  if (steps.length < 2) return [{ step: steps[0] ?? command, how: "red", output: text }];
  return steps.flatMap((step, i) => {
    const mark = ciMark(i, steps.length), first = `\n${mark} ${step}\n`;
    const from = text.indexOf(first);
    if (from < 0) return [{ step, how: "never started", output: "" }];
    const rest = text.slice(from + first.length);
    const end = rest.match(new RegExp(`\\n${mark.replace(/[[\]]/g, "\\$&")} exit (\\d+)\\n`));
    if (!end) return [{ step, how: "didn't finish", output: rest }];
    return end[1] === "0" ? [] : [{ step, how: "red", output: rest.slice(0, end.index) }];
  });
}
// The tests that failed, then passed when their runner tried them again, as
// Vitest ("✓ a test (retry x1)", with --reporter=verbose) and Playwright
// ("2 flaky", then their names) print them.
function flakyTests(output: string): string[] {
  const found = new Set<string>();
  // Turborepo starts each line with the package it comes from.
  const lines = plain(output).split("\n").map((l) => l.replace(/^\S+:\S+: ?/, ""));
  for (const [i, line] of lines.entries()) {
    const retried = line.match(/^\s*✓\s+(.+?)(?:\s+\d+\s*m?s)?\s+\(retry x\d+\)/);
    if (retried) found.add(retried[1]!);
    if (/^\s+\d+ flaky\s*$/.test(line))
      for (let j = i + 1; /^\s+(\[.+\] › |\S+\.\w+:\d+:\d+ › )/.test(lines[j] ?? ""); j++) found.add(lines[j]!.trim());
  }
  return [...found];
}
async function runCi(command: string, sha: string, ciBranch: string) {
  freeBranch(ciBranch);
  git(undefined, "branch", "-f", ciBranch, sha);
  const started = Date.now();
  let out;
  try {
    const box = await ciSandbox(ciBranch, sha);
    try {
      out = await box.exec(`if [ -f .sandcastle/sandbox-env ]; then . .sandcastle/sandbox-env; fi; timeout ${CI_MAX_MINUTES * 60} sh -c '${ciScript(command).replaceAll("'", `'\\''`)}' 2>&1`);
    } finally {
      await box.close();
    }
  } finally {
    freeBranch(ciBranch);
    tryGit(undefined, "branch", "-D", ciBranch);
  }
  return { out, minutes: ((Date.now() - started) / 60_000).toFixed(1) };
}
// A sandbox that doesn't start is tried again here: the commit's status stays
// pending, so no pass would look at it again until that goes stale, hours later.
const CI_STARTS = 3;
async function ciSandbox(ciBranch: string, sha: string) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await sandcastle.createSandbox({ branch: ciBranch, sandbox: container(ciBranch, { ci: true }), hooks });
    } catch (error) {
      if (attempt >= CI_STARTS || isLimit(String(error))) throw error;
      log(`the CI sandbox of ${ciBranch} didn't start (try ${attempt} of ${CI_STARTS}); again in 2 min: ${String(error).slice(0, 160)}`);
      await new Promise((done) => setTimeout(done, 120_000));
      freeBranch(ciBranch);
      git(undefined, "branch", "-f", ciBranch, sha);
    }
  }
}
const ciRetried = new Set<string>(); // heads whose red run got its second chance
const ciRedTitle = (epic: number, pr: { number: number; headRefOid: string }) => `CI is red on epic #${epic}'s PR #${pr.number} at ${pr.headRefOid.slice(0, 7)}`;
async function localCi(e: { number: number; labels: { name: string }[] }, pr: { number: number; headRefOid: string }, branch: string, milestone: string) {
  const sha = pr.headRefOid, short = sha.slice(0, 7);
  const ciBranch = `agent/ci-${e.number}`;
  const post = (state: string, description: string) =>
    gh("api", `repos/${repo}/statuses/${sha}`, "-f", `state=${state}`, "-f", `context=${CI_CONTEXT}`, "-f", `description=${description.slice(0, 140)}`);
  const { out, minutes } = await runCi(CI!, sha, ciBranch);
  const logPath = `.sandcastle/logs/ci-${e.number}-${short}.log`;
  try { writeFileSync(logPath, out.stdout); } catch { /* the tail below still says it */ }
  try { fileFlaky(e, flakyTests(out.stdout), short, branch); } catch (error) { log(`epic #${e.number}: couldn't file its flaky tests: ${String(error).slice(0, 160)}`); }
  if (out.exitCode === 0) {
    post("success", `\`${CI}\` green in ${minutes} min`);
    log(`epic #${e.number}: local CI green at ${short} in ${minutes} min`);
    return;
  }
  const timedOut = out.exitCode === 124;
  const red = ciRed(CI!, out.stdout), steps = ciSteps(CI!);
  const which = steps.length > 1 ? `${red.length} of ${steps.length} steps red: ${red.map((x) => x.step).join(" ;; ")}` : `\`${CI}\` red after ${minutes} min`;
  post("failure", timedOut ? `\`${CI}\` ran past ${CI_MAX_MINUTES} min` : which);
  const title = ciRedTitle(e.number, pr);
  // An issue's body holds 65,536 characters; the steps share what's safe of it.
  const room = Math.min(6000, Math.floor(40_000 / Math.max(1, red.length)));
  const tails = red.map((x) => `${steps.length > 1 ? `### \`${x.step}\`: ${x.how}\n\n` : ""}` +
    (x.output.trim() ? `Its last lines:\n\n\`\`\`\n${x.output.trimEnd().split("\n").slice(-80).join("\n").slice(-room)}\n\`\`\`` : "No output.")).join("\n\n");
  const filed = ghJson<{ number: number }[]>("issue", "list", "--state", "all", "--search", `in:title "${title}"`, "--json", "number");
  if (filed.length) {
    // The second run at this head: its ticket closed without a fix, and it is red again.
    await ask(`Local CI is red twice on epic #${e.number}'s PR #${pr.number} at ${short}, and its ticket #${filed[0]!.number} closed without a new commit. The output is in ${logPath}: https://github.com/${repo}/pull/${pr.number}`);
    return;
  }
  const labels = [LABEL.build, ...areasOf(e.labels).map((a) => `area:${a}`)];
  gh("issue", "create", "--title", title, "--label", labels.join(","), "--milestone", milestone, "--body",
    `> *This was generated by AI in the agent loop.*\n\nThe loop ran the project's CI command on \`${branch}\` at ${sha}, and it ${timedOut ? `ran past the ${CI_MAX_MINUTES} min limit (\`AGENTS_CI_MAX_MINUTES\`)` : "failed"}, so the epic can't be verified or merged:\n\n` +
    `- Command: \`${CI}\` (after \`source .sandcastle/sandbox-env\`, when the project has one)\n- Took: ${minutes} min\n${steps.length > 1 ? `- Red: ${red.length} of its ${steps.length} steps, each below\n` : ""}\n${tails}\n\n` +
    `Fix every failure here, not only the first. Run just the tests that failed, fix their causes on \`${branch}\`, and run those same tests again until they pass; the loop runs the whole command once this closes, so don't run it yourself. Don't skip or loosen a check. When a failure doesn't reproduce, say so and close this: the loop runs the command once more on the same commit. Once this closes with a fix, the loop runs the command on the new head.\n\nPart of #${e.number}.`);
  log(`epic #${e.number}: local CI ${timedOut ? "timed out" : "red"} at ${short} after ${minutes} min; filed "${title}"`);
}
// What an epic's run turned up that doesn't hold it: a ticket outside the epic
// and blocked by it, so it neither holds the merge nor starts before the code
// it is about is on the base. One open ticket per title; what a later run adds
// goes on it as a comment.
function fileAfterEpic(e: { number: number; labels: { name: string }[] }, title: string, found: string[], text: { seen: string; todo: string }) {
  const [open] = ghJson<{ number: number; title: string; body: string; comments: { body: string }[] }[]>("issue", "list", "--state", "open", "--search", `in:title "${title}"`, "--json", "number,title,body,comments")
    .filter((i) => i.title === title);
  const known = open ? [open.body, ...open.comments.map((c) => c.body)].join("\n") : "";
  const fresh = found.filter((f) => !known.includes(f));
  if (!fresh.length) return 0;
  const list = fresh.slice(0, 50).map((f) => `- [ ] ${f}`).join("\n") + (fresh.length > 50 ? `\n- and ${fresh.length - 50} more, in the run's log` : "");
  if (open) {
    gh("issue", "comment", String(open.number), "--body", `> *This was generated by AI in the agent loop.*\n\n${text.seen}:\n\n${list}`);
    return fresh.length;
  }
  const url = gh("issue", "create", "--title", title, "--label", ["bug", ...areasOf(e.labels).map((a) => `area:${a}`)].join(","), "--body",
    `> *This was generated by AI in the agent loop.*\n\n${text.seen}:\n\n${list}\n\n${text.todo}\n\nIt waits for epic #${e.number}, so the code it is about is there.`);
  const n = url.trim().split("/").pop()!;
  // Blocked first, labelled for an agent after: the other way round, a pass
  // could start it in between.
  gh("api", `repos/${repo}/issues/${n}/dependencies/blocked_by`, "-F", `issue_id=${gh("api", `repos/${repo}/issues/${e.number}`, "--jq", ".id").trim()}`);
  gh("issue", "edit", n, "--add-label", LABEL.build);
  return fresh.length;
}

// A test that passed on its second try doesn't hold the epic, but isn't let go
// either.
function fileFlaky(e: { number: number; labels: { name: string }[] }, tests: string[], short: string, branch: string) {
  if (!tests.length) return;
  const title = `Flaky tests in epic #${e.number}'s local CI`;
  const n = fileAfterEpic(e, title, tests.map((t) => `\`${t}\``), {
    seen: `These failed, then passed when tried again, in the local CI run of \`${branch}\` at ${short}`,
    todo: "Find why each one can fail: a race in the test, a limit too tight for a loaded machine, or a real bug that shows only sometimes. Fix the cause; more retries or a skipped test isn't a fix. Run each one several times before landing.",
  });
  if (n) log(`epic #${e.number}: ${n} flaky test(s) in local CI at ${short}; on "${title}"`);
}

// An epic's check. The first one covers the whole epic, cut into parts that
// run side by side, each in its own sandbox and on its own share: one agent
// asked for everything stops after a few finds, and each round of "fix three,
// look again" costs hours. After fixes, one agent looks at what they changed,
// and only when that holds does the whole epic get its last full check.
//
// The agents file what blocks and hand the loop their verdict; the loop asks
// again for what a part left unchecked, adds the parts up, writes the report
// and sets the status. A part that finished is kept (VERIFY_FILE), so a dead
// sandbox costs that part, not the check.
const VERIFY_PARTS: Record<string, string> = {
  criteria: "**The tickets' acceptance criteria.** Every criterion of every closed ticket in the milestone, one by one, then the spec's user stories no criterion covers. Leave the look of the screens and raw API calls to the other parts.",
  api: "**The API and the data.** Every endpoint the spec's Implementation Decisions describe: status codes, response shapes, what each role is refused, input that is wrong, missing or someone else's, and that what is written is what is read back. Money, dates and time zones to the last digit. Leave the screens to the other parts.",
  screens: "**The screens.** Every screen the epic changed, in each theme, in each language and at phone width, against the agreed screenshots or `DESIGN.md`; and the findings the tickets' design reviews left for this step (the epic's `<!-- design-elsewhere -->` comments). Look for two pages that disagree, and for shared components that fit one page and break another. Leave the business rules to the other parts.",
  breaking: "**Trying to break it.** Walk the epic's main flows the way its tickets didn't describe: every role, a read-only or unpaid account, empty and very large data, going back, reloading, two tabs, pressing twice, a failed request, a value on the edge of a rule, and the states the other epics on this branch add. Take the project's list from `docs/agents/done-means.md` when it exists.",
};
const FIXES_PART = "**What changed since the last check, at {{SINCE}}.** Read `git log --first-parent {{SINCE}}..HEAD` and `git diff {{SINCE}}...HEAD --stat`. Check that each bug the last check filed is fixed, by its own steps, then everything those changes can reach: the other screens and endpoints that use the code they touched, and the same mistake elsewhere in the epic. Nothing else: when this part passes, the whole epic is checked once more.";
const verifySchema = z.object({
  checked: z.number().int().nonnegative(),
  notChecked: z.array(z.string()).catch([]),
  blocking: z.array(z.object({ title: z.string(), detail: z.string().catch(""), issue: z.number().int().positive().nullish().catch(undefined) })),
  later: z.array(z.object({ title: z.string(), detail: z.string().catch("") })).catch([]),
  unsure: z.array(z.string()).catch([]),
  report: z.string().catch(""),
});
type PartVerdict = z.infer<typeof verifySchema>;
function partVerdict(stdout: string): PartVerdict | undefined {
  const raw = [...stdout.matchAll(/<verify>([\s\S]*?)<\/verify>/g)].at(-1)?.[1]?.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n\s*```$/, "$1");
  try {
    return verifySchema.parse(JSON.parse(raw ?? ""));
  } catch {
    return undefined;
  }
}

// Per epic: the last commit whose check finished, and the parts done on the
// commit being checked now.
const VERIFY_FILE = ".git/agent-loop-verify.json";
type VerifyRecord = { last?: { sha: string; state: "success" | "failure" }; sha?: string; parts?: Record<string, PartVerdict> };
function readVerify(epic: number): VerifyRecord {
  try { return (JSON.parse(readFileSync(VERIFY_FILE, "utf8")) as Record<string, VerifyRecord>)[epic] ?? {}; } catch { return {}; }
}
function writeVerify(epic: number, record: VerifyRecord) {
  let all: Record<string, VerifyRecord> = {};
  try { all = JSON.parse(readFileSync(VERIFY_FILE, "utf8")) as Record<string, VerifyRecord>; } catch { /* the first one */ }
  all[epic] = record;
  try { writeFileSync(VERIFY_FILE, JSON.stringify(all)); } catch { /* best effort: a dead check starts over */ }
}
const postVerify = (sha: string, state: "pending" | "success" | "failure" | "error", description: string) =>
  gh("api", `repos/${repo}/statuses/${sha}`, "-f", `state=${state}`, "-f", "context=verify-epic", "-f", `description=${description.slice(0, 140)}`);

// The last commit of the branch whose check finished: from this machine's
// record, or, for one checked elsewhere, from the statuses of its earlier heads.
function lastChecked(epic: number, head: string): { sha: string; state: "success" | "failure" } | undefined {
  const mine = readVerify(epic).last;
  if (mine && mine.sha !== head && tryGit(undefined, "merge-base", "--is-ancestor", mine.sha, head)) return mine;
  for (const sha of headsBefore(head)) {
    const state = verifyState(sha);
    if (state === "success" || state === "failure") return { sha, state };
  }
  return undefined;
}

type CheckedEpic = { number: number; title: string; labels: { name: string }[] };
async function check(e: CheckedEpic, pr: { number: number; headRefOid: string }, branch: string, milestone: string, base: string) {
  const sha = pr.headRefOid;
  // By version, an epic closes when it reaches the version's branch, and a
  // ticket that waits for it would start on a main without its code.
  const blocks = base === "main" ? VERIFY_BLOCKS : "all";
  const before = readVerify(e.number);
  const record: VerifyRecord = { last: before.last, sha, parts: before.sha === sha ? before.parts ?? {} : {} };
  // Each sign of life keeps another loop from taking the check for dead.
  const beat = setInterval(() => { try { postVerify(sha, "pending", `Verifying ${HERE}`); } catch { /* the next one */ } }, (CHECK_STALE_MINUTES / 3) * 60_000);
  try {
    const last = lastChecked(e.number, sha);
    if (last) await runParts(e, pr, record, ["fixes"], blocks, last.sha);
    const fixes = record.parts!.fixes;
    // After a green check only the base or small changes came in: what they
    // reach was just looked at. After a red one, the whole epic once more.
    if (!last || (last.state === "failure" && !fixes!.blocking.length && !fixes!.unsure.length)) await runParts(e, pr, record, Object.keys(VERIFY_PARTS), blocks, last?.sha);
    conclude(e, pr, branch, milestone, record, last?.sha);
    cleared(`verify#${e.number}`);
  } catch (error) {
    // Said on the commit: a check that died is tried again after a short wait,
    // with the parts that finished kept, instead of when its status goes stale.
    try { postVerify(sha, "error", "The check died; it is tried again"); } catch { /* it goes stale instead */ }
    if (isLimit(String(error))) throw error;
    await strike(`verify#${e.number}`, `Checking epic #${e.number}`, String(error).replace(/\s+/g, " ").slice(0, 300));
  } finally {
    clearInterval(beat);
  }
}

// Runs the parts still missing, VERIFY_PARALLEL at a time. One that dies
// doesn't stop the others; the check fails once they are done.
async function runParts(e: CheckedEpic, pr: { number: number; headRefOid: string }, record: VerifyRecord, names: string[], blocks: string, since?: string) {
  const todo = names.filter((n) => !record.parts![n]);
  const failed: string[] = [];
  const next = async () => {
    for (let name = todo.shift(); name; name = todo.shift()) {
      try {
        record.parts![name] = await runPart(e, pr, name, blocks, since);
        writeVerify(e.number, record);
      } catch (error) {
        failed.push(`${name}: ${String(error).slice(0, 200)}`);
        if (isLimit(String(error))) todo.length = 0; // the others would hit it too
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(VERIFY_PARALLEL, todo.length) }, next));
  if (failed.length) throw new Error(failed.join("; "));
}

async function runPart(e: CheckedEpic, pr: { number: number; headRefOid: string }, name: string, blocks: string, since = ""): Promise<PartVerdict> {
  const verifyBranch = `agent/verify-${e.number}-${name}`;
  const once = async (only: string[]) => {
    freeBranch(verifyBranch);
    git(undefined, "branch", "-f", verifyBranch, pr.headRefOid);
    try {
      const run = await timed(`epic #${e.number} check, ${name}`, () => sandcastle.run({
        hooks,
        sandbox: container(verifyBranch),
        name: `verify #${e.number} ${name}`,
        maxIterations: 1,
        branchStrategy: { type: "branch", branch: verifyBranch },
        agent: sandcastle.claudeCode(WORKER),
        promptFile: "./.sandcastle/verify-prompt.md",
        promptArgs: {
          PR: String(pr.number), EPIC: String(e.number), SHA: pr.headRefOid, BRANCH: verifyBranch,
          PART: (name === "fixes" ? FIXES_PART : VERIFY_PARTS[name]!).replaceAll("{{SINCE}}", since),
          ONLY: only.length ? `An earlier run of this part checked the rest and left these. Check only them:\n\n${only.map((o) => `- ${o}`).join("\n")}` : "Everything in your part, listed before you start.",
          BLOCKS: blocks === "all" ? "Here **every** finding blocks: leave `later` empty." : "When you hesitate between the two, ask what happens if it ships today and is fixed next week. Someone misled, stuck, exposed or out of data: it blocks. Someone mildly annoyed: later.",
        },
      }));
      const broken = sandboxFailure(run.stdout);
      if (broken) throw new Error(`the sandbox couldn't do the check: ${broken}`);
      const verdict = partVerdict(run.stdout);
      if (!verdict) throw new Error("the run ended with no verdict");
      if (!verdict.checked) throw new Error("the run checked nothing");
      return verdict;
    } finally {
      freeBranch(verifyBranch); // a run that died keeps its worktree otherwise
      tryGit(undefined, "branch", "-D", verifyBranch);
    }
  };
  const first = await once([]);
  if (!first.notChecked.length) return first;
  log(`epic #${e.number} check, ${name}: ${first.notChecked.length} item(s) left unchecked; a second run takes them`);
  const rest = await once(first.notChecked);
  if (rest.notChecked.length) log(`epic #${e.number} check, ${name}: still unchecked after the second run: ${rest.notChecked.join("; ").slice(0, 300)}`);
  return {
    checked: first.checked + rest.checked,
    notChecked: rest.notChecked,
    blocking: [...first.blocking, ...rest.blocking],
    later: [...first.later, ...rest.later],
    // Two runs couldn't settle them: said to a person, never passed over.
    unsure: [...first.unsure, ...rest.unsure, ...rest.notChecked.map((x) => `Not checked: ${x}`)],
    report: [first.report, rest.report].filter(Boolean).join("\n"),
  };
}

// The parts added up: the tickets, the report on the PR, the status.
const VERIFY_REPORT = "<!-- verify-report -->";
function conclude(e: CheckedEpic, pr: { number: number; headRefOid: string }, branch: string, milestone: string, record: VerifyRecord, since?: string) {
  const sha = pr.headRefOid, short = sha.slice(0, 7);
  const parts = Object.entries(record.parts!);
  const all = <K extends "blocking" | "later" | "unsure">(k: K) => parts.flatMap(([, v]) => v[k] as PartVerdict[K][number][]) as PartVerdict[K];
  const area = areasOf(e.labels).map((a) => `area:${a}`);
  // Two parts can meet the same bug: one line per ticket.
  const blocking = all("blocking").filter((b, i, list) => !b.issue || list.findIndex((x) => x.issue === b.issue) === i), later = all("later"), unsure = all("unsure");
  const checked = parts.reduce((n, [, v]) => n + v.checked, 0);
  // The agent files each one with its evidence; a verdict without a number
  // still gets its ticket, or a red status would have nothing to turn it green.
  for (const b of blocking) {
    if (b.issue) continue;
    const url = gh("issue", "create", "--title", b.title.slice(0, 200), "--label", ["bug", LABEL.bug, ...area].join(","), "--milestone", milestone, "--body",
      `> *This was generated by AI while verifying this epic.*\n\n${b.detail || b.title}\n\nFound by verify-epic on #${pr.number}, at ${short}.`);
    b.issue = Number(url.trim().split("/").pop());
    writeVerify(e.number, record); // a check that dies past this point doesn't file it twice
  }
  if (unsure.length) {
    const [open] = ghJson<{ number: number; title: string }[]>("issue", "list", "--state", "open", "--milestone", milestone, "--search", `in:title "${PERSONS_CALL}"`, "--json", "number,title");
    const list = unsure.map((u) => `- [ ] ${u}`).join("\n");
    if (open) gh("issue", "comment", String(open.number), "--body", `> *This was generated by AI while verifying this epic.*\n\nAlso, at ${short}:\n\n${list}`);
    else gh("issue", "create", "--title", PERSONS_CALL, "--label", [LABEL.human, ...area].join(","), "--milestone", milestone, "--body",
      `**Needs you:** judge ${unsure.length} item(s) verify-epic couldn't\n\n> *This was generated by AI while verifying this epic.*\n\n${list}\n\nFound by verify-epic on #${pr.number}, at ${short}.`);
  }
  try {
    fileAfterEpic(e, `Polish after epic #${e.number}`, later.map((l) => `**${l.title}**${l.detail ? `: ${l.detail.replace(/\s+/g, " ")}` : ""}`), {
    seen: `The check of \`${branch}\` at ${short} found these. None of them holds the epic`,
    todo: "Fix them all in this ticket, each with a test when it can have one. One that turns out to be wrong numbers, a security gap, lost data or a broken flow gets a bug ticket of its own, first.",
    });
  } catch (error) { log(`epic #${e.number}: couldn't file what waits for after the merge (the report on PR #${pr.number} lists it): ${String(error).slice(0, 160)}`); }
  const passed = !blocking.length && !unsure.length;
  const body = `> *This was generated by AI while verifying this epic.*\n${VERIFY_REPORT}\n\n## Verification: ${passed ? "passed" : [blocking.length && `${blocking.length} failed`, unsure.length && `${unsure.length} need a person`].filter(Boolean).join(", ")}\n\n` +
    `At ${short}: ${checked} item(s) checked${since ? `, starting with what changed since ${since.slice(0, 7)}` : ""}.\n\n` +
    (blocking.length ? `**Holds the merge**\n\n${blocking.map((b) => `- #${b.issue} ${b.title}`).join("\n")}\n\n` : "") +
    (later.length ? `**After the merge** (on "Polish after epic #${e.number}")\n\n${later.map((l) => `- ${l.title}`).join("\n")}\n\n` : "") +
    parts.map(([name, v]) => `<details><summary>${name}: ${v.checked} checked</summary>\n\n${v.report.slice(0, Math.floor(45_000 / parts.length))}\n\n</details>`).join("\n");
  try {
    const old = gh("api", "--paginate", `repos/${repo}/issues/${pr.number}/comments`, "--jq", `.[] | select(.body | contains("${VERIFY_REPORT}")) | .id`).split("\n").filter(Boolean).at(-1);
    if (old) gh("api", "-X", "PATCH", `repos/${repo}/issues/comments/${old}`, "-f", `body=${body}`);
    else gh("pr", "comment", String(pr.number), "--body", body);
  } catch (error) { log(`epic #${e.number}: its verification report wasn't posted: ${String(error).slice(0, 160)}`); }
  postVerify(sha, passed ? "success" : "failure", passed ? `Passed: ${checked} item(s) checked` : [blocking.length && `${blocking.length} failed`, unsure.length && `${unsure.length} need a person`].filter(Boolean).join(", "));
  writeVerify(e.number, { last: { sha, state: passed ? "success" : "failure" } });
  log(`epic #${e.number}: check ${passed ? "passed" : "failed"} at ${short}: ${checked} checked, ${blocking.length} blocking, ${later.length} for later, ${unsure.length} for a person`);
}

// The slow suites of test-suites/ (see its README) as the branch under test
// defines them: a planner may have missed one, or added one on the branch.
type Suite = { name: string; file: string; command: string; covers: string[]; takes: string; runsVia: string; confirmVia: string };
function suitesAt(ref: string): Suite[] {
  let files: string[];
  try {
    files = git(undefined, "ls-tree", "--name-only", `${ref}:test-suites`).split("\n").filter((f) => f.endsWith(".md") && f !== "README.md");
  } catch { return []; } // no test-suites/ on that branch
  return files.flatMap((f) => { const s = parseSuite(git(undefined, "show", `${ref}:test-suites/${f}`), f); return s ? [s] : []; });
}
// The frontmatter's fields; `covers` as a `- ` list or an inline `[a, b]`.
function parseSuite(text: string, file: string): Suite | undefined {
  const fm = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1];
  if (!fm) return undefined;
  const field = (k: string) => fm.match(new RegExp(`^${k}:[ \\t]*(.*)$`, "m"))?.[1].trim() ?? "";
  const unquote = (s: string) => s.trim().replace(/^["']|["']$/g, "");
  const list = (k: string) => {
    const inline = field(k);
    if (inline.startsWith("[")) return inline.slice(1, inline.lastIndexOf("]")).split(",").map(unquote).filter(Boolean);
    const block = fm.match(new RegExp(`^${k}:[ \\t]*\\n((?:[ \\t]+-[^\\n]*\\n?)*)`, "m"))?.[1] ?? "";
    return block.split("\n").map((l) => unquote(l.replace(/^\s*-\s*/, ""))).filter(Boolean);
  };
  const name = field("name") || file.replace(/\.md$/, "");
  return { name, file: `test-suites/${file}`, command: field("command"), covers: list("covers"), takes: field("takes"), runsVia: field("runs-via") || "sandbox", confirmVia: field("confirm-via") };
}

// Before an epic's PR goes up: every suite whose `covers` the epic's diff
// touches, with no "Run <suite>" ticket in the milestone yet, gets one, in
// the epic, labelled for an agent (or a person, for `runs-via: human`). The
// PR waits for it: a Run ticket is an open ticket like any other. Returns
// how many were filed.
function suiteRunsFor(e: { number: number; labels: { name: string }[] }, branch: string, milestone: string, items: { title: string }[]): number {
  tryGit(undefined, "fetch", "--quiet", "origin", "main", branch);
  const suites = suitesAt(`origin/${branch}`);
  if (!suites.length) return 0;
  const changed = git(undefined, "diff", "--name-only", `origin/main...origin/${branch}`).split("\n").filter(Boolean);
  const ran = new Set(items.map((i) => i.title.match(/^Run (\S+)/)?.[1]).filter(Boolean));
  let filed = 0;
  for (const s of suites) {
    if (ran.has(s.name) || !s.covers.length) continue;
    const touched = changed.filter((f) => s.covers.some((g) => matchesGlob(f, g)));
    if (!touched.length) continue;
    // Filed on the finished branch, so the diff is already the real one: the
    // time, the risk and the budget's verdict go in the body (see suiteTurn).
    const time = suiteTime(s);
    const risk = suiteRisk(s, "origin/main", `origin/${branch}`);
    const over = s.runsVia !== "human" && SUITE_MAX_MINUTES > 0 && time.minutes > SUITE_MAX_MINUTES;
    const labels = [LABEL.suiteRun, s.runsVia === "human" || over ? LABEL.human : LABEL.build, ...areasOf(e.labels).map((a) => `area:${a}`)];
    const needs = over
      ? `**Needs you:** decide on **${s.name}**: it takes about ${durationOf(time.minutes)}, over the loop's ${durationOf(SUITE_MAX_MINUTES)} limit (\`AGENTS_SUITE_MAX_MINUTES\`), and its risk reads ${risk?.level ?? "unknown"}. ` +
        `Run it yourself on \`${branch}\` and close this, relabel it \`${LABEL.build}\` (remove \`${LABEL.human}\`) to have the loop run it however long it takes, or close it as not planned to skip it.\n\n`
      : "";
    const shown = touched.slice(0, 5).map((f) => `\`${f}\``).join(", ") + (touched.length > 5 ? ` and ${touched.length - 5} more` : "");
    const created = gh("issue", "create", "--title", `Run ${s.name}`, "--label", labels.join(","), "--milestone", milestone, "--body",
      `> *This was generated by AI in the agent loop.*\n\n${needs}\`${branch}\` changes files that \`${s.file}\` covers (${shown}), and this epic has no run of **${s.name}** yet. ` +
      `It runs on the finished epic branch; green closes this ticket, red files bugs under this epic that it then waits on. The epic's PR opens, or merges if it is already open, only once this is closed.\n\n` +
      `- Suite: \`${s.file}\`\n- Command: \`${s.command}\`\n- Takes: ${s.takes || "?"}\n${time.line}\n${risk?.line ?? "- Risk: unknown (no diff to read it from)"}\n- Runs via: ${s.runsVia}\n\nPart of #${e.number}.\n\n${SUITE_CHECK}`);
    if (over) askSuiteRun(created, s.name, time.minutes, branch);
    log(`epic #${e.number}: filed "Run ${s.name}" (${over ? "for a person: over the time limit" : s.runsVia}; risk ${risk?.level ?? "unknown"}); its diff touches ${touched.length} file(s) the suite covers`);
    filed++;
  }
  return filed;
}

// AGENTS_SUITES=version: a Run ticket under an epic is skipped, not run.
function skipEpicSuite(issue: { number: number; title: string }) {
  gh("issue", "close", String(issue.number), "--reason", "not planned", "--comment",
    `> *This was generated by AI in the agent loop.*\n\nSkipped: here the slow suites run once per version, on its version branch, not in every epic (\`AGENTS_SUITES=version\`). ` +
    `**${issue.title.replace(/^Run /, "")}** runs when the last epic of this version is closed.`);
  log(`#${issue.number}: "${issue.title}" closed as not planned; the suites run once per version (AGENTS_SUITES=version)`);
}

// AGENTS_SUITES=version, once per pass. Each version (the epics' `version:*`
// label) gets a **suites epic**: an epic whose branch is the version branch,
// `version/<v>`, in a milestone of its own.
//   - It is filed, with the branch cut from main, for a version that has
//     open epics and none closed yet: a version already landing on main
//     when the setting is turned on stays as it was (per-epic runs, PRs to
//     main). File one by hand, with the marker, to move such a version over.
//   - While it is open, the version's epics branch from and merge into the
//     version branch (epicBase), and run no suite. Main is merged into the
//     version branch as it moves; a conflict becomes a conflict ticket of
//     the suites epic, like any epic's.
//   - When every epic of the version is closed (parked `backlog` epics
//     don't count), each suite stale on the version branch gets a Run
//     ticket under the suites epic: it runs on the version branch, and its
//     failures are bugs fixed there.
//   - When nothing in its milestone is open, verifyEpic opens the version
//     branch's PR to main and asks you to merge it: the release.
function versionSuites() {
  const epics = ghJson<{ number: number; title: string; state: string; body: string; labels: { name: string }[]; milestone: { title: string } | null }[]>(
    "issue", "list", "--state", "all", "--label", LABEL.epic, "--json", "number,title,state,body,labels,milestone", "--limit", "500",
  );
  const versions = new Map<string, typeof epics>();
  for (const e of epics) {
    const v = versionOf(e.labels);
    if (v) versions.set(v, [...(versions.get(v) ?? []), e]);
  }
  for (const [version, list] of versions) {
    const built = list.filter((e) => !e.body.includes(VERSION_SUITES) && !e.labels.some((l) => l.name === LABEL.backlog));
    if (!list.some((e) => e.body.includes(VERSION_SUITES))) {
      if (built.some((e) => e.state === "OPEN") && built.every((e) => e.state === "OPEN")) fileSuitesEpic(version);
      continue;
    }
    const mine = suitesEpics().get(version);
    if (!mine) continue; // closed (the version is on main), or hand-made without a version branch
    git(undefined, "fetch", "--quiet", "origin", "main");
    if (!tryGit(undefined, "ls-remote", "--exit-code", "--heads", "origin", mine.branch)) {
      git(undefined, "push", "--quiet", "origin", `origin/main:refs/heads/${mine.branch}`);
      log(`version ${version}: cut ${mine.branch} from main`);
    }
    git(undefined, "fetch", "--quiet", "origin", mine.branch);
    const epic = epicFor(mine.milestone);
    // Keep the version branch on top of main: bug fixes and other versions land there meanwhile.
    if (epic && !tryGit(undefined, "merge-base", "--is-ancestor", "origin/main", `origin/${mine.branch}`)) prepareEpic(epic);
    if (built.length && built.every((e) => e.state !== "OPEN")) fileVersionRuns(version, mine);
  }
}

function fileSuitesEpic(version: string) {
  const branch = `version/${version}`;
  const titles = gh("api", `repos/${repo}/milestones?state=all&per_page=100`, "--paginate", "--jq", ".[].title").split("\n");
  const next = Math.max(0, ...titles.map((t) => Number(t.match(/^(\d+):/)?.[1] ?? 0))) + 1;
  const milestone = `${String(next).padStart(2, "0")}: ${version} / Slow suites and release`;
  git(undefined, "fetch", "--quiet", "origin", "main");
  if (!tryGit(undefined, "ls-remote", "--exit-code", "--heads", "origin", branch)) git(undefined, "push", "--quiet", "origin", `origin/main:refs/heads/${branch}`);
  gh("api", "--method", "POST", `repos/${repo}/milestones`, "-f", `title=${milestone}`);
  const url = gh("issue", "create", "--title", `${version}: the slow suites, then main`, "--label", `${LABEL.epic},version:${version}`, "--milestone", milestone, "--body",
    `> *This was generated by AI in the agent loop.*\n\n**Branch:** \`${branch}\`\n\n## Destination\n\n` +
    `${version} reaches \`main\` in one piece, after the slow suites of \`test-suites/\` ran on it (\`AGENTS_SUITES=version\`).\n\n` +
    `- Every epic of ${version} branches from \`${branch}\` and merges into it, not into \`main\`, and runs no suite.\n` +
    `- When the last of them is closed, each suite that is stale on \`${branch}\` gets a Run ticket here: green closes it, red files bugs in this milestone, fixed on \`${branch}\`.\n` +
    `- When nothing in this milestone is open, the loop opens the PR from \`${branch}\` to \`main\` and asks you to merge it. That merge is the release, and it closes this epic.\n\n${VERSION_SUITES}`).trim();
  suitesEpicsCache = undefined;
  epicCache.clear();
  log(`version ${version}: filed suites epic #${url.split("/").pop()} on ${branch}; the version's epics merge there from now on`);
}

// The runs of a finished version, filed once: a suites epic whose milestone
// already holds a Run ticket (open or closed, the loop's or yours) has them.
function fileVersionRuns(version: string, mine: SuitesEpic) {
  const filed = ghJson<{ labels: { name: string }[] }[]>("issue", "list", "--state", "all", "--milestone", mine.milestone, "--json", "labels", "--limit", "300")
    .some((i) => i.labels.some((l) => l.name === LABEL.suiteRun));
  if (filed) return;
  const head = git(undefined, "rev-parse", `origin/${mine.branch}`);
  if (versionChecked.has(`${version}@${head}`)) return;
  const stale: { s: Suite; last?: LastRun; touched: string[] }[] = [];
  for (const s of suitesAt(`origin/${mine.branch}`)) {
    if (!s.covers.length) continue;
    const last = lastSuiteRun(s.name);
    if (!last || !tryGit(undefined, "cat-file", "-e", `${last.sha}^{commit}`)) { stale.push({ s, touched: [] }); continue; } // never ran green
    const touched = git(undefined, "diff", "--name-only", `${last.sha}...origin/${mine.branch}`).split("\n").filter((f) => f && s.covers.some((g) => matchesGlob(f, g)));
    if (touched.length) stale.push({ s, last, touched });
  }
  if (!stale.length) {
    // Nothing to run: one ticket for the record, closed at once, so the suites epic counts as planned and its PR to main opens.
    versionChecked.add(`${version}@${head}`);
    const url = gh("issue", "create", "--title", `Suites of ${version}: none stale`, "--label", LABEL.suiteRun, "--milestone", mine.milestone, "--body",
      `> *This was generated by AI in the agent loop.*\n\nEvery epic of ${version} is closed, and no suite in \`test-suites/\` covers what \`${mine.branch}\` changed since its last green run (at ${head.slice(0, 7)}). Nothing to run.\n\nPart of #${mine.number}.`).trim();
    gh("issue", "close", url.split("/").pop()!);
    log(`version ${version} is finished and no suite is stale on ${mine.branch}: nothing to run`);
    return;
  }
  for (const { s, last, touched } of stale) {
    const time = suiteTime(s, last);
    const risk = last ? suiteRisk(s, last.sha, `origin/${mine.branch}`) : undefined;
    const over = s.runsVia !== "human" && SUITE_MAX_MINUTES > 0 && time.minutes > SUITE_MAX_MINUTES;
    const needs = over
      ? `**Needs you:** decide on **${s.name}**: it takes about ${durationOf(time.minutes)}, over the loop's ${durationOf(SUITE_MAX_MINUTES)} limit (\`AGENTS_SUITE_MAX_MINUTES\`). ` +
        `Run it yourself on \`${mine.branch}\` and close this, relabel it \`${LABEL.build}\` (remove \`${LABEL.human}\`) to have the loop run it however long it takes, or close it as not planned to skip it.\n\n`
      : "";
    const why = last
      ? `\`${mine.branch}\` changed ${touched.length} file(s) that \`${s.file}\` covers since its last green run (#${last.number}, ${last.on})`
      : `\`${s.file}\` has no green run on record`;
    const created = gh("issue", "create", "--title", `Run ${s.name}`, "--label", [LABEL.suiteRun, s.runsVia === "human" || over ? LABEL.human : LABEL.build].join(","), "--milestone", mine.milestone, "--body",
      `> *This was generated by AI in the agent loop.*\n\n${needs}${version} is finished: ${why}. It runs on \`${mine.branch}\`; green closes this ticket, red files bugs in this milestone that it then waits on. \`${mine.branch}\` gets its PR to \`main\` once every run is closed.\n\n` +
      `- Suite: \`${s.file}\`\n- Command: \`${s.command}\`\n- Takes: ${s.takes || "?"}\n${time.line}\n${risk?.line ?? "- Risk: unknown (no earlier green run to read a diff from)"}\n- Runs via: ${s.runsVia}\n\nPart of #${mine.number}.\n\n${SUITE_CHECK}`);
    if (over) askSuiteRun(created, s.name, time.minutes, mine.branch);
  }
  log(`version ${version} is finished: filed ${stale.length} run(s) on ${mine.branch} under suites epic #${mine.number} (${stale.map(({ s }) => s.name).join(", ")})`);
}
const versionChecked = new Set<string>();

// A suite's last recorded time: the newest closed "Run <suite>" ticket whose
// report reads "Ran <suite> on <sha>: green in <duration>." (suite-prompt.md).
// It is measured where the loop runs, so it beats the suite file's `takes`,
// which a person wrote once; `takes` stands in until a run records one.
type LastRun = { minutes: number; number: number; on: string; sha: string };
function lastSuiteRun(name: string): LastRun | undefined {
  try {
    const runs = ghJson<{ number: number; title: string; closedAt: string; comments: { body: string }[] }[]>(
      "issue", "list", "--state", "closed", "--label", LABEL.suiteRun, "--search", `"Run ${name}" in:title`,
      "--json", "number,title,closedAt,comments", "--limit", "30",
    ).filter((r) => r.title === `Run ${name}`).sort((a, b) => b.closedAt.localeCompare(a.closedAt));
    for (const r of runs) for (const c of [...r.comments].reverse()) {
      const m = c.body.match(/\bRan \S+ on ([0-9a-f]{7,40}): green in ((?:\d+\s*h)?\s*(?:\d+\s*m)?)/);
      const minutes = m && minutesOf(m[2]);
      if (m && minutes) return { minutes, number: r.number, on: r.closedAt.slice(0, 10), sha: m[1] };
    }
  } catch { /* GitHub can't be asked: `takes` stands in */ }
  return undefined;
}
// How long the suite is expected to take, and the ticket line that says so.
function suiteTime(s: Suite, last = lastSuiteRun(s.name)): { minutes: number; line: string } {
  return last
    ? { minutes: last.minutes, line: `- Last run: ${durationOf(last.minutes)} (#${last.number}, ${last.on})` }
    : { minutes: takesMinutes(s.takes), line: `- Last run: none recorded; the suite file says it takes ${s.takes || "?"}` };
}

// How much of what a suite covers changed between two refs: the risk of
// not running it, read from the diff alone. Tests and docs count apart: they
// can't break what the suite checks. Low is a small change (or none) to the
// covered source, high a wide one; the figures are on the ticket either way,
// because a count can't tell a rename from a model change.
const NOT_SOURCE = /(^|\/)(tests?|__tests__|e2e|docs?|fixtures)\/|\.(test|spec|bench|benchmark|stories)\.[^/]+$|(^|\/)test_[^/]+\.py$|_test\.(py|go)$|\.mdx?$/;
type Risk = { level: "low" | "medium" | "high"; line: string };
function suiteRisk(s: Suite, from: string, to: string): Risk | undefined {
  let rows: string[];
  try { rows = git(undefined, "diff", "--numstat", "--no-renames", `${from}...${to}`).split("\n").filter(Boolean); } catch { return undefined; }
  let files = 0, lines = 0, other = 0;
  for (const row of rows) {
    const [added, deleted, file] = row.split("\t");
    if (!file || !s.covers.some((g) => matchesGlob(file, g))) continue;
    if (NOT_SOURCE.test(file)) { other++; continue; }
    files++;
    lines += (Number(added) || 0) + (Number(deleted) || 0);
  }
  const level = !files || (files <= 2 && lines <= 30) ? "low" : files >= 10 || lines >= 300 ? "high" : "medium";
  const what = files ? `${files} source file(s), ${lines} line(s) changed in what it covers` : "no source file changed in what it covers";
  return { level, line: `- Risk: ${level} (computed from the diff: ${what}${other ? `, plus ${other} test or doc file(s)` : ""})` };
}

// A Run ticket filed over the time limit is a person's from the start: with
// two-way Slack the loop asks whether to run it, instead of leaving it there.
function askSuiteRun(created: string, name: string, minutes: number, branch: string) {
  const n = Number(created.match(/\/issues\/(\d+)/)?.[1]);
  if (!TWO_WAY || !n) return;
  void ask(`Run ${name} (#${n}) on ${branch}? It takes about ${durationOf(minutes)}, over the loop's ${durationOf(SUITE_MAX_MINUTES)} limit. ${issueUrl(n)}`, { n, suite: true });
}

// A Run ticket's turn has come (it is unblocked and labelled for an agent).
// The first time, the loop writes on it what is now known and wasn't when
// the ticket was planned: what the branch really changed in what the suite
// covers, and how long the last run took. Then the budget decides: under it
// the loop runs the suite; over it the ticket becomes a person's, who runs
// it, relabels it for the agents (the loop then runs it, however long), or
// closes it to skip. Returns whether the loop runs it now.
function suiteTurn(issue: { number: number; title: string; body: string }, epic?: Epic): boolean {
  if (issue.body.includes(SUITE_CHECK)) return true;
  const comments = ghJson<string[]>("issue", "view", String(issue.number), "--json", "comments", "--jq", "[.comments[].body]");
  if (comments.some((c) => c.includes(SUITE_CHECK))) return true;
  const base = epic ? epic.branch : "main";
  tryGit(undefined, "fetch", "--quiet", "origin", "main", base);
  const s = suitesAt(`origin/${base}`).find((x) => issue.title === `Run ${x.name}`);
  if (!s) return true; // no such suite on the branch: the agent reports that
  const last = lastSuiteRun(s.name);
  const time = suiteTime(s, last);
  // Under an epic, the epic's own diff; against main, what moved since the last green run.
  const risk = epic ? suiteRisk(s, "origin/main", `origin/${base}`)
    : last && tryGit(undefined, "cat-file", "-e", `${last.sha}^{commit}`) ? suiteRisk(s, last.sha, "origin/main") : undefined;
  const planned = issue.body.match(/^[-*]?\s*Risk:\s*(low|medium|high)\b/im)?.[1].toLowerCase();
  const riskLine = (risk?.line ?? "- Risk: unknown (no diff to read it from)") + (planned && risk && planned !== risk.level ? `; planned as ${planned}` : "");
  const over = SUITE_MAX_MINUTES > 0 && time.minutes > SUITE_MAX_MINUTES;
  const facts = `${time.line}\n${riskLine}\n\n${SUITE_CHECK}`;
  if (!over) {
    comment(issue.number, `**${s.name}** runs now, on \`${base}\`.\n\n${facts}`);
    return true;
  }
  comment(issue.number,
    `**Needs you:** decide on **${s.name}**: it takes about ${durationOf(time.minutes)}, over the loop's ${durationOf(SUITE_MAX_MINUTES)} limit (\`AGENTS_SUITE_MAX_MINUTES\`), and its risk reads ${risk?.level ?? "unknown"}.\n\n` +
    `- Run it yourself on \`${base}\` (\`${s.command}\`), comment \`Ran ${s.name} on <sha>: green in <duration>.\` and close this.\n` +
    `- Or have the loop run it, however long it takes: \`gh issue edit ${issue.number} --remove-label ${LABEL.human} --add-label ${LABEL.build}\`\n` +
    `- Or skip it: \`gh issue close ${issue.number} --reason "not planned"\`\n\n${facts}`);
  gh("issue", "edit", String(issue.number), "--remove-label", LABEL.build, "--add-label", LABEL.human);
  if (TWO_WAY) void ask(`Run ${s.name} (#${issue.number})? It takes about ${durationOf(time.minutes)}, over the loop's ${durationOf(SUITE_MAX_MINUTES)} limit, and its risk reads ${risk?.level ?? "unknown"}. ${issueUrl(issue.number)}`, { n: issue.number, suite: true });
  log(`#${issue.number}: ${s.name} takes about ${durationOf(time.minutes)}, over the ${SUITE_MAX_MINUTES} min limit; handed to a person (risk ${risk?.level ?? "unknown"})`);
  return false;
}

// The person's calls that settle a failed check: every ticket closed since the
// check set its status is a "Verify-epic: needs a person's call" ticket, closed
// as done. Empty when anything else closed since (a failure closed without a
// commit, a call closed as not planned): that failure stands.
const PERSONS_CALL = "Verify-epic: needs a person's call";
function callsPassed(items: { number: number; title: string; state: string; stateReason: string | null; closedAt: string | null }[], since: string): number[] {
  const after = items.filter((i) => i.state === "CLOSED" && i.closedAt && since && Date.parse(i.closedAt) > Date.parse(since));
  return after.every((i) => i.title.startsWith(PERSONS_CALL) && i.stateReason === "COMPLETED") ? after.map((i) => i.number) : [];
}

// The commit's verify-epic status: its state ("" when none) and when it was set.
function commitStatus(sha: string, context: string): { state: string; updatedAt: string; description: string } {
  const found = gh("api", `repos/${repo}/commits/${sha}/status`, "--jq", `[.statuses[] | select(.context=="${context}")][0] // {} | "\\(.state // "") \\(.updated_at // "") \\(.description // "")"`);
  const [state = "", updatedAt = "", ...description] = found.split(" ");
  return { state, updatedAt, description: description.join(" ") };
}
// A pending status this machine's loop set, read when no such job runs here:
// the loop that set it stopped before the job ended. It is run again at once,
// not once the status has gone stale.
// The folder is part of it: two clones on one machine are two loops.
const HERE = `(agent loop on ${hostname()}, ${createHash("sha1").update(process.cwd()).digest("hex").slice(0, 6)})`;
const leftBehind = (status: { state: string; description: string }) => status.state === "pending" && status.description.includes(HERE);
const verifyStatus = (sha: string) => commitStatus(sha, "verify-epic");
const verifyState = (sha: string) => verifyStatus(sha).state;

// The epic branch's earlier heads, newest first. Read from git: GitHub lists a
// PR's first 250 commits only, so a long epic's newest ones are missing there.
const headsBefore = (head: string) => git(undefined, "rev-list", "--first-parent", "--max-count=30", head).split("\n").filter(Boolean).slice(1);

// A new head commit that only changes loop or docs files (AGENTS_VERIFY_SKIP)
// since the newest verified commit inherits its green status, without a run.
function carryVerified(branch: string, head: string): boolean {
  if (!VERIFY_SKIP.length) return false;
  for (const sha of headsBefore(head)) {
    const state = verifyState(sha);
    if (!state || state === "error" || state === "pending") continue; // never finished
    if (state !== "success") return false; // the newest check didn't pass: check again
    const changed = git(undefined, "diff", "--name-only", sha, head).split("\n").filter(Boolean);
    if (!changed.every((f) => VERIFY_SKIP.some((g) => matchesGlob(f, g)))) return false;
    gh("api", `repos/${repo}/statuses/${head}`, "-f", "state=success", "-f", "context=verify-epic",
      "-f", `description=carried from ${sha.slice(0, 7)}: only loop/docs files changed`);
    log(`${branch}: verify-epic carried from ${sha.slice(0, 7)} to ${head.slice(0, 7)} (only loop/docs files changed)`);
    return true;
  }
  return false;
}

// `**` crosses folders, `*` doesn't; a glob with no `/` matches the file name
// in any folder (`*.md`), like .gitignore.
function matchesGlob(file: string, glob: string): boolean {
  const re = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\0").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\0/g, ".*");
  return new RegExp(`^${glob.includes("/") ? "" : "(.*/)?"}${re}$`).test(file);
}

// Fast mode: a verified epic PR is merged, which closes the epic and frees the
// epics it blocks. Its checks are read first: while one is pending the epic
// waits, and a red one becomes a bug ticket under the epic (once per head
// commit). That ticket holds the epic like any open ticket until an agent makes
// CI green on the epic branch; the new head is then verified and merged. A
// merge GitHub still refuses (a required review, say) is asked of you once per PR.
const mergeAsked = new Set<number>();
// The loop's own checks on an epic PR: `verify-epic` is the status it sets,
// `epic-gate` the status computed from it and from the milestone. Neither is
// a CI job, so neither can be "fixed" on the branch: a "CI is red" ticket
// for `epic-gate` kept the milestone open, which kept `epic-gate` red.
const OWN_CHECKS = ["epic-gate", "verify-epic"];
const GATE_WAIT_MINUTES = 30;
const gateRedSince = new Map<string, number>(); // head commit → when its gate was first seen red

async function mergeEpic(pr: { number: number; headRefOid: string }, e: { number: number; labels: { name: string }[] }, branch: string, milestone: string, base = "main"): Promise<number> {
  const all = prChecks(pr.number);
  const checks = all.filter((c) => !OWN_CHECKS.includes(c.name));
  if (checks.some((c) => c.bucket === "pending")) return 0;
  const red = checks.filter((c) => c.bucket === "fail" || c.bucket === "cancel");
  if (red.length) return redChecksTicket(pr, e, branch, milestone, red);
  // The gate is evaluated by a workflow, a minute or so after the status it
  // reads: red here usually means "not evaluated yet". Wait for it; one that
  // stays red is yours to read (mocks/ left in the code, say), asked once.
  if (all.some((c) => c.name === "epic-gate" && (c.bucket === "fail" || c.bucket === "pending"))) {
    const since = gateRedSince.get(pr.headRefOid) ?? Date.now();
    gateRedSince.set(pr.headRefOid, since);
    if (Date.now() - since > GATE_WAIT_MINUTES * 60_000 && !mergeAsked.has(pr.number)) {
      mergeAsked.add(pr.number);
      let why = "";
      try { why = gh("api", `repos/${repo}/commits/${pr.headRefOid}/status`, "--jq", '[.statuses[] | select(.context=="epic-gate")][0].description // ""'); } catch { /* the link says it */ }
      await ask(`Epic #${e.number} is verified and its CI is green, but \`epic-gate\` has been red on PR #${pr.number} for ${GATE_WAIT_MINUTES} min${why ? ` ("${why}")` : ""}: https://github.com/${repo}/pull/${pr.number}`);
    }
    return 0;
  }
  for (const method of ["--merge", "--squash"]) {
    try {
      gh("pr", "merge", String(pr.number), method);
      // "Closes #n" only works from the default branch.
      if (base !== "main") gh("issue", "close", String(e.number), "--comment", `> *This was generated by AI in the agent loop.*\n\nMerged into \`${base}\` by PR #${pr.number}. It reaches \`main\` with its version, once the version's suite runs are closed.`);
      await alert(`Epic #${e.number} merged to ${base} (fast mode): PR #${pr.number}.`);
      return 1;
    } catch { /* try the next method */ }
  }
  if (!mergeAsked.has(pr.number)) {
    mergeAsked.add(pr.number);
    await ask(`Epic #${e.number} is verified, but GitHub refused to merge PR #${pr.number}. Merge it yourself: https://github.com/${repo}/pull/${pr.number}`);
  }
  return 0;
}

// Supersonic: a standalone ticket's PR ("Fixes #n", opened by the loop) is
// merged too. It has no verify-epic, so CI on top of today's main is the
// gate: a PR behind main gets main merged in first (which reruns CI), one
// with a pending check waits, and a green one merges, which closes its
// ticket. A red check, a conflict with main, or a merge GitHub refuses is
// asked of you once per head commit.
const ticketPrAsked = new Set<string>();

async function mergeTicketPrs(): Promise<number> {
  const prs = ghJson<{ number: number; title: string; body: string; headRefName: string; headRefOid: string; isDraft: boolean }[]>(
    "pr", "list", "--state", "open", "--base", "main", "--json", "number,title,body,headRefName,headRefOid,isDraft", "--limit", "100",
  );
  let merged = 0;
  for (const pr of prs) {
    if (stopRequested()) break;
    const n = Number(pr.body.match(/^Fixes #(\d+)/)?.[1]);
    if (!n || pr.isDraft || !pr.body.includes("generated by AI in the agent loop")) continue;
    const issue = ghJson<{ state: string; labels: { name: string }[] }>("issue", "view", String(n), "--json", "state,labels");
    const labels = issue.labels.map((l) => l.name);
    if (issue.state !== "OPEN" || !labels.includes(LABEL.review) || labels.includes(LABEL.manual) || modeOf(labels) !== "supersonic") continue;
    const once = async (why: string) => {
      const key = `${pr.number}@${pr.headRefOid}`;
      if (ticketPrAsked.has(key)) return;
      ticketPrAsked.add(key);
      await ask(`PR #${pr.number} (#${n}, supersonic) can't merge on its own: ${why}. https://github.com/${repo}/pull/${pr.number}`);
    };
    try {
      const behind = Number(gh("api", `repos/${repo}/compare/main...${pr.headRefName}`, "--jq", ".behind_by"));
      if (behind > 0) {
        try {
          gh("pr", "update-branch", String(pr.number));
          log(`PR #${pr.number}: merged main in (${behind} behind); CI reruns before it merges`);
          merged++;
        } catch {
          await once("it conflicts with main");
        }
        continue;
      }
      const checks = prChecks(pr.number);
      if (checks.some((c) => c.bucket === "pending")) continue;
      const red = checks.filter((c) => c.bucket === "fail" || c.bucket === "cancel");
      if (red.length) {
        await once(`red checks: ${red.map((c) => c.name).join(", ")}`);
        continue;
      }
      // Merge commits, like every other PR in this repo; squash when the repo allows only that.
      try { gh("pr", "merge", String(pr.number), "--merge"); } catch { gh("pr", "merge", String(pr.number), "--squash"); }
      await alert(`PR #${pr.number} merged to main (supersonic): ${pr.title}`);
      merged++;
    } catch (error) {
      if (isLimit(String(error))) throw error;
      await once(`GitHub refused: ${String(error).slice(0, 200)}`);
    }
  }
  return merged;
}

type Check = { name: string; bucket: string; link: string };

// The PR's checks; none when the repo has no CI. `gh pr checks` exits non-zero
// while a check is pending or failed, with the JSON still on stdout.
function prChecks(pr: number): Check[] {
  try {
    return JSON.parse(gh("pr", "checks", String(pr), "--json", "name,bucket,link"));
  } catch (error) {
    const stdout = (error as { stdout?: string }).stdout?.trim();
    return stdout ? JSON.parse(stdout) : [];
  }
}

// One bug per red head commit, under the epic so it holds the merge. A head
// whose ticket was closed without turning CI green isn't filed twice: the
// merge then fails and is asked of you as above.
function redChecksTicket(pr: { number: number; headRefOid: string }, e: { number: number; labels: { name: string }[] }, branch: string, milestone: string, red: Check[]): number {
  const sha = pr.headRefOid.slice(0, 7);
  const title = `CI is red on epic #${e.number}'s PR #${pr.number} at ${sha}`;
  if (ghJson<unknown[]>("issue", "list", "--state", "all", "--search", `in:title "${title}"`, "--json", "number").length) return 0;
  const labels = [LABEL.build, ...areasOf(e.labels).map((a) => `area:${a}`)];
  const shown = red.map((c) => `- **${c.name}**${c.link ? `: ${c.link}` : ""}`).join("\n");
  gh("issue", "create", "--title", title, "--label", labels.join(","), "--milestone", milestone, "--body",
    `> *This was generated by AI in the agent loop.*\n\nThe epic passed \`verify-epic\` at ${pr.headRefOid}, but these checks failed on PR #${pr.number}, so it can't merge:\n\n${shown}\n\n` +
    `Read each failed job's log, reproduce it locally, and push the fixes to \`${branch}\`. Fix the cause; don't skip or loosen a check. Once this closes, the new head is verified and the epic merges.\n\nPart of #${e.number}.`);
  log(`epic #${e.number}: ${red.length} check(s) red on PR #${pr.number}; filed "${title}"`);
  return 1;
}

// ---------------------------------------------------------------------------
// Triage (AGENTS_TRIAGE=1)
// ---------------------------------------------------------------------------

// The GitHub workflow reacts to events; the loop polls state instead, which
// needs no memory between passes and catches what happened while it was off.
// The same skips as the workflow's gate apply: what a skill created (epics,
// specs, maps, tickets under an epic) is already shaped, backlog is parked,
// and only the repo's own people get a new issue triaged.
type OpenIssue = {
  number: number;
  title: string;
  authorAssociation: string;
  author: { login: string } | null;
  lastEditedAt: string | null;
  editor: { login: string } | null;
  labels: { nodes: { name: string }[] };
  parent: { labels: { nodes: { name: string }[] } } | null;
  comments: { nodes: { body: string; createdAt: string; authorAssociation: string; author: { login: string } | null }[] };
};
type TriageJob = { n: number; title: string; why: string };

const TRUSTED = ["OWNER", "MEMBER", "COLLABORATOR"];
// Any of these means a person or an earlier triage already decided.
const TRIAGED = ["bug", "enhancement", "needs-scoping", LABEL.needsInfo, "wontfix", "split", LABEL.build, LABEL.bug, LABEL.human, LABEL.review];
const SHAPED = [LABEL.epic, "initiative", LABEL.spec, LABEL.backlog];
const shaped = (labels: string[]) => labels.some((l) => SHAPED.includes(l) || l.startsWith("wayfinder:"));
const TRIAGE_SKILL = ".claude/skills/triage/UNATTENDED.md";
// Triage that didn't finish (no decision, or no comment) isn't retried until
// the loop restarts: retrying every pass would keep the loop from idling.
const triageFailed = new Set<number>();
let triageSkillMissing = false;

function openIssues(): OpenIssue[] {
  const [owner, name] = repo.split("/");
  const query = `query($owner: String!, $name: String!, $endCursor: String) {
    repository(owner: $owner, name: $name) {
      issues(states: OPEN, first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          number title authorAssociation author { login } lastEditedAt editor { login }
          labels(first: 30) { nodes { name } }
          parent { labels(first: 20) { nodes { name } } }
          comments(last: 1) { nodes { body createdAt authorAssociation author { login } } }
        }
      }
    }
  }`;
  return gh("api", "graphql", "--paginate", "-F", `owner=${owner}`, "-F", `name=${name}`, "-f", `query=${query}`,
    "--jq", ".data.repository.issues.nodes[]")
    .split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

function triageJobs(): TriageJob[] {
  const jobs: TriageJob[] = [];
  for (const i of openIssues()) {
    const labels = i.labels.nodes.map((l) => l.name);
    if (triageFailed.has(i.number) || shaped(labels)) continue;
    const parent = i.parent?.labels.nodes.map((l) => l.name) ?? [];
    if (parent.some((l) => [LABEL.epic, "initiative", LABEL.map].includes(l))) continue;
    const reporter = i.author?.login;
    const job = (why: string) => jobs.push({ n: i.number, title: i.title, why });

    if (labels.includes(LABEL.triage)) { job("an earlier triage didn't finish, or someone asked for it with needs-triage"); continue; }
    if (!labels.some((l) => TRIAGED.includes(l))) {
      if (TRUSTED.includes(i.authorAssociation)) job("a new issue");
      continue;
    }
    if (!labels.includes(LABEL.needsInfo)) continue;
    // Waiting on information: a reply, or an edit made after the last triage
    // note, by the reporter or one of the repo's people, re-triages it.
    const last = i.comments.nodes[0];
    if (!last) continue;
    if (!isAiComment(last.body)) {
      if (TRUSTED.includes(last.authorAssociation) || last.author?.login === reporter) job("the reporter answered the triage notes");
    } else if (i.lastEditedAt && i.lastEditedAt > last.createdAt && (i.editor?.login === reporter || TRUSTED.includes(i.authorAssociation))) {
      job("the issue was edited after the triage notes");
    }
  }
  return jobs;
}

async function triage(): Promise<number> {
  if (!TRIAGE || SCOPED) return 0; // a scoped run works only on what it names
  if (!existsSync(TRIAGE_SKILL)) {
    if (!triageSkillMissing) await alert(`AGENTS_TRIAGE is on, but ${TRIAGE_SKILL} is missing: commit the triage skill to the repo (\`npx skills@latest add imick-io/skills\`).`);
    triageSkillMissing = true;
    return 0;
  }
  const jobs = triageJobs().slice(0, MAX_PARALLEL);
  if (!jobs.length) return 0;
  try { gh("label", "create", LABEL.triage, "--color", "ededed", "--description", "Triage hasn't finished", "--force"); } catch { /* exists */ }
  try { gh("label", "create", "split", "--color", "c5def5", "--description", "Split into one issue per ask", "--force"); } catch { /* exists */ }
  log(`triaging ${jobs.map((j) => `#${j.n}`).join(", ")}`);

  const settled = await Promise.allSettled(jobs.map(async (j) => {
    gh("issue", "edit", String(j.n), "--add-label", LABEL.triage);
    await sandcastle.run({
      sandbox: container(),
      name: `triage #${j.n}`,
      maxIterations: 1,
      agent: sandcastle.claudeCode(WORKER),
      promptFile: "./.sandcastle/triage-prompt.md",
      promptArgs: { ISSUE: String(j.n), TITLE: j.title, WHY: j.why },
    });
    const after = ghJson<{ labels: { name: string }[]; comments: { body: string }[] }>("issue", "view", String(j.n), "--json", "labels,comments");
    const labels = after.labels.map((l) => l.name);
    if (labels.includes(LABEL.triage) || !isAiComment(after.comments.at(-1)?.body ?? "")) {
      throw new Error("it finished without a decision and a triage comment; the issue stays as it is");
    }
    log(`#${j.n} triaged → ${labels.join(", ")}`);
  }));
  let done = 0;
  for (const [n, outcome] of settled.entries()) {
    if (outcome.status === "fulfilled") { done++; continue; }
    const reason = String(outcome.reason);
    if (isLimit(reason)) throw new Error(`usage limit: ${reason}`);
    triageFailed.add(jobs[n]!.n);
    await alert(`Triage failed on #${jobs[n]!.n}: ${reason.slice(0, 300)}. The loop leaves it until it restarts. ${issueUrl(jobs[n]!.n)}`);
  }
  return done;
}

// ---------------------------------------------------------------------------
// Fast mode: unblocking
// ---------------------------------------------------------------------------

type Waiting = Issue & { milestone: { title: string } | null };
const unblockSchema = z.object({
  outcome: z.enum(["decided", "assumed", "asked"]),
  route: z.enum(["build", "bug", "close"]).optional(),
  summary: z.string(),
});
const followSchema = z.object({ outcome: z.enum(["kept", "updated", "followup"]), summary: z.string() });
// Issues fast mode leaves to you: parked ones (backlog), planning artefacts
// with their own flow, and an epic waiting for its /brief.
// A Run ticket handed to a person (a suite only they can run, or a run that
// couldn't start) is theirs to run, not a question to answer.
// A `human-step` was written for a person from the start (a device session, an
// account, a go-live run): there is no question in it for fast mode to answer.
const NOT_UNBLOCKED = [LABEL.humanStep, LABEL.backlog, LABEL.manual, LABEL.epic, LABEL.spec, LABEL.map, LABEL.briefing, LABEL.unblocking, LABEL.suiteRun, "initiative", "needs-scoping"];
const labelledEpics = () => [LABEL.fast, LABEL.supersonic].some((label) => {
  try {
    return ghJson<unknown[]>("issue", "list", "--state", "open", "--label", label, "--json", "number", "--limit", "1").length > 0;
  } catch {
    return false; // no such label in this repo yet
  }
});
const lastIsAi = (i: Issue) => isAiComment(i.comments?.at(-1)?.body ?? AI_NOTE);

// The ready-for-human issues fast mode would take on. Reads only.
function unblockCandidates() {
  const answered = answeredInSlack(); // your answer is there: applying it is agent work in every mode
  return ghJson<Waiting[]>("issue", "list", "--state", "open", "--label", LABEL.human,
    "--json", "number,title,state,body,labels,comments,milestone", "--limit", "100")
    .filter((i) => !NOT_UNBLOCKED.some((l) => has(i, l)) && !(has(i, LABEL.asked) && lastIsAi(i))) // asked: wait for your comment
    .map((i) => {
      const epic = epicFor(i.milestone?.title);
      return { i, epic, mode: epic ? epic.mode : modeOf(i.labels.map((l) => l.name)) };
    })
    .filter(({ i, epic, mode }) => !epic?.manual && (unblocks(mode) || (answered.has(i.number) && !lastIsAi(i)))) // a hand-run epic's questions are the person's
    .filter(({ i, epic }) => inScope(i.number, epic, i.labels))
    .filter(({ i, epic }) => !(epic && i.title === conflictTitle(epic))); // conflicts have their own step, in every mode
}

// The "Resolve conflicts" issues an agent takes on, in every mode: not a
// hand-run epic's, not parked, and not one already asked of you and waiting
// for your comment. Reads only.
function conflictCandidates() {
  return ghJson<Waiting[]>("issue", "list", "--state", "open", "--label", LABEL.human, "--search", `in:title "Resolve conflicts between"`,
    "--json", "number,title,state,body,labels,comments,milestone", "--limit", "50")
    .filter((i) => !has(i, LABEL.backlog) && !has(i, LABEL.unblocking) && !(has(i, LABEL.asked) && lastIsAi(i)))
    .map((i) => ({ i, epic: epicFor(i.milestone?.title) }))
    .filter(({ i, epic }) => epic && !epic.manual && epicInScope(epic) && i.title === conflictTitle(epic)) as { i: Waiting; epic: Epic }[];
}

// An agent resolves each paused epic's merge with main. Returns how many moved on.
async function resolveEpicConflicts(): Promise<number> {
  const jobs = conflictCandidates().filter(({ i }) => !benched(`conflict#${i.number}`));
  if (!jobs.length) return 0;
  // Its labels, which a normal-mode repo may not have yet (fast mode's unblocking creates them).
  for (const [name, color] of [[LABEL.asked, "fbca04"], [LABEL.unblocking, "fbca04"]] as const) {
    try { gh("label", "create", name, "--color", color, "--force"); } catch { /* exists */ }
  }
  let moved = 0;
  for (const { i, epic } of jobs) {
    if (await resolveConflicts(i, epic)) { cleared(`conflict#${i.number}`); moved++; }
    else await strike(`conflict#${i.number}`, `Resolving the conflicts of ${epic.branch} (#${i.number})`, "not resolved this time");
  }
  return moved;
}

async function unblock(): Promise<number> {
  if (MODE === "normal" && !labelledEpics() && !answeredInSlack().size) return 0;
  for (const [name, color] of [[LABEL.fast, "d93f0b"], [LABEL.supersonic, "b60205"], [LABEL.asked, "fbca04"], [LABEL.assumed, "f9d0c4"], [LABEL.unblocking, "fbca04"]] as const) {
    try { gh("label", "create", name, "--color", color, "--force"); } catch { /* exists */ }
  }
  const approved = await approveSpecs();
  const followed = await followUps();
  const waiting = unblockCandidates().filter(({ i }) => !benched(`unblock#${i.number}`)).slice(0, MAX_PARALLEL);
  if (!waiting.length) return approved + followed;
  log(`unblocking ${waiting.map(({ i }) => `#${i.number}`).join(", ")}`);

  const settled = await Promise.allSettled(waiting.map(async ({ i, mode }) => {
    gh("issue", "edit", String(i.number), "--add-label", LABEL.unblocking);
    unblockingIssues.add(i.number);
    try {
      // Runs on the host's checkout (no branchStrategy) and only reads: no
      // install hook, or it would install into the host's node_modules.
      const run = await sandcastle.run({
        sandbox: container(),
        name: `unblock #${i.number}`,
        maxIterations: 1,
        agent: sandcastle.claudeCode(PLANNER),
        promptFile: "./.sandcastle/unblock-prompt.md",
        promptArgs: { ISSUE: String(i.number), TITLE: i.title, THRESHOLD: String(THRESHOLD), MODE: mode },
        output: sandcastle.Output.object({ tag: "unblock", schema: unblockSchema }),
      });
      const result = unblockSchema.parse(run.output);
      if (result.outcome === "asked") {
        gh("issue", "edit", String(i.number), "--add-label", LABEL.asked);
        await ask(`Your answer needed on #${i.number} ${i.title}: ${result.summary} Reply on the issue: ${issueUrl(i.number)}`, { n: i.number });
        return;
      }
      const edit = ["issue", "edit", String(i.number), "--remove-label", LABEL.human, ...(has(i, LABEL.asked) ? ["--remove-label", LABEL.asked] : [])];
      if (result.route === "close") {
        gh(...edit);
        gh("issue", "close", String(i.number));
      } else {
        // Back to the agents' queue, which only takes unassigned issues.
        const assignees = ghJson<string[]>("issue", "view", String(i.number), "--json", "assignees", "--jq", "[.assignees[].login]");
        gh(...edit, "--add-label", result.route === "bug" ? LABEL.bug : LABEL.build, ...assignees.flatMap((a) => ["--remove-assignee", a]));
      }
      if (result.outcome === "assumed") {
        gh("issue", "edit", String(i.number), "--add-label", LABEL.assumed);
        noteAssumed({ n: i.number, title: i.title, summary: result.summary });
      }
      log(`#${i.number} unblocked (${result.outcome}): ${result.summary}`);
    } finally {
      gh("issue", "edit", String(i.number), "--remove-label", LABEL.unblocking);
      unblockingIssues.delete(i.number);
    }
  }));
  let decided = 0;
  for (const [n, outcome] of settled.entries()) {
    const key = `unblock#${waiting[n]!.i.number}`;
    if (outcome.status === "fulfilled") { cleared(key); decided++; continue; }
    const reason = String(outcome.reason);
    if (isLimit(reason)) throw new Error(`usage limit: ${reason}`);
    await strike(key, `Unblocking #${waiting[n]!.i.number}`, reason);
    if ((strikes.get(key)?.count ?? 0) < STRIKE_ALERT) await alert(`Unblocking #${waiting[n]!.i.number} failed: ${reason.slice(0, 300)}`);
  }
  return approved + followed + decided;
}

// Supersonic: you commented on something the loop assumed. An agent compares
// your answer with the assumption: the same, it's kept; different, the issue
// is edited (not built yet) or a follow-up ticket is filed (already built).
// The assumed issues you've commented on since. Reads only.
const followUpCandidates = () => ghJson<Waiting[]>("issue", "list", "--state", "all", "--label", LABEL.assumed,
  "--json", "number,title,state,body,labels,comments,milestone", "--limit", "50")
  .filter((i) => !lastIsAi(i) && !has(i, LABEL.unblocking) && inScope(i.number, epicFor(i.milestone?.title), i.labels));

async function followUps(): Promise<number> {
  const answered = followUpCandidates().filter((i) => !benched(`follow#${i.number}`)).slice(0, MAX_PARALLEL);
  let done = 0;
  for (const i of answered) {
    gh("issue", "edit", String(i.number), "--add-label", LABEL.unblocking);
    unblockingIssues.add(i.number);
    try {
      // Runs on the host's checkout (no branchStrategy) and only reads: no
      // install hook, or it would install into the host's node_modules.
      const run = await sandcastle.run({
        sandbox: container(),
        name: `follow up #${i.number}`,
        maxIterations: 1,
        agent: sandcastle.claudeCode(PLANNER),
        promptFile: "./.sandcastle/followup-prompt.md",
        promptArgs: { ISSUE: String(i.number), TITLE: i.title },
        output: sandcastle.Output.object({ tag: "followup", schema: followSchema }),
      });
      const result = followSchema.parse(run.output);
      gh("issue", "edit", String(i.number), "--remove-label", LABEL.assumed);
      log(`#${i.number} followed up (${result.outcome}): ${result.summary}`);
      cleared(`follow#${i.number}`);
      done++;
    } catch (error) {
      const reason = String(error);
      if (isLimit(reason)) throw error;
      await strike(`follow#${i.number}`, `Following up #${i.number}`, reason);
      if ((strikes.get(`follow#${i.number}`)?.count ?? 0) < STRIKE_ALERT) await alert(`Following up #${i.number} failed: ${reason.slice(0, 300)}`);
    } finally {
      gh("issue", "edit", String(i.number), "--remove-label", LABEL.unblocking);
      unblockingIssues.delete(i.number);
    }
  }
  return done;
}

// Supersonic: what the loop assumed reaches you once a day, not one ping each.
// Kept in a file so a restarted loop doesn't lose it.
type DigestItem = { n: number; title: string; summary: string };
function readDigest(): { sentAt: number; items: DigestItem[] } {
  try {
    return JSON.parse(readFileSync(DIGEST_FILE, "utf8"));
  } catch {
    return { sentAt: Date.now(), items: [] };
  }
}
function noteAssumed(item: DigestItem) {
  const digest = readDigest();
  digest.items.push(item);
  writeFileSync(DIGEST_FILE, JSON.stringify(digest));
}
async function sendDigest() {
  const digest = readDigest();
  if (!digest.items.length || Date.now() - digest.sentAt < DIGEST_HOURS * 3_600_000) return;
  const lines = digest.items.map((i) => `• #${i.n} ${i.title}: ${i.summary} ${issueUrl(i.n)}`);
  await ask(`Supersonic digest: the loop assumed ${digest.items.length} call(s) since the last one. Comment on an issue to change a call; a follow-up ticket fixes what's already built.\n${lines.join("\n")}`);
  writeFileSync(DIGEST_FILE, JSON.stringify({ sentAt: Date.now(), items: [] }));
}

// `main` conflicts with an epic branch: an agent resolves the merge. It gets
// the merge committed with its conflict markers, on a scratch branch; once it
// has resolved them, the loop lands a clean merge commit (the resolved tree,
// parents the epic tip and main) on the epic branch. An agent that can't
// resolve it explains on the ticket, and you're asked.
// Whether the issue moved on: resolved, or asked of you. False when it
// failed, or the epic branch moved underneath it.
async function resolveConflicts(issue: Issue, epic: Epic): Promise<boolean> {
  const n = issue.number;
  gh("issue", "edit", String(n), "--add-label", LABEL.unblocking);
  unblockingIssues.add(n);
  const branch = `agent/conflicts-${epic.number}`;
  try {
    const path = epicWorktree(epic);
    // Like any push to an open epic PR: CI waits while the epic has tickets for agents.
    const skipCi = skipsCi(epic) ? ` ${SKIP_CI}` : "";
    if (tryGit(path, "merge", ...(skipCi ? ["-m", `Merge ${epic.base} into ${epic.branch}${skipCi}`] : ["--no-edit"]), "--quiet", `origin/${epic.base}`)) { // resolved meanwhile, e.g. on main
      git(path, "push", "--quiet", "origin", epic.branch);
      gh("issue", "close", String(n), "--comment", `> *This was generated by AI in the agent loop.*\n\n\`${epic.base}\` now merges cleanly into \`${epic.branch}\`.`);
      return true;
    }
    tryGit(path, "merge", "--abort");
    const base = git(path, "rev-parse", "HEAD");
    const main = git(undefined, "rev-parse", `origin/${epic.base}`); // the side merged in: main, or the version branch

    freeBranch(branch);
    git(undefined, "branch", "-f", branch, base);
    const scratch = `${WORKTREES}/conflicts-${epic.number}`;
    git(undefined, "worktree", "add", "--quiet", scratch, branch);
    let files: string;
    try {
      tryGit(scratch, "merge", "--no-edit", "--quiet", main);
      files = git(scratch, "diff", "--name-only", "--diff-filter=U");
      git(scratch, "add", "-A");
      git(scratch, "commit", "--quiet", "--no-verify", "-m", `WIP: merge ${epic.base} into ${epic.branch}, conflicts unresolved`);
    } finally {
      tryGit(undefined, "worktree", "remove", "--force", scratch);
    }

    log(`resolving conflicts of ${epic.branch} with ${epic.base} (#${n})`);
    const box = await sandcastle.createSandbox({ branch, sandbox: container(branch, { merges: true }), hooks: mergeHooks });
    let commits = 0;
    try {
      const done = await box.run({
        name: `conflicts #${epic.number}`,
        maxIterations: 20,
        agent: sandcastle.claudeCode(PLANNER),
        promptFile: "./.sandcastle/conflicts-prompt.md",
        promptArgs: { ISSUE: String(n), BRANCH: branch, EPIC: String(epic.number), EPIC_BRANCH: epic.branch, BASE: epic.base, FILES: files },
      });
      commits = done.commits.length;
    } finally {
      await box.close();
    }

    const markers = tryGit(undefined, "grep", "-q", "-E", "^(<<<<<<<|>>>>>>>)( |$)", branch);
    if (!commits || markers) {
      gh("issue", "edit", String(n), "--add-label", LABEL.asked);
      await ask(`The loop couldn't resolve the conflicts between ${epic.branch} and ${epic.base} (epic #${epic.number}). See #${n}: ${issueUrl(n)}`, { n });
      return true;
    }
    const tree = git(undefined, "rev-parse", `${branch}^{tree}`);
    const merge = git(undefined, "commit-tree", tree, "-p", base, "-p", main, "-m",
      `Merge ${epic.base} into ${epic.branch}${skipCi}\n\nConflicts resolved by the agent loop (#${n}).`);
    if (!tryGit(path, "merge", "--ff-only", "--quiet", merge)) return false; // the epic branch moved: the next pass retries
    git(path, "push", "--quiet", "origin", epic.branch);
    gh("issue", "edit", String(n), "--remove-label", LABEL.human, ...(has(issue, LABEL.asked) ? ["--remove-label", LABEL.asked] : []));
    gh("issue", "close", String(n), "--comment",
      `> *This was generated by AI in the agent loop.*\n\nConflicts resolved by the loop and merged into \`${epic.branch}\` (${merge.slice(0, 7)}): ${files.split("\n").map((f) => `\`${f}\``).join(", ")}. They ship with the epic's PR (#${epic.number}): review them there.`);
    log(`${epic.branch}: conflicts with main resolved`);
    return true;
  } catch (error) {
    const reason = String(error);
    if (isLimit(reason)) throw error;
    await alert(`Resolving conflicts of ${epic.branch} failed: ${reason.slice(0, 300)}`);
    return false;
  } finally {
    tryGit(undefined, "branch", "-D", branch);
    gh("issue", "edit", String(n), "--remove-label", LABEL.unblocking);
    unblockingIssues.delete(n);
  }
}

// A spec waiting for review is approved when every line of its "Decided on
// autopilot" section is at or above the threshold. Otherwise, in fast mode,
// the lines below it are asked of you, once per spec version: comment your
// calls (the revise job applies them) or add `spec-approved` to accept them.
// Supersonic approves it anyway: the low lines stand as assumed, reach you in
// the digest, and your comment on the spec becomes follow-up tickets.
const SPEC_ASK = "**Fast mode: your call needed**";

// The specs fast mode would approve now, or ask you about. Reads only.
const specCandidates = () => ghJson<Waiting[]>("issue", "list", "--state", "open", "--label", LABEL.spec, "--label", LABEL.human,
  "--json", "number,title,state,body,labels,comments,milestone", "--limit", "50")
  .filter((s) => !has(s, LABEL.approved) && !has(s, LABEL.backlog) && unblocks(epicFor(s.milestone?.title)?.mode))
  .filter((s) => epicInScope(epicFor(s.milestone?.title)))
  .filter((s) => lastIsAi(s) && !s.comments?.at(-1)?.body.includes(SPEC_ASK)); // not a revision pending, nor waiting for you

async function approveSpecs(): Promise<number> {
  let approved = 0;
  for (const s of specCandidates()) {
    const mode = epicFor(s.milestone?.title)?.mode;
    const decided = s.body.split(/^## Decided on autopilot\s*$/m)[1]?.split(/^## /m)[0] ?? "";
    const low = decided.split("\n").filter((line) => Number(line.match(/(\d{1,3})%/)?.[1] ?? 100) < THRESHOLD);
    if (!low.length) {
      gh("issue", "edit", String(s.number), "--add-label", LABEL.approved);
      comment(s.number, `Approved by the loop in ${mode} mode: every decision taken on autopilot is at ${THRESHOLD}% or above. Its tickets are cut next.`);
      log(`spec #${s.number} approved (${mode} mode)`);
      approved++;
      continue;
    }
    if (mode === "supersonic") {
      gh("issue", "edit", String(s.number), "--add-label", LABEL.approved, "--add-label", LABEL.assumed);
      comment(s.number, `Approved by the loop in supersonic mode. ${low.length === 1 ? "This decision is" : "These decisions are"} below ${THRESHOLD}% and stand as assumed; comment here to change one, and a follow-up ticket fixes it.\n\n${low.join("\n")}`);
      noteAssumed({ n: s.number, title: s.title, summary: `${low.length} assumed decision(s) in the spec` });
      log(`spec #${s.number} approved with ${low.length} assumed decision(s) (supersonic)`);
      approved++;
      continue;
    }
    comment(s.number, `${SPEC_ASK}: ${low.length === 1 ? "this decision is" : "these decisions are"} below ${THRESHOLD}%. Comment your call on each (or that it stands), or add the \`spec-approved\` label to accept them as they are.\n\n${low.join("\n")}`);
    await ask(`Your call needed on ${low.length} decision(s) in spec #${s.number} ${s.title}: ${issueUrl(s.number)}`, { n: s.number });
  }
  return approved;
}

// ---------------------------------------------------------------------------
// Loop
// ---------------------------------------------------------------------------

// The tracker page is a convenience: a failed rebuild is logged, never fatal.
function syncTracker() {
  if (!existsSync("tracker/build.mjs")) return;
  try {
    execFileSync(process.execPath, ["tracker/build.mjs", "--no-open"], { stdio: "ignore", timeout: 120_000 });
  } catch (error) {
    log(`tracker rebuild failed: ${String(error).slice(0, 200)}`);
  }
}

// One loop per checkout. Two loops in the same folder share its worktrees:
// one freeing a branch for its run deletes the folder the other's agent works
// in, which then sits silent until the idle timeout (EveryShelf, 2026-10-28).
// Loops on different machines are fine: claims and check statuses keep them apart.
// Whether a process with this pid is alive (EPERM: alive, not ours).
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

// ---------------------------------------------------------------------------
// Scope (--epic, --tickets, --area)
// ---------------------------------------------------------------------------

type ScopeIssue = { number: number; title: string; state: string; labels: { name: string }[]; assignees: { login: string }[]; milestone: { title: string } | null };
const viewScoped = (n: number) =>
  ghJson<ScopeIssue>("issue", "view", String(n), "--json", "number,title,state,labels,assignees,milestone");

// What a scoped run won't touch among what it names, and why: said at start
// and in --dry-run, so a typo or a parked ticket doesn't look like a sleeping loop.
function scopeNotes(): string[] {
  const notes: string[] = [];
  const labelled = (i: ScopeIssue, l: string) => i.labels.some((x) => x.name === l);
  if (SCOPE_AREAS) {
    const epics = ghJson<{ number: number; labels: { name: string }[] }[]>(
      "issue", "list", "--state", "open", "--label", LABEL.epic, "--json", "number,labels", "--limit", "200");
    for (const a of SCOPE_AREAS) {
      if (a === "none") continue;
      if (!epics.some((e) => areasOf(e.labels).some((x) => x === a || x.startsWith(`${a}:`))))
        notes.push(`no open epic is labelled \`area:${a}\` (a typo? see docs/agents/team.md): only tickets outside epics with that label would run`);
    }
  }
  if (SCOPE_VERSIONS) {
    try {
      const epics = versionEpics();
      for (const v of SCOPE_VERSIONS) {
        const mine = epics.filter((e) => e.labels.some((l) => l.name === `version:${v}`));
        if (!mine.length) notes.push(`no open epic is labelled \`version:${v}\` (a typo?)`);
      }
    } catch { notes.push("the version's epics couldn't be read from GitHub"); }
  }
  for (const n of SCOPE_EPICS ?? []) {
    try {
      const e = viewScoped(n);
      if (!labelled(e, LABEL.epic)) notes.push(`#${n} isn't an epic (no \`${LABEL.epic}\` label): pass it with --tickets`);
      else if (e.state !== "OPEN") notes.push(`epic #${n} is closed`);
      else if (labelled(e, LABEL.manual)) notes.push(`epic #${n} is \`${LABEL.manual}\`: the loop never touches it (/run-epic builds it in a session)`);
      else if (labelled(e, LABEL.backlog)) notes.push(`epic #${n} is in the backlog: nothing under it runs until the label goes`);
      else if (labelled(e, LABEL.design)) notes.push(`epic #${n} is \`${LABEL.design}\`: nothing under it is planned or built until its screens are agreed (/product-design ${n})`);
    } catch { notes.push(`#${n} wasn't found`); }
  }
  for (const n of SCOPE_TICKETS ?? []) {
    try {
      const i = viewScoped(n);
      const epic = epicFor(i.milestone?.title);
      const waits = (why: string) => notes.push(`#${n} ${why}`);
      if (i.state !== "OPEN") waits("is closed");
      else if (labelled(i, LABEL.epic)) waits(`is an epic: pass it with --epic`);
      else if (!labelled(i, LABEL.build) && !labelled(i, LABEL.bug)) waits(`isn't \`${LABEL.build}\` or \`${LABEL.bug}\`, so it isn't queued (/run-ticket builds it in a session)`);
      else if (labelled(i, LABEL.backlog)) waits("is in the backlog");
      else if (i.assignees.length) waits(`is assigned to ${i.assignees.map((a) => `@${a.login}`).join(", ")}: unassign it to queue it`);
      else if (epic?.manual) waits(`is under \`${LABEL.manual}\` epic #${epic.number}: the loop never builds it (/run-ticket does)`);
      else if (epic?.design) waits(`is under \`${LABEL.design}\` epic #${epic.number}: it's built once the screens are agreed (/product-design ${epic.number})`);
      else if (Number(gh("api", `repos/${repo}/issues/${n}`, "--jq", ".issue_dependencies_summary.blocked_by // 0")) > 0) waits("is blocked: it starts when its blockers close");
      else if (epic && EPIC_GATE === "epic" && epicBlocked(epic)) waits(`waits for epic #${epic.number}, which other epics block`);
    } catch { notes.push(`#${n} wasn't found`); }
  }
  return notes;
}

// What's left in scope: an open epic (more can come under it: a spec to
// approve, a check's gaps, its PR to merge), or a ticket still queued for
// the agents. A ticket that landed, went into a PR (`ready-for-review`) or
// was handed to a person is done for this run.
function scopeLeft(): string[] {
  const left: string[] = [];
  if (SCOPE_VERSIONS) {
    versionEpicsCache = undefined; // asked after the pass: what closed in it is gone
    for (const e of versionEpics()) if (!e.labels.some((l) => l.name === LABEL.manual)) left.push(`epic #${e.number}`);
  }
  for (const n of SCOPE_EPICS ?? []) {
    try {
      const e = viewScoped(n);
      if (e.state === "OPEN" && e.labels.some((l) => l.name === LABEL.epic) && !e.labels.some((l) => l.name === LABEL.manual)) left.push(`epic #${n}`);
    } catch { /* not found: nothing to wait for */ }
  }
  for (const n of SCOPE_TICKETS ?? []) {
    try {
      const i = viewScoped(n);
      if (i.state === "OPEN" && i.labels.some((l) => l.name === LABEL.build || l.name === LABEL.bug) && !epicFor(i.milestone?.title)?.manual) left.push(`#${n}`);
    } catch { /* not found */ }
  }
  return left;
}

// ---------------------------------------------------------------------------
// Dry run (--dry-run): the next pass's choices, changing nothing
// ---------------------------------------------------------------------------

// Read by /why-sleeping (and you): it runs beside a live loop, takes no lock,
// and reads the live loop's status file for what it's building and has
// backed off. The planner isn't run: `build` is the queue it would pick from.
type DryItem = { number: number; title: string; what: string };
function dryRun() {
  let live: { pid?: number; state?: string; until?: string; lastPassAt?: string; building?: number[]; checking?: number[];
    unstarted?: { tickets: number[]; why: string[] }; backoff?: { key: string; count: number; until: string; what: string; why: string }[] } = {};
  try {
    const read = JSON.parse(readFileSync(STATUS_FILE, "utf8"));
    if (read.pid && alive(read.pid)) live = read;
  } catch { /* no loop running here */ }
  const backoff = (live.backoff ?? []).filter((b) => Date.parse(b.until) > Date.now());
  const off = (key: string) => backoff.some((b) => b.key === key);
  const item = (number: number, title: string, what: string): DryItem => ({ number, title, what });

  const ready = readyTickets();
  const free = MAX_PARALLEL - (live.building?.length ?? 0);
  const build = ready.filter((t) => !off(`build#${t.number}`))
    .map((t) => item(t.number, t.title, t.epic ? `build on ${t.epic.branch}` : `build, then a PR to main`));
  const plan = PLANNING ? planJobs().filter((j) => !off(`plan#${j.epic.number}`) && !conflictOpen(j.epic))
    .map((j) => item(j.epic.number, j.epic.title, `plan (${j.kind}${j.spec ? `, spec #${j.spec}` : j.map ? `, map #${j.map}` : ""})`)) : [];
  const verify = epicsToCheck().filter((e) => !(live.checking ?? []).includes(e.number));
  const triage = TRIAGE && !SCOPED && existsSync(TRIAGE_SKILL) ? triageJobs().map((j) => item(j.n, j.title, `triage: ${j.why}`)) : [];
  const fastOn = MODE !== "normal" || labelledEpics();
  const unblock = fastOn ? unblockCandidates().filter(({ i }) => !off(`unblock#${i.number}`))
    .map(({ i }) => item(i.number, i.title, "decide it, or ask you")) : [];
  const conflicts = conflictCandidates().filter(({ i }) => !off(`conflict#${i.number}`))
    .map(({ i, epic }) => item(i.number, i.title, `resolve ${epic.branch}'s merge with main (epic #${epic.number})`));
  const followUp = fastOn ? followUpCandidates().filter((i) => !off(`follow#${i.number}`)).map((i) => item(i.number, i.title, "follow up your comment")) : [];
  const specs = fastOn ? specCandidates().map((s) => item(s.number, s.title, "approve the spec, or ask you")) : [];
  const scope = SCOPED ? { epics: [...new Set([...(SCOPE_EPICS ?? []), ...versionEpicsKnown])], tickets: [...(SCOPE_TICKETS ?? [])], areas: [...(SCOPE_AREAS ?? [])], notes: scopeNotes(), left: scopeLeft() } : null;
  const result = {
    loop: live.pid ? { pid: live.pid, state: live.state, until: live.until, lastPassAt: live.lastPassAt, building: live.building ?? [], checking: live.checking ?? [], unstarted: live.unstarted } : null,
    freeSlots: Math.max(free, 0),
    scope,
    build, plan, verify, conflicts, triage, unblock, followUp, specs, backoff,
  };
  if (JSON_OUT) { console.log(JSON.stringify(result, null, 2)); return; }

  const at = (iso?: string) => iso ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "?";
  const out = ["# The loop's next pass (dry run: nothing was changed)", ""];
  out.push(live.pid
    ? `Loop running (pid ${live.pid}): ${live.state}${live.until ? ` until ~${at(live.until)}` : ""}, last pass ${at(live.lastPassAt)}${live.building?.length ? `, building ${live.building.map((n) => `#${n}`).join(", ")}` : ""}.`
    : "No loop running here: this is what one would do if started now.", "");
  if (scope) {
    out.push(SCOPE_ENDS
      ? `Scoped to ${SCOPE_LABEL}: nothing else is touched, and the run exits once nothing in scope is left${scope.left.length ? ` (left now: ${scope.left.join(", ")})` : " (nothing is: it would exit at once)"}.`
      : `Scoped to ${SCOPE_LABEL}: nothing else is touched (no triage), and the run keeps going like an unscoped one.`, "");
    if (scope.notes.length) out.push("## Named but not worked", ...scope.notes.map((n) => `- ${n}`), "");
  }
  const section = (title: string, items: DryItem[]) => {
    if (!items.length) return;
    out.push(`## ${title}`, ...items.map((i) => `- #${i.number} ${i.title}: ${i.what}`), "");
  };
  section(`Build (${result.freeSlots} free slot(s); the planner picks among these)`, build);
  section("Plan", plan);
  section("Verify or merge", verify);
  section("Resolve conflicts with main", conflicts);
  section("Triage", triage);
  section("Unblock (fast mode)", unblock);
  section("Follow up (supersonic)", followUp);
  section("Decide specs (fast mode)", specs);
  if (backoff.length) out.push("## Backed off (failed or changed nothing)", ...backoff.map((b) => `- ${b.what}: ${b.count} strike(s), next try ~${at(b.until)}. ${b.why}`), "");
  if (![build, plan, verify, conflicts, triage, unblock, followUp, specs].some((l) => l.length))
    out.push(scope && SCOPE_ENDS && !scope.left.length ? "Nothing to do, and nothing in scope is left: the run would exit after one pass." : "Nothing to do: the next pass would find no work, and the loop would sleep.");
  console.log(out.join("\n").trimEnd());
}

// The epic PRs a pass would open, check or merge. Reads only: a commit that
// could carry its last green status (AGENTS_VERIFY_SKIP) is listed as a check.
function epicsToCheck(): DryItem[] {
  const epics = ghJson<{ number: number; title: string; body: string; labels: { name: string }[]; milestone: { title: string } | null }[]>(
    "issue", "list", "--state", "open", "--label", LABEL.epic, "--json", "number,title,body,labels,milestone", "--limit", "100");
  const items: DryItem[] = [];
  for (const e of epics) {
    if (!epicInScope(listedEpic(e))) continue;
    if (e.labels.some((l) => l.name === LABEL.backlog || l.name === LABEL.manual)) continue;
    const branch = e.body.match(EPIC_BRANCH)?.[1];
    const milestone = e.milestone?.title;
    if (!branch || !milestone || !tryGit(undefined, "ls-remote", "--exit-code", "--heads", "origin", branch)) continue;
    const open = ghJson<{ number: number; state: string; labels: { name: string }[] }[]>("issue", "list", "--state", "all", "--milestone", milestone, "--json", "number,state,labels", "--limit", "300")
      .filter((i) => i.number !== e.number && !i.labels.some((l) => l.name === LABEL.backlog));
    if (!open.length || open.some((i) => i.state === "OPEN")) continue;
    const [pr] = ghJson<{ number: number; headRefOid: string }[]>("pr", "list", "--state", "open", "--head", branch, "--json", "number,headRefOid");
    if (!pr) { items.push({ number: e.number, title: e.title, what: "every ticket is done: open its PR to main, then verify it" }); continue; }
    const status = verifyStatus(pr.headRefOid);
    if (status.state === "success" && unblocks(modeOf(e.labels.map((l) => l.name)))) items.push({ number: e.number, title: e.title, what: `merge PR #${pr.number} (verified, fast mode)` });
    else if (status.state === "success" || status.state === "failure") continue;
    else if (status.state === "pending" && Date.now() - Date.parse(status.updatedAt) < CHECK_STALE_MINUTES * 60_000) continue;
    else items.push({ number: e.number, title: e.title, what: `verify PR #${pr.number} at ${pr.headRefOid.slice(0, 7)}` });
  }
  return items;
}

if (DRY_RUN) {
  dryRun();
  process.exit(0);
}

// --ci: try the local CI command once, on main, in a sandbox, and say how it
// went. It changes nothing (no status, no ticket) and runs beside a live
// loop: the way to know the command passes in the sandbox before AGENTS_CI
// is set. `--ci="pnpm ci:local"` tries a command that isn't in .env yet.
const CI_TRY = process.argv.slice(2).find((a) => a === "--ci" || a.startsWith("--ci="));
if (CI_TRY) {
  const command = (CI_TRY.includes("=") ? CI_TRY.slice(CI_TRY.indexOf("=") + 1) : CI ?? "").trim();
  if (!command) {
    console.error('[agents] --ci needs a command: set AGENTS_CI in .sandcastle/.env, or pass it: --ci="pnpm ci:local"');
    process.exit(1);
  }
  git(undefined, "fetch", "--quiet", "origin", "main");
  const sha = git(undefined, "rev-parse", "origin/main");
  console.log(`[agents] trying \`${command}\` in a sandbox on main at ${sha.slice(0, 7)} (limit ${CI_MAX_MINUTES} min); nothing is changed`);
  const { out, minutes } = await runCi(command, sha, `agent/ci-try-${process.pid}`);
  const logPath = ".sandcastle/logs/ci-try.log";
  try { mkdirSync(".sandcastle/logs", { recursive: true }); writeFileSync(logPath, out.stdout); } catch { /* printed below */ }
  if (out.exitCode === 0) {
    console.log(`[agents] green in ${minutes} min. Local CI is ready: put AGENTS_CI="${command}" in .sandcastle/.env and restart the loop.`);
    process.exit(0);
  }
  for (const x of ciRed(command, out.stdout)) console.log(`\n[agents] ${x.step}: ${x.how}\n${x.output.trimEnd().split("\n").slice(-60).join("\n")}`);
  console.log(`[agents] ${out.exitCode === 124 ? `ran past ${CI_MAX_MINUTES} min (AGENTS_CI_MAX_MINUTES)` : `red after ${minutes} min`} (the whole output: ${logPath}). ` +
    "A failure that also shows on GitHub is the code's; one that doesn't is the sandbox's (a service .sandcastle/sandbox-setup.sh doesn't start, a tool missing from the Dockerfile, a variable not in sandbox-env): fix that before turning local CI on.");
  process.exit(1);
}

const LOCK = ".sandcastle/loop.pid";
const holder = Number(existsSync(LOCK) ? readFileSync(LOCK, "utf8").trim() : 0);
if (holder && holder !== process.pid && alive(holder)) {
  console.error(`[agents] Another agent loop (pid ${holder}) is already running in this folder. Stop it first (\`npm run agents:stop\`, or \`kill -INT ${holder}\`), or run this one from another clone.`);
  process.exit(1);
}
writeFileSync(LOCK, String(process.pid));
process.on("exit", () => {
  try {
    if (readFileSync(LOCK, "utf8").trim() === String(process.pid)) rmSync(LOCK, { force: true });
  } catch { /* already gone */ }
  try { rmSync(STATUS_FILE, { force: true }); } catch { /* already gone */ }
});

// Starting the loop is the clearest sign you want it running: a stop file
// left by an earlier request (or a stop asked for while nothing ran) is cleared.
if (existsSync(STOP_FILE)) {
  rmSync(STOP_FILE, { force: true });
  log("cleared an earlier stop request");
}

// A loop here that died without its SIGINT handler (a crash, a power cut,
// kill -9) left what it held: claims nobody builds, and planning or unblocking
// labels that make every loop skip those issues. The lock above means it's
// gone. A claim is released only when the ticket is still assigned and nobody
// claimed it again since (you with /claim use the same account).
function cleanUpAfterDeadLoop() {
  if (!existsSync(HELD_FILE)) return;
  let held: { pid?: number; claims?: { number: number; at: string }[]; planning?: number[]; unblocking?: number[] };
  try { held = JSON.parse(readFileSync(HELD_FILE, "utf8")); } catch { held = {}; }
  rmSync(HELD_FILE, { force: true });
  const done: string[] = [];
  for (const c of held.claims ?? []) {
    try {
      const issue = ghJson<{ state: string; assignees: { login: string }[] }>("issue", "view", String(c.number), "--json", "state,assignees");
      if (issue.state !== "OPEN" || !issue.assignees.some((a) => a.login === me)) continue;
      const lastAssigned = gh("api", `repos/${repo}/issues/${c.number}/events`, "--paginate", "--jq", '[.[] | select(.event == "assigned") | .created_at] | last // ""')
        .split("\n").filter(Boolean).at(-1) ?? "";
      if (lastAssigned && Date.parse(lastAssigned) > Date.parse(c.at) + 60_000) continue; // claimed again since: someone's on it
      gh("issue", "edit", String(c.number), "--remove-assignee", me);
      done.push(`#${c.number} unassigned`);
    } catch (error) {
      log(`couldn't release #${c.number}: ${String(error).slice(0, 200)}`);
    }
  }
  for (const [label, numbers] of [[LABEL.planning, held.planning ?? []], [LABEL.unblocking, held.unblocking ?? []]] as const) {
    for (const n of numbers) {
      try {
        const labels = ghJson<string[]>("issue", "view", String(n), "--json", "labels", "--jq", "[.labels[].name]");
        if (!labels.includes(label)) continue;
        gh("issue", "edit", String(n), "--remove-label", label);
        done.push(`#${n} ${label} removed`);
      } catch (error) {
        log(`couldn't remove ${label} from #${n}: ${String(error).slice(0, 200)}`);
      }
    }
  }
  if (done.length) {
    log(`cleaned up after a loop that died (pid ${held.pid ?? "?"}): ${done.join(", ")}`);
    void alert(`The agent loop restarted after one died without cleaning up (pid ${held.pid ?? "?"}); it released: ${done.join(", ")}.`);
  }
}

// Worktrees of ticket, planning and check branches: nothing runs in them at
// start (the lock), so a sandbox that died left them, and they'd hold their
// branch against the next run. The commits stay on the branch. Epic worktrees
// are kept: the loop reuses them.
function freeLeftoverWorktrees() {
  const freed: string[] = [];
  for (const block of git(undefined, "worktree", "list", "--porcelain").split("\n\n")) {
    const path = block.match(/^worktree (.+)$/m)?.[1];
    const branch = block.match(/^branch refs\/heads\/(.+)$/m)?.[1];
    if (!path || !branch || !path.includes(`/${WORKTREES}/`) || branch.startsWith("epic/")) continue;
    if (tryGit(undefined, "worktree", "remove", "--force", path)) freed.push(branch);
  }
  tryGit(undefined, "worktree", "prune");
  if (freed.length) log(`freed ${freed.length} branch(es) left in sandbox worktrees: ${freed.join(", ")}`);
}

try { cleanUpAfterDeadLoop(); } catch (error) { log(`cleanup after a dead loop skipped: ${String(error).slice(0, 200)}`); }
try { freeLeftoverWorktrees(); } catch (error) { log(`worktree cleanup skipped: ${String(error).slice(0, 200)}`); }
try { pruneDesignShots(); } catch (error) { log(`design pictures cleanup skipped: ${String(error).slice(0, 200)}`); }
saveHeld();

// Every open issue and PR, with when it last changed: a person approving,
// answering, merging or labelling changes it, and so does a ticket closing.
type Snapshot = Map<string, string>;
function snapshot(): Snapshot | undefined {
  try {
    const seen: Snapshot = new Map();
    for (const kind of ["issue", "pr"] as const) {
      for (const x of ghJson<{ number: number; updatedAt: string }[]>(kind, "list", "--state", "open", "--limit", "500", "--json", "number,updatedAt"))
        seen.set(`#${x.number}`, x.updatedAt);
    }
    return seen;
  } catch {
    return undefined; // gh down: wait out the time instead
  }
}
// What changed, leaving out the tickets this loop is building: their agents
// comment and label them as they go, and their landing wakes the loop anyway.
function changes(before: Snapshot, now: Snapshot): string[] {
  const mine = new Set([...inFlight].map((t) => `#${t.number}`));
  return [...new Set([...before.keys(), ...now.keys()])].filter((k) => !mine.has(k) && before.get(k) !== now.get(k));
}

// Sleeps in one-minute steps so a stop request ends an idle wait promptly.
// With `wakeable`, a job finishing (a free slot) ends it at once. With
// `watch`, so does a change on GitHub, looked for every POLL_MINUTES.
// .sandcastle/WAKE (the PM writes it) ends any wait but a usage limit's.
const WAKE_FILE = STOP_FILE.replace(/STOP$/, "WAKE");
async function idle(minutes: number, { wakeable = false, watch = false, state = "asleep" as LoopState } = {}) {
  writeStatus(state, minutes);
  const before = watch && POLL_MINUTES > 0 ? snapshot() : undefined;
  for (let i = 0; i < minutes && !stopRequested(); i++) {
    if (wakeable && woken) break;
    await Promise.race([sleep(60_000), new Promise<void>((resolve) => { if (wakeable) wakeUp = resolve; })]);
    if (wakeable && woken) break;
    if (state !== "limit" && existsSync(WAKE_FILE)) {
      rmSync(WAKE_FILE, { force: true });
      log("woken (.sandcastle/WAKE); passing now");
      break;
    }
    if (before && (i + 1) % POLL_MINUTES === 0 && i + 1 < minutes) {
      const now = snapshot();
      const changed = now ? changes(before, now) : [];
      if (changed.length) {
        log(`GitHub changed (${changed.slice(0, 5).join(", ")}${changed.length > 5 ? ", …" : ""}); passing now`);
        break;
      }
    }
    if ((watch || wakeable) && (i + 1) % Math.max(POLL_MINUTES, 2) === 0 && await slackAnswers()) {
      log("answered in Slack; passing now");
      break;
    }
  }
  woken = false;
}

const busy = () => running.size + checking.size;

// Lets every running ticket and check finish (a stop, or the end of --once).
async function drain() {
  while (busy()) await Promise.allSettled([...running.values(), ...checking.values()]);
  runCiOnBatches(); // no pass follows to do it
}

async function stopNicely(worked: number) {
  worked += busy();
  if (busy()) log(`stopping: waiting for ${busy()} running ticket(s) and check(s) to land`);
  await drain();
  rmSync(STOP_FILE, { force: true });
  log(worked ? "stopped nicely after landing the in-flight work" : "stopped nicely; nothing was in flight");
  await alert(`Agent loop stopped nicely${worked ? " after landing its in-flight work" : ""}. Start it again with \`npm run agents:awake\`.`);
  process.exit(0);
}

log(`started (pid ${process.pid}); \`npm run agents:stop\` stops it nicely`);
if (SCOPED) {
  log(`scoped to ${SCOPE_LABEL}: nothing else is touched (no triage)${SCOPE_ENDS ? ", and it exits once nothing in scope is left" : ""}`);
  try { for (const note of scopeNotes()) log(`scope: ${note}`); } catch (error) { log(`scope check skipped: ${String(error).slice(0, 200)}`); }
}
let limitAlerted = false;
let failures = 0; // failed passes in a row
for (;;) {
  let worked = 0;
  syncTracker();
  try {
    // The CI machine being off mustn't keep this one from being swept.
    let strays = sweepContainers();
    if (CI_DOCKER_HOST) try { strays += sweepContainers(CI_DOCKER_HOST); } catch (error) { log(`${CI_DOCKER_HOST} not swept: ${String(error).slice(0, 160)}`); }
    if (strays) log(`removed ${strays} isolated sandbox container(s) left by failed or interrupted runs`);
  } catch (error) {
    log(`sandbox sweep skipped: ${String(error).slice(0, 200)}`);
  }
  try {
    worked = await pass();
    await sendDigest();
    limitAlerted = false;
    failures = 0;
  } catch (error) {
    const message = String(error);
    if (isLimit(message)) {
      if (!limitAlerted) await alert(`Usage limit reached; the agent loop sleeps ${LIMIT_SLEEP_MINUTES} min and retries.`);
      limitAlerted = true;
      if (ONCE) { await drain(); break; }
      if (stopRequested()) await stopNicely(0);
      await idle(LIMIT_SLEEP_MINUTES, { state: "limit" });
      continue;
    }
    failures++;
    const wait = Math.min(RETRY_MINUTES * 2 ** (failures - 1), IDLE_MINUTES);
    await alert(`Agent loop pass failed; retrying in ${wait} min: ${message.slice(0, 500)}`);
    syncTracker();
    if (ONCE) { await drain(); process.exit(1); }
    if (stopRequested()) await stopNicely(0);
    await idle(wait, { state: "retrying" });
    if (stopRequested()) await stopNicely(0);
    continue;
  }
  syncTracker();
  if (ONCE) {
    await drain();
    syncTracker();
    break;
  }
  if (stopRequested()) await stopNicely(worked);
  // A scoped run ends with its scope: every ticket in it landed, in a PR or
  // handed to a person, every epic in it closed.
  if (SCOPE_ENDS && !busy()) {
    let left: string[] | undefined;
    try { left = scopeLeft(); } catch { /* gh down: look again next time */ }
    if (left && !left.length) {
      runCiOnBatches();
      syncTracker();
      await alert(`Agent loop done with ${SCOPE_LABEL}: nothing in scope is left to work, so it stopped.`);
      process.exit(0);
    }
  }
  if (busy()) {
    // Work is running: pass again when a slot frees up, or after the idle
    // time for what arrived meanwhile; at once when the queue just changed.
    if (!changedQueue) await idle(upToNextTry(unstarted.retry ? RETRY_MINUTES : IDLE_MINUTES), { wakeable: true, watch: true, state: "building" });
    continue;
  }
  if (!worked && unstarted.retry) {
    log(`${unstarted.tickets.map((n) => `#${n}`).join(", ")} ready but not started (${unstarted.why.join("; ")}); looking again in ${RETRY_MINUTES} min`);
    await idle(upToNextTry(RETRY_MINUTES), { watch: true, state: "retrying" });
    if (stopRequested()) await stopNicely(0);
  } else if (!worked) {
    const minutes = upToNextTry(IDLE_MINUTES);
    log(`nothing ready; sleeping ${minutes} min${minutes < IDLE_MINUTES ? " (a backed-off job's next try)" : ""}${POLL_MINUTES > 0 ? `, or until something changes on GitHub` : ""}`);
    if (minutes === IDLE_MINUTES) await sleepNotice();
    await idle(minutes, { watch: true });
    if (stopRequested()) await stopNicely(0);
  }
}
