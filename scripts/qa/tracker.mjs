// The Handoff run: a process outside the page reaches the open tab the way a
// coding agent in a terminal does, and a person answers it in the page. On a
// fresh profile the tracker imports the build plan; an empty queue lists 10
// tools and the sample turns the review and blocked scopes on for 14. Then the
// machine agent claims an item and notes progress under its own name, links it
// to the app where its work happens, is declined when it reaches for the item
// the person holds — with the person's reason coming back as the tool's result
// — and fills the sprint form the person presses Start on.
//
//   bun run dev                     # in one terminal
//   bun run qa:tracker              # 152 by default; --chrome 153 for the other
//
// Environment: QA_URL, CHROME_FOR_TESTING_152/153, QA_PROFILE_DIR, QA_REPORT_DIR
// (see scripts/qa/lib.mjs). Exits 0 when every check passed, 1 otherwise; the
// transcript goes to stdout and to scripts/qa/reports/tracker-<version>.json.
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
  pageCounters,
  panelBudget,
  shotPath,
  sleep,
  toolNamed,
  unwrap,
  waitForServer,
} from "./lib.mjs";

/** The name the machine agent signs its calls with; `as` is a signature, not an identity check. */
const MACHINE = "Claude Code";

/** What the machine agent notes on the item it claims. */
const NOTE = "ran the suite, 2 failures left";

/** Where the machine agent points the item it claimed. */
const APP = "/kickoff/page";

/** The person's answer when the agent reaches for the item they hold. */
const REASON = "I am mid-way through this one";

/** What the agent leaves in the sprint form for the person to press Start on. */
const SPRINT = { name: "Sprint 43", minutes: 45 };

/** How long a call on the declarative form is given before the run moves on. */
const FORM_WAIT_MS = 8_000;

/** The tools the tracker registers on an empty queue, as its own catalog names them. */
const CORE_TOOLS = [
  "tracker.snapshot",
  "item.create",
  "item.claim",
  "item.progress",
  "item.request_review",
  "item.block",
  "item.reprioritize",
  "item.link",
  "tracker.archive_done",
  "sprint.start",
];

/** The pair each scope adds: one item in review, one blocked. */
const REVIEW_TOOLS = ["review.approve", "review.request_changes"];
const BLOCKED_TOOLS = ["blocked.list", "blocked.unblock"];

/** The whole vocabulary the sample leaves registered. */
const SAMPLE_TOOLS = [...CORE_TOOLS, ...REVIEW_TOOLS, ...BLOCKED_TOOLS];

/** Capabilities the page never registers and lists on its snapshot instead. */
const WITHHELD = ["item.close", "item.reopen", "tracker.load_seed"];

/** True when two lists hold the same names, whatever order the page lists them in. */
const sameNames = (a, b) =>
  a.length === b.length && [...a].sort().join(",") === [...b].sort().join(",");

const version = chromeVersionFrom();
const URL = `${BASE_URL}/handoff`;

await waitForServer(URL);
const seed = await fetch(`${BASE_URL}/seed/handoff.json`, {
  cache: "no-store",
}).then((response) => (response.ok ? response.json() : null));

const { browser, chrome, puppeteerVersion } = await launchChrome({
  version,
  fresh: true,
});
const report = newReport({
  script: "tracker",
  url: URL,
  chrome,
  puppeteer: puppeteerVersion,
});
report.browser = await browser.version();

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  attachConsole(page, report);
  await instrument(page);

  // The DevTools side: page.webmcp is the WebMCP CDP domain, enabled when the page was created.
  const webmcp = page.webmcp;
  if (!webmcp || typeof webmcp.tools !== "function")
    throw new Error(
      `page.webmcp is not available in puppeteer-core ${puppeteerVersion}`,
    );
  captureEvents(webmcp, report);

  // 1. A first visit, with nothing in storage: the build plan arrives on its own.
  //    The queue draws the imported items (with nothing open the done lane unfolds on its own),
  //    so the whole import is read from the tracker's own snapshot.
  await page.goto(URL, { waitUntil: "networkidle0", timeout: 90_000 });
  await page.waitForSelector(".tk-item", { timeout: 30_000 });
  const firstVisit = await invoke(report, webmcp, "tracker.snapshot", {});
  const onScreen = await page.$$eval("article.tk-item code.tk-id", (nodes) =>
    nodes.map((node) => node.textContent.trim()),
  );
  const seedIds = (seed?.items ?? []).map((item) => item.id);
  report.dom.imported = {
    total: firstVisit?.total ?? null,
    onScreen,
    seeded: seedIds.length,
  };
  check(
    report,
    "a first visit imports the build plan",
    seed !== null && firstVisit?.total === seedIds.length,
  );
  check(
    report,
    "the queue draws the imported items it does not fold away",
    onScreen.length > 0 && onScreen.every((id) => seedIds.includes(id)),
  );

  // 2. An empty queue, left by a person who cleared theirs: the 10 core tools and nothing else.
  await page.evaluate(() => {
    localStorage.setItem(
      "handoff-tracker:v1",
      JSON.stringify({
        items: [],
        sprint: null,
        revision: 0,
        nextId: 1,
        nextNoteId: 1,
      }),
    );
  });
  await page.reload({ waitUntil: "networkidle0", timeout: 90_000 });
  await page.waitForSelector(".tk-empty", { timeout: 15_000 });
  await sleep(500);
  report.toolsAtLoad = webmcp.tools().map((tool) => tool.name);
  check(
    report,
    `an empty tracker registers ${CORE_TOOLS.length} tools`,
    report.toolsAtLoad.length === CORE_TOOLS.length,
  );
  check(
    report,
    "those tools are the ones the tracker's catalog names, by name",
    sameNames(report.toolsAtLoad, CORE_TOOLS),
  );
  check(
    report,
    "the empty tracker lists the declarative sprint form",
    report.toolsAtLoad.includes("sprint.start"),
  );
  check(
    report,
    "the scoped tools are off while nothing is in review or blocked",
    !report.toolsAtLoad.some(
      (name) => name.startsWith("review.") || name.startsWith("blocked."),
    ),
  );

  // 3. The person loads the sample: a real click in the page, and both scopes come on.
  const sampleButton = await page.evaluateHandle(() =>
    [...document.querySelectorAll(".tk-empty .actions button")].find(
      (button) => button.textContent.trim() === "Load sample",
    ),
  );
  await sampleButton.asElement().click();
  await page.waitForSelector("article.tk-item", { timeout: 15_000 });
  await sleep(800);
  report.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = report.tools.map((tool) => tool.name);
  check(
    report,
    `the sample turns both scopes on: ${SAMPLE_TOOLS.length} tools`,
    names.length === SAMPLE_TOOLS.length,
  );
  check(
    report,
    "the set with the sample is the core tools and the two scopes, by name",
    sameNames(names, SAMPLE_TOOLS),
  );
  check(
    report,
    "the review scope is registered while something is in review",
    REVIEW_TOOLS.every((name) => names.includes(name)),
  );
  check(
    report,
    "the blocked scope is registered while something is blocked",
    BLOCKED_TOOLS.every((name) => names.includes(name)),
  );

  // 4. The machine agent takes an item and notes progress on it, under its own name.
  const before = await readWorkers(page);
  const heldBefore =
    before.find(
      (worker) => worker.kind === "machine" && worker.name === MACHINE,
    )?.count ?? 0;
  const claimed = await invoke(report, webmcp, "item.claim", {
    id: "t4",
    as: MACHINE,
  });
  check(
    report,
    "item.claim holds the item under the machine agent's name",
    claimed?.item?.assignee?.kind === "machine" &&
      claimed.item.assignee.name === MACHINE,
  );
  const progressed = await invoke(report, webmcp, "item.progress", {
    id: "t4",
    text: NOTE,
    as: MACHINE,
  });
  check(
    report,
    "item.progress signs the note with the machine agent's name",
    progressed?.item?.lastNote?.by?.name === MACHINE &&
      progressed.item.lastNote.text === NOTE,
  );

  await sleep(300);
  report.dom.workers = { before, after: await readWorkers(page) };
  report.dom.card = await readCard(page, "t4");
  check(
    report,
    "the card names the machine agent and the note it left",
    report.dom.card?.assignee === MACHINE &&
      report.dom.card.assigneeKind === "machine" &&
      report.dom.card.noteText === NOTE,
  );
  check(
    report,
    "the workers strip counts the item the machine agent now holds",
    report.dom.workers.after.some(
      (worker) =>
        worker.kind === "machine" &&
        worker.name === MACHINE &&
        worker.count === heldBefore + 1,
    ),
  );

  // 5. The item points at the app where its work happens, and the card links there.
  const linked = await invoke(report, webmcp, "item.link", {
    id: "t4",
    app: APP,
    as: MACHINE,
  });
  check(
    report,
    "item.link points the item at a route on this site",
    linked?.item?.app === APP,
  );
  await sleep(300);
  report.dom.linkedCard = await readCard(page, "t4");
  check(
    report,
    "the card carries the app link under the site's own name for the route",
    report.dom.linkedCard?.appLink === "Kickoff · Page" &&
      report.dom.linkedCard.appHref === APP,
  );
  check(
    report,
    "the DevTools side saw the call go out and come back",
    report.events.some(
      (event) => event.type === "toolinvoked" && event.tool === "item.claim",
    ) &&
      report.events.some(
        (event) =>
          event.type === "toolresponded" && event.tool === "item.progress",
      ),
  );
  await page.screenshot({ path: shotPath(report, "01-machine") });

  // 6. The agent reaches for the item the person holds; the page asks, and the
  //    person declines with a reason. The call runs inside the page, so the
  //    click that answers the dialog lands while the tool is still waiting.
  const claiming = pageCall(report, page, "item.claim", {
    id: "t1",
    as: MACHINE,
  });
  await page.waitForSelector("dialog.confirm", { timeout: 15_000 });
  const detail = await page.$eval(
    "dialog.confirm .diff",
    (node) => node.textContent,
  );
  report.dom.confirm = {
    title: await page.$eval("dialog.confirm #confirm-title", (node) =>
      node.textContent.trim(),
    ),
    detail: detail.replace(/\s+/g, " ").slice(0, 300),
  };
  check(
    report,
    "the dialog says who is asking and what would change",
    report.dom.confirm.title.includes(MACHINE) &&
      detail.includes("t1") &&
      detail.includes("in_progress"),
  );
  await page.type("dialog.confirm #confirm-reason", REASON);
  await page.click("dialog.confirm .dlg-actions .btn-primary");
  const declined = await claiming;
  check(
    report,
    "the decline reaches the caller with the person's own reason",
    declined?.error?.code === "DECLINED" && declined.error.reason === REASON,
  );
  const afterDecline = await invoke(report, webmcp, "tracker.snapshot", {});
  const held = afterDecline?.byStatus?.in_progress?.find(
    (item) => item.id === "t1",
  );
  check(
    report,
    "the declined item is still the person's",
    held?.assignee?.kind === "human",
  );

  // 7. The sprint form: Chrome registers a `toolname` form as a tool of the
  //    page, the agent's call fills the fields, and the person presses Start.
  const formTool = toolNamed(webmcp, "sprint.start");
  report.declarativeForm =
    formTool === undefined
      ? null
      : {
          inputSchema: formTool.inputSchema ?? null,
          annotations: formTool.annotations ?? null,
        };
  check(
    report,
    "the declarative form is listed as a tool of the page",
    formTool !== undefined,
  );
  const fields = () =>
    page.$eval(".tk-sprint-form", (form) => ({
      name: form.querySelector(".tk-sprint-name").value,
      minutes: form.querySelector(".tk-sprint-minutes").value,
    }));
  let filling = null;
  if (formTool !== undefined) {
    filling = formTool.execute(SPRINT).then((response) => unwrap(response));
    await page
      .waitForFunction(
        (want) =>
          document.querySelector(".tk-sprint-name")?.value === want.name,
        { timeout: FORM_WAIT_MS },
        SPRINT,
      )
      .catch(() => {
        // A client that lists the form but fills nothing is filled by hand below.
      });
  }
  let filled = await fields();
  report.dom.formFilledByClient = filled.name === SPRINT.name;
  if (!report.dom.formFilledByClient) {
    // The fallback an agent takes on a client that registers no declarative form.
    await page.type(".tk-sprint-name", SPRINT.name);
    filled = await fields();
  }
  check(
    report,
    "the fields hold what the agent filled in before the press",
    filled.name === SPRINT.name && Number(filled.minutes) === SPRINT.minutes,
  );
  check(
    report,
    "the fill alone started no sprint",
    (await page.$(".tk-sprint.is-running")) === null,
  );

  await page.click(".tk-sprint-start");
  const answer =
    filling === null
      ? null
      : await Promise.race([
          filling,
          sleep(FORM_WAIT_MS).then(() => ({ timedOut: true })),
        ]);
  report.calls.push({
    tool: "sprint.start",
    input: SPRINT,
    via: "devtools",
    result: answer,
  });
  await sleep(400);
  report.dom.sprint = await page.$eval(".tk-sprint", (node) => ({
    running: node.classList.contains("is-running"),
    label: node.querySelector(".tk-sprint-label")?.textContent?.trim() ?? null,
  }));
  check(
    report,
    "the person's press started the sprint the agent had filled",
    report.dom.sprint.running && report.dom.sprint.label === SPRINT.name,
  );
  check(
    report,
    "the form's call answered the agent with the sprint that began",
    answer?.ok === true &&
      answer.name === SPRINT.name &&
      answer.minutes === SPRINT.minutes,
  );

  // 8. What the whole run leaves: the tracker as data, and what INSTRUMENT counted inside the page.
  const snapshot = await invoke(report, webmcp, "tracker.snapshot", {});
  check(
    report,
    "the snapshot names the machine agent among the workers",
    (snapshot?.workers ?? []).some(
      (worker) => worker.name === MACHINE && worker.kind === "machine",
    ),
  );
  check(
    report,
    "the snapshot lists closing, reopening and seeding as withheld",
    WITHHELD.every((name) => (snapshot?.withheld ?? []).includes(name)),
  );
  check(
    report,
    "not one of the withheld capabilities is registered",
    WITHHELD.every((name) => !names.includes(name)),
  );
  check(
    report,
    "the sprint the person started is on the snapshot",
    snapshot?.sprint?.name === SPRINT.name,
  );
  report.dom.counters = await pageCounters(page);
  report.dom.budget = await panelBudget(page);
  check(
    report,
    "the native client fired a toolchange event for every registration",
    (report.dom.counters?.toolChanges ?? 0) >=
      (report.dom.counters?.registered?.length ?? 0),
  );
  // Mounting the tracker is one change and the sample turning the two scopes on
  // is at most two more, so the whole run stays under the tick the panel warns at.
  check(
    report,
    "the whole run stayed under the change budget's warn tick",
    report.dom.budget !== null &&
      report.dom.budget.changes < (report.dom.budget.warnAt ?? 6),
  );

  await page.screenshot({ path: shotPath(report, "02-after") });
  await page.close();
} catch (error) {
  report.error = error && error.stack ? error.stack : String(error);
} finally {
  await browser.close().catch(() => {});
}

endRun(report);

/** The workers strip as a person reads it: who has been seen, and how many open items each holds. */
function readWorkers(page) {
  return page.$$eval(".tk-worker", (nodes) =>
    nodes.map((node) => ({
      kind:
        [...node.classList]
          .find((name) => name.startsWith("is-") && name !== "is-live")
          ?.slice(3) ?? null,
      name: node.querySelector(".tk-worker-name")?.textContent?.trim() ?? "",
      count: Number(
        node.querySelector(".tk-worker-count")?.textContent?.trim() ?? NaN,
      ),
    })),
  );
}

/** One card as a person reads it: its status, who holds it, where its work happens and the latest note. */
function readCard(page, id) {
  return page.evaluate((wanted) => {
    const card = [...document.querySelectorAll("article.tk-item")].find(
      (node) =>
        node.querySelector("code.tk-id")?.textContent?.trim() === wanted,
    );
    if (!card) return null;
    const actor = card.querySelector(".tk-actor");
    const link = card.querySelector(".tk-app-link");
    return {
      status: card.querySelector(".tk-status")?.textContent?.trim() ?? null,
      // The chip's text without its avatar glyph, which is an <i> of its own.
      assignee: [...(actor?.childNodes ?? [])]
        .filter((node) => node.nodeType === 3)
        .map((node) => node.textContent)
        .join("")
        .trim(),
      assigneeKind:
        [...(actor?.classList ?? [])]
          .find((name) => name.startsWith("is-"))
          ?.slice(3) ?? null,
      appLink: link?.textContent?.trim() ?? null,
      appHref: link?.getAttribute("href") ?? null,
      noteAuthor: card.querySelector(".tk-note b")?.textContent?.trim() ?? null,
      noteText:
        card.querySelector(".tk-note-text")?.textContent?.trim() ?? null,
    };
  }, id);
}
