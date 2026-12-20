import type { Metadata } from "next";
import { PublishedPage } from "@/kickoff/surfaces/page/PublishedPage";

export const metadata: Metadata = {
  title: "Kickoff · the published page",
  description:
    "The page the person published from the Kickoff room's Page pane, read from this tab.",
};

export default function KickoffPublishedPage() {
  return <PublishedPage />;
}
