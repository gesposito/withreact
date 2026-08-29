"use client";

import type { ReactNode } from "react";
import { AgentProvider, ModelContextProvider } from "react-model-context";

/**
 * The site's one client boundary: a single tool registry for every page and the
 * collaboration layer over it — the activity feed, the presence signal and
 * in-page confirmation. Products mount their own store, tools, views and panel
 * below it, so a call made on one product is still in the feed on the next.
 * Every hook here is a no-op during server render.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <ModelContextProvider>
      <AgentProvider>{children}</AgentProvider>
    </ModelContextProvider>
  );
}
