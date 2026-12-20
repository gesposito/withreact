"use client";

// The published page at /kickoff/published: the copy the person's Publish left
// in the tab, drawn read-only with the same block config the pane's editor
// draws with. Nothing of the editor is here — no fields, no tools, no store —
// so the page reads the way a reader would see it.
import { useState } from "react";
import Link from "next/link";
import { Render } from "@measured/puck";
import "@measured/puck/puck.css";
import { deserialize, STORAGE_KEY } from "@/kickoff/lib/room";
import { clock } from "@/lib/format";
import { PAGE_CONFIG } from "./config";
import { pageSlotOf, titleOf, type PublishedPage } from "./adapter";

/** What the tab published, from the room's own stored value; null while it has published nothing. */
export function publishedIn(raw: string | null): PublishedPage | null {
  const room = deserialize(raw);
  return room === null ? null : pageSlotOf(room.surfaces.page).published;
}

/** What the tab holds under the room's key, or null when it holds nothing or cannot be read. */
function readStored(): string | null {
  try {
    return typeof window === "undefined"
      ? null
      : window.localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage may be unavailable (private mode, blocked); the page reads as unpublished.
    return null;
  }
}

export default function PublishedView() {
  // The published copy lives in this tab's storage, so it is read once, on the
  // first render in the browser: this view never renders on the server, and the
  // copy it draws does not change under it.
  const [published] = useState<PublishedPage | null>(() =>
    publishedIn(readStored()),
  );

  if (published === null) {
    return (
      <div className="pg-empty">
        <p>Nothing published yet.</p>
        <p>
          Open the <Link href="/kickoff">Kickoff room</Link> and press Publish
          in the Page pane.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="pg-published-head">
        <h1>{titleOf(published.data)}</h1>
        <span className="pg-stamp">Published</span>
        <time dateTime={new Date(published.at).toISOString()}>
          {clock(published.at)}
        </time>
        <Link href="/kickoff">Back to the room</Link>
      </div>
      <Render config={PAGE_CONFIG} data={published.data} />
    </>
  );
}
