Estimate: 0.5 h

## 1. The row

- [x] 1.1 `src/app/globals.css`: `.call` declares six columns, the message column `1fr`, the others at their present rendered widths; verify `test/activity-drawer.test.tsx`: "A declined call's reason is readable" (a declined entry renders its reason in `.call-a`; the `.call` template parsed from `globals.css` has as many columns as the row has spans, with `1fr` at the message span's index), and `bun run build` — 0.5 h
