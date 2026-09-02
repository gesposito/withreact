## MODIFIED Requirements

### Requirement: App links in the seed
Seeded items for this repo's changes SHALL link to the app: `site-shell` and `handoff-tracker` to `/`, `kickoff-room` to `/kickoff`, `<name>-surface` to `/kickoff/<name>`, `qa-drivers` to none; the packages repo's items SHALL have no link and SHALL name the package path in the detail.

#### Scenario: Surface link
- **WHEN** the seed is generated
- **THEN** the `brief-surface` item links to `/kickoff/brief`
