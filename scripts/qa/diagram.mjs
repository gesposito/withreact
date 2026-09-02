// What an agent's architecture sketch comes out like when it gives no
// coordinates at all: a process outside the page reaches the open tab through
// DevTools and sends seven labelled shapes and six arrows with nothing said
// about where they go, and the pane sizes every box to its label and lays the
// shapes out itself. The run empties the board first — the pane asks the person
// before it does, and the driver answers that in the page — then draws, reads
// the canvas back and checks what the pane promises: no shape sits on another,
// no box is smaller than its label needs, no label sits over a box that is not
// holding it, no arrow runs through a third box, and the drawing's own bounds
// are the union of the shapes' boxes. It ends with a picture of the pane beside
// the transcript, which is half the point of the run: the numbers can hold
// while the drawing still reads badly.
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
const WRAP_CHARS = 26;
const CHAR_WIDTH = 11;
const LINE_HEIGHT = 25;
const LABEL_PADDING = 40;
const MAX_LABEL_WIDTH = 360;
const CAP_CHARS = Math.floor((MAX_LABEL_WIDTH - LABEL_PADDING * 2) / CHAR_WIDTH);

/** How much wider than a rectangle a shape has to be to give its label the same room. */
const SHAPE_SCALE = { rectangle: 1, ellipse: Math.SQRT2, diamond: 2 };
const scaleOf = (type) => SHAPE_SCALE[type] ?? 1;

/** A label broken into lines, on word boundaries; a word too long for a line is broken. */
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

/** The box a label needs around itself, with the padding on each side, in the terms of the shape holding it. */
function labelBox(label, type = "rectangle") {
  let lines = wrapLabel(label);
  if (lines.length === 0) return { width: 0, height: 0 };
  let width = Math.max(...lines.map((line) => line.length)) * CHAR_WIDTH + LABEL_PADDING * 2;
  if (width > MAX_LABEL_WIDTH) {
    lines = wrapLabel(label, CAP_CHARS);
    width = MAX_LABEL_WIDTH;
  }
  return { width: Math.ceil(width * scaleOf(type)), height: lines.length * LINE_HEIGHT + LABEL_PADDING * 2 };
}

/** Whether two boxes share any of the board. */
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** How far inside its own edges a box has to be crossed before an arrow counts as running through it. */
const GRAZE = 1;

/** How far the drawing's reported bounds may sit from the union of the shapes' boxes. */
const BOUNDS_SLACK = 2;

const centreOf = (box) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** The box pulled in on every side, so an arrow that only touches an edge is not through it. */
const inset = (box, by) => ({ x: box.x + by, y: box.y + by, width: box.width - by * 2, height: box.height - by * 2 });

/**
 * Where a bound arrow starts and ends. `diagram.get` reports the box its points
 * cover rather than the points themselves, and a two-point arrow runs along one
 * of that box's diagonals, so each end is the corner of the box nearest the
 * shape that end is bound to.
 */
function segmentOf(arrow, from, to) {
  const corners = [
    { x: arrow.x, y: arrow.y },
    { x: arrow.x + arrow.width, y: arrow.y },
    { x: arrow.x, y: arrow.y + arrow.height },
    { x: arrow.x + arrow.width, y: arrow.y + arrow.height },
  ];
  const away = (corner, point) => (corner.x - point.x) ** 2 + (corner.y - point.y) ** 2;
  const nearest = (point) => corners.reduce((best, corner) => (away(corner, point) < away(best, point) ? corner : best));
  return { a: nearest(centreOf(from)), b: nearest(centreOf(to)) };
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
 * length an agent writes, and not one coordinate between them. The caption is a
 * text shape, which carries its own words and no box.
 */
const SHAPES = [
  { id: "page", type: "rectangle", label: "React page: one import + one wrapper" },
  { id: "registry", type: "rectangle", label: "Live tool registry, owned by the wrapper" },
  { id: "a", type: "rectangle", label: "mounted component A: offers tools while mounted" },
  { id: "b", type: "rectangle", label: "mounted component B: offers tools while mounted" },
  { id: "agent", type: "ellipse", label: "browser agent: discovers and invokes WebMCP tools" },
  { id: "person", type: "ellipse", label: "person in the tab: sees every action and answers" },
  { type: "text", label: "shared in the tab by every caller of its tools" },
];

const ARROWS = [
  { from: "page", to: "a", label: "renders" },
  { from: "page", to: "b", label: "renders" },
  { from: "a", to: "registry", label: "registers" },
  { from: "b", to: "registry", label: "offers tools while mounted" },
  { from: "agent", to: "registry", label: "calls" },
  { from: "person", to: "agent", label: "asks / answers" },
];

/** The box the driver puts on the board so the pane has something to ask about. */
const SCRATCH = { shapes: [{ id: "scratch", type: "rectangle", x: 0, y: 0, label: "scratch" }] };

/** How long the pane's editors are given to load their chunks. */
const CANVAS_TIMEOUT_MS = 60_000;

/** How long the confirm button stays disabled after the dialog opens. */
const ARM_MS = 700;

/** How long the mark on what a call drew stays up. */
const MARK_MS = 2_000;

const version = chromeVersionFrom();
const URL = `${BASE_URL}/kickoff`;

await waitForServer(URL);

const { browser, chrome, puppeteerVersion } = await launchChrome({ version, windowSize: "1600,1200", fresh: true });
const report = newReport({ script: "diagram", url: URL, chrome, puppeteer: puppeteerVersion });
report.browser = await browser.version();

try {
  const page = await browser.newPage();
  // Twice the pixels, so the picture shows whether a label sits inside its box
  // at the zoom a pane of four leaves the drawing at.
  await page.setViewport({ width: 1600, height: 1200, deviceScaleFactor: 2 });
  attachConsole(page, report);
  await instrument(page);

  const webmcp = page.webmcp;
  if (!webmcp || typeof webmcp.tools !== "function") throw new Error(`page.webmcp is not available in puppeteer-core ${puppeteerVersion}`);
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
  await page.waitForSelector(".dg-canvas .excalidraw", { timeout: CANVAS_TIMEOUT_MS });
  await sleep(800);

  report.tools = webmcp.tools().map((tool) => ({ name: tool.name, annotations: tool.annotations ?? null }));
  const names = report.tools.map((tool) => tool.name);
  check(report, "the pane's tools are on the page", ["diagram.get", "diagram.add", "diagram.fit", "diagram.clear"].every((name) => names.includes(name)));

  // 2. A board with something on it, emptied the way the person empties it: the
  //    pane asks, and the answer is a click in the page while the call waits.
  const scratched = await invoke(report, webmcp, "diagram.add", { ...SCRATCH, as: AGENT });
  check(report, "the board has something on it to clear", scratched?.ok === true && scratched.count > 0);
  const clearing = pageCall(report, page, "diagram.clear", { as: AGENT });
  await page.waitForSelector("dialog.confirm", { timeout: 15_000 });
  check(report, "the pane asked the person before emptying the board", true);
  // The confirm is the second control, after the decline, and arms a moment
  // after the dialog opens.
  await sleep(ARM_MS);
  await page.click("dialog.confirm .dlg-actions button:nth-of-type(2)");
  const cleared = await clearing;
  check(report, "the confirmed clear emptied the board", cleared?.ok === true && cleared.removed > 0);
  const before = await invoke(report, webmcp, "diagram.get", {});
  check(report, "the call under test draws on an empty canvas", before?.count === 0 && before.bounds === null);

  // 3. The sketch, with nothing said about where anything goes.
  const drawn = await invoke(report, webmcp, "diagram.add", { shapes: SHAPES, arrows: ARROWS, as: AGENT });
  check(
    report,
    "add drew every shape and every arrow of the call",
    drawn?.ok === true && (drawn.added ?? []).length === SHAPES.length + ARROWS.length,
  );
  await sleep(600);

  const scene = await invoke(report, webmcp, "diagram.get", {});
  report.dom.bounds = scene?.bounds ?? null;
  const elements = scene?.elements ?? [];
  // A shape of the call, as against the text the editor binds inside one.
  const shapes = elements.filter((element) => element.type !== "arrow" && element.containerId === undefined);
  const arrows = elements.filter((element) => element.type === "arrow");
  report.dom.shapes = shapes;
  check(report, "the canvas holds the seven shapes", shapes.length === SHAPES.length);
  check(
    report,
    "every arrow is bound to the two shapes it names",
    arrows.length === ARROWS.length && arrows.every((arrow) => typeof arrow.from === "string" && typeof arrow.to === "string"),
  );

  // 4. What the pane promises about a call that placed nothing itself.
  const overlaps = shapes.flatMap((shape, index) =>
    shapes.slice(index + 1).filter((other) => overlap(shape, other)).map((other) => [shape.id, other.id]),
  );
  report.dom.overlaps = overlaps;
  check(report, `no shape the pane placed sits on another (${overlaps.length})`, overlaps.length === 0);

  // A label belongs inside the shape or along the arrow that holds it; over any
  // other box it is a label the person cannot read.
  const labels = elements.filter((element) => typeof element.containerId === "string");
  const strays = labels.flatMap((label) =>
    shapes.filter((shape) => shape.id !== label.containerId && overlap(label, shape)).map((shape) => [label.id, shape.id]),
  );
  report.dom.strayLabels = strays;
  check(report, `no label sits over a box that is not the one holding it (${strays.length})`, strays.length === 0);

  // An arrow that runs through a third box reads as a line through a diagram
  // rather than as a link between two of its parts.
  const byId = new Map(shapes.map((shape) => [shape.id, shape]));
  const through = arrows.flatMap((arrow) => {
    const from = byId.get(arrow.from);
    const to = byId.get(arrow.to);
    if (from === undefined || to === undefined) return [];
    const line = segmentOf(arrow, from, to);
    return shapes
      .filter((shape) => shape.id !== arrow.from && shape.id !== arrow.to && crosses(line, inset(shape, GRAZE)))
      .map((shape) => [arrow.id, shape.id]);
  });
  report.dom.through = through;
  check(report, `no arrow runs through a box that is neither of its ends (${through.length})`, through.length === 0);

  // The whole drawing fits in the shapes' own boxes: an arrow runs between two
  // of them and a label sits on one, so neither may push the bounds outwards.
  const hull = shapes.reduce(
    (box, shape) => ({
      x: Math.min(box.x, shape.x),
      y: Math.min(box.y, shape.y),
      right: Math.max(box.right, shape.x + shape.width),
      bottom: Math.max(box.bottom, shape.y + shape.height),
    }),
    { x: Infinity, y: Infinity, right: -Infinity, bottom: -Infinity },
  );
  const union = { x: hull.x, y: hull.y, width: hull.right - hull.x, height: hull.bottom - hull.y };
  report.dom.union = union;
  check(
    report,
    `the drawing's bounds are the shapes' own union, within ${BOUNDS_SLACK} px`,
    report.dom.bounds !== null &&
      ["x", "y", "width", "height"].every((side) => Math.abs(report.dom.bounds[side] - union[side]) <= BOUNDS_SLACK),
  );

  const tight = shapes
    .filter((shape) => typeof shape.label === "string")
    .map((shape) => ({ id: shape.id, label: shape.label, box: { width: shape.width, height: shape.height }, needs: labelBox(shape.label, shape.type) }))
    .filter((entry) => entry.box.width < entry.needs.width || entry.box.height < entry.needs.height);
  report.dom.tight = tight;
  check(report, "every labelled box is at least the size its label needs", tight.length === 0);
  check(
    report,
    "no label pushed a box past the width one may reach",
    shapes
      .filter((shape) => typeof shape.label === "string")
      .every((shape) => shape.width <= Math.ceil(MAX_LABEL_WIDTH * scaleOf(shape.type))),
  );

  // The layout is layered, so every arrow runs from one column into the next.
  const backwards = arrows.filter((arrow) => {
    const from = byId.get(arrow.from);
    const to = byId.get(arrow.to);
    return from !== undefined && to !== undefined && from.x + from.width > to.x;
  });
  report.dom.backwards = backwards.map((arrow) => [arrow.from, arrow.to]);
  check(report, `every arrow leaves one column and lands in the next (${backwards.length} do not)`, backwards.length === 0);
  check(
    report,
    "the block opens at the origin of an empty canvas",
    Math.min(...shapes.map((shape) => shape.x)) === 0 && Math.min(...shapes.map((shape) => shape.y)) === 0,
  );

  // 5. The whole drawing in view, the mark off it, and the pane as the person sees it.
  const fitted = await invoke(report, webmcp, "diagram.fit", {});
  check(report, "fit brought the drawing into view", fitted?.ok === true && typeof fitted.zoom === "number");
  report.dom.zoom = fitted?.zoom ?? null;
  await sleep(MARK_MS);
  mkdirSync(REPORT_DIR, { recursive: true });
  const shot = path.join(REPORT_DIR, `diagram-${report.chrome?.version ?? "na"}.png`);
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
