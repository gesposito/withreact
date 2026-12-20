"use client";

// The way across the launch: the room with every pane on it, and each editor on
// a page of its own. A caller is pointed at one browser tab, so the person puts
// the editor an agent should work in on its own tab and leaves the room for
// reading the whole launch at once. Client-side navigation keeps the one
// registry and its activity feed.
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  paneRoute,
  ROOM_ROUTE,
  SURFACE_IDS,
  SURFACE_TITLE,
} from "@/kickoff/lib/room";

interface Destination {
  href: string;
  label: string;
}

/** The room first, then the panes in the order the room lays them out. */
export const ROOM_LINKS: readonly Destination[] = [
  { href: ROOM_ROUTE, label: "Room" },
  ...SURFACE_IDS.map((surface) => ({
    href: paneRoute(surface),
    label: SURFACE_TITLE[surface],
  })),
];

export function RoomNav() {
  const pathname = usePathname();
  return (
    <nav className="kk-nav" aria-label="The room and its editors">
      {ROOM_LINKS.map(({ href, label }) => {
        const current = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            className={`kk-nav-link ${current ? "is-current" : ""}`}
            aria-current={current ? "page" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
