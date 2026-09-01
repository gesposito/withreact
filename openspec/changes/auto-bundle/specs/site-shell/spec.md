## ADDED Requirements

### Requirement: The deriver bundle is served from this origin
The site SHALL serve the deriver's self-starting browser bundle at `/auto.js`: the `standalone.global.js` the vendored `model-context-auto` package ships, byte for byte, copied out of the installed package before every dev run and every build and never committed to the repository. When the package is not installed the copy SHALL write nothing and report zero bytes rather than fail.

#### Scenario: The bundle is the package's own
- **WHEN** the copy runs on a checkout with the vendored packages installed
- **THEN** `public/auto.js` exists with the same size as the package's `dist/standalone.global.js`, carries the `rmc-auto-hud` status panel, and is under 64 KB

#### Scenario: Copied before dev and build, kept out of the repository
- **WHEN** `bun run dev` or `bun run build` starts
- **THEN** the copy has run first, and `public/auto.js` is listed in `.gitignore`

#### Scenario: No package, no file
- **GIVEN** a directory without the installed package
- **WHEN** the copy runs there
- **THEN** it writes nothing and reports zero bytes
