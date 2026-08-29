import type { Metadata } from "next";
import { TrackerApp } from "@/tracker/components/TrackerApp";
import { TrackerStoreProvider } from "@/tracker/lib/store";

export const metadata: Metadata = {
  title: "Handoff · a tracker for humans and agents",
  description:
    "A tracker shared in the tab by every caller of its tools: the person at the keyboard, the browser's agent, and machine agents reaching the open tab through DevTools.",
};

export default function Home() {
  return (
    <TrackerStoreProvider>
      <TrackerApp />
    </TrackerStoreProvider>
  );
}
