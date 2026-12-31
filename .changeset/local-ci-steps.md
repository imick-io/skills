---
"imick-skills": minor
---

**Local CI finds every failure in one run.** A CI command that stops at its first red suite costs a full run per failure: fix one, wait an hour, find the next.

- **Steps.** Cut `AGENTS_CI` with ` ;; ` (`AGENTS_CI="pnpm lint ;; pnpm test:unit ;; pnpm test:e2e"`) and each step runs even when one before it is red. The "CI is red" ticket shows the end of each red step's output, and asks the agent to fix them all and run only the tests that failed: the loop runs the whole command once, after. A command with no ` ;; ` works as before.
- **Flaky tests.** Have your test runners try a failed test once more (Vitest: `--retry=1 --reporter=verbose`, Playwright: `--retries=1`). A test that passes the second time no longer stops the epic: the loop lists it on one "Flaky tests in epic #n's local CI" ticket, which starts once the epic is merged.

**Existing setups:** copy `main.mts` from `agent-loop/` into `.sandcastle/`, cut your `AGENTS_CI` into steps in `.sandcastle/.env`, and restart the loop.
