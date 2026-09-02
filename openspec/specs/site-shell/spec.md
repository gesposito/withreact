# site-shell Specification

## Purpose
The frame every product on withreact shares: one WebMCP registry and collaboration layer for the site, the nav between products, the theme, and the shared chrome that shows confirmations and the agent's calls.

## Requirements

### Requirement: One registry for the whole site
The site SHALL create exactly one tool registry and one collaboration layer at the root, above every product, so that tools registered by any product, the activity feed and the presence signal are shared by every page of the site.

#### Scenario: Two products share the registry
- **GIVEN** a person is on Handoff and its tools are registered
- **WHEN** they follow the nav to Kickoff without a full page load
- **THEN** Handoff's tools are unregistered, Kickoff's tools are registered on the same registry, and the activity feed still lists the calls made on Handoff

#### Scenario: Server render registers nothing
- **WHEN** a page is rendered on the server
- **THEN** no tool registration is attempted and the rendered HTML matches the first client render (no hydration warning)

### Requirement: Shared confirmation dialog
When a tool asks the person to confirm, the site SHALL show one dialog with the tool's title and detail lines, the decline control as the primary action, the confirm control disabled for the first 400 ms, a reason field, and SHALL answer the tool with the person's decision and reason.

#### Scenario: Decline with a reason reaches the agent
- **GIVEN** a tool called confirm with a title and detail
- **WHEN** the person types "not before the release" and declines
- **THEN** the tool receives `{ confirmed: false, reason: "not before the release" }` and the tool's result to the agent carries `error.code` `DECLINED` and that reason

#### Scenario: Confirm is armed after a delay
- **WHEN** the dialog opens
- **THEN** the confirm control is disabled and becomes enabled 400 ms later

#### Scenario: Confirm label per tool
- **GIVEN** a product supplies confirm labels by tool name
- **WHEN** the dialog opens for `review.approve`
- **THEN** the confirm control reads "Approve"

### Requirement: Shared activity drawer
The site SHALL provide an activity drawer that lists every tool call the registry recorded (tool name, a readable summary of the arguments, the caller, the outcome and the ids the call touched), newest first, with a product-specific empty text and argument formatter. Each row SHALL lay its cells on one grid column each, the message cell being the wide one, so that a declined call's reason is readable in full at the drawer's usual width.

#### Scenario: A call appears with its outcome
- **GIVEN** the drawer is mounted with an empty registry activity feed
- **WHEN** the agent runs a tool that touches item `t4` and succeeds
- **THEN** the drawer shows one row naming the tool, "touched t4" and a success state

#### Scenario: Empty text is the product's
- **GIVEN** no call was made yet
- **WHEN** the drawer renders with the product's empty text
- **THEN** that text is shown

#### Scenario: A declined call's reason is readable
- **GIVEN** a call the person declined with the reason "I am mid-way through this one"
- **WHEN** the drawer renders its row
- **THEN** the row's message cell holds that sentence, the row's stylesheet declares exactly as many grid columns as the row has cells, and the message cell's column is the flexible one

### Requirement: One light theme from shared tokens
The site SHALL define its colors, fonts, radii and shadows as custom properties on `:root`, declare `color-scheme: light`, and map the agent panel's theme onto those properties, so every product and the panel read as one surface. The site SHALL load exactly two faces: a text face that sets body copy and headlines, headlines heavier and tracked tight, and a monospace face that sets tool names, values and uppercase section labels; no display face SHALL be loaded.

#### Scenario: Panel follows the tokens
- **WHEN** a product mounts the agent panel with the shared theme
- **THEN** the panel's background, ink, accent and font resolve to the site's custom properties

#### Scenario: Two faces only
- **WHEN** the root layout renders
- **THEN** the document loads the text face and the monospace face and no third face, and the headline token resolves to the text face

### Requirement: Test, typecheck and build scripts
The repository SHALL provide `test` (unit tests in a DOM environment with the library's testing fake available), `typecheck` and `build` scripts, and all three SHALL pass on a clean clone.

#### Scenario: Clean clone passes
- **GIVEN** a clean clone with the vendored packages
- **WHEN** `bun install --frozen-lockfile`, `bun run typecheck`, `bun run test` and `bun run build` run in order
- **THEN** every command exits 0

### Requirement: README with products, flag and attribution
The README SHALL list the products with their routes, how to enable WebMCP (`chrome://flags/#enable-webmcp-testing` or the ChatGPT desktop app), how to run and test the repo, and every third-party project used with its license.

#### Scenario: Attribution is complete
- **WHEN** a third-party package is added to `dependencies`
- **THEN** the README's attribution list names it with its license, and a test comparing `dependencies` against the list passes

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
