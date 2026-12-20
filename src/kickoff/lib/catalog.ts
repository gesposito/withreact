// What the room knows about its own tools that the registry does not carry:
// which group each belongs to, a sample argument object for the panel's
// console, and the capabilities the page never registers. The panel's catalog
// is composed here — the room's own rows, then every surface's, then the group
// each surface's selection scope fills while the person holds a selection. A
// page holding one editor asks for the same catalog without the room's rows.
// Names here are the names registered in RoomTools and in each surface's Tools;
// keep the two in step.
import type {
  PanelCatalog,
  PanelCatalogEntry,
  PanelCatalogGroup,
  PanelLayout,
  PanelWithheld,
} from "react-model-context/panel";
import { SURFACE_TITLE, type SurfaceId } from "./room";
import {
  selectionScopeKey,
  type Surface,
  type SurfaceCatalogEntry,
} from "./surface";

/** The panel group holding the tools that work on the room rather than on one pane. */
export const ROOM_GROUP = "kickoff";

/** The tag the focused pane's group carries, so the panel says where the person is. */
export const FOCUSED_TAG = "focused";

/** The room's own rows. */
export const ROOM_ENTRIES: readonly SurfaceCatalogEntry[] = [
  { name: "kickoff.snapshot", badges: ["read-only"], sample: {} },
  { name: "kickoff.focus_pane", badges: [], sample: { surface: "page" } },
];

/** Capabilities the room itself never registers, listed so the withheld pattern is visible. */
export const ROOM_WITHHELD: readonly PanelWithheld[] = [
  { name: "kickoff.reset", why: "starting over stays human" },
];

/** Everything withheld in this room: the surfaces' own, then the room's. */
export const withheldOf = (surfaces: readonly Surface[]): PanelWithheld[] => [
  ...surfaces.flatMap((surface) => [...(surface.catalog.withheld ?? [])]),
  ...ROOM_WITHHELD,
];

/** The names the snapshot lists as withheld. */
export const withheldNames = (surfaces: readonly Surface[]): string[] =>
  withheldOf(surfaces).map((entry) => entry.name);

/** `brief · focused` while the person is in that pane. */
const groupTitle = (surface: Surface, focused: SurfaceId | null): string =>
  surface.id === focused ? `${surface.id} · ${FOCUSED_TAG}` : surface.id;

const rows = (
  entries: readonly SurfaceCatalogEntry[],
  group: string,
): PanelCatalogEntry[] => entries.map((entry) => ({ ...entry, group }));

export interface CatalogOptions {
  /**
   * Whether the page registers the room's own tools. False on a page holding
   * one editor, where there is no room group to draw: `kickoff.reset` stays in
   * the withheld list, because starting over is still what no page gives away.
   */
  room?: boolean;
}

/**
 * The panel's catalog: the room's tools, then a group per pane — the one the
 * person is in tagged as focused — then a group per selection scope, with the
 * reason its tools are not live while the person has selected nothing, and the
 * capabilities that stay the person's under never.
 */
export function kickoffCatalog(
  surfaces: readonly Surface[],
  focused: SurfaceId | null,
  { room = true }: CatalogOptions = {},
): PanelCatalog {
  const groups: PanelCatalogGroup[] = room
    ? [{ key: ROOM_GROUP, title: "kickoff · the room" }]
    : [];
  const entries: PanelCatalogEntry[] = room
    ? rows(ROOM_ENTRIES, ROOM_GROUP)
    : [];

  for (const surface of surfaces) {
    groups.push({ key: surface.id, title: groupTitle(surface, focused) });
    entries.push(...rows(surface.catalog.entries, surface.id));
  }
  for (const surface of surfaces) {
    const selection = surface.catalog.selection;
    if (selection === undefined || selection.length === 0) continue;
    const key = selectionScopeKey(surface.id);
    groups.push({
      key,
      title: `${key} · what you have selected`,
      hint: `select in ${SURFACE_TITLE[surface.id]}`,
    });
    entries.push(...rows(selection, key));
  }

  return { groups, entries, withheld: withheldOf(surfaces) };
}

/** The header's height, where the panel hangs from, and the footer it rests on as a sheet. */
const HEADER_HEIGHT = 64;
const FOOTER_HEIGHT = 44;

/** The panel's box in the room: a column under the header, a sheet above the attribution below 1200px. */
export const kickoffLayout = (narrow: boolean): PanelLayout => ({
  top: HEADER_HEIGHT,
  bottom: narrow ? FOOTER_HEIGHT : 0,
});
