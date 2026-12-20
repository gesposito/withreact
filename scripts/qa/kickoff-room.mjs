// The machine-agent proof for /kickoff: a process outside the page reaches the
// open tab through DevTools, the way a coding agent in a terminal does, with
// Puppeteer's page.webmcp (Chrome 152+, the domain chrome-devtools-mcp builds
// on). It lists the room's tools, reads the whole room with kickoff.snapshot
// and points at a pane with kickoff.focus_pane, recording every page.webmcp
// event and both results.
//
//   bun run dev                       # in one terminal
//   CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-room.mjs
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
const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const URL = `${BASE_URL.replace(/\/$/, "")}/kickoff`;
const PROFILE =
  process.env.QA_PROFILE_DIR ??
  path.join(process.cwd(), ".cache/qa-kickoff-profile");
const REPORTS =
  process.env.QA_REPORT_DIR ?? path.join(process.cwd(), "scripts/qa/reports");

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const out = {
  url: URL,
  browser: null,
  tools: [],
  events: [],
  calls: [],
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
  await sleep(800);

  out.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = out.tools.map((tool) => tool.name);
  check("lists kickoff.snapshot", names.includes("kickoff.snapshot"));
  check("lists kickoff.focus_pane", names.includes("kickoff.focus_pane"));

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

  const invoke = async (name, input) => {
    const tool = webmcp.tools().find((entry) => entry.name === name);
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

  const snapshot = await invoke("kickoff.snapshot", {});
  check(
    "snapshot names the launch",
    typeof snapshot?.launch?.name === "string",
  );
  check("snapshot carries a revision", typeof snapshot?.revision === "number");
  check(
    "snapshot withholds kickoff.reset",
    Array.isArray(snapshot?.withheld) &&
      snapshot.withheld.includes("kickoff.reset"),
  );

  // Point at a pane: the first the room has, or the answer for a pane it has not.
  const panes = Object.keys(snapshot?.surfaces ?? {});
  const target = panes[0] ?? "brief";
  const focused = await invoke("kickoff.focus_pane", { surface: target });
  check(
    "focus_pane answers for the pane asked for",
    panes.length > 0
      ? focused?.ok === true && focused.surface === target
      : focused?.error?.code === "NOT_FOUND",
  );
  check(
    "focus_pane changed nothing",
    (await invoke("kickoff.snapshot", {}))?.revision === snapshot?.revision,
  );

  await page.screenshot({ path: path.join(REPORTS, "kickoff-room.png") });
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
  path.join(REPORTS, "kickoff-room.json"),
  JSON.stringify(out, null, 1),
);
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);
