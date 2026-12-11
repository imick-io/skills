---
"imick-skills": patch
---

**Agent loop: one `git worktree prune` inside a sandbox no longer breaks every worktree.**

A bind-mounted sandbox sees the host's `.git` but not the loop's worktrees, so an agent that ran `git worktree prune` there dropped the entry of every worktree: the epics' and the ones of tickets building beside it. Those tickets then failed with `fatal: not a git repository: .../.git/worktrees/agent-issue-N` and lost the commits of the run that was finishing, every pass stopped on a false "`epic/…` and `origin/epic/…` both moved and conflict", and a ticket whose conflicts an agent had just resolved had its branch deleted to be rebuilt.

- The sandbox now mounts `.sandcastle/worktrees` read-only at its host path, so git finds every worktree and prunes nothing. The two conflict prompts also tell the agent to leave the worktrees alone.
- If it happens anyway, the loop registers an epic's worktree again by itself (files untouched) and removes a ticket's orphaned sandbox folder, where it used to fail until you repaired `.git/worktrees` by hand.
- A merge that fails for another reason than a conflict now says what git said, and a ticket's resolved branch is kept for the next try instead of being deleted.

Nothing to do after updating beyond restarting the loop. No new setting.
