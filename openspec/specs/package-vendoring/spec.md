# package-vendoring Specification

## Purpose
How the unpublished packages from the sibling repo reach this app and its hosted builds without a registry or network access to a private repo, and how a library change propagates.

## Requirements

### Requirement: Sync script packs the sibling packages
`bun run sync-packages` SHALL build the sibling repo at `../react-model-context`, pack each package the app depends on into `vendor/<name>-<version>.tgz`, remove older tarballs of the same package, point the app's `file:` dependencies at the new tarballs, refresh the lockfile, and write `vendor/MANIFEST.json` with each package's name, version, source commit and pack time.

#### Scenario: Fresh pack replaces the old tarball
- **GIVEN** `vendor/` holds a tarball of `react-model-context` from an earlier commit
- **WHEN** `bun run sync-packages` runs against a rebuilt sibling
- **THEN** exactly one `react-model-context-*.tgz` remains, `package.json` points at it, the lockfile's integrity for it changed, and `MANIFEST.json` names the sibling's current commit

#### Scenario: Sibling repo absent
- **GIVEN** `../react-model-context` does not exist (a hosted build)
- **WHEN** `bun run sync-packages` runs
- **THEN** it exits 0 without touching `vendor/`, `package.json` or the lockfile, and prints that the vendored tarballs were kept

### Requirement: Installs work from the tarballs alone
A clean clone SHALL install and build with only the committed tarballs and lockfile: no registry entry, git URL or sibling checkout is needed for the vendored packages.

#### Scenario: Frozen install on a clean clone
- **GIVEN** a clean clone with `vendor/` and the lockfile committed
- **WHEN** `bun install --frozen-lockfile` runs
- **THEN** it exits 0 and `node_modules/react-model-context/package.json` reports the version in `MANIFEST.json`

#### Scenario: Single React instance
- **WHEN** the app renders a product that uses the vendored hooks
- **THEN** exactly one copy of React is resolved (the vendored package resolves the app's React as a peer) and no invalid-hook-call error is logged

### Requirement: Library change is visible in version control
After a library change is synced, the diff SHALL show the new tarball, the manifest and the lockfile together, so a build never silently runs against a stale library.

#### Scenario: Stale tarball is detectable
- **GIVEN** the sibling's HEAD differs from `MANIFEST.json`'s source commit
- **WHEN** `bun run sync-packages --check` runs
- **THEN** it exits 1 and names the packages whose source moved
