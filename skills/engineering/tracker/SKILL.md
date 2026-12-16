---
name: tracker
description: Build and open the issue tracker page, a snapshot of the repo's GitHub issues showing what you act on next, the epics' roadmap and each epic's board and blocking graph. Use when the user wants to see the tracker, what's waiting on them, or where the epics stand.
---

# Tracker

[build.mjs](./build.mjs) pulls every issue of the current repo with `gh` and writes `tracker/index.html`, one self-contained page with these tabs:

- **Action items**: everything waiting on a person (`ready-for-human`, `ready-for-review`, epics to brief, specs to approve, finished epics whose PR waits for a merge), with each issue's acceptance-criteria checklist and how many open issues it holds up, directly or down the chain.
- **Decided for you**: the calls the loop made in your place in the last 14 days (`**Decided by the loop**`, `**Assumed by the loop**`), newest first. The tab's badge counts the ones since you last opened it, and they are in bold.
- **Specs**: each spec, whether it's approved, and the decisions it lists.
- **Pull requests**: every open PR, ready to merge first (checks green, no conflict), then red checks, conflicts, checks running and drafts, with the issues each closes. The tab's badge counts the PRs ready to merge. In supersonic mode, a PR the loop will merge by itself says so, and one whose last commit is three days old or more says to re-run CI first.
- **Roadmap** (the page it opens on, and the one built to be the only one you need): the open epics in dependency order, the window wide, with their status, progress and tickets, one version at a time. The version picker stays at the top of the window as the page scrolls, and lists each version with its title and description; the one in view is spelled out under it. A version's title and description are the description of its `version:<v>` label, written `Title: description` (GitHub keeps 100 characters): `gh label edit version:v1.2 --description "Voice assistant: reps dictate a recap and the assistant files it"`. With no `: ` the whole text is the title. Reading down the page:
  - **Waiting on you**: what is stuck on you, most held up first, each with why: `money`, `access`, `your call`, `verify call`, `suite`, `your step`, or the loop's own business (`sandbox`, `design`, `conflict`), which can usually go back to the agents.
  - The **Loop** panel (below).
  - A version's tickets to scope (`needs-scoping`, in no epic, parked or not) in a last, dashed **To scope** column: epics nobody has written yet, so a version shows the work it still has to plan.
  - The tickets in no epic (standalone bugs and changes from triage, each shipped as its own PR), folded in strips: Bugs, Small changes, To scope, Waiting on the reporter, Not doing, Not sorted, and the Backlog last. The Epic board has a "Not in an epic" entry.
  - The columns. Done epics are out of them (one folded line; "Show done epics" brings them back), so **Now** is what is being built now. In the first column, epics that need you come first, then the ones building. Arrows link an epic to the epics waiting on it: solid while it holds them back, dashed once done; hovering an epic shows only its links. Each epic shows what is left by who acts, and how the build is going: its PR and whether CI is green, how many calls the loop decided, tickets handed back, bugs its verify step filed, design findings landed unchecked, and the agents' hours. Its done tickets fold under one "N done" line.
  - A ticket's line carries `decided` (a call the loop made, on hover), `design unchecked`, and the agents' time once it passes an hour and a half.
  - A progress table of the epics of the version in view, done ones included.

  The roadmap has two keys (folded; "Key" opens them), one for epics and one for tickets, with the same colours: red is you, blue an agent on it (an epic being built), purple an agent next (an epic being planned, a ticket queued), amber not triaged yet, grey waiting on something else, green done. A ticket on your turn or for your review is solid red. An epic is outlined in red when anything in it waits on you, and its status is red when the epic itself does (a brief, a spec to approve, a PR to merge).
  Above the roadmap, a **Loop** panel: what the agents are working on, what is next in the queue, and what they can't start, grouped by what holds it. Each held ticket is followed down its blocked-by chain to the issue the chain ends on (a ticket stuck on you, an epic to merge or design, a hand-run epic), most held first, so a sleeping loop shows why it sleeps. Built on the machine the loop runs on, the panel also reads the loop's status file: building, asleep until when, waiting out a usage limit, backed off after a failure, a stop requested, or not running. Its last line is the last 24 hours: tickets landed and calls decided, and on the loop's machine (from `.sandcastle/logs/loop.log`) the agents' hours, the retries, how many were a broken sandbox, and the slowest run. The list of what blocks the queue is folded while the loop has work.
- **Epic board**: one epic's tickets by status, and a diagram of what blocks what.
- **Test suites** (when the repo has a `test-suites/` folder): each slow suite from `test-suites/*.md` on `main`, how long it takes and who runs it, its last green run (the `Run <suite>` ticket that closed with `Ran <suite> on <sha>`), and whether it is **stale**: commits to `main` touched its `covers` paths since that run. A stale suite also gets an Action item with the command that files a Run ticket against `main`. Each card shows how long the suite's last run took, and an open `Run <suite>` ticket shows its cost and risk on its own line in the roadmap: the suite's last recorded time (`~` in front when no run recorded one yet and the figure is the suite file's `takes`) and `low`, `medium` or `high` risk, with the reason on hover.

It reads the conventions set up by `/setup-imick-skills` and used by `/scope-decomposer`, `/wayfinder` and `/triage`: the triage labels, `epic` and `spec` labels, one milestone per epic, and GitHub's native issue dependencies for blocking. GitHub only.

## Steps

1. **Install it in the repo** if `tracker/build.mjs` doesn't exist yet: copy [build.mjs](./build.mjs) to `tracker/build.mjs`, and add `tracker/index.html` and `tracker/.vercel` to `.gitignore`. The script lives in the repo so the agent loop and anyone without these skills can rebuild the page.
2. **Build and open**: `node tracker/build.mjs` from the repo root. It needs `gh` logged in with read access to the repo's issues. Use `--no-open` to only write the file. The first build reads every issue; later ones read the open issues and the closed ones updated since, from a cache in `.git/tracker-cache.json` (seconds instead of a minute on a repo with two thousand issues). `--full` reads everything again.
3. Tell the user how many issues it read (the script prints it) and give the page's path.

The agent loop rebuilds the page before and after every pass when `tracker/build.mjs` exists, so a tab left open follows the loop after a reload.

When this skill's `build.mjs` is newer than the repo's copy, offer to copy it over.

## Hosting on Vercel

The page can also be served from Vercel, built from GitHub on every visit behind a password, so it's current even when the loop is off and nobody has to build it. Set it up when the user asks for a hosted tracker (or `/setup-imick-skills` chose **Vercel**):

1. **Copy** the [vercel/](./vercel/) folder's contents into `tracker/`: `api/index.mjs`, `vercel.json` and `.vercelignore`. The `.vercelignore` keeps the locally built `tracker/index.html` out of the upload: Vercel serves files before rewrites, so without it that snapshot would be public at `/`. The repo's root `.gitignore` doesn't apply, since the project's root is `tracker/`.
2. **Create the project** from `tracker/`: `vercel link --yes --project <repo>-tracker`. Confirm the Vercel scope (personal account or team) with the user first: it is the CLI's default otherwise.
3. **Set the repo**: `vercel env add TRACKER_REPO production` with `<owner>/<repo>`. A project connected to the Git repo gets it from Vercel's git variables instead.
4. **Secrets**: the user adds them themselves, never ask for or handle the values. Each `vercel env add <NAME> production` from `tracker/` prompts for one:
   - `GITHUB_TOKEN`: a fine-grained token for this repo with **Issues: read**, **Pull requests: read**, **Metadata: read**, **Commit statuses: read** for the CI mark on an epic's PR (without it the mark is left out), and **Contents: read** for the Test suites tab (it reads `test-suites/*.md` and compares commits on `main`).
   - `TRACKER_USER` and `TRACKER_PASSWORD`: the basic-auth login for the page.
5. **Deploy**: `vercel deploy --prod` from `tracker/`, again after the secrets are added. Then check that `/` and `/index.html` answer **401** without the login, and the page loads with it.

The function sends no CDN cache headers, so every visit passes the password check; a warm instance reuses its last page for a minute, and `?refresh` rebuilds it. Without `TRACKER_USER` and `TRACKER_PASSWORD` it answers 401 to everyone. Code changes to the tracker reach Vercel with the next `vercel deploy --prod`; issue changes need none.
