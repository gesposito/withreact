// What an agent's architecture sketch comes out like when it gives no
// coordinates at all: a process outside the page reaches the open tab through
// DevTools and sends seven labelled shapes and nine arrows — a cycle, two pairs
// that run both ways, and two arrows over the top of the columns, three ranks
// apart, one of them out of a box stacked under another — with nothing said
// about where they go, and the pane sizes every box to its label and lays the
// shapes out itself. The run empties the board first — the pane asks the person
// before it does, and the driver answers that in the page — then draws, reads
// the canvas back and checks what the pane promises: no shape sits on another,
// no box is smaller than its label needs, no bound label is wider than the room
// its shape leaves it, every arrow label is drawn as the lines the pane sent,
// no label sits over a box that is not holding it or on another label, no
// segment of an arrow runs through a third box or through another arrow's
// label, and the drawing reaches past the shapes' own boxes only by the lanes
// the long arrows run in. It ends with a picture of the pane beside the
// transcript, which is half the point of the run: the numbers can hold while
// the drawing still reads badly.
//
//   bun run dev                     # in one terminal
//   bun run qa:diagram              # 152 by default; --chrome 153 for the other
//
// Environment: QA_URL, CHROME_FOR_TESTING_152/153, QA_PROFILE_DIR, QA_REPORT_DIR
// (see scripts/qa/lib.mjs). Exits 0 when every check passed, 1 otherwise; the
// transcript goes to stdout and to scripts/qa/reports/diagram-<version>.json,
// the picture to scripts/qa/reports/diagram-<version>.png beside it.
import { mkdirSync } from "node:fs";
import path from "node:path";
import {
  attachConsole,
  BASE_URL,
  captureEvents,
  check,
  chromeVersionFrom,
  endRun,
  instrument,
  invoke,
  launchChrome,
  newReport,
  pageCall,
  REPORT_DIR,
  sleep,
  waitForServer,
} from "./lib.mjs";

/** The name the machine agent signs its writes with. */
const AGENT = "Puppeteer";

/**
 * The label estimate of src/kickoff/surfaces/diagram/skeleton.ts, restated here
 * because this driver is plain Node and the pane's module is TypeScript. The
 * two move together: a constant that changes there changes here.
 */
const CHAR_WIDTH = 11;
const LINE_HEIGHT = 25;
const LABEL_PADDING = 40;
const MAX_LABEL_WIDTH = 360;
const WRAP_CHARS = Math.floor(
  (MAX_LABEL_WIDTH - LABEL_PADDING * 2) / CHAR_WIDTH,
);

/** An arrow's label wraps wider than a shape's, with no padding around it. */
const MAX_ARROW_LABEL_WIDTH = 380;
const ARROW_WRAP_CHARS = Math.floor(MAX_ARROW_LABEL_WIDTH / CHAR_WIDTH);

/** The lanes above the columns: the first this far above them, each later one this much higher. */
const LANE_MARGIN = 40;
const LANE_GAP = 40;

/** How much wider than a rectangle a shape has to be to give its label the same room. */
const SHAPE_SCALE = { rectangle: 1, ellipse: Math.SQRT2, diamond: 2 };
const scaleOf = (type) => SHAPE_SCALE[type] ?? 1;

/** A label broken into lines of at most `chars`, on word boundaries; a word too long for a line is broken. */
function wrapLabel(label, chars = WRAP_CHARS) {
  const lines = [];
  let line = "";
  const flush = () => {
    if (line === "") return;
    lines.push(line);
    line = "";
  };
  for (const word of label.split(/\s+/).filter((part) => part !== "")) {
    let rest = word;
    while (rest.length > chars) {
      flush();
      lines.push(rest.slice(0, chars));
      rest = rest.slice(chars);
    }
    if (line === "") line = rest;
    else if (line.length + 1 + rest.length <= chars) line = `${line} ${rest}`;
    else {
      flush();
      line = rest;
    }
  }
  flush();
  return lines;
}

/** An arrow's label as the pane sends it: its lines, joined by newlines. */
const arrowLabel = (label) => wrapLabel(label, ARROW_WRAP_CHARS).join("\n");

/** The box a label needs around itself, with the padding on each side, in the terms of the shape holding it. */
function labelBox(label, type = "rectangle") {
  const lines = wrapLabel(label);
  if (lines.length === 0) return { width: 0, height: 0 };
  const width =
    Math.max(...lines.map((line) => line.length)) * CHAR_WIDTH +
    LABEL_PADDING * 2;
  return {
    width: Math.ceil(width * scaleOf(type)),
    height: lines.length * LINE_HEIGHT + LABEL_PADDING * 2,
  };
}

/**
 * What the editor leaves a bound label of the box holding it: all of a
 * rectangle's width but only the square the ellipse or the diamond has room
 * for, less the 5 px it pads each side with. A label the editor measured in one
 * font and the pane sized in another comes back wider than this.
 */
const usableWidth = (shape) => {
  if (shape.type === "ellipse")
    return Math.round((shape.width / 2) * Math.SQRT2) - 10;
  if (shape.type === "diamond") return Math.round(shape.width / 2) - 10;
  return shape.width - 10;
};

/** Whether two boxes share any of the board. */
const overlap = (a, b) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

/** How far inside its own edges a box has to be crossed before an arrow counts as running through it. */
const GRAZE = 1;

/** How far the drawing's reported bounds may sit from the union of the shapes' boxes. */
const BOUNDS_SLACK = 2;

const centreOf = (box) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});

/** The box pulled in on every side, so an arrow that only touches an edge is not through it. */
const inset = (box, by) => ({
  x: box.x + by,
  y: box.y + by,
  width: box.width - by * 2,
  height: box.height - by * 2,
});

/** The points an arrow reports, when the pane's read carries them. */
const pointsOf = (arrow) =>
  Array.isArray(arrow.points) && arrow.points.length >= 2 ? arrow.points : null;

/** Whether the pane drew this arrow over the top of the columns rather than straight across: more than two points. */
const overTheTop = (arrow) => (pointsOf(arrow)?.length ?? 0) > 2;

/**
 * The straight runs an arrow is drawn as: every consecutive pair of the points
 * `diagram.get` reports, which is what the editor drew — four or six for an
 * arrow over the top, two for the rest. Only a read that carries no points
 * falls back to the two-point diagonal rebuilt from the arrow's box and the
 * two shapes it is bound to.
 */
function runOf(arrow, from, to) {
  const points = pointsOf(arrow);
  if (points !== null) {
    return points.slice(1).map((point, index) => ({
      a: { x: points[index][0], y: points[index][1] },
      b: { x: point[0], y: point[1] },
    }));
  }
  const corners = [
    { x: arrow.x, y: arrow.y },
    { x: arrow.x + arrow.width, y: arrow.y },
    { x: arrow.x, y: arrow.y + arrow.height },
    { x: arrow.x + arrow.width, y: arrow.y + arrow.height },
  ];
  const away = (corner, point) =>
    (corner.x - point.x) ** 2 + (corner.y - point.y) ** 2;
  const nearest = (point) =>
    corners.reduce((best, corner) =>
      away(corner, point) < away(best, point) ? corner : best,
    );
  return [{ a: nearest(centreOf(from)), b: nearest(centreOf(to)) }];
}

/**
 * Whether the segment a — b crosses the box, by Liang-Barsky: the run is
 * clipped against each pair of the box's edges in turn, and what is left of it
 * is the part inside.
 */
function crosses({ a, b }, box) {
  if (box.width <= 0 || box.height <= 0) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let near = 0;
  let far = 1;
  const clip = (edge, room) => {
    if (edge === 0) return room >= 0;
    const at = room / edge;
    if (edge < 0) {
      if (at > far) return false;
      if (at > near) near = at;
    } else {
      if (at < near) return false;
      if (at < far) far = at;
    }
    return true;
  };
  return (
    clip(-dx, a.x - box.x) &&
    clip(dx, box.x + box.width - a.x) &&
    clip(-dy, a.y - box.y) &&
    clip(dy, box.y + box.height - a.y)
  );
}

/**
 * The sketch under test: the shapes of an architecture with labels of the
 * length an agent writes, and not one coordinate between them. The arrows carry
 * everything a layout has to answer for — a cycle, two pairs that run both ways
 * between the same shapes, and two arrows whose ends are three ranks apart, one
 * out of the box that stands first in its column and one out of the box
 * stacked under it.
 */
const SHAPES = [
  { id: "page", type: "rectangle", label: "React page" },
  { id: "wrapper", type: "rectangle", label: "AutoTools, the wrapper" },
  { id: "registry", type: "rectangle", label: "Registry" },
  { id: "mounted", type: "rectangle", label: "Mounted components" },
  { id: "agent", type: "ellipse", label: "Browser's agent" },
  { id: "person", type: "ellipse", label: "Person in the tab" },
  { id: "demo", type: "rectangle", label: "Handoff and Kickoff, the demo" },
];

const ARROWS = [
  { from: "page", to: "wrapper", label: "renders" },
  { from: "wrapper", to: "registry", label: "owns" },
  { from: "mounted", to: "registry", label: "offer tools while mounted" },
  { from: "registry", to: "agent", label: "tool descriptions" },
  { from: "agent", to: "registry", label: "calls" },
  { from: "registry", to: "person", label: "asks before anything destructive" },
  {
    from: "person",
    to: "registry",
    label: "answers, or declines with a reason",
  },
  { from: "demo", to: "page", label: "two pages built this way" },
  { from: "demo", to: "registry", label: "runs on" },
];

/** The box the driver puts on the board so the pane has something to ask about. */
const SCRATCH = {
  shapes: [{ id: "scratch", type: "rectangle", x: 0, y: 0, label: "scratch" }],
};

/** How long the pane's editors are given to load their chunks. */
const CANVAS_TIMEOUT_MS = 60_000;

/** How long the confirm button stays disabled after the dialog opens. */
const ARM_MS = 700;

/** How long the mark on what a call drew stays up. */
const MARK_MS = 2_000;

const version = chromeVersionFrom();
const URL = `${BASE_URL}/kickoff`;

await waitForServer(URL);

const { browser, chrome, puppeteerVersion } = await launchChrome({
  version,
  windowSize: "1600,1200",
  fresh: true,
});
const report = newReport({
  script: "diagram",
  url: URL,
  chrome,
  puppeteer: puppeteerVersion,
});
report.browser = await browser.version();

try {
  const page = await browser.newPage();
  // Twice the pixels, so the picture shows whether a label sits inside its box
  // at the zoom a pane of four leaves the drawing at.
  await page.setViewport({ width: 1600, height: 1200, deviceScaleFactor: 2 });
  attachConsole(page, report);
  await instrument(page);

  const webmcp = page.webmcp;
  if (!webmcp || typeof webmcp.tools !== "function")
    throw new Error(
      `page.webmcp is not available in puppeteer-core ${puppeteerVersion}`,
    );
  captureEvents(webmcp, report);

  // 1. The empty room, then the sample launch the person loads with a real click.
  await page.goto(URL, { waitUntil: "networkidle0", timeout: 90_000 });
  await page.evaluate(() => {
    try {
      localStorage.clear();
    } catch {
      // A profile with storage blocked still shows the empty room.
    }
  });
  await page.reload({ waitUntil: "networkidle0", timeout: 90_000 });
  await page.waitForSelector(".kk-empty .btn-primary", { timeout: 15_000 });
  await page.click(".kk-empty .btn-primary");
  await page.waitForSelector(".dg-canvas .excalidraw", {
    timeout: CANVAS_TIMEOUT_MS,
  });
  await sleep(800);

  report.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = report.tools.map((tool) => tool.name);
  check(
    report,
    "the pane's tools are on the page",
    ["diagram.get", "diagram.add", "diagram.fit", "diagram.clear"].every(
      (name) => names.includes(name),
    ),
  );

  // 2. A board with something on it, emptied the way the person empties it: the
  //    pane asks, and the answer is a click in the page while the call waits.
  const scratched = await invoke(report, webmcp, "diagram.add", {
    ...SCRATCH,
    as: AGENT,
  });
  check(
    report,
    "the board has something on it to clear",
    scratched?.ok === true && scratched.count > 0,
  );
  const clearing = pageCall(report, page, "diagram.clear", { as: AGENT });
  await page.waitForSelector("dialog.confirm", { timeout: 15_000 });
  check(report, "the pane asked the person before emptying the board", true);
  // The confirm is the second control, after the decline, and arms a moment
  // after the dialog opens.
  await sleep(ARM_MS);
  await page.click("dialog.confirm .dlg-actions button:nth-of-type(2)");
  const cleared = await clearing;
  check(
    report,
    "the confirmed clear emptied the board",
    cleared?.ok === true && cleared.removed > 0,
  );
  const before = await invoke(report, webmcp, "diagram.get", {});
  check(
    report,
    "the call under test draws on an empty canvas",
    before?.count === 0 && before.bounds === null,
  );

  // 3. The sketch, with nothing said about where anything goes.
  const drawn = await invoke(report, webmcp, "diagram.add", {
    shapes: SHAPES,
    arrows: ARROWS,
    as: AGENT,
  });
  check(
    report,
    "add drew every shape and every arrow of the call",
    drawn?.ok === true &&
      (drawn.added ?? []).length === SHAPES.length + ARROWS.length,
  );
  await sleep(600);

  const scene = await invoke(report, webmcp, "diagram.get", {});
  report.dom.bounds = scene?.bounds ?? null;
  const elements = scene?.elements ?? [];
  // A shape of the call, as against the text the editor binds inside one.
  const shapes = elements.filter(
    (element) => element.type !== "arrow" && element.containerId === undefined,
  );
  const arrows = elements.filter((element) => element.type === "arrow");
  report.dom.shapes = shapes;
  check(
    report,
    `the canvas holds the ${SHAPES.length} shapes`,
    shapes.length === SHAPES.length,
  );
  check(
    report,
    "every arrow is bound to the two shapes it names",
    arrows.length === ARROWS.length &&
      arrows.every(
        (arrow) =>
          typeof arrow.from === "string" && typeof arrow.to === "string",
      ),
  );

  // 4. What the pane promises about a call that placed nothing itself.
  const overlaps = shapes.flatMap((shape, index) =>
    shapes
      .slice(index + 1)
      .filter((other) => overlap(shape, other))
      .map((other) => [shape.id, other.id]),
  );
  report.dom.overlaps = overlaps;
  check(
    report,
    `no shape the pane placed sits on another (${overlaps.length})`,
    overlaps.length === 0,
  );

  // A label belongs inside the shape or along the arrow that holds it; over any
  // other box it is a label the person cannot read.
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  const labels = elements.filter(
    (element) => typeof element.containerId === "string",
  );
  const strays = labels.flatMap((label) =>
    shapes
      .filter(
        (shape) => shape.id !== label.containerId && overlap(label, shape),
      )
      .map((shape) => [label.id, shape.id]),
  );
  report.dom.strayLabels = strays;
  check(
    report,
    `no label sits over a box that is not the one holding it (${strays.length})`,
    strays.length === 0,
  );

  // A label the editor measured in a font the pane never saw comes back wider
  // than the room its shape leaves it, and is drawn clipped at both ends. An
  // arrow's label has no box to fit inside, so only the ones a shape holds are
  // measured here.
  const spilling = labels
    .map((label) => ({ label, holder: byId.get(label.containerId) }))
    .filter(
      ({ label, holder }) =>
        holder !== undefined && label.width > usableWidth(holder),
    )
    .map(({ label, holder }) => [label.id, label.width, usableWidth(holder)]);
  report.dom.spilling = spilling;
  check(
    report,
    `every bound label fits the room its shape leaves it (${spilling.length} do not)`,
    spilling.length === 0,
  );

  // An arrow's label comes back as the lines the pane sent, or the editor
  // re-wrapped it into the room its arrow leaves — which is a gap sized too
  // small, and two labels of a pair on top of each other.
  const arrowById = new Map(arrows.map((arrow) => [arrow.id, arrow]));
  const sentLines = new Map(
    ARROWS.filter((arrow) => arrow.label).map((arrow) => [
      `${arrow.from} ${arrow.to}`,
      arrowLabel(arrow.label).split("\n").length,
    ]),
  );
  const arrowLabels = labels.filter((label) =>
    arrowById.has(label.containerId),
  );
  const rewrapped = arrowLabels
    .map((label) => {
      const arrow = arrowById.get(label.containerId);
      return {
        label: label.id,
        arrow: arrow.id,
        sent: sentLines.get(`${arrow.from} ${arrow.to}`),
        drawn: String(label.text).split("\n").length,
      };
    })
    .filter((entry) => entry.sent !== entry.drawn)
    .map((entry) => [entry.arrow, entry.sent, entry.drawn]);
  report.dom.rewrapped = rewrapped;
  check(
    report,
    `every arrow label is drawn as the lines the pane sent (${arrowLabels.length} labels, ${rewrapped.length} re-wrapped)`,
    arrowLabels.length === sentLines.size && rewrapped.length === 0,
  );

  // Two labels on each other are two labels the person cannot read: a shape's
  // and an arrow's, or the two of a pair.
  const touching = labels.flatMap((label, index) =>
    labels
      .slice(index + 1)
      .filter((other) => overlap(label, other))
      .map((other) => [label.containerId, other.containerId]),
  );
  report.dom.touching = touching;
  check(
    report,
    `no bound label sits on another (${touching.length})`,
    touching.length === 0,
  );

  // An arrow that runs through a third box reads as a line through a diagram
  // rather than as a link between two of its parts. An arrow the pane sent over
  // the top of the columns is three or five runs rather than one, read off the
  // points the pane reports, and every one of them has to clear the boxes too.
  const overTop = arrows.filter(overTheTop);
  report.dom.overTop = overTop.map((arrow) => [
    arrow.id,
    pointsOf(arrow).length,
  ]);
  const runs = arrows.flatMap((arrow) => {
    const from = byId.get(arrow.from);
    const to = byId.get(arrow.to);
    if (from === undefined || to === undefined) return [];
    return runOf(arrow, from, to).map((line) => ({ arrow, line }));
  });
  const through = runs.flatMap(({ arrow, line }) =>
    shapes
      .filter(
        (shape) =>
          shape.id !== arrow.from &&
          shape.id !== arrow.to &&
          crosses(line, inset(shape, GRAZE)),
      )
      .map((shape) => [arrow.id, shape.id]),
  );
  report.dom.through = through;
  check(
    report,
    `no segment of an arrow runs through a box that is neither of its ends (${through.length})`,
    through.length === 0,
  );

  // A line through another arrow's label strikes the words out: the failure
  // the two halves of a pair make when they stand too close for their labels.
  const struck = [
    ...new Set(
      runs.flatMap(({ arrow, line }) =>
        arrowLabels
          .filter(
            (label) =>
              label.containerId !== arrow.id &&
              crosses(line, inset(label, GRAZE)),
          )
          .map(
            (label) => `${arrow.id} through the label of ${label.containerId}`,
          ),
      ),
    ),
  ];
  report.dom.struck = struck;
  check(
    report,
    `no segment of an arrow runs through another arrow's label (${struck.length})`,
    struck.length === 0,
  );

  // The drawing sits inside the shapes' own boxes on three sides: an arrow runs
  // between two of them and a label sits on one, so neither may push the bounds
  // out to the left, to the right or downwards. Upwards is where the lanes are.
  const hull = shapes.reduce(
    (box, shape) => ({
      x: Math.min(box.x, shape.x),
      y: Math.min(box.y, shape.y),
      right: Math.max(box.right, shape.x + shape.width),
      bottom: Math.max(box.bottom, shape.y + shape.height),
    }),
    { x: Infinity, y: Infinity, right: -Infinity, bottom: -Infinity },
  );
  const union = {
    x: hull.x,
    y: hull.y,
    width: hull.right - hull.x,
    height: hull.bottom - hull.y,
  };
  report.dom.union = union;
  const bounds = report.dom.bounds;
  check(
    report,
    `the drawing's left, right and bottom are the shapes' own, within ${BOUNDS_SLACK} px`,
    bounds !== null &&
      Math.abs(bounds.x - union.x) <= BOUNDS_SLACK &&
      Math.abs(bounds.x + bounds.width - (union.x + union.width)) <=
        BOUNDS_SLACK &&
      Math.abs(bounds.y + bounds.height - (union.y + union.height)) <=
        BOUNDS_SLACK,
  );

  // Above the shapes there are the lanes and nothing else: an arrow the pane
  // sent over the top, and the label riding on it.
  const laneIds = new Set(overTop.map((arrow) => arrow.id));
  const above = elements.filter(
    (element) => element.y < union.y - BOUNDS_SLACK,
  );
  const strayAbove = above.filter(
    (element) => !laneIds.has(element.id) && !laneIds.has(element.containerId),
  );
  report.dom.above = above.map((element) => [element.id, element.y]);
  check(
    report,
    `only the ${laneIds.size} arrow(s) over the top and their labels reach above the shapes (${above.length} elements do)`,
    strayAbove.length === 0,
  );

  // And the lanes reach only as high as the pane says they do: the margin, a
  // gap per further lane, and half a line of label on the highest.
  const laneReach =
    laneIds.size === 0
      ? 0
      : LANE_MARGIN + (laneIds.size - 1) * LANE_GAP + LINE_HEIGHT / 2;
  report.dom.laneReach = laneReach;
  check(
    report,
    `the drawing reaches above the shapes by at most the ${laneIds.size} lane(s) and half a line of label (${bounds === null ? "na" : union.y - bounds.y} of ${laneReach} px)`,
    bounds !== null && bounds.y >= union.y - (laneReach + BOUNDS_SLACK),
  );

  const tight = shapes
    .filter((shape) => typeof shape.label === "string")
    .map((shape) => ({
      id: shape.id,
      label: shape.label,
      box: { width: shape.width, height: shape.height },
      needs: labelBox(shape.label, shape.type),
    }))
    .filter(
      (entry) =>
        entry.box.width < entry.needs.width ||
        entry.box.height < entry.needs.height,
    );
  report.dom.tight = tight;
  check(
    report,
    "every labelled box is at least the size its label needs",
    tight.length === 0,
  );
  check(
    report,
    "no label pushed a box past the width one may reach",
    shapes
      .filter((shape) => typeof shape.label === "string")
      .every(
        (shape) =>
          shape.width <= Math.ceil(MAX_LABEL_WIDTH * scaleOf(shape.type)),
      ),
  );

  // The layout is layered, so an arrow always runs between two columns rather
  // than inside one — either way round, because the answering half of a pair
  // runs back the way the question came.
  const sharing = arrows.filter((arrow) => {
    const from = byId.get(arrow.from);
    const to = byId.get(arrow.to);
    return (
      from !== undefined &&
      to !== undefined &&
      from.x < to.x + to.width &&
      to.x < from.x + from.width
    );
  });
  report.dom.sharing = sharing.map((arrow) => [arrow.from, arrow.to]);
  check(
    report,
    `every arrow runs between two columns (${sharing.length} do not)`,
    sharing.length === 0,
  );
  check(
    report,
    "the block opens at the origin of an empty canvas",
    Math.min(...shapes.map((shape) => shape.x)) === 0 &&
      Math.min(...shapes.map((shape) => shape.y)) === 0,
  );

  // 5. The whole drawing in view, the mark off it, and the pane as the person sees it.
  const fitted = await invoke(report, webmcp, "diagram.fit", {});
  check(
    report,
    "fit brought the drawing into view",
    fitted?.ok === true && typeof fitted.zoom === "number",
  );
  report.dom.zoom = fitted?.zoom ?? null;
  await sleep(MARK_MS);
  mkdirSync(REPORT_DIR, { recursive: true });
  const shot = path.join(
    REPORT_DIR,
    `diagram-${report.chrome?.version ?? "na"}.png`,
  );
  const pane = await page.$('.kk-pane[data-surface="diagram"]');
  if (pane === null) throw new Error("the Diagram pane is not on the page");
  await pane.screenshot({ path: shot });
  report.dom.screenshot = path.relative(process.cwd(), shot);
  await page.close();
} catch (error) {
  report.error = error && error.stack ? error.stack : String(error);
} finally {
  await browser.close().catch(() => {});
}

endRun(report);
