---
"imick-skills": minor
---

**Design rounds stop redesigning the app one ticket at a time.** A ticket's design review now holds it only for what is the ticket's own, reviews it in full once, and re-checks its fixes after that. From the logs of one design epic: 6 of 16 tickets landed in 42 hours, a tokens ticket was photographed 330 times a round and grew to 119 commits fixing other tickets' screens, and a ticket about a test was held for findings the loop itself then said belonged elsewhere.

- **Findings are sorted.** The critic still says everything it sees, and marks each finding as the ticket's own (the ticket asked for it, or its commits caused it) or seen `elsewhere` (already so before the ticket, or a change to what a screen does). Only a must-fix of the ticket's own holds the ticket and goes to the fix.
- **What is seen elsewhere is passed on, not fixed in place.** It is commented on the open ticket of the epic that owns the screen, or listed on the epic issue as "Design findings outside #n". Work an open ticket is already going to build (the new shell, while the shell's ticket is open) is no longer a finding at all.
- **One review, then re-checks.** Round 1 judges the ticket's screens in full. Rounds 2 and 3 photograph only the findings' screens and what the fix touched, and can only close a finding, keep it open, or report what the fix broke. Before, every round was a new full review that found new things, so three rounds rarely converged.
- **The ticket's own screens.** The critic photographs the screens the ticket names. A ticket that names none (tokens, a shared component, a refactor) is judged on the preview route, or on up to four screens, not on every screen its diff reaches.
- **The whole epic is still judged, once.** `/verify-epic` looks at every screen the epic changed against `DESIGN.md`, in each theme and at phone width, and checks each "outside #n" finding on the finished branch: one that still shows is filed like any other failure.
- **A ticket that comes back picks up where it stopped.** After a design hand-back and your answer, the next round re-checks the open findings against what you said, where it used to start three new rounds. The same holds for a ticket whose rounds a loop restart cut short, when the machine still has its record in `.sandcastle/design/`.
- **Fix agents keep to the list.** The fix prompt now says to fix only the findings it was given, and to change how a screen looks, not what it does: a finding that needs a change of behaviour is left and handed to a person.
- **Less time on the camera.** The critic and the fix agent use the capture recipe's own command and the browser already in the sandbox; they no longer write their own harness or download a browser unless a screen can't be reached otherwise.

`/run-design-epic` follows the same rules: its reviewer sorts findings, `design verdict` passes on the ticket's own, a later round's shared-component change is re-photographed on the gallery or two screens (not every screen), and `design publish` posts the findings seen elsewhere to their ticket or the epic.

**Existing setups.** Run `/update-imick-skills`: it brings over `.sandcastle/main.mts`, the changed `design-review-prompt.md` and `design-fix-prompt.md`, and the new `design-recheck-prompt.md` (the loop fails a re-check without it). Then restart the agent loop. `AGENTS_DESIGN_ROUNDS` still caps the rounds (3: one review and two re-checks). A ticket already stuck in rounds under the old rules is not sorted after the fact: say on it what to land, or reset its branch.
