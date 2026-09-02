import type { Metadata } from "next";
import { SurfaceRoom } from "@/kickoff/components/SurfaceRoom";

export const metadata: Metadata = {
  title: "Kickoff · the Page",
  description:
    "The launch page on a tab of its own: an agent pointed at this tab is offered the Page's tools and nothing else, over a launch shared in the tab by every caller of its tools.",
};

export default function PageTab() {
  return <SurfaceRoom surface="page" />;
}
