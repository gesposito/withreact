"use client";

// The room's header on the site's frame: the Kickoff mark, the nav between the
// products, the nav across the room and its editors, the launch this room
// holds, the pane the person is in, and the WebMCP status pill. The launch name
// and the focused pane are the two things a caller needs to know before it
// points at a pane and starts writing.
import { SiteNav } from "@/components/SiteNav";
import { StatusPill } from "@/components/StatusPill";
import { RoomNav } from "./RoomNav";

/** Four panes, one launch: the room's mark. */
const KickoffMark = () => (
  <svg
    className="brand-mark"
    viewBox="0 0 34 34"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="1"
      y="1"
      width="32"
      height="32"
      rx="8"
      fill="var(--paper)"
      stroke="var(--line)"
    />
    <rect x="7" y="7" width="8.5" height="8.5" rx="2" fill="var(--human)" />
    <rect x="18.5" y="7" width="8.5" height="8.5" rx="2" fill="var(--agent)" />
    <rect x="7" y="18.5" width="8.5" height="8.5" rx="2" fill="var(--agent)" />
    <rect
      x="18.5"
      y="18.5"
      width="8.5"
      height="8.5"
      rx="2"
      fill="var(--accent)"
    />
  </svg>
);

export interface RoomHeaderProps {
  /** The launch in the room, or null while it is empty. */
  launchName: string | null;
  /**
   * Title of the pane the person is in, or null while none has been touched.
   * Left out on a page holding one editor, which names no pane to be in.
   */
  focusedTitle?: string | null;
  /** True when a registration was refused by Permissions-Policy. */
  policyBlocked: boolean;
  children?: React.ReactNode;
}

export function RoomHeader({
  launchName,
  focusedTitle,
  policyBlocked,
  children,
}: RoomHeaderProps) {
  return (
    <header className="top kk-top">
      <div className="brand">
        <KickoffMark />
        <span className="brand-name">withreact</span>
        <span className="eyebrow">Kickoff</span>
      </div>
      <SiteNav />
      <RoomNav />
      <div className="kk-launch">
        <span className="kk-launch-name">{launchName ?? "New launch"}</span>
        {focusedTitle === undefined ? null : (
          <span className="kk-focus" aria-live="polite">
            {focusedTitle === null ? "no pane focused" : focusedTitle}
          </span>
        )}
      </div>
      <div className="top-right">
        {children}
        <StatusPill policyBlocked={policyBlocked} />
      </div>
    </header>
  );
}
