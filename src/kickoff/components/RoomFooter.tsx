"use client";

// The room's attribution: every editor a pane ships and every library the room
// itself is built on, each with its license. A pane is a real open-source
// editor rather than a mock of one, so the room says whose work it is where a
// person can read it, and the README carries the same list.

export interface Credit {
  /** The pane this editor draws; absent for a library the room itself uses. */
  pane?: string;
  name: string;
  license: string;
  href?: string;
}

/** The library every page of the room registers its tools through. */
const LIBRARY: Credit = { name: "react-model-context", license: "MIT" };

/** What the room itself is built on, beside the editor each pane ships. */
export const ROOM_CREDITS: readonly Credit[] = [
  {
    name: "react-grid-layout",
    license: "MIT",
    href: "https://github.com/react-grid-layout/react-grid-layout",
  },
  LIBRARY,
];

/** What a page holding one editor is built on: it lays out no grid. */
export const PANE_CREDITS: readonly Credit[] = [LIBRARY];

export interface RoomFooterProps {
  /** The editors the shipped panes draw with, in pane order. */
  credits?: readonly Credit[];
  /** What the page itself is built on, after those editors. */
  libraries?: readonly Credit[];
}

export function RoomFooter({
  credits = [],
  libraries = ROOM_CREDITS,
}: RoomFooterProps) {
  const all = [...credits, ...libraries];
  return (
    <footer className="kk-foot" aria-label="Attribution">
      <span className="kk-foot-lead">
        Every pane is a real open-source editor:
      </span>
      <ul className="kk-credits">
        {all.map((credit) => (
          <li key={credit.name} className="kk-credit">
            {credit.pane ? (
              <span className="kk-credit-pane">{credit.pane}</span>
            ) : null}
            {credit.href ? (
              <a href={credit.href} target="_blank" rel="noreferrer noopener">
                {credit.name}
              </a>
            ) : (
              <span>{credit.name}</span>
            )}
            <span className="kk-credit-license">{credit.license}</span>
          </li>
        ))}
      </ul>
    </footer>
  );
}
