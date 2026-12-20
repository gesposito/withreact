"use client";

// The "?" dialog: what an agent can do here, what stays human, and the way a
// machine agent reaches the open tab. A native <dialog>; Escape closes it.
import { useEffect, useRef } from "react";

export interface HowToProps {
  open: boolean;
  onClose: () => void;
}

export function HowTo({ open, onClose }: HowToProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) {
      if (typeof element.showModal === "function") element.showModal();
      else element.open = true;
    } else if (!open && element.open) {
      if (typeof element.close === "function") element.close();
      else element.open = false;
    }
  }, [open]);
  return (
    <dialog
      className="howto tk-howto"
      ref={ref}
      onClose={onClose}
      aria-labelledby="tk-howto-title"
    >
      <h2 id="tk-howto-title">How to try this</h2>
      <p>
        <b>What an agent can do.</b> Your browser’s agent — Chrome with WebMCP
        on, or ChatGPT’s in-app browser through its <b>Site tools</b> — reads
        the queue with <code>tracker.snapshot</code> and works it like a
        colleague would: <code>item.create</code>, <code>item.claim</code>,{" "}
        <code>item.progress</code>, <code>item.request_review</code>,{" "}
        <code>item.block</code>, <code>item.link</code> to point an item at the
        app where its work happens, and <code>review.*</code> or{" "}
        <code>blocked.*</code> while something is in review or blocked. Taking
        an item off your desk, changing a priority, approving and archiving ask
        you first, in the page; decline with a reason and the agent reads it.
      </p>
      <p>
        <b>What stays human.</b> Closing, reopening and loading the build plan
        are not tools at all: they are the buttons on the card and in the
        header, and nothing else. You prioritise, unblock and close; agents are
        workers. Every call lands in the activity drawer under the queue, and
        the panel at the edge (⌘. / Ctrl+.) shows the tool set exactly as an
        agent sees it.
      </p>
      <p>
        <b>The machine path.</b> A coding agent in a terminal reaches this open
        tab through DevTools: Puppeteer’s <code>page.webmcp</code> on Chrome
        151+ (what chrome-devtools-mcp builds on) lists the same tools and calls
        them. Pass <code>as: &quot;Claude Code&quot;</code> to{" "}
        <code>item.claim</code> and the item is held under that name, with its
        own chip in the workers strip. <code>as</code> is a signature, not an
        identity check: the tracker attributes the call to the name given and
        cannot tell a DevTools caller from the browser’s agent passing{" "}
        <code>as</code>; the drawer records every call either way. The tracker
        is shared in the tab by every caller of its tools: its state lives in
        this tab’s localStorage, not on a server.
      </p>
      <p className="tk-howto-foot">
        Chrome 152+: <code>chrome://flags/#enable-webmcp-testing</code>, then
        relaunch (the production origin carries the origin-trial token).
        Anywhere else, the panel’s “Use the in-page polyfill” button installs
        the library’s testing fake, so the tool list, the console and the drawer
        work without WebMCP.
      </p>
      <div className="dlg-actions">
        <button type="button" className="btn" onClick={onClose}>
          Got it
        </button>
      </div>
    </dialog>
  );
}
