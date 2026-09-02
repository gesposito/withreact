import type { Metadata } from "next";
import { SurfaceRoom } from "@/kickoff/components/SurfaceRoom";

export const metadata: Metadata = {
  title: "Kickoff · the Plan",
  description:
    "The launch week on a tab of its own: an agent pointed at this tab is offered the Plan's tools and nothing else, over a launch shared in the tab by every caller of its tools.",
};

export default function PlanTab() {
  return <SurfaceRoom surface="plan" />;
}
