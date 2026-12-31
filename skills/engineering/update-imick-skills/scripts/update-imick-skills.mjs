#!/usr/bin/env node
// Upgrade a project to a release of imick-io/skills, for /update-imick-skills.
// Run from the project's repo root:
//
//   node <skill>/scripts/update-imick-skills.mjs plan [--to vX.Y.Z]        what differs, as JSON (changes nothing)
//   node <skill>/scripts/update-imick-skills.mjs apply <plan.json> [--skills a,b] [--env-keys K1,K2] [--no-labels]
//   node <skill>/scripts/update-imick-skills.mjs record --version X.Y.Z    write docs/agents/imick-skills.md
//
// `plan` compares the project with the target release (default: the newest):
// installed skills whose files differ, upstream skills not installed, the
// agent loop's files in .sandcastle/ against the release's templates (telling
// a plain update from a project customization by comparing with the template
// of the *installed* version), the Dockerfile's project-additions block,
// .env.example lines, tracker/build.mjs and tracker/vercel/*, new triage-label
// rows, and the "Existing setups" steps of every changelog entry between the
// installed version and the target, and the project's own CI workflows
// against the epic flow's conventions (reported only; the skill edits them).
//
// `apply` does the mechanical half: reinstalls the changed skills and the
// chosen new ones in the layout the repo already uses (copies or symlinks),
// copies uncustomized loop files, three-way merges customized ones with
// `git merge-file` (conflict markers left for the agent to resolve), merges
// the Dockerfile outside its project-additions block, copies the chosen
// .env.example lines, copies the tracker, adds label rows and creates the
// labels, and writes the version record. It never commits, never stops the
// loop, never rebuilds the image.
//
// The installed version lives in docs/agents/imick-skills.md ("Version: X.Y.Z").
// Without it, `plan` reports `installed: null`: the skill asks the person.

import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

const SOURCE = "imick-io/skills";
const RECORD = "docs/agents/imick-skills.md";
const LOOP_TEMPLATES = "skills/engineering/setup-imick-skills/agent-loop";
const LABELS_TEMPLATE = "skills/engineering/setup-imick-skills/triage-labels.md";
const TRACKER = "skills/engineering/tracker";
const SUITES_TEMPLATE = "skills/engineering/setup-imick-skills/test-suites-readme.md";
// Skills renamed upstream: old name -> new name. A project with the old one
// gets the new one installed and the old one removed, in one apply.
const RENAMED = { away: "pm-up", back: "pm-down" };
const ADDITIONS = /^# --- project additions ---$/m;
const ADDITIONS_END = /^# --- end project additions ---$/m;

const [cmd, ...rest] = process.argv.slice(2);
const flag = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
const has = (name) => rest.includes(name);
const positional = rest.filter((a, i) => !a.startsWith("--") && !(i > 0 && rest[i - 1].startsWith("--") && !["--no-labels"].includes(rest[i - 1])));

const run = (c, argv, opts = {}) => {
  try { return { ok: true, out: execFileSync(c, argv, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024, ...opts }).trim() }; }
  catch (e) { return { ok: false, out: String(e.stdout ?? "").trim(), err: String(e.stderr ?? e.message).trim(), status: e.status }; }
};
const must = (c, argv, opts) => { const r = run(c, argv, opts); if (!r.ok) throw new Error(`${c} ${argv.join(" ")}\n${r.err}`); return r.out; };
const json = (o) => console.log(JSON.stringify(o, null, 2));
const stop = (why) => { console.log(`## Stopped\n\n${why}`); process.exit(1); };
const read = (p) => readFileSync(p, "utf8");
const listFiles = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? listFiles(join(dir, e.name)) : [join(dir, e.name)]);

if (!run("git", ["rev-parse", "--is-inside-work-tree"]).ok) stop("Run this from the project's repo.");
process.chdir(must("git", ["rev-parse", "--show-toplevel"]));
if (!run("gh", ["api", "user", "--jq", ".login"]).ok) stop("`gh` isn't logged in: run `gh auth login`.");

// ---- the record and the layout

const record = () => {
  if (!existsSync(RECORD)) return { version: null, layout: null };
  const s = read(RECORD);
  return { version: s.match(/^Version:\s*v?(\S+)/m)?.[1] ?? null, layout: s.match(/^Layout:\s*(\S+)/m)?.[1] ?? null };
};
const writeRecord = (version, layout) => {
  mkdirSync(dirname(RECORD), { recursive: true });
  writeFileSync(RECORD, `# imick-skills\n\nThe release of [${SOURCE}](https://github.com/${SOURCE}) this project is on, kept by \`/update-imick-skills\` (and written by \`/setup-imick-skills\` on install). The skill reads it to pick the release notes to apply and the templates to merge from.\n\nVersion: ${version}\nLayout: ${layout}\nSource: ${SOURCE}\n`);
};
const skillsDir = [".claude/skills", ".agents/skills"].find((d) => existsSync(d));
// In a symlinks repo the skills live in .agents/skills, and .claude/skills
// holds a link to each. Installing for claude-code writes a plain folder in
// .claude/skills, over the link: move it into .agents/skills and put the
// link back, so the layout stays one.
const relink = (name) => {
  const link = join(".claude/skills", name), home = join(".agents/skills", name);
  if (skillsDir !== ".claude/skills" || !existsSync(".agents/skills") || !existsSync(link) || lstatSync(link).isSymbolicLink()) return;
  rmSync(home, { recursive: true, force: true });
  renameSync(link, home);
  symlinkSync(join("..", "..", ".agents", "skills", name), link);
};
const detectLayout = () => {
  if (!skillsDir) return "copies";
  const entries = readdirSync(skillsDir).map((n) => join(skillsDir, n));
  return entries.some((p) => lstatSync(p).isSymbolicLink()) ? "symlinks" : "copies";
};

// ---- releases, and a checkout of a tag in a temp dir

const releases = () => JSON.parse(must("gh", ["api", `repos/${SOURCE}/releases?per_page=50`, "--jq", "[.[] | {tag: .tag_name, at: .published_at}]"]));
const semver = (v) => v.replace(/^v/, "").split(".").map(Number);
const cmpVer = (a, b) => { const [x, y] = [semver(a), semver(b)]; for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0); return 0; };
const checkouts = new Map();
const checkout = (tag) => {
  if (checkouts.has(tag)) return checkouts.get(tag);
  const dir = mkdtempSync(join(tmpdir(), `imick-skills-${tag}-`));
  const r = run("git", ["clone", "--quiet", "--depth", "1", "--branch", tag, `https://github.com/${SOURCE}.git`, dir]);
  if (!r.ok) stop(`Couldn't fetch ${SOURCE} at ${tag}:\n\n\`\`\`\n${r.err}\n\`\`\``);
  checkouts.set(tag, dir);
  return dir;
};
const cleanup = () => { for (const d of checkouts.values()) rmSync(d, { recursive: true, force: true }); };
process.on("exit", cleanup);

const same = (a, b) => existsSync(a) && existsSync(b) && read(a) === read(b);

// ---- CI: the project's own workflows against the epic flow's conventions
//
// Ticket branches merge into the epic branch without a PR; only the epic's PR
// (or a lone ticket's) goes to main. CI written for one PR per change runs far
// more than that needs (#62). Read-only, line-based (no YAML parser): it reads
// each workflow's top-level `on:` and `concurrency:`, and reports what to
// change. The skill shows the edits and makes them only on a yes.
const SKILL_WORKFLOWS = new Set(["epics.yml", "triage.yml", "token-checks.yml"]);
// Jobs (two-space keys under `jobs:`) that run lint or a formatter and carry a
// job-level `if:` limiting them to pull requests.
const lintJobsPrOnly = (jobsBody) =>
  [...jobsBody.matchAll(/^ {2}([\w-]+):[^\n]*\n((?:(?: {4}[^\n]*)?\n?)*)/gm)]
    .filter(([, , body]) => /^ {4}if:[^\n]*github\.event_name\s*==\s*['"]pull_request['"]/m.test(body) && /\b(lint|biome|eslint|prettier|format)\b/.test(body))
    .map(([, name]) => name);

const ciCheck = () => {
  const dir = ".github/workflows";
  if (!existsSync(dir) || !existsSync(join(dir, "epics.yml"))) return null; // only for repos on the epic workflow
  const main = (run("git", ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"]).out || "origin/main").replace(/^origin\//, "");
  const out = [];
  for (const f of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n) && !SKILL_WORKFLOWS.has(n))) {
    const text = read(join(dir, f));
    const lines = text.split("\n");
    // A top-level key's block: from `key:` to the next top-level key.
    const block = (key) => {
      const i = lines.findIndex((l) => new RegExp(`^["']?${key}["']?\\s*:`).test(l));
      if (i < 0) return null;
      const rest = lines.slice(i + 1);
      const end = rest.findIndex((l) => /^\S/.test(l) && !/^#/.test(l));
      return { head: lines[i], body: (end < 0 ? rest : rest.slice(0, end)).join("\n") };
    };
    const on = block("on");
    if (!on) continue;
    const inline = on.head.replace(/^["']?on["']?\s*:\s*/, "").replace(/#.*$/, "").trim(); // `on: [push, pull_request]` or `on: push`
    const has = (ev) => inline ? new RegExp(`\\b${ev}\\b`).test(inline) : new RegExp(`^[ \\t]{2}${ev}[ \\t]*:`, "m").test(on.body);
    // The branches listed under one event, or null when it has no filter (every branch).
    const branchesOf = (ev) => {
      if (inline) return null;
      // Line-based: [ \t], never \s, so a pattern can't run on into the next line.
      const m = on.body.match(new RegExp(`^[ \\t]{2}${ev}[ \\t]*:[^\\n]*\\n((?:[ \\t]{4,}[^\\n]*\\n?)*)`, "m"));
      const sub = m?.[1] ?? "";
      const b = sub.match(/^[ \t]{4}branches[ \t]*:[ \t]*(\[[^\]\n]*\])?[^\n]*\n((?:[ \t]{6,}-[^\n]*\n?)*)/m) ?? sub.match(/^[ \t]{4}branches[ \t]*:[ \t]*(\[[^\]\n]*\])/m);
      if (!b) return null;
      const list = b[1] ? b[1].slice(1, -1).split(",") : b[2].split("\n").map((l) => l.replace(/^\s*-\s*/, ""));
      return list.map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    };
    const deploys = /\bdeploy/i.test(f) || /^[ \t]{2}deploy[\w-]*[ \t]*:/m.test(text);
    const caches = /actions\/cache@|^\s+cache\s*:/m.test(text);
    const issues = [];
    if (has("pull_request")) {
      const b = branchesOf("pull_request");
      if (!b || !b.includes(main)) issues.push({ id: "pr-any-base", fix: `pull_request: branches: [${main}]`, why: "it runs on PRs into any branch; in this flow every PR targets " + main });
    }
    if (has("push")) {
      const b = branchesOf("push");
      if (!b) issues.push({ id: "push-any-branch", fix: deploys ? `push: branches: [${main}]` : `push: branches: [${main}], with only the cache-saving jobs (or drop push)`, why: "it runs on every push to every branch, epic branches included: one full run per landed ticket" });
      else {
        if (b.some((x) => /^epic\/|^\*\*?$/.test(x))) issues.push({ id: "push-epic", fix: "drop the epic/** push trigger", why: "every ticket the loop lands on an epic branch runs the whole suite, and an open epic PR runs it a second time" });
        // Already done when a job runs on PRs only, as #62 suggests: a job-level `if:` (four spaces in),
        // not a step's (`- if:`), which leaves the rest of the job running on every push.
        const gated = /^ {4}if:[^\n]*github\.event_name\s*(==\s*['"]pull_request['"]|!=\s*['"]push['"])/m.test(text);
        // A lint or format job gated to PRs: a commit pushed straight to main skips it,
        // and the errors it brings then fail every later PR.
        if (b.includes(main)) for (const j of lintJobsPrOnly(block("jobs")?.body ?? ""))
          issues.push({ id: "lint-pr-only", fix: `drop the PR-only if: on job ${j}, so it runs on push: ${main} too`, why: `a commit pushed straight to ${main} skips it, and the lint errors it brings fail every later PR` });
        if (b.includes(main) && !deploys && !gated) issues.push({ id: "push-main-full", fix: caches ? "keep push: main, but gate the expensive jobs to PRs (if: github.event_name == 'pull_request') so only the cache-saving jobs run" : "drop push: main (no caches to keep warm)", why: "a merge re-runs what its PR just passed" });
      }
    }
    const conc = block("concurrency");
    if ((has("pull_request") || has("push")) && !(conc && /cancel-in-progress\s*:\s*true/.test(conc.body + conc.head)))
      issues.push({ id: "no-cancel", fix: "concurrency: { group: <workflow>-${{ github.ref }}, cancel-in-progress: true }", why: "a newer push leaves the run it replaces going to the end" });
    // Expensive, uncached steps (services, e2e, an emulator) on every PR, with
    // nothing deciding whether the PR touched what they test. See ci-change-gates.md.
    const expensive = /playwright|docker compose|^\s+services\s*:|emulator|android|maestro|db:setup|migrat|\be2e\b/im.test(text);
    const gated = /dorny\/paths-filter|--affected|^[ \t]{2}changes[ \t]*:/m.test(text);
    if (has("pull_request") && expensive && !gated && !deploys)
      issues.push({ id: "no-change-gate", fix: "a `changes` job (turbo --affected for the Turbo tasks, dorny/paths-filter for the rest) whose outputs gate the expensive steps, and one always-running `ci-ok` job as the required check (ci-change-gates.md)", why: "services, e2e and other uncached steps run on every PR, whatever it touched" });
    // A workflow-level paths filter skips the whole workflow, and GitHub then
    // leaves the required checks it holds pending forever.
    if (has("pull_request") && /^[ \t]{4}paths(-ignore)?[ \t]*:/m.test(on.body))
      issues.push({ id: "paths-on-required", fix: "move the paths filter into a `changes` job (dorny/paths-filter) and gate the steps on its outputs; a job skipped by `if:` reports success, a workflow skipped by `paths:` reports nothing", why: "when no path matches, a required check from this workflow stays pending and the PR can't merge" });
    // Several jobs, each a required check to list by name, and no aggregator.
    const jobs = block("jobs");
    const jobCount = jobs ? jobs.body.split("\n").filter((l) => /^[ \t]{2}[\w-]+[ \t]*:/.test(l)).length : 0;
    if (has("pull_request") && jobCount > 2 && !/if:\s*always\(\)/.test(text) && !deploys)
      issues.push({ id: "no-aggregator", fix: "one `ci-ok` job with `if: always()` that `needs:` every other job and fails when any failed or was cancelled, as the single required check", why: "every job has to be listed as a required check by name (or in the loop's merge-gate.mts), and a renamed or added job slips past the gate" });
    if (issues.length) out.push({ file: join(dir, f), deploys, caches, issues });
  }
  return { mainBranch: main, workflows: out };
};

// ---- the plan

const plan = () => {
  const rec = record();
  const rels = releases();
  if (!rels.length) stop(`${SOURCE} has no releases.`);
  const target = flag("--to") ?? rels[0].tag;
  if (!rels.find((r) => r.tag === target)) stop(`No release ${target}; newest is ${rels[0].tag}.`);
  const installed = rec.version ? `v${rec.version}` : null;
  if (installed && cmpVer(installed, target) >= 0) { json({ installed, target, upToDate: true, ci: ciCheck() }); return; } // CI is the project's own: check it either way
  const next = checkout(target);
  const base = installed && rels.find((r) => r.tag === installed) ? checkout(installed) : null;
  const layout = rec.layout ?? detectLayout();

  // Skills: installed (skills-lock.json) vs the target; new upstream skills.
  const lock = existsSync("skills-lock.json") ? JSON.parse(read("skills-lock.json")).skills ?? {} : {};
  const mine = Object.entries(lock).filter(([, s]) => s.source === SOURCE);
  const changedSkills = [];
  let missingSkills = [];
  for (const [name, s] of mine) {
    const up = join(next, dirname(s.skillPath));
    const local = skillsDir && join(skillsDir, name);
    if (!existsSync(up)) { missingSkills.push(name); continue; }
    if (!local || !existsSync(local)) { changedSkills.push({ name, why: "missing locally" }); continue; }
    const theirs = listFiles(up).map((f) => relative(up, f)).sort();
    const ours = listFiles(local).map((f) => relative(local, f)).sort();
    const differs = theirs.join("\n") !== ours.join("\n") || theirs.some((f) => read(join(up, f)) !== read(join(local, f)));
    if (differs) changedSkills.push({ name, why: "differs upstream" });
  }
  const plugin = JSON.parse(read(join(next, ".claude-plugin/plugin.json"))).skills.map((p) => p.replace(/^\.\//, ""));
  const tracked = new Set(mine.map(([, s]) => dirname(s.skillPath)));
  const renamedSkills = missingSkills.filter((n) => RENAMED[n] && plugin.some((p) => p.split("/").pop() === RENAMED[n])).map((from) => ({ from, to: RENAMED[from] }));
  missingSkills = missingSkills.filter((n) => !renamedSkills.some((r) => r.from === n));
  const renamedTo = new Set(renamedSkills.map((r) => r.to));
  const newSkills = plugin.filter((p) => !tracked.has(p) && !renamedTo.has(p.split("/").pop())).map((p) => {
    const md = read(join(next, p, "SKILL.md"));
    return { name: p.split("/").pop(), path: p, description: (md.match(/^description:\s*"?(.*?)"?\s*$/m)?.[1] ?? "").split(/\. Use when/)[0].slice(0, 200) };
  });

  // Loop files: new template vs project file vs old template.
  const loop = [];
  const tmplDir = join(next, LOOP_TEMPLATES);
  if (existsSync(".sandcastle") && existsSync(tmplDir)) {
    for (const f of readdirSync(tmplDir)) {
      const mineF = join(".sandcastle", f), newT = join(tmplDir, f), oldT = base && join(base, LOOP_TEMPLATES, f);
      if (!existsSync(mineF)) { loop.push({ file: f, state: "missing", action: "copy" }); continue; }
      if (same(mineF, newT)) { loop.push({ file: f, state: "same", action: "none" }); continue; }
      // The template didn't change between the installed version and the target:
      // whatever differs is the project's own, and there is nothing to bring over.
      if (oldT && existsSync(oldT) && same(oldT, newT) && f !== ".env.example") { loop.push({ file: f, state: "customized, template unchanged", action: "none" }); continue; }
      if (f === "Dockerfile") {
        const ours = read(mineF), theirs = read(newT);
        const blocked = (x) => ADDITIONS.test(x) && ADDITIONS_END.test(x);
        const outside = (x) => x.replace(/# --- project additions ---[\s\S]*?# --- end project additions ---/, "");
        // The block-only merge is safe only when every project change sits inside
        // the block, i.e. the rest of the file still equals the installed template.
        const onlyBlock = blocked(ours) && blocked(theirs) && oldT && existsSync(oldT) && outside(ours) === outside(read(oldT));
        loop.push({ file: f, state: onlyBlock ? "customized inside the project-additions block only" : "customized outside the project-additions block", action: onlyBlock ? "merge-outside-block" : (oldT && existsSync(oldT) ? "merge3" : "by-hand") });
        continue;
      }
      if (f === ".env.example") {
        const keys = (s) => new Map(s.split("\n").filter((l) => /^[A-Z_][A-Z0-9_]*=/.test(l) || /^#\s*[A-Z_][A-Z0-9_]*=/.test(l)).map((l) => [l.replace(/^#\s*/, "").split("=")[0], l]));
        const theirs = keys(read(newT)), ours = keys(read(mineF));
        loop.push({ file: f, state: "diff only", action: "ask", newKeys: [...theirs.keys()].filter((k) => !ours.has(k)) });
        continue;
      }
      if (oldT && existsSync(oldT) && same(mineF, oldT)) { loop.push({ file: f, state: "uncustomized (equals the installed version's template)", action: "copy" }); continue; }
      loop.push({ file: f, state: oldT && existsSync(oldT) ? "customized" : "differs (no installed version to compare with)", action: oldT && existsSync(oldT) ? "merge3" : "by-hand" });
    }
  }

  // Tracker.
  const tracker = [];
  if (existsSync("tracker/build.mjs")) {
    if (!same("tracker/build.mjs", join(next, TRACKER, "build.mjs"))) tracker.push({ file: "tracker/build.mjs", action: "copy" });
    if (existsSync("tracker/api/index.mjs")) for (const f of ["api/index.mjs", "vercel.json", ".vercelignore"]) {
      const t = join(next, TRACKER, "vercel", f);
      if (existsSync(t) && !same(join("tracker", f), t)) tracker.push({ file: `tracker/${f}`, action: "copy" });
    }
  }

  // Slow test suites: the folder's README, for a project on the loop or the
  // epic workflow that has none yet (the suite files themselves are the project's).
  const suites = [];
  if (!existsSync("test-suites/README.md") && (existsSync(".sandcastle") || existsSync(".github/workflows/epics.yml")) && existsSync(join(next, SUITES_TEMPLATE)))
    suites.push({ file: "test-suites/README.md", action: "copy" });

  // Versions: epics without a version:* label, for a repo on the epic workflow.
  // The skill asks once which version the work so far is, and apply labels them all.
  let unversioned = [];
  if (existsSync(".github/workflows/epics.yml")) {
    const r = run("gh", ["issue", "list", "--label", "epic", "--state", "all", "--limit", "500", "--json", "number,title,labels", "--jq", '[.[] | select([.labels[].name] | map(startswith("version:")) | any | not) | {number, title}]']);
    if (r.ok) try { unversioned = JSON.parse(r.out); } catch { /* reported as none */ }
  }

  // Triage labels: rows in the template whose Role isn't in the project's table.
  const labels = [];
  if (existsSync("docs/agents/triage-labels.md") && existsSync(join(next, LABELS_TEMPLATE))) {
    const rows = (s) => s.split("\n").filter((l) => /^\|\s*`/.test(l)).map((l) => { const c = l.split("|").map((x) => x.trim().replace(/`/g, "")); return { role: c[1], line: l, label: c[3] }; });
    const ours = new Set(rows(read("docs/agents/triage-labels.md")).map((r) => r.role));
    for (const r of rows(read(join(next, LABELS_TEMPLATE)))) if (!ours.has(r.role)) labels.push({ role: r.role, label: r.label, line: r.line });
  }

  // Changelog: the entries between the installed version and the target, with their "Existing ..." steps:
  // the line, and the indented list under it (the numbered steps the person follows).
  const log = read(join(next, "CHANGELOG.md"));
  const sections = log.split(/^## (?=\d)/m).slice(1).map((s) => { const [head, ...body] = s.split("\n"); return { version: head.trim(), body: body.join("\n") }; });
  const between = sections.filter((s) => cmpVer(`v${s.version}`, target) <= 0 && (!installed || cmpVer(`v${s.version}`, installed) > 0));
  const steps = between.flatMap((s) => [...s.body.matchAll(/(Existing (?:setups|projects)|In a project already running the loop|To add it to a project)[^\n]*(?:\n(?:[ \t]*\n)?[ \t]+(?:\d+\.|-)[ \t][^\n]*)*/g)].map((m) => ({ version: s.version, step: m[0].trim() })));

  json({
    installed, target, layout, skillsDir,
    skills: { changed: changedSkills, renamed: renamedSkills, goneUpstream: missingSkills, new: newSkills },
    loop, tracker, suites, labels, unversioned,
    loopRunning: existsSync(".sandcastle/loop.pid"),
    ci: ciCheck(),
    changelog: { versions: between.map((s) => s.version), steps },
    note: installed ? undefined : `No ${RECORD}: ask which version is installed (the newest release whose "Existing setups" steps are already applied), then re-run with it recorded (\`record --version X.Y.Z\`). Without it, loop files can only be copied or merged by hand.`,
  });
};

// ---- apply

const apply = (file) => {
  if (!file || !existsSync(file)) stop("Usage: apply <plan.json>");
  const p = JSON.parse(read(file));
  if (p.upToDate) { json({ applied: false, reason: "up to date" }); return; }
  const next = checkout(p.target);
  const base = p.installed ? checkout(p.installed) : null;
  const done = [], manual = [];
  const agent = skillsDir === ".agents/skills" ? "*" : "claude-code";
  const copyFlag = p.layout === "copies" ? ["--copy"] : [];
  const hadAgents = existsSync(".agents");

  // npx refuses to run in a repo whose package.json pins pnpm (EBADDEVENGINES).
  const skillsCli = (args) => (existsSync("pnpm-lock.yaml") ? ["pnpm", ["dlx", ...args]] : ["npx", ["-y", ...args]]);
  // Skills.
  const chosen = (flag("--skills") ?? "").split(",").filter(Boolean);
  const toInstall = [...p.skills.changed.map((s) => s.name), ...chosen];
  for (const name of toInstall) {
    if (p.layout === "copies" && skillsDir) { const l = join(skillsDir, name); if (existsSync(l) && lstatSync(l).isSymbolicLink()) rmSync(l); }
    const r = run(...skillsCli(["skills@latest", "add", SOURCE, "--skill", name, "-a", agent, ...copyFlag, "-y"]), { timeout: 600_000 });
    if (r.ok && p.layout === "symlinks") relink(name);
    (r.ok ? done : manual).push(r.ok ? `skill ${name} installed` : `skill ${name}: install failed: ${r.err.slice(-300)}`);
  }
  // Renamed skills: the new name in, then the old one out (its folders, its link, its lock entry).
  for (const { from, to } of p.skills.renamed ?? []) {
    if (p.layout === "copies" && skillsDir) { const l = join(skillsDir, to); if (existsSync(l) && lstatSync(l).isSymbolicLink()) rmSync(l); }
    const r = run(...skillsCli(["skills@latest", "add", SOURCE, "--skill", to, "-a", agent, ...copyFlag, "-y"]), { timeout: 600_000 });
    if (!r.ok) { manual.push(`skill ${from} -> ${to}: install of ${to} failed, ${from} kept: ${r.err.slice(-300)}`); continue; }
    if (p.layout === "symlinks") relink(to);
    for (const dir of [".claude/skills", ".agents/skills"]) {
      const old = join(dir, from);
      try { if (lstatSync(old)) rmSync(old, { recursive: true, force: true }); } catch { /* not there */ }
    }
    if (existsSync("skills-lock.json")) {
      const lock = JSON.parse(read("skills-lock.json"));
      if (lock.skills?.[from]) { delete lock.skills[from]; writeFileSync("skills-lock.json", JSON.stringify(lock, null, 2) + "\n"); }
    }
    done.push(`skill ${from} renamed upstream: ${to} installed, ${from} removed (/${from} is now /${to})`);
  }
  if (p.layout === "copies" && !hadAgents && skillsDir === ".claude/skills" && existsSync(".agents/skills")) {
    // The CLI may have created the universal dir even with --copy; a copies repo doesn't keep it.
    // Only one this run created, and only when .claude/skills holds a real copy of everything in it.
    const copied = (n) => { const c = join(skillsDir, n); return existsSync(c) && !lstatSync(c).isSymbolicLink(); };
    const stray = readdirSync(".agents").every((n) => n === "skills") && readdirSync(".agents/skills").every(copied);
    if (stray) rmSync(".agents", { recursive: true, force: true });
  }

  // Loop files.
  for (const l of p.loop) {
    const mineF = join(".sandcastle", l.file), newT = join(next, LOOP_TEMPLATES, l.file), oldT = base && join(base, LOOP_TEMPLATES, l.file);
    if (l.action === "none") continue;
    if (l.action === "copy") { copyFileSync(newT, mineF); done.push(`.sandcastle/${l.file} copied from ${p.target}`); continue; }
    if (l.action === "merge3") {
      const r = run("git", ["merge-file", "-L", "project", "-L", p.installed, "-L", p.target, mineF, oldT, newT]);
      if (r.ok || r.status > 0) done.push(`.sandcastle/${l.file} three-way merged${r.status > 0 ? ` with ${r.status} conflict(s) to resolve (markers in the file)` : ""}`);
      else manual.push(`.sandcastle/${l.file}: merge failed: ${r.err}`);
      continue;
    }
    if (l.action === "merge-outside-block") {
      const ours = read(mineF), theirs = read(newT);
      const block = (s) => s.slice(s.search(ADDITIONS), s.search(ADDITIONS_END) + s.match(ADDITIONS_END)[0].length);
      const merged = theirs.replace(block(theirs), block(ours));
      writeFileSync(mineF, merged);
      done.push(`.sandcastle/${l.file}: template from ${p.target} with the project-additions block kept (rebuild the image)`);
      continue;
    }
    if (l.action === "ask") {
      const keys = (flag("--env-keys") ?? "").split(",").filter(Boolean);
      if (!keys.length) continue;
      // A key's line plus the comment lines that continue it (indented `#` lines
      // that introduce no other key), so a two-line note arrives whole.
      // The comment block right above a key comes with it: it says what the
      // key is for and how to get its value (a Slack app's scopes, say).
      const all = read(newT).split("\n");
      const isKey = (l) => /^#?\s*[A-Z_][A-Z0-9_]*=/.test(l);
      const lines = [];
      all.forEach((line, i) => {
        if (!keys.some((k) => line.replace(/^#\s*/, "").startsWith(k + "="))) return;
        let top = i;
        while (top > 0 && /^# \S/.test(all[top - 1]) && !isKey(all[top - 1])) top--;
        lines.push(...all.slice(top, i));
        lines.push(line);
        for (let j = i + 1; j < all.length && /^#\s{2,}/.test(all[j]) && !/^#\s*[A-Z_][A-Z0-9_]*=/.test(all[j]); j++) lines.push(all[j]);
      });
      writeFileSync(mineF, read(mineF).replace(/\n*$/, "\n") + lines.join("\n") + "\n");
      done.push(`.sandcastle/${l.file}: added ${keys.join(", ")}`);
      continue;
    }
    manual.push(`.sandcastle/${l.file}: ${l.state}; bring the ${p.target} template's changes over by hand (diff: \`diff ${newT} ${mineF}\`)`);
  }

  // Tracker.
  for (const t of p.tracker) {
    const src = t.file === "tracker/build.mjs" ? join(next, TRACKER, "build.mjs") : join(next, TRACKER, "vercel", t.file.replace(/^tracker\//, ""));
    copyFileSync(src, t.file); done.push(`${t.file} copied`);
  }

  // Slow test suites.
  for (const s of p.suites ?? []) {
    mkdirSync("test-suites", { recursive: true });
    copyFileSync(join(next, SUITES_TEMPLATE), s.file);
    done.push(`${s.file} copied: describe each slow suite in a file beside it (the README says how)`);
  }

  // Labels.
  if (!has("--no-labels") && p.labels.length) {
    const path = "docs/agents/triage-labels.md";
    writeFileSync(path, read(path).replace(/\n*$/, "\n") + p.labels.map((l) => l.line).join("\n") + "\n");
    for (const l of p.labels) {
      const r = run("gh", ["label", "create", l.label, "--force"]);
      (r.ok ? done : manual).push(r.ok ? `label ${l.label} created, row added` : `label ${l.label}: ${r.err}`);
    }
  }

  // Versions: every epic without one gets the version the person named (--epic-version v1).
  const epicVersion = flag("--epic-version");
  if (epicVersion && p.unversioned?.length) {
    const label = `version:${epicVersion.replace(/^version:/, "")}`;
    run("gh", ["label", "create", label, "--color", "0e8a16", "--force"]);
    const failed = p.unversioned.filter((e) => !run("gh", ["issue", "edit", String(e.number), "--add-label", label]).ok);
    done.push(`${label} on ${p.unversioned.length - failed.length} epic(s): ${p.unversioned.filter((e) => !failed.includes(e)).map((e) => `#${e.number}`).join(", ")}`);
    for (const e of failed) manual.push(`#${e.number}: couldn't add ${label}`);
  }

  writeRecord(p.target.replace(/^v/, ""), p.layout);
  done.push(`${RECORD}: Version ${p.target.replace(/^v/, "")}`);
  const conflicts = run("git", ["grep", "-l", "^<<<<<<< project", "--", ".sandcastle"]).out.split("\n").filter(Boolean);
  json({ applied: true, done, manual, conflicts, steps: p.changelog.steps, loopRunning: p.loopRunning, imageRebuild: p.loop.some((l) => l.file === "Dockerfile" && l.action !== "none") });
};

if (cmd === "plan") plan();
else if (cmd === "apply") apply(positional[0]);
else if (cmd === "record") { const v = flag("--version"); if (!v) stop("Usage: record --version X.Y.Z"); writeRecord(v.replace(/^v/, ""), record().layout ?? detectLayout()); json({ recorded: v }); }
else stop("Usage: plan [--to vX.Y.Z] | apply <plan.json> [--skills a,b] [--env-keys K1,K2] [--no-labels] [--epic-version v1] | record --version X.Y.Z");
