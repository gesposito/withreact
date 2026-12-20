// What a product hands <AgentPanel> so the panel reads as part of the site
// rather than a widget dropped on it: the theme that points every one of the
// panel's custom properties at the site's own token in globals.css, the layout
// that hangs the panel under the header and rests it on the activity strip,
// and the stacking order between the two.
import type { PanelLayout, PanelTheme } from "react-model-context/panel";

/** The header's height from 1200px of viewport width, where the panel hangs from its bottom edge (globals.css `.app`). */
const HEADER_HEIGHT = 64;

/** The activity strip's height below 1200px, folded and expanded (globals.css `.drawer`); the sheet and its tab stay above it. */
const STRIP_HEIGHT = 66;
const STRIP_EXPANDED_HEIGHT = 204;

/** Above the activity strip (`z-index: 45` in globals.css below 1200px); dialogs are in the top layer and stay above both. */
export const PANEL_Z_INDEX = 46;

/**
 * The panel's tokens, each pointing at the site's own custom property
 * (globals.css `:root`), so the panel's background, ink, accent and type are
 * the site's. `Required` is the point: a token the library adds has to be
 * given a site property here rather than falling back to the panel's default.
 */
export const siteTheme: Required<PanelTheme> = {
  bg: "var(--bench)",
  surface: "var(--paper)",
  ink: "var(--ink)",
  muted: "var(--muted)",
  line: "var(--line)",
  accent: "var(--accent)",
  agent: "var(--agent)",
  danger: "var(--decline)",
  font: "var(--font-body-stack)",
  mono: "var(--font-mono-stack)",
  radius: "var(--radius-chip)",
  bg2: "var(--bench-2)",
  ink2: "var(--ink-2)",
  line2: "var(--line-2)",
  accentInk: "var(--accent-ink)",
  agentInk: "var(--agent-ink)",
  agentTint: "var(--agent-tint)",
  info: "var(--human)",
  infoTint: "var(--human-tint)",
  dangerTint: "var(--decline-tint)",
  fontDisplay: "var(--font-display-stack)",
  shadow: "var(--shadow-dialog)",
};

/**
 * The panel's box: under the header from 1200px; below it a bottom sheet whose
 * lower edge rests on the activity strip, folded or expanded. `top` is the wide
 * header's height throughout, since the sheet is measured from the bottom.
 */
export const siteLayout = (
  narrow: boolean,
  drawerExpanded: boolean,
): PanelLayout => ({
  top: HEADER_HEIGHT,
  bottom: narrow ? (drawerExpanded ? STRIP_EXPANDED_HEIGHT : STRIP_HEIGHT) : 0,
});
