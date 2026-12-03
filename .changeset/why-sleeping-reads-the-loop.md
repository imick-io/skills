---
"imick-skills": patch
---

`/why-sleeping` no longer says the loop is building a ticket just because the ticket is assigned and a loop process is alive. It now reads what this project's loop holds (its status and claims files), and reports a ticket that is assigned while the running loop doesn't hold it as what it is: a claim the loop skips on every pass, with the command that clears it and the facts to judge by (when it was assigned, what the loop holds, where the ticket's branch stands). The same goes for an `agent:planning` label the running loop isn't planning under.

It also reads the right project: started from a subfolder or a worktree, it reads the main checkout's loop and status files, and where a process's working folder can't be read it falls back on the checkout's lock file instead of reporting no loop.

Existing setups: nothing to do beyond updating the skill.
