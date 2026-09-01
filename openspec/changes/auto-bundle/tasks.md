Estimate: 0.75 h

## 1. The bundle on this origin

- [x] 1.1 Write `scripts/sync-auto.ts` (copy `node_modules/model-context-auto/dist/standalone.global.js` to `public/auto.js`, 0 bytes when the package is missing) and the `sync-auto` script; run it from `predev` and `prebuild`; git-ignore and lint-ignore `public/auto.js`; verify `test/auto-bundle.test.ts` (same size as the package's file, `rmc-auto-hud`, under 64 KB, hooks and ignore rule, no package → 0) and `test/kickoff/diagram-assets.test.ts` still passes with two copies in the hooks — 0.5 h
- [ ] 1.2 README: `bun run sync-auto` in the scripts list and the paragraph beside the font copy; verify `test/auto-bundle.test.ts` finds the script name in the README — 0.25 h
