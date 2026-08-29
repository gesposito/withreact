"use client";

// Handoff is the landing page. Until `handoff-tracker` brings its store, its
// tools and its queue, the route carries the shell alone, so the frame every
// product plays in is already standing: the header with the nav between the
// two products and the WebMCP status, the activity feed of every call made
// anywhere on the site, and the agent panel — here with an empty catalog,
// which the tracker replaces with its own.
import { useState } from "react";
import type { AgentActivityEntry } from "react-model-context";
import { AgentPanel, type PanelCatalog } from "react-model-context/panel";
import { ActivityDrawer } from "@/components/ActivityDrawer";
import { SiteNav } from "@/components/SiteNav";
import { StatusPill } from "@/components/StatusPill";
import { PANEL_Z_INDEX, siteLayout, siteTheme } from "@/lib/panel-config";
import { useNarrow } from "@/lib/use-now";
import styles from "./page.module.css";

/** No groups, no entries, nothing withheld: the tracker supplies all three. */
const PLACEHOLDER_CATALOG: PanelCatalog = {};

const EMPTY_ACTIVITY = "No calls yet. Every call made on either product lands here.";

/** The shell registers no tools, so a row's arguments are whatever the caller sent. */
const describeArgs = (entry: AgentActivityEntry): string => (entry.args === "{}" ? "no arguments" : entry.args);

export default function Home() {
  const narrow = useNarrow();
  const [drawerExpanded, setDrawerExpanded] = useState(false);
  // The panel's own rule — open from 1200px, closed below — until the person
  // moves it; the gutter column follows so the two stay side by side.
  const [panelOpen, setPanelOpen] = useState<boolean | null>(null);
  const open = panelOpen ?? !narrow;

  return (
    <div className={`app ${open ? "has-panel" : ""}`}>
      <header className="top">
        <div className="brand">
          <span className="brand-name">withreact</span>
          <span className="eyebrow">Handoff</span>
        </div>
        <SiteNav />
        <div className="top-right">
          <StatusPill />
        </div>
      </header>

      <main className={`app-main ${styles.placeholder}`}>
        <h1 className={styles.title}>The handoff tracker</h1>
        <p className={styles.lead}>
          The hub: work items shared in the tab by every caller of its tools — a person here, a browser agent, a machine
          agent driving the page. Each item links to the app where the work happens.
        </p>
        <p className={styles.note}>
          The queue and its tools arrive with the tracker itself. What is standing now is the shell they mount into: one
          registry for the whole site, the nav above, and the panel at the edge.
        </p>
      </main>

      <ActivityDrawer
        emptyText={EMPTY_ACTIVITY}
        describeArgs={describeArgs}
        narrow={narrow}
        expanded={drawerExpanded}
        onToggle={() => setDrawerExpanded((was) => !was)}
      />

      <AgentPanel
        title="What the agent can see"
        catalog={PLACEHOLDER_CATALOG}
        theme={siteTheme}
        layout={siteLayout(narrow, drawerExpanded)}
        zIndex={PANEL_Z_INDEX}
        open={open}
        onOpenChange={setPanelOpen}
      />
    </div>
  );
}
