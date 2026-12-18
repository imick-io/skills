---
"imick-skills": patch
---

`/away`'s PM keeps to the loop's scope and stops re-waking on what it left to you.

- A loop started with `--version`, `--epic`, `--tickets` or `--area` works only on that scope, and now so does the PM: a `ready-for-human` question or a red loop PR outside it no longer wakes it.
- When the PM looked at a question and left it to you (it wasn't its to decide), it woke on the same issue again every 15 minutes and starved everything else. It now leaves that issue alone until someone comments after its note.

Reinstall the `away` skill. No new setting.
