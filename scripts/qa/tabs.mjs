// The tabs run: one launch, four browser tabs, one editor on each. A process
// outside the pages reaches every tab through DevTools the way a coding agent
// does, and checks that a tab offers the tools of the editor it holds and
// nothing else — no `kickoff.snapshot`, no `kickoff.focus_pane`, no other
// pane's vocabulary. It loads the sample launch on the first tab, opens the
// other three on the same launch, writes once through each, and then opens the
// room, where one `kickoff.snapshot` reads all four writes back. Then it writes
// into the Brief from the room and brings the Brief tab back to the front, which
// is what makes a tab visible again: the tab has to show that write, and its own
// next write has to land on top of it. Last it writes through two tabs with
// neither of them in front, so neither reads the room again between the writes:
// a room opened after them has to hold both, records and all.
//
//   bun run dev                     # in one terminal
//   bun run qa:tabs                 # 152 by default; --chrome 153 for the other
//
// Environment: QA_URL, CHROME_FOR_TESTING_152/153, QA_PROFILE_DIR, QA_REPORT_DIR
// (see scripts/qa/lib.mjs). Exits 0 when every check passed, 1 otherwise; the
// transcript goes to stdout and to scripts/qa/reports/tabs-<version>.json.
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
  shotPath,
  sleep,
  waitForServer,
} from "./lib.mjs";

/** The name the machine agent signs its writes with. */
const AGENT = "Puppeteer";

/** How long an editor is given to load its chunk and report ready. */
const READY_TIMEOUT_MS = 60_000;

/** How long a write is given to reach `kickoff:v1` before the next tab opens on it. */
const WRITTEN_MS = 1200;

/** How long the Brief tab is given to show what the room wrote into it. */
const FRESHEN_TIMEOUT_MS = 20_000;

/** What each tab is written once with, and what the room should read back for it. */
const BRIEF_LINE = "- The pricing page slips past Thursday";
const SHAPES = [
  { id: "browser", type: "rectangle", x: 0, y: 0, label: "Browser" },
  { id: "agent", type: "rectangle", x: 320, y: 0, label: "Agent" },
];
const ARROWS = [{ from: "browser", to: "agent", label: "asks" }];
const PARAGRAPH = "Every caller of these tools writes into the same launch.";
const REVIEW = "Launch review";

/** Written into the Brief from the room while the Brief's own tab is away. */
const FROM_ROOM = "- Ops wants a screenshot in the launch post";

/** Written from the Brief tab once it has come back and taken the room's write. */
const FROM_TAB = "- Support needs the walkthrough by Friday";

/** Written through the Brief tab and the Plan tab with neither of them in front. */
const ASIDE_HEADING = "Handover";
const ASIDE_BRIEF = `## ${ASIDE_HEADING}\n\n- Ops signs off on Friday`;
const ASIDE_REVIEW = "Handover review";

/** The room's key, as the pages write it; the run reads the edit log out of it. */
const ROOM_KEY = "kickoff:v1";

/** A bullet as the brief's markdown reads it back, without the list marker. */
const bulletText = (line) => line.replace(/^- /, "");

/** Day offsets from the week's Monday, as the Plan pane's fixtures name them. */
const THURSDAY = 3;
const FRIDAY = 4;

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

/** The four editors in the order the room lays them out, each with the write that proves its tab. */
const TABS = [
  {
    surface: "brief",
    tool: "brief.insert",
    args: { content: BRIEF_LINE, as: AGENT },
  },
  {
    surface: "diagram",
    tool: "diagram.add",
    args: { shapes: SHAPES, arrows: ARROWS, as: AGENT },
  },
  {
    surface: "page",
    tool: "page.insert_block",
    args: { type: "Text", props: { text: PARAGRAPH }, as: AGENT },
  },
  {
    surface: "plan",
    tool: "plan.add_event",
    args: {
      title: REVIEW,
      start: when(THURSDAY, 15),
      durationMinutes: 45,
      as: AGENT,
    },
  },
];

const version = chromeVersionFrom();
const ROOM_URL = `${BASE_URL}/kickoff`;

await waitForServer(ROOM_URL);

const { browser, chrome, puppeteerVersion } = await launchChrome({
  version,
  windowSize: "1440,1000",
  fresh: true,
});
const report = newReport({
  script: "tabs",
  url: ROOM_URL,
  chrome,
  puppeteer: puppeteerVersion,
});
report.browser = await browser.version();
report.dom.tabs = {};

/** A tab of this browser, instrumented and brought to the front, on one of the site's pages. */
async function openTab(path) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1000, deviceScaleFactor: 1 });
  attachConsole(page, report);
  await instrument(page);
  const webmcp = page.webmcp;
  if (!webmcp || typeof webmcp.tools !== "function")
    throw new Error(
      `page.webmcp is not available in puppeteer-core ${puppeteerVersion}`,
    );
  captureEvents(webmcp, report);
  await page.bringToFront();
  await page.goto(`${BASE_URL}${path}`, {
    waitUntil: "networkidle0",
    timeout: 90_000,
  });
  return { page, webmcp };
}

/**
 * A read that came back from the editor. A pane whose chunk is still on the way
 * answers `{ ready: false }`, and a tool the page never registered answers null,
 * so both are told apart from a read of the document.
 */
const isReadyRead = (read) =>
  read !== null && typeof read === "object" && read.ready !== false;

/** Reads a pane until its editor has landed; a pane whose chunk is on the way answers { ready: false }. */
async function waitReady(tab, surface) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let read = await invoke(report, tab.webmcp, `${surface}.get`, {});
  while (Date.now() < deadline && !isReadyRead(read)) {
    await sleep(1000);
    read = await invoke(report, tab.webmcp, `${surface}.get`, {});
  }
  return read;
}

/** Opens an editor's page and waits for its pane and its editor. */
async function openEditor(surface) {
  const tab = await openTab(`/kickoff/${surface}`);
  await tab.page.waitForSelector(`[data-surface="${surface}"]`, {
    timeout: 30_000,
  });
  await waitReady(tab, surface);
  return tab;
}

/** The edit records the stored room holds, each as the pane it belongs to and the caller that left it. */
const storedEdits = (page) =>
  page.evaluate((key) => {
    try {
      const raw = localStorage.getItem(key);
      const room = raw === null ? null : JSON.parse(raw);
      return Array.isArray(room?.edits)
        ? room.edits.map((record) => ({
            surface: record.surface,
            by: record.by,
          }))
        : [];
    } catch {
      // A profile with storage blocked shows no room at all; the checks fail on the read.
      return [];
    }
  }, ROOM_KEY);

/** What the browser tells a tab about itself: "hidden" while another tab is in front of it. */
const visibility = (tab) => tab.page.evaluate(() => document.visibilityState);

/** Reads the Brief tab until its document holds `line`, or the deadline passes. */
async function briefShowing(tab, line) {
  const deadline = Date.now() + FRESHEN_TIMEOUT_MS;
  let read = await invoke(report, tab.webmcp, "brief.get", {});
  while (
    Date.now() < deadline &&
    !String(read?.markdown ?? "").includes(line)
  ) {
    await sleep(500);
    read = await invoke(report, tab.webmcp, "brief.get", {});
  }
  return read;
}

try {
  // 1. The first tab, on a fresh profile: an editor's own page, its own tools,
  //    and the empty room offering the whole launch.
  const first = await openTab("/kickoff/brief");
  await first.page.evaluate(() => {
    try {
      localStorage.clear();
    } catch {
      // A profile with storage blocked still shows the empty room.
    }
  });
  await first.page.reload({ waitUntil: "networkidle0", timeout: 90_000 });
  await first.page.waitForSelector(".kk-empty .btn-primary", {
    timeout: 15_000,
  });
  await sleep(500);
  report.toolsAtLoad = first.webmcp.tools().map((tool) => tool.name);
  check(
    report,
    "the Brief tab opens with the Brief's tools and none of the room's",
    report.toolsAtLoad.length > 0 &&
      report.toolsAtLoad.every((name) => name.startsWith("brief.")),
  );

  // The sample launch loaded from one tab fills all four editors.
  await first.page.click(".kk-empty .btn-primary");
  await first.page.waitForSelector('[data-surface="brief"]', {
    timeout: 30_000,
  });
  await sleep(WRITTEN_MS);

  // 2. Each editor's tab in turn: what it offers, and one write through it. A
  //    tab opens after the previous write has reached the room's key, so every
  //    tab starts from the launch as the one before it left it.
  const written = {};
  const opened = [];
  let briefWordsBefore = 0;
  for (const [index, { surface, tool, args }] of TABS.entries()) {
    const tab = index === 0 ? first : await openTab(`/kickoff/${surface}`);
    opened.push(tab);
    if (index > 0)
      await tab.page.waitForSelector(`[data-surface="${surface}"]`, {
        timeout: 30_000,
      });
    const ready = await waitReady(tab, surface);
    if (surface === "brief") briefWordsBefore = ready?.words ?? 0;

    const names = tab.webmcp.tools().map((entry) => entry.name);
    report.dom.tabs[surface] = {
      count: names.length,
      tools: [...names].sort(),
    };
    check(
      report,
      `the ${surface} tab's editor reported ready`,
      names.includes(`${surface}.get`) && isReadyRead(ready),
    );
    check(
      report,
      `the ${surface} tab lists only its own editor's tools`,
      names.length > 0 && names.every((name) => name.startsWith(`${surface}.`)),
    );
    check(
      report,
      `no kickoff tool is registered on the ${surface} tab`,
      !names.some((name) => name.startsWith("kickoff.")),
    );

    const wrote = await invoke(report, tab.webmcp, tool, args);
    check(report, `${tool} wrote in the ${surface} tab`, wrote?.ok === true);
    written[surface] = wrote;

    // 3. The Page's editor fills its tab: the document scrolls inside the
    //    editor rather than in the page, which is what the room's grid gave the
    //    pane and a page of one editor has to give it by rule.
    if (surface === "page") {
      report.dom.pageTab = await tab.page.evaluate(() => {
        const doc = document.scrollingElement;
        const body = document.querySelector(".kk-pane-body");
        const inner = document.querySelector('.pg [class*="PuckLayout-inner"]');
        return {
          documentScrolls: doc.scrollHeight > doc.clientHeight + 1,
          paneBody: body?.clientHeight ?? 0,
          editor: inner?.clientHeight ?? 0,
        };
      });
      check(
        report,
        "the Page tab fills with the editor and does not scroll the document",
        report.dom.pageTab.documentScrolls === false &&
          report.dom.pageTab.paneBody > 200 &&
          report.dom.pageTab.editor >= report.dom.pageTab.paneBody - 2,
      );
      await tab.page.screenshot({ path: shotPath(report, "01-page-tab") });
    }
    await sleep(WRITTEN_MS);
  }

  // 4. The room: one page, one call, all four writes.
  const room = await openTab("/kickoff");
  await room.page.waitForSelector('[data-surface="plan"]', { timeout: 30_000 });
  const readRoom = () => invoke(report, room.webmcp, "kickoff.snapshot", {});
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let snapshot = await readRoom();
  while (
    Date.now() < deadline &&
    Object.values(snapshot?.surfaces ?? {}).some(
      (summary) => summary?.ready === false,
    )
  ) {
    await sleep(1000);
    snapshot = await readRoom();
  }
  const roomTools = room.webmcp.tools().map((tool) => tool.name);
  report.dom.room = { count: roomTools.length, tools: [...roomTools].sort() };
  report.dom.surfaces = snapshot?.surfaces ?? null;
  check(
    report,
    "the room keeps its own tools beside every pane's",
    roomTools.includes("kickoff.snapshot") &&
      roomTools.includes("kickoff.focus_pane"),
  );
  check(
    report,
    "the room's read shows what the Brief tab wrote",
    (snapshot?.surfaces?.brief?.words ?? 0) > briefWordsBefore,
  );
  check(
    report,
    "the room's read shows what the Diagram tab drew",
    SHAPES.every((shape) =>
      (snapshot?.surfaces?.diagram?.labels ?? []).includes(shape.label),
    ),
  );
  check(
    report,
    "the room's read shows the block the Page tab inserted",
    (snapshot?.surfaces?.page?.blocks ?? []).some(
      (held) => held.id === written.page?.id,
    ),
  );
  check(
    report,
    "the room's read shows the event the Plan tab booked",
    (snapshot?.surfaces?.plan?.events ?? []).some(
      (held) => held.title === REVIEW,
    ),
  );
  check(
    report,
    "the room names the machine agent that wrote from the tabs",
    (snapshot?.workers ?? []).includes(AGENT),
  );
  await room.page.screenshot({ path: shotPath(report, "02-room") });

  // 5. Freshening: the room writes into the Brief while the Brief's own tab is
  //    away, and the tab is brought back to the front, which is what makes it
  //    visible again. It has to show the room's write, and its own next write has
  //    to land in the editor that came back with it rather than in the one it was
  //    drawn with.
  const wroteFromRoom = await invoke(report, room.webmcp, "brief.insert", {
    content: FROM_ROOM,
    as: AGENT,
  });
  check(
    report,
    "the room wrote into the Brief while its tab was away",
    wroteFromRoom?.ok === true,
  );
  await sleep(WRITTEN_MS);

  await first.page.bringToFront();
  const freshened = await briefShowing(first, bulletText(FROM_ROOM));
  check(
    report,
    "coming back to the Brief tab shows what the room wrote into it",
    String(freshened?.markdown ?? "").includes(bulletText(FROM_ROOM)),
  );

  const wroteFromTab = await invoke(report, first.webmcp, "brief.insert", {
    content: FROM_TAB,
    as: AGENT,
  });
  check(
    report,
    "the Brief tab writes into the editor it came back with",
    wroteFromTab?.ok === true,
  );
  const bothWrites = await invoke(report, first.webmcp, "brief.get", {});
  report.dom.brief = {
    markdown: String(bothWrites?.markdown ?? "").slice(0, 600),
  };
  check(
    report,
    "the Brief tab holds what the room wrote and what it wrote itself",
    [BRIEF_LINE, FROM_ROOM, FROM_TAB].every((line) =>
      String(bothWrites?.markdown ?? "").includes(bulletText(line)),
    ),
  );

  // 6. Two tabs writing in turn with neither of them in front: the landing page
  //    takes the front once both editors have landed, so neither tab is visible
  //    for either write and neither reads the room again between them. Each write is
  //    that editor's slot alone, so the second one keeps the first, and a room
  //    opened after them reads both back with the record each left.
  const asideBrief = await openEditor("brief");
  const asidePlan = await openEditor("plan");
  const front = await openTab("/");
  await sleep(WRITTEN_MS);
  // The log as it stands before either of them writes: each of the two writes
  // has to add exactly one record to it.
  const logBefore = await storedEdits(front.page);

  // The tab's own visibility on either side of its write, so "behind another
  // page" is what the browser says rather than what the run arranged.
  const briefBehind = [await visibility(asideBrief)];
  const wroteAsideBrief = await invoke(
    report,
    asideBrief.webmcp,
    "brief.insert",
    { content: ASIDE_BRIEF, as: AGENT },
  );
  briefBehind.push(await visibility(asideBrief));
  check(
    report,
    "the Brief tab wrote while it was behind another page",
    wroteAsideBrief?.ok === true &&
      briefBehind.every((state) => state === "hidden"),
  );
  await sleep(WRITTEN_MS);
  const planBehind = [await visibility(asidePlan)];
  const wroteAsidePlan = await invoke(
    report,
    asidePlan.webmcp,
    "plan.add_event",
    {
      title: ASIDE_REVIEW,
      start: when(FRIDAY, 11),
      durationMinutes: 30,
      as: AGENT,
    },
  );
  planBehind.push(await visibility(asidePlan));
  check(
    report,
    "the Plan tab wrote while it was behind another page",
    wroteAsidePlan?.ok === true &&
      planBehind.every((state) => state === "hidden"),
  );
  await sleep(WRITTEN_MS);

  const after = await openTab("/kickoff");
  await after.page.waitForSelector('[data-surface="plan"]', {
    timeout: 30_000,
  });
  const readAfter = () => invoke(report, after.webmcp, "kickoff.snapshot", {});
  const asideDeadline = Date.now() + READY_TIMEOUT_MS;
  let both = await readAfter();
  while (
    Date.now() < asideDeadline &&
    Object.values(both?.surfaces ?? {}).some(
      (summary) => summary?.ready === false,
    )
  ) {
    await sleep(1000);
    both = await readAfter();
  }
  const log = await storedEdits(after.page);
  const tail = log.slice(-2);
  report.dom.aside = {
    headings: both?.surfaces?.brief?.headings ?? null,
    events: both?.surfaces?.plan?.events ?? null,
    records: { before: logBefore.length, after: log.length, tail },
    visibility: { brief: briefBehind, plan: planBehind },
  };
  check(
    report,
    "a room opened after both writes shows what the Brief tab wrote",
    (both?.surfaces?.brief?.headings ?? []).some(
      (heading) => heading.text === ASIDE_HEADING,
    ),
  );
  check(
    report,
    "a room opened after both writes shows what the Plan tab wrote",
    (both?.surfaces?.plan?.events ?? []).some(
      (held) => held.title === ASIDE_REVIEW,
    ),
  );
  check(
    report,
    "the stored edit log holds the record each of the two tabs left",
    log.length === logBefore.length + 2 &&
      tail[0]?.surface === "brief" &&
      tail[1]?.surface === "plan" &&
      tail.every((record) => record.by === AGENT),
  );
  await after.page.screenshot({
    path: shotPath(report, "03-room-after-two-tabs"),
  });

  for (const tab of [...opened, room, asideBrief, asidePlan, front, after])
    await tab.page.close();
} catch (error) {
  report.error = error && error.stack ? error.stack : String(error);
} finally {
  await browser.close().catch(() => {});
}

endRun(report);
