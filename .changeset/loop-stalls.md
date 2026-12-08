---
"imick-skills": patch
---

**Four ways an epic stalled with nothing wrong in it.** From one night of a loop building a version, where a person had to step in each time:

- **No more "CI is red" ticket for the loop's own gate.** On a verified epic PR whose only red check was `epic-gate`, the loop filed a bug to "fix CI". No job had failed: the gate was red because that ticket was open, and it stayed open because no commit could turn the gate green. The loop now leaves `epic-gate` and `verify-epic` out of what counts as CI, waits for the gate to be evaluated, and asks you once when it is still red after 30 minutes, with the gate's reason. `/why-sleeping` no longer lists such a PR as "fix the failing checks", and no longer says a PR is "being verified" when no loop is running.
- **An epic held only by your steps is said.** When every ticket left open in a built epic's milestone is a `human-step`, the loop tells you in Slack which steps hold its PR, once. `/to-tickets` now puts a step that can only be done after the epic ships (on the deployed app, say) in the go-live epic's milestone, or in none.
- **A checkout left on an epic branch no longer fails every pass.** Git gives a branch to one worktree, so `git worktree add` failed while the main checkout sat on the epic's branch. A clean checkout with nothing unpushed is detached at the same commit, with a line in the log; otherwise the error says what to commit or push.
- **An approved spec whose tickets exist isn't cut twice.** The ticket-cutting agent first lists the milestone's tickets and cuts only the slices that have none. `/product-design` closes its UI spec after cutting the tickets.

**Existing setups:** `/update-imick-skills` brings over the loop's `main.mts` and the skills. Restart the loop.
