# agent-headers Specification

## Purpose
What the site sends so Chrome exposes `document.modelContext` on it, and what a person sees when the API is missing or a registration is refused.

## Requirements

### Requirement: Permissions-Policy allows tools for the site
Every response SHALL carry `Permissions-Policy: tools=(self)`.

#### Scenario: Header on every route
- **WHEN** `/` or `/kickoff` or any static asset is requested
- **THEN** the response includes `Permissions-Policy: tools=(self)`

### Requirement: Origin trial token from the environment
When `NEXT_PUBLIC_WEBMCP_OT_TOKEN` is set at build time, every document response SHALL carry it as an `Origin-Trial` header and every page SHALL render it as an `origin-trial` meta tag; when it is unset, neither is emitted. The token's value SHALL never be written to the repository, the README or build logs.

#### Scenario: Token set
- **GIVEN** the token is set in the build environment
- **WHEN** `/` is requested
- **THEN** the response has an `Origin-Trial` header and the document a `<meta http-equiv="origin-trial">` with the same value

#### Scenario: Token unset
- **GIVEN** the token is not set
- **WHEN** `/` is requested
- **THEN** there is no `Origin-Trial` header and no `origin-trial` meta tag

#### Scenario: Token never printed
- **WHEN** the build, the sync script or a test runs
- **THEN** their output does not contain the token's value

### Requirement: Status pill names the client and the way in
Every product header SHALL show a status pill reading the registry's client: `Chrome` for the native API, `ChatGPT` for the shim, `polyfill` when the testing fake is installed, and `none` when `document.modelContext` is missing; in the `none` state the pill's popover SHALL name `chrome://flags/#enable-webmcp-testing` and the ChatGPT desktop app as the ways in, and SHALL mention the panel's in-page polyfill.

#### Scenario: Native client
- **GIVEN** `document.modelContext` is Chrome's
- **WHEN** the header renders
- **THEN** the pill reads "Chrome"

#### Scenario: API missing
- **GIVEN** `document.modelContext` is undefined
- **WHEN** the person opens the pill
- **THEN** it names the flag id `enable-webmcp-testing` and the ChatGPT desktop app

### Requirement: Policy refusal is shown
When a tool registration is refused with `NotAllowedError`, the pill SHALL read "blocked" and its popover SHALL say the `tools` Permissions-Policy feature refused it.

#### Scenario: Registration refused
- **GIVEN** the registry reports a registration error whose name is `NotAllowedError`
- **WHEN** the header renders
- **THEN** the pill reads "blocked" and names Permissions-Policy
