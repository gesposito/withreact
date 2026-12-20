// The Kickoff run: one process outside the page reaching the whole launch room
// through DevTools. It reads the room in one call, writes once into each of the
// four panes and reads the four changes back out of the same snapshot, watches
// the Brief's selection scope follow the person's hand, points at a pane
// without changing anything, and checks that publishing is nowhere in the tool
// set and listed as the page's to withhold.
//
// The panes have drivers of their own — kickoff-brief, kickoff-diagram,
// kickoff-page and kickoff-plan drive each editor in depth. This one is the
// room: the tools of four panes as one set.
//
//   bun run dev                     # in one terminal
//   bun run qa:kickoff              # 152 by default; --chrome 153 for the other
//
// Environment: QA_URL, CHROME_FOR_TESTING_152/153, QA_PROFILE_DIR, QA_REPORT_DIR
// (see scripts/qa/lib.mjs). Exits 0 when every check passed, 1 otherwise; the
// transcript goes to stdout and to scripts/qa/reports/kickoff-<version>.json.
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
  pageCounters,
  panelBudget,
  shotPath,
  sleep,
  toolNamed,
  waitForServer,
} from "./lib.mjs";

/** The name the machine agent signs its writes with. */
const AGENT = "Puppeteer";

/** The sentence of the sample brief the person selects, so the scope follows their hand. */
const SENTENCE = "Ship the new pricing page";

/** How long the four editors are given to load their chunks and report ready. */
const READY_TIMEOUT_MS = 60_000;

/** What each pane is written once with. */
const BRIEF_LINE = "- The pricing page slips past Thursday";
const SHAPES = [
  { id: "browser", type: "rectangle", x: 0, y: 0, label: "Browser" },
  { id: "agent", type: "rectangle", x: 320, y: 0, label: "Agent" },
];
const ARROWS = [{ from: "browser", to: "agent", label: "asks" }];
const PARAGRAPH = "Every caller of these tools writes into the same room.";
const REVIEW = "Launch review";

/** What the room never registers and lists instead: each pane's withheld capabilities, then the room's own. */
const WITHHELD = [
  "brief.export",
  "diagram.export",
  "page.publish",
  "plan.send_invites",
  "plan.clear_week",
  "kickoff.reset",
];

/** Day offsets from the week's Monday, as the Plan pane's fixtures name them. */
const THURSDAY = 3;

const pad = (value) => String(value).padStart(2, "0");

/** The Monday 00:00 of the week this run happens in; the Plan pane anchors on the same one. */
function weekStart(now = new Date()) {
  const back = (now.getDay() + 6) % 7;
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - back,
    0,
    0,
    0,
    0,
  );
}

/** A local time on a day of that week, written the way the pane's tools read one. */
function when(day, hours, minutes = 0) {
  const monday = weekStart();
  const at = new Date(
    monday.getFullYear(),
    monday.getMonth(),
    monday.getDate() + day,
    hours,
    minutes,
    0,
    0,
  );
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

const version = chromeVersionFrom();
const URL = `${BASE_URL}/kickoff`;

await waitForServer(URL);

const { browser, chrome, puppeteerVersion } = await launchChrome({
  version,
  windowSize: "1440,1200",
  fresh: true,
});
const report = newReport({
  script: "kickoff",
  url: URL,
  chrome,
  puppeteer: puppeteerVersion,
});
report.browser = await browser.version();

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1200, deviceScaleFactor: 1 });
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
  await sleep(500);
  report.toolsAtLoad = webmcp.tools().map((tool) => tool.name);
  // Every pane's tools land in the commit that mounts the room, so the budget a
  // ChatGPT-style host keeps — the panel's "Tool-set changes this session" row —
  // moves by one for the whole room rather than by one per pane.
  report.dom.budgetAtLoad = await panelBudget(page);
  check(
    report,
    "the whole room registered as one tool-set change",
    report.dom.budgetAtLoad?.changes === 1,
  );
  check(
    report,
    "that one change carried the room's tools and all four panes'",
    ["kickoff.", "brief.", "diagram.", "page.", "plan."].every((prefix) =>
      report.toolsAtLoad.some((name) => name.startsWith(prefix)),
    ),
  );
  await page.click(".kk-empty .btn-primary");
  await page.waitForSelector('[data-surface="plan"]', { timeout: 30_000 });

  // Every pane answers { ready: false } until its editor's chunk has landed.
  const readAll = () => invoke(report, webmcp, "kickoff.snapshot", {});
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let opened = await readAll();
  while (
    Date.now() < deadline &&
    Object.values(opened?.surfaces ?? {}).some(
      (summary) => summary?.ready === false,
    )
  ) {
    await sleep(1000);
    opened = await readAll();
  }
  report.dom.panes = await page.$$eval(".kk-pane", (nodes) =>
    nodes.map((node) => node.dataset.surface),
  );
  check(
    report,
    "the room opens the four panes of the sample launch",
    report.dom.panes.join(",") === "brief,diagram,page,plan",
  );
  check(
    report,
    "every pane's editor reported ready",
    Object.values(opened?.surfaces ?? {}).every(
      (summary) => summary?.ready !== false,
    ),
  );

  // 2. One call reads the whole room.
  check(
    report,
    "the snapshot names the launch and the panes it holds",
    typeof opened?.launch?.name === "string" &&
      Object.keys(opened.surfaces).join(",") === "brief,diagram,page,plan",
  );
  check(
    report,
    "the snapshot carries a revision",
    typeof opened?.revision === "number",
  );

  // 3. The tool set: every pane's tools in one registration, and publishing in none of them.
  report.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = report.tools.map((tool) => tool.name);
  check(
    report,
    "the room's own tools are registered",
    names.includes("kickoff.snapshot") && names.includes("kickoff.focus_pane"),
  );
  check(
    report,
    "each pane's read and write tools are registered as one set",
    [
      "brief.get",
      "brief.insert",
      "diagram.get",
      "diagram.add",
      "page.get",
      "page.insert_block",
      "plan.get",
      "plan.add_event",
    ].every((name) => names.includes(name)),
  );
  check(
    report,
    "publishing is not a tool of this page",
    !names.includes("page.publish"),
  );
  check(
    report,
    "the snapshot lists exporting, publishing, inviting, clearing the week and starting over as withheld",
    WITHHELD.every((name) => (opened?.withheld ?? []).includes(name)),
  );
  check(
    report,
    "not one of the withheld capabilities is registered",
    WITHHELD.every((name) => !names.includes(name)),
  );

  // 4. One write per surface, each through the pane's own tool.
  const inserted = await invoke(report, webmcp, "brief.insert", {
    content: BRIEF_LINE,
    as: AGENT,
  });
  check(report, "brief.insert wrote into the Brief", inserted?.ok === true);
  const drawn = await invoke(report, webmcp, "diagram.add", {
    shapes: SHAPES,
    arrows: ARROWS,
    as: AGENT,
  });
  check(
    report,
    "diagram.add drew into the Diagram",
    drawn?.ok === true &&
      (drawn.added ?? []).length === SHAPES.length + ARROWS.length,
  );
  const block = await invoke(report, webmcp, "page.insert_block", {
    type: "Text",
    props: { text: PARAGRAPH },
    as: AGENT,
  });
  check(
    report,
    "page.insert_block wrote into the Page",
    block?.ok === true && typeof block.id === "string",
  );
  const booked = await invoke(report, webmcp, "plan.add_event", {
    title: REVIEW,
    start: when(THURSDAY, 15),
    durationMinutes: 45,
    as: AGENT,
  });
  check(
    report,
    "plan.add_event wrote into the Plan",
    booked?.ok === true && booked.event?.title === REVIEW,
  );

  // 5. The same read shows all four writes, and one revision that moved.
  await sleep(600);
  const written = await readAll();
  report.dom.surfaces = written?.surfaces ?? null;
  check(
    report,
    "the room's read shows the Brief grew",
    (written?.surfaces?.brief?.words ?? 0) >
      (opened?.surfaces?.brief?.words ?? 0),
  );
  check(
    report,
    "the room's read shows what the Diagram was given",
    SHAPES.every((shape) =>
      (written?.surfaces?.diagram?.labels ?? []).includes(shape.label),
    ),
  );
  check(
    report,
    "the room's read shows the block the Page was given",
    (written?.surfaces?.page?.blocks ?? []).some(
      (held) => held.id === block?.id,
    ),
  );
  check(
    report,
    "the room's read shows the event the Plan was given",
    (written?.surfaces?.plan?.events ?? []).some(
      (held) => held.title === REVIEW,
    ),
  );
  check(
    report,
    "the revision moved on for the writes",
    (written?.revision ?? 0) > (opened?.revision ?? 0),
  );
  check(
    report,
    "the room names the machine agent that wrote in it",
    (written?.workers ?? []).includes(AGENT),
  );
  await page.screenshot({ path: shotPath(report, "01-written") });

  // 6. The scope follows the person's hand: the Brief's selection tools are
  //    offered while they hold a selection in that pane, and not before.
  check(
    report,
    "the selection scope is off while the person has selected nothing",
    toolNamed(webmcp, "brief.replace_selection") === undefined,
  );
  await page.$eval('[data-surface="brief"]', (node) =>
    node.scrollIntoView({ block: "center" }),
  );
  await page.click(".bf-doc");
  await page.evaluate((sentence) => {
    const root = document.querySelector(".bf-doc");
    const target = [...root.querySelectorAll("p")].find((node) =>
      node.textContent.startsWith(sentence),
    );
    if (!target) return;
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, SENTENCE);
  await sleep(700);
  check(
    report,
    "the selection scope comes on with the person's selection",
    toolNamed(webmcp, "brief.replace_selection") !== undefined,
  );
  const rewritten = await invoke(report, webmcp, "brief.replace_selection", {
    text: "Ship the pricing page by **Thursday**.",
    as: AGENT,
  });
  check(
    report,
    "the scoped tool works on what the person selected",
    rewritten?.ok === true &&
      String(rewritten.replaced ?? "").startsWith(SENTENCE),
  );
  await page.evaluate(() => window.getSelection().removeAllRanges());
  await page.click(".kk-room-header, .kk-top, body");
  await sleep(700);
  check(
    report,
    "the selection scope goes off again when the selection does",
    toolNamed(webmcp, "brief.replace_selection") === undefined,
  );

  // 7. Pointing at a pane: the person sees where the agent is about to work, and nothing changes.
  const before = await readAll();
  const focused = await invoke(report, webmcp, "kickoff.focus_pane", {
    surface: "page",
  });
  check(
    report,
    "focus_pane answers for the pane it was asked for",
    focused?.ok === true && focused.surface === "page",
  );
  const after = await readAll();
  check(report, "focus_pane moved the room's focus", after?.focused === "page");
  check(
    report,
    "focus_pane changed nothing in any pane",
    after?.revision === before?.revision,
  );
  report.dom.focusedPane = await page.$eval(
    ".kk-pane.is-focused",
    (node) => node.dataset.surface,
  );
  check(
    report,
    "the pane the agent pointed at is the one the page marks",
    report.dom.focusedPane === "page",
  );

  report.dom.counters = await pageCounters(page);
  report.dom.budgetAtEnd = await panelBudget(page);
  check(
    report,
    "the native client fired a toolchange event for every registration",
    (report.dom.counters?.toolChanges ?? 0) >=
      (report.dom.counters?.registered?.length ?? 0),
  );
  check(
    report,
    "the writes and the selection scope left the change budget under its warn tick",
    report.dom.budgetAtEnd !== null &&
      report.dom.budgetAtEnd.changes < (report.dom.budgetAtEnd.warnAt ?? 6),
  );

  await page.screenshot({ path: shotPath(report, "02-room") });
  await page.close();
} catch (error) {
  report.error = error && error.stack ? error.stack : String(error);
} finally {
  await browser.close().catch(() => {});
}

endRun(report);
