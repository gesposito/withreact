// The site's routes as a person reads them. An item on the tracker carries a
// site-relative link to the app where its work happens; the card and the queue
// head label that link from this map rather than from anything an agent wrote,
// so a link an agent set can only read as one of the site's own products.

/** The products at their routes, in the order the nav lists them. */
export const PRODUCT_LABEL: Record<string, string> = {
  "/": "Handoff",
  "/kickoff": "Kickoff",
};

/** Kickoff's panes, addressed by fragment. */
export const PANE_LABEL: Record<string, string> = {
  brief: "Brief",
  diagram: "Diagram",
  page: "Page",
  plan: "Plan",
};

/** `/kickoff#page` → `{ path: "/kickoff", fragment: "page" }`. */
export function splitRoute(app: string): { path: string; fragment: string } {
  const hash = app.indexOf("#");
  return hash < 0 ? { path: app, fragment: "" } : { path: app.slice(0, hash), fragment: app.slice(hash + 1) };
}

/**
 * `Kickoff · Page`, `Handoff`: the product and, when the fragment names one,
 * the pane. A route the site does not have shows its own path, so an unknown
 * link is visibly a path and never borrows a product's name.
 */
export function routeLabel(app: string): string {
  const { path, fragment } = splitRoute(app);
  const product = PRODUCT_LABEL[path];
  if (product === undefined) return app;
  if (fragment === "") return product;
  const pane = PANE_LABEL[fragment];
  return pane === undefined ? app : `${product} · ${pane}`;
}
