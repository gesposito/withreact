// What the room knows about its own tools that the registry does not carry:
// the capabilities the page never registers, and — with the surfaces' own rows
// — the catalog the agent panel draws. Names here are the names registered in
// RoomTools and in each surface's Tools; keep the two in step.
import type { PanelWithheld } from "react-model-context/panel";
import type { Surface } from "./surface";

/** Capabilities the room itself never registers, listed so the withheld pattern is visible. */
export const ROOM_WITHHELD: readonly PanelWithheld[] = [{ name: "kickoff.reset", why: "starting over stays human" }];

/** Everything withheld in this room: the surfaces' own, then the room's. */
export const withheldOf = (surfaces: readonly Surface[]): PanelWithheld[] => [
  ...surfaces.flatMap((surface) => [...(surface.catalog.withheld ?? [])]),
  ...ROOM_WITHHELD,
];

/** The names the snapshot lists as withheld. */
export const withheldNames = (surfaces: readonly Surface[]): string[] =>
  withheldOf(surfaces).map((entry) => entry.name);
