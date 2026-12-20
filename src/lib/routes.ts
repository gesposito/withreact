// The site's routes as a person reads them. An item on the tracker carries a
// site-relative link to the app where its work happens; the card and the queue
// head label that link from this map rather than from anything an agent wrote,
// so a link an agent set can only read as one of the site's own products.

/** The products at their routes, in the order the nav lists them. */
export const PRODUCT_LABEL: Record<string, string> = {
  "/handoff": "Handoff",
  "/kickoff": "Kickoff",
};

/** Kickoff's panes, each on a route of its own and addressable by fragment in the room. */
export const PANE_LABEL: Record<string, string> = {
  brief: "Brief",
  diagram: "Diagram",
  page: "Page",
  plan: "Plan",
};

/** The path a pane's own page sits at, under the room's. */
const PANE_PREFIX = "/kickoff/";

/** `/kickoff#page` → `{ path: "/kickoff", fragment: "page" }`. */
export function splitRoute(app: string): { path: string; fragment: string } {
  const hash = app.indexOf("#");
  return hash < 0
    ? { path: app, fragment: "" }
    : { path: app.slice(0, hash), fragment: app.slice(hash + 1) };
}

/**
 * `Kickoff · Page`, `Handoff`: the product and, where the route names one, the
 * pane — a pane's own page (`/kickoff/page`) and a pane named in the room
 * (`/kickoff#page`) read alike. A route the site does not have shows its own
 * path, so an unknown link is visibly a path and never borrows a product's name.
 */
export function routeLabel(app: string): string {
  const { path, fragment } = splitRoute(app);
  const product = PRODUCT_LABEL[path];
  if (product === undefined) {
    const pane = path.startsWith(PANE_PREFIX)
      ? PANE_LABEL[path.slice(PANE_PREFIX.length)]
      : undefined;
    return pane === undefined || fragment !== ""
      ? app
      : `${PRODUCT_LABEL["/kickoff"]} · ${pane}`;
  }
  if (fragment === "") return product;
  const pane = PANE_LABEL[fragment];
  return pane === undefined ? app : `${product} · ${pane}`;
}
