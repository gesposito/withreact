// The machine-agent proof for the Diagram pane: a process outside the page reaches
// the open tab through DevTools, the way a coding agent in a terminal does, with
// Puppeteer's page.webmcp (Chrome 152+, the domain chrome-devtools-mcp builds
// on). It reads the empty board, draws four labelled boxes and three bound
// arrows in one call, reads them back, fits the whole drawing in view, and asks
// to empty the canvas — where the person declines with a reason. Every result
// and the scene after every step go into the transcript, and every font request
// is checked against this origin.
//
//   bun run dev                       # in one terminal
//   CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-diagram.mjs
//
// Environment:
//   CHROME_FOR_TESTING_152  path to a Chrome 152+ binary (or CHROME_PATH)
//   BASE_URL                where the site is served (default http://localhost:3000)
//   QA_PROFILE_DIR          browser profile to use (default .cache/qa-kickoff-profile)
//   QA_REPORT_DIR           where the JSON transcript is written (default scripts/qa/reports)
//
// Exits 0 when every check passed, 1 otherwise; the transcript goes to stdout.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const CHROME =
  process.env.CHROME_FOR_TESTING_152 ?? process.env.CHROME_PATH ?? "";
const BASE_URL = (process.env.BASE_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);
const URL = `${BASE_URL}/kickoff`;
const PROFILE =
  process.env.QA_PROFILE_DIR ??
  path.join(process.cwd(), ".cache/qa-kickoff-profile");
const REPORTS =
  process.env.QA_REPORT_DIR ?? path.join(process.cwd(), "scripts/qa/reports");

/** The architecture the agent sketches: four labelled boxes, left to right. */
const SHAPES = [
  { id: "browser", type: "rectangle", x: 0, y: 0, label: "Browser" },
  { id: "agent", type: "rectangle", x: 320, y: 0, label: "Agent" },
  { id: "page", type: "rectangle", x: 640, y: 0, label: "Page" },
  { id: "plan", type: "rectangle", x: 960, y: 0, label: "Plan" },
];

const ARROWS = [
  { from: "browser", to: "agent", label: "asks" },
  { from: "agent", to: "page", label: "writes" },
  { from: "page", to: "plan", label: "schedules" },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const out = {
  url: URL,
  browser: null,
  tools: [],
  events: [],
  calls: [],
  /** The scene after every step, so the transcript shows what moved. */
  scene: [],
  /** Every font the page asked for, and where it asked for it. */
  fonts: [],
  checks: {},
  consoleErrors: [],
  ok: false,
};

const check = (name, passed) => {
  out.checks[name] = passed;
  return passed;
};

if (CHROME === "") {
  console.error(
    "Set CHROME_FOR_TESTING_152 (or CHROME_PATH) to a Chrome 152+ binary with WebMCP available.",
  );
  process.exit(1);
}

let puppeteer;
try {
  puppeteer = (await import("puppeteer-core")).default;
} catch {
  console.error("puppeteer-core is not installed: bun add -d puppeteer-core");
  process.exit(1);
}

mkdirSync(REPORTS, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: "new",
  args: [
    "--enable-features=WebMCP",
    "--no-first-run",
    "--no-default-browser-check",
    "--hide-scrollbars",
    "--window-size=1440,900",
  ],
  userDataDir: PROFILE,
});
out.browser = await browser.version();

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  page.on("console", (message) => {
    if (message.type() === "error")
      out.consoleErrors.push(message.text().slice(0, 300));
  });
  page.on("pageerror", (error) =>
    out.consoleErrors.push(`pageerror: ${String(error).slice(0, 300)}`),
  );
  // Fonts are the pane's one third-party asset risk: the editor falls back to a
  // public CDN for any it cannot resolve on this origin.
  page.on("request", (request) => {
    const url = request.url();
    if (
      /\.(woff2?|ttf|otf)(\?|$)/.test(url) ||
      url.includes("/excalidraw/fonts/")
    )
      out.fonts.push(url);
  });

  // The DevTools side: page.webmcp is the WebMCP CDP domain, enabled when the page was created.
  const webmcp = page.webmcp;
  if (!webmcp || typeof webmcp.tools !== "function")
    throw new Error("page.webmcp is not available in this puppeteer-core");
  const record = (type) => (event) =>
    out.events.push({
      type,
      tools: event.tools?.map((tool) => tool.name),
      tool: event.tool?.name ?? event.call?.tool?.name ?? null,
      status: event.status ?? null,
    });
  webmcp.on("toolsadded", record("toolsadded"));
  webmcp.on("toolsremoved", record("toolsremoved"));
  webmcp.on("toolinvoked", record("toolinvoked"));
  webmcp.on("toolresponded", record("toolresponded"));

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
  // The person loads the sample launch: a real click in the page.
  await page.click(".kk-empty .btn-primary");
  // The canvas arrives as its own chunk, after the room has painted.
  await page.waitForSelector(".dg-canvas .excalidraw", { timeout: 30_000 });
  await sleep(800);

  const unwrap = (response) => {
    let value = response.output;
    if (typeof value === "string") {
      try {
        value = JSON.parse(value);
      } catch {
        // A plain string is the result.
      }
    }
    if (
      value &&
      Array.isArray(value.content) &&
      typeof value.content[0]?.text === "string"
    ) {
      try {
        value = JSON.parse(value.content[0].text);
      } catch {
        value = value.content[0].text;
      }
    }
    return value;
  };

  const toolNamed = (name) =>
    webmcp.tools().find((entry) => entry.name === name);

  const invoke = async (name, input) => {
    const tool = toolNamed(name);
    if (!tool) {
      out.calls.push({ tool: name, input, missing: true });
      return null;
    }
    const response = await tool.execute(input);
    const value = unwrap(response);
    out.calls.push({
      tool: name,
      input,
      status: response.status,
      errorText: response.errorText ?? null,
      result: value,
    });
    return value;
  };

  /** What is on the board right now, as the transcript records it. */
  const scene = async (step) => {
    const read = await invoke("diagram.get", {});
    out.scene.push({
      step,
      count: read?.count ?? null,
      elements: read?.elements ?? [],
    });
    return read;
  };

  out.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = out.tools.map((tool) => tool.name);
  for (const name of [
    "diagram.get",
    "diagram.add",
    "diagram.fit",
    "diagram.clear",
  ]) {
    check(`lists ${name}`, names.includes(name));
  }
  check("withholds diagram.export", !names.includes("diagram.export"));
  // Chrome 152 hands back the two annotations it knows — `readOnly` and
  // `untrustedContent` — and drops the rest; that the destructive tool asks is
  // proved below by the dialog it opens rather than by a hint in this listing.
  const annotationsOf = (name) =>
    out.tools.find((tool) => tool.name === name)?.annotations ?? {};
  check(
    "marks the read read-only and untrusted, and the writers not",
    annotationsOf("diagram.get").readOnly === true &&
      annotationsOf("diagram.get").untrustedContent === true &&
      ["diagram.add", "diagram.fit", "diagram.clear"].every(
        (name) => annotationsOf(name).readOnly === false,
      ),
  );

  // 1. Read the empty board.
  const empty = await scene("the sample launch");
  check(
    "the sample launch leaves the board empty",
    empty?.count === 0 && empty.bounds === null,
  );

  // 2. Sketch the architecture: four boxes and three arrows in one call.
  const drawn = await invoke("diagram.add", {
    shapes: SHAPES,
    arrows: ARROWS,
    as: "Puppeteer",
  });
  check(
    "add reports the seven elements it drew",
    drawn?.ok === true && (drawn.added ?? []).length === 7,
  );
  check(
    "add gives back the ids the call named",
    (drawn?.added ?? [])
      .slice(0, 4)
      .every((element, index) => element.id === SHAPES[index].id),
  );

  const sketched = await scene("after diagram.add");
  const drawnElements = sketched?.elements ?? [];
  const shapes = drawnElements.filter(
    (element) => element.type === "rectangle",
  );
  const arrows = drawnElements.filter((element) => element.type === "arrow");
  check(
    "the board holds seven non-text elements",
    drawnElements.filter((element) => element.type !== "text").length === 7,
  );
  check(
    "every box shows its label",
    SHAPES.every((shape) =>
      shapes.some(
        (element) => element.id === shape.id && element.label === shape.label,
      ),
    ),
  );
  check(
    "every arrow is bound to the boxes it was given",
    arrows.length === 3 &&
      ARROWS.every((arrow) =>
        arrows.some(
          (element) => element.from === arrow.from && element.to === arrow.to,
        ),
      ),
  );
  check(
    "every arrow carries its own label",
    ARROWS.every((arrow) =>
      arrows.some((element) => element.label === arrow.label),
    ),
  );
  check(
    "the elements are stamped with the machine agent that drew them",
    shapes.every((element) => element.by === "Puppeteer"),
  );

  // 3. Fit the whole drawing in view; nothing on the board may move.
  const fitted = await invoke("diagram.fit", {});
  check(
    "fit reports the elements in view and the zoom",
    fitted?.ok === true &&
      fitted.elements === sketched.count &&
      typeof fitted.zoom === "number",
  );
  const afterFit = await scene("after diagram.fit");
  check(
    "fit moved the view and no element",
    JSON.stringify(afterFit?.elements) === JSON.stringify(sketched.elements),
  );

  // 4. Ask to empty the canvas; the person declines in the page, with a reason.
  const clearing = (async () => {
    const tool = toolNamed("diagram.clear");
    if (!tool) return null;
    const response = await tool.execute({ as: "Puppeteer" });
    const value = unwrap(response);
    out.calls.push({
      tool: "diagram.clear",
      input: { as: "Puppeteer" },
      status: response.status,
      result: value,
    });
    return value;
  })();
  await page.waitForSelector("dialog.confirm", { timeout: 15_000 });
  check(
    "the dialog says how much would go",
    (
      await page.$eval("dialog.confirm .diff", (node) => node.textContent)
    ).includes("elements"),
  );
  await page.type("dialog.confirm #confirm-reason", "that's the final sketch");
  await page.click("dialog.confirm .dlg-actions .btn-primary");
  const declined = await clearing;
  check(
    "the decline reaches the caller with the reason",
    declined?.error?.code === "DECLINED" &&
      declined.error.reason === "that's the final sketch",
  );
  const afterDecline = await scene("after the declined diagram.clear");
  check(
    "the drawing survived the decline",
    afterDecline?.count === sketched.count,
  );

  // 5. Everything the tools drew is in the room's own read.
  const snapshot = await invoke("kickoff.snapshot", {});
  check(
    "the room reports the pane's labels",
    (snapshot?.surfaces?.diagram?.labels ?? []).includes("Browser"),
  );
  check(
    "the room counts the drawing",
    (snapshot?.surfaces?.diagram?.count ?? 0) >= 7,
  );
  check(
    "the room names the machine agent that drew",
    (snapshot?.workers ?? []).includes("Puppeteer"),
  );
  check(
    "the room withholds diagram.export",
    (snapshot?.withheld ?? []).includes("diagram.export"),
  );

  // 6. The labels were painted with the editor's own fonts, and every one of
  //    them came from this origin rather than the package's fallback CDN.
  check(
    "the labels asked for the editor's fonts",
    out.fonts.some((url) => url.includes("/excalidraw/fonts/")),
  );
  check(
    "no font request left this origin",
    out.fonts.every(
      (url) => url.startsWith(BASE_URL) || url.startsWith("data:"),
    ),
  );

  // The mark on what the call drew comes off after a moment; the picture shows
  // the drawing as the person is left with it.
  await sleep(2000);
  await page.screenshot({ path: path.join(REPORTS, "kickoff-diagram.png") });
  await page.close();
} catch (error) {
  out.error = error && error.stack ? error.stack : String(error);
} finally {
  await browser.close().catch(() => {});
}

out.ok =
  out.error === undefined &&
  Object.values(out.checks).every(Boolean) &&
  out.consoleErrors.length === 0;
writeFileSync(
  path.join(REPORTS, "kickoff-diagram.json"),
  JSON.stringify(out, null, 1),
);
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);
