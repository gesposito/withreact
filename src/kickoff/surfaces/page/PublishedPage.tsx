"use client";

// The published page as the route mounts it. The page builder's bundle is never
// part of the route's first load and never renders on the server: the copy it
// draws is in this tab's storage, which only the browser can read.
import dynamic from "next/dynamic";

const PublishedView = dynamic(() => import("./PublishedView"), { ssr: false });

export function PublishedPage() {
  return (
    <main className="pg-published" aria-label="Published page">
      <PublishedView />
    </main>
  );
}
