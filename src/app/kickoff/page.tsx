import type { Metadata } from "next";
import { Room } from "@/kickoff/components/Room";
import { RoomStoreProvider } from "@/kickoff/lib/store";

export const metadata: Metadata = {
  title: "Kickoff · a launch room for humans and agents",
  description:
    "One launch, four panes, one tool set: an agent writes the brief, draws the diagram and builds the page while the person keeps editing, all shared in the tab by every caller of its tools.",
};

export default function KickoffPage() {
  return (
    <RoomStoreProvider>
      <Room />
    </RoomStoreProvider>
  );
}
