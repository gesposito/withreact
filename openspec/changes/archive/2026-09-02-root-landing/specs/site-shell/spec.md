## REMOVED Requirements

### Requirement: Site nav between products
**Reason**: Handoff no longer lives at `/`; the root is the landing page, so the nav's routes and the "Handoff is the landing page" scenario are replaced by the requirement below.
**Migration**: links to Handoff move from `/` to `/handoff`; a link to `/` reaches the landing page.

## ADDED Requirements

### Requirement: Site nav and routes
Every product header, and the landing page's header, SHALL show a nav with a link to Handoff (`/handoff`) and a link to Kickoff (`/kickoff`), with the current product marked as current, so a person can move across apps from any page. The brand mark and name SHALL link to the root, and the root SHALL be the landing page rather than a product.

#### Scenario: Current product is marked
- **GIVEN** the person is on `/kickoff`
- **WHEN** the header renders
- **THEN** the Kickoff link carries `aria-current="page"` and the Handoff link does not

#### Scenario: Handoff is current on its route and below it
- **GIVEN** the person is on `/handoff`
- **WHEN** the header renders
- **THEN** the Handoff link carries `aria-current="page"` and the Kickoff link does not

#### Scenario: The root is the landing page
- **WHEN** a person opens `/`
- **THEN** the page is the landing page, and neither product link is marked current

#### Scenario: Handoff is the tracker
- **WHEN** a person opens `/handoff`
- **THEN** the page is Handoff, the tracker

## MODIFIED Requirements

### Requirement: One light theme from shared tokens
The site SHALL define its colors, fonts, radii and shadows as custom properties on `:root`, declare `color-scheme: light`, and map the agent panel's theme onto those properties, so every product and the panel read as one surface. The site SHALL load exactly two faces: a text face that sets body copy and headlines, headlines heavier and tracked tight, and a monospace face that sets tool names, values and uppercase section labels; no display face SHALL be loaded.

#### Scenario: Panel follows the tokens
- **WHEN** a product mounts the agent panel with the shared theme
- **THEN** the panel's background, ink, accent and font resolve to the site's custom properties

#### Scenario: Two faces only
- **WHEN** the root layout renders
- **THEN** the document loads the text face and the monospace face and no third face, and the headline token resolves to the text face
