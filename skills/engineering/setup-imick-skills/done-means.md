# Done means

What every ticket has to hold for, beyond its own acceptance criteria. `/to-tickets` copies the lines a ticket can reach into it, the agents build and review against them, and `verify-epic` tries to break the epic along them.

Keep it short: ten lines at most, each one a case that can be checked. Add a line when the same kind of bug comes back a second time; drop one that no longer finds anything.

- **Roles.** Each role sees and can do only what it should, on the screen and through the API. A role that may only read gets no button that fails when pressed.
- **Languages.** Every string, email, date and amount is right in each language the product has.
- **Phone.** The screen works at 390 px wide: nothing cut off, nothing scrolling sideways, buttons reachable.
- **Empty, loading, failed.** Each has a designed state, and a failed request says what to do and keeps what was typed.
- **Twice.** Pressing twice, going back, reloading or using two tabs doesn't do the work twice or lose it.
- **Edges.** Zero, negative, very long and missing values; the first and last day of a period, in the user's time zone.
