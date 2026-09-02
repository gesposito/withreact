## Context

`.call` in `src/app/globals.css` is `grid-template-columns: 64px 132px 176px 1fr 64px` for a row `ActivityDrawer.tsx` renders with six spans (`call-t`, `call-s`, `call-n`, `call-w`, `call-a`, `call-d`). See proposal.md for the symptom.

## Goals / Non-Goals

**Goals:**
- One column per cell, the message cell flexible, at the widths the drawer already uses.

**Non-Goals:**
- Changing cell order, content or the narrow layout.

## Decisions

**D1. Fix the template, not the markup.** The six cells are the spec's six facts; the template is what is wrong. Widths: the status cell keeps its icon width, the tool name and caller keep their present widths, the message takes `1fr`, the duration keeps 64px; the implementer measures the status cell's rendered width rather than guessing it.

**D2. Pin it with a test that reads the stylesheet.** jsdom has no layout, so `test/activity-drawer.test.tsx` reads `globals.css`, parses the `.call` template into columns, and compares the count with the spans a rendered row has; it also checks the message span sits at the `1fr` index.

## Tools

The change registers no tools.

| name | scope | reads/writes | confirms | withheld |
| --- | --- | --- | --- | --- |
| (none) | | | | |

## Storage

Nothing.

## Third-party packages

None added.

## Risks / Trade-offs

- [A future cell added without a column] → the test fails.
