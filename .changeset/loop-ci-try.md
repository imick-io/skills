---
"imick-skills": minor
---

**Try local CI before you turn it on, and the upgrade now asks about it.**

- **`npm run agents -- --ci`** runs your `AGENTS_CI` command once, in a sandbox on `main`, and says whether it is green. It posts no status, files no ticket, and runs beside a live loop. `--ci="pnpm ci:local"` tries a command that isn't in `.env` yet. Before, the first test of the command was the first epic to finish, and a failure caused by the sandbox (a service not started, a tool missing from the image) arrived as a "CI is red" bug for an agent to fix in the code.
- **`/update-imick-skills` asks "Turn on local CI?"** on a project that has the loop and no `AGENTS_CI` yet. On a yes it drafts the command from your CI workflow, tries it with `--ci`, and tells you to set the variable only once it is green. `/setup-imick-skills` tries it the same way.

**Existing setups:** `/update-imick-skills` brings over the loop's `main.mts` and asks the question.
