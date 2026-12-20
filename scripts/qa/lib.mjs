// The harness the QA drivers share: it resolves a Chrome for Testing build,
// launches it with WebMCP on, waits for the site, and gives a run two ways to
// reach the page's tools — the DevTools side (`page.webmcp`, the domain
// chrome-devtools-mcp builds on, which is how a machine agent reaches an open
// tab) and the in-page side (the INSTRUMENT snippet below, which wraps
// `document.modelContext` so a flow that needs a real click in the page can
// call a tool and answer its dialog). Each run collects one transcript and
// writes it to scripts/qa/reports/, exiting non-zero when a named check failed.
//
// A driver is then a list of steps:
//
//   import { check, finish, invoke, launchChrome, newReport, waitForServer, writeReport } from "./lib.mjs";
//
// The browser is resolved in this order: the CHROME_FOR_TESTING_<version>
// environment variable, then the build pinned below under .cache/chrome, which
// is downloaded on first use.
//
//   node scripts/qa/lib.mjs --self-test   # launches the pinned 152 and reports its version
//
// Environment:
//   QA_URL                  where the site is served (default http://localhost:3000; BASE_URL is read too)
//   CHROME_FOR_TESTING_152  a Chrome 152 binary to use instead of the pinned build
//   CHROME_FOR_TESTING_153  the same for 153
//   QA_CHROME_DIR           where builds are downloaded (default .cache/chrome)
//   QA_PROFILE_DIR          the browser profile a run opens with (default .cache/qa-profile-<version>)
//   QA_REPORT_DIR           where transcripts and screenshots are written (default scripts/qa/reports)
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/**
 * The Chrome for Testing builds the drivers run on, pinned so a report names
 * the browser it ran against. A newer build is a one-line change here.
 */
export const CHROME_BUILDS = { 152: "152.0.7977.64", 153: "153.0.8010.12" };

/** The versions a `--chrome` flag or QA_CHROME may name. */
export const CHROME_VERSIONS = Object.keys(CHROME_BUILDS).map(Number);

/** Where the site under test is served. */
export const BASE_URL = (
  process.env.QA_URL ??
  process.env.BASE_URL ??
  "http://localhost:3000"
).replace(/\/$/, "");

/** Where downloaded browsers live; git-ignored. */
export const CHROME_DIR =
  process.env.QA_CHROME_DIR ?? path.join(process.cwd(), ".cache/chrome");

/** Where transcripts and screenshots are written; git-ignored. */
export const REPORT_DIR =
  process.env.QA_REPORT_DIR ?? path.join(process.cwd(), "scripts/qa/reports");

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** React's hydration complaints, which a driver counts rather than treats as an error. */
const HYDRATION_RE =
  /hydrat|did not match|Minified React error #(418|419|420|421|422|423|424|425)|Text content does not match|Expected server HTML/i;

/** Every argument the harness itself understands beside `--chrome`. */
const KNOWN_ARGS = new Set(["--self-test"]);

/**
 * The version a `--chrome 153` or `--chrome=153` argument or QA_CHROME names,
 * 152 by default. A flag it cannot read is an error rather than the default,
 * because a run that silently took 152 would write its report under 152's name
 * and read as the other build having been walked.
 */
export function chromeVersionFrom(argv = process.argv.slice(2)) {
  const needsVersion = () =>
    new Error(
      `--chrome names the build to run: ${CHROME_VERSIONS.join(" or ")}.`,
    );
  let raw = process.env.QA_CHROME;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--chrome") {
      raw = argv[index + 1];
      index += 1;
      if (raw === undefined || raw.startsWith("-")) throw needsVersion();
    } else if (arg.startsWith("--chrome=")) {
      raw = arg.slice("--chrome=".length);
      if (raw === "") throw needsVersion();
    } else if (arg.startsWith("-") && !KNOWN_ARGS.has(arg)) {
      throw new Error(
        `Unknown argument ${arg}; this harness takes --chrome ${CHROME_VERSIONS.join(" | ")} and --self-test.`,
      );
    }
  }
  const version = Number(raw ?? 152);
  if (!CHROME_VERSIONS.includes(version)) {
    throw new Error(
      `Unknown Chrome version ${raw}; this harness pins ${CHROME_VERSIONS.join(" and ")}.`,
    );
  }
  return version;
}

/** The command that puts a build under .cache/chrome by hand, named in every resolution failure. */
const installCommand = (buildId) =>
  `bunx @puppeteer/browsers install chrome@${buildId} --path ${path.relative(process.cwd(), CHROME_DIR)}`;

/**
 * The Chrome for Testing binary for a version: the CHROME_FOR_TESTING_<version>
 * environment variable if it is set, else the pinned build under .cache/chrome,
 * downloaded when it is not there yet.
 */
export async function resolveChrome(version, { download = true } = {}) {
  const fromEnv = process.env[`CHROME_FOR_TESTING_${version}`] ?? "";
  if (fromEnv !== "")
    return { executablePath: fromEnv, version, buildId: null, source: "env" };

  const buildId = CHROME_BUILDS[version];
  if (buildId === undefined)
    throw new Error(
      `No Chrome build pinned for ${version}; this harness pins ${CHROME_VERSIONS.join(" and ")}.`,
    );

  let browsers;
  try {
    browsers = await import("@puppeteer/browsers");
  } catch {
    throw new Error(
      `@puppeteer/browsers is not installed: bun add -d @puppeteer/browsers, or set CHROME_FOR_TESTING_${version}.`,
    );
  }
  const platform = browsers.detectBrowserPlatform();
  if (platform === undefined)
    throw new Error(
      `No Chrome for Testing build for this platform; set CHROME_FOR_TESTING_${version} to a local binary.`,
    );
  const options = {
    browser: browsers.Browser.CHROME,
    buildId,
    cacheDir: CHROME_DIR,
    platform,
  };
  const executablePath = browsers.computeExecutablePath(options);
  if (existsSync(executablePath))
    return { executablePath, version, buildId, source: "cache" };
  if (!download)
    throw new Error(
      `Chrome ${buildId} is not in ${CHROME_DIR}: ${installCommand(buildId)}`,
    );

  console.error(
    `[qa] downloading Chrome for Testing ${buildId} into ${path.relative(process.cwd(), CHROME_DIR)}`,
  );
  try {
    await browsers.install({ ...options, downloadProgressCallback: "default" });
  } catch (error) {
    throw new Error(
      `Could not download Chrome ${buildId} (${String(error)}). Run it by hand: ${installCommand(buildId)}`,
    );
  }
  return { executablePath, version, buildId, source: "downloaded" };
}

/**
 * A Chrome for Testing with WebMCP on. `fresh` empties the profile first, which
 * is how a run sees the site the way a first visitor does.
 */
export async function launchChrome({
  version = 152,
  profile,
  windowSize = "1440,900",
  args = [],
  fresh = false,
} = {}) {
  const chrome = await resolveChrome(version);
  let puppeteer;
  try {
    puppeteer = (await import("puppeteer-core")).default;
  } catch {
    throw new Error(
      "puppeteer-core is not installed: bun add -d puppeteer-core",
    );
  }
  const userDataDir =
    profile ??
    process.env.QA_PROFILE_DIR ??
    path.join(process.cwd(), `.cache/qa-profile-${version}`);
  if (fresh) rmSync(userDataDir, { recursive: true, force: true });
  const browser = await puppeteer.launch({
    executablePath: chrome.executablePath,
    headless: "new",
    args: [
      "--enable-features=WebMCP",
      "--no-first-run",
      "--no-default-browser-check",
      "--hide-scrollbars",
      `--window-size=${windowSize}`,
      ...args,
    ],
    userDataDir,
  });
  const puppeteerVersion = (
    await import("puppeteer-core/package.json", { with: { type: "json" } })
  ).default.version;
  return { browser, chrome, puppeteerVersion, userDataDir };
}

/** Waits until the site answers, so the same driver runs against `next dev`, `next start` and a deployment. */
export async function waitForServer(url = BASE_URL, timeoutMs = 60_000) {
  const deadline = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url, { method: "HEAD" });
      if (response.ok) return response;
      last = `${response.status} ${response.statusText}`;
    } catch (error) {
      last = String(error);
    }
    await sleep(300);
  }
  throw new Error(
    `No server at ${url} after ${Math.round(timeoutMs / 1000)} s (${last}); start one with bun run dev.`,
  );
}

// ---- the in-page side ------------------------------------------------------

/**
 * Installed before any page script: it wraps registerTool on the native
 * ModelContext and counts toolchange events, then exposes the page's own
 * getTools/executeTool as `window.__qaTools`, `__qaToolMeta` and `__qaCall`.
 * The page's library still sees an EventTarget, so it detects the native client
 * as it would without the wrapper. A flow whose tool opens a dialog is driven
 * from here: the call runs inside the page while the driver clicks the answer.
 *
 * Releases are not counted here: react-model-context ends a registration by
 * aborting the signal it passed to registerTool rather than by calling
 * unregisterTool, so the DevTools-side `toolsremoved` events of `captureEvents`
 * are a run's record of what the page gave back.
 */
export const INSTRUMENT = `(() => {
  const qa = { registered: [], toolChanges: 0, toolChangeAt: [], noModelContext: false };
  window.__qa = qa;
  const mc = document.modelContext;
  if (!mc) { qa.noModelContext = true; return; }
  const holder = Object.prototype.hasOwnProperty.call(mc, 'registerTool') ? mc : Object.getPrototypeOf(mc);
  const origRegister = holder.registerTool;
  holder.registerTool = function (...args) {
    qa.registered.push({ name: args[0] && args[0].name, at: Math.round(performance.now()) });
    return origRegister.apply(this, args);
  };
  mc.addEventListener('toolchange', () => { qa.toolChanges += 1; qa.toolChangeAt.push(Math.round(performance.now())); });
  const unwrap = (raw) => {
    let value = raw;
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch {} }
    if (value && Array.isArray(value.content) && value.content[0] && typeof value.content[0].text === 'string') {
      try { return JSON.parse(value.content[0].text); } catch { return value.content[0].text; }
    }
    return value;
  };
  window.__qaTools = async () => (await Promise.resolve(mc.getTools())).map((tool) => tool.name);
  window.__qaToolMeta = async (name) => {
    const tool = (await Promise.resolve(mc.getTools())).find((entry) => entry.name === name);
    return tool ? { name: tool.name, description: tool.description, annotations: tool.annotations ?? null, inputSchema: tool.inputSchema ?? null } : null;
  };
  window.__qaCall = async (name, args) => {
    const tools = await Promise.resolve(mc.getTools());
    const tool = tools.find((entry) => entry.name === name);
    if (!tool) return { ok: false, missing: true, ms: 0, error: 'tool not listed: ' + name, listed: tools.map((entry) => entry.name) };
    const started = performance.now();
    try {
      const raw = await mc.executeTool(tool, JSON.stringify(args));
      return { ok: true, ms: Math.round(performance.now() - started), result: unwrap(raw) };
    } catch (error) {
      return { ok: false, ms: Math.round(performance.now() - started), error: (error && error.name) + ': ' + (error && error.message) };
    }
  };
})();`;

/** Puts INSTRUMENT in front of every document the page loads; call it before the first goto. */
export const instrument = (page) => page.evaluateOnNewDocument(INSTRUMENT);

/** The tool names the page itself lists, as `document.modelContext` reports them. */
export const pageTools = (page) => page.evaluate(() => window.__qaTools());

/** One tool's descriptor as the page holds it: description, annotations and input schema. */
export const pageToolMeta = (page, name) =>
  page.evaluate((tool) => window.__qaToolMeta(tool), name);

/** What INSTRUMENT counted: the registrations and the toolchange events the native client fired for them. */
export const pageCounters = (page) => page.evaluate(() => window.__qa);

/**
 * The change budget as the panel shows it: tool-set changes coalesced the way a
 * ChatGPT-style host counts them, which is not the raw `toolchange` event the
 * native client fires per registration. It is read out of <AgentPanel>'s open
 * shadow root — the same "Tool-set changes this session" row docs/qa/chatgpt-desktop.md
 * has a person read by eye — and is null on a page without the panel, so a
 * check on it fails rather than passing on a missing number.
 */
export const panelBudget = (page) =>
  page.evaluate(() => {
    const root = document.querySelector("rmc-agent-panel")?.shadowRoot;
    const used = /^(\d+) of (\d+) tool-set changes used$/.exec(
      root?.querySelector(".rmc-segs")?.getAttribute("aria-label") ?? "",
    );
    if (used === null) return null;
    const warn = /warn at (\d+)/.exec(
      root?.querySelector(".rmc-budget .rmc-caption")?.textContent ?? "",
    );
    return {
      changes: Number(used[1]),
      limit: Number(used[2]),
      warnAt: warn === null ? null : Number(warn[1]),
    };
  });

/**
 * Calls a tool from inside the page and records it, answering with the tool's
 * result. This is the path for a flow the person takes part in: the promise
 * stays open while the driver clicks the dialog the tool put up, so `await` it
 * after the click rather than before.
 */
export function pageCall(report, page, name, input) {
  return page
    .evaluate((tool, args) => window.__qaCall(tool, args), name, input)
    .then((answer) => {
      report.calls.push({
        tool: name,
        input,
        via: "page",
        ms: answer?.ms ?? null,
        missing: answer?.missing ?? false,
        result: answer?.result ?? null,
        error: answer?.error ?? null,
      });
      return answer?.result ?? null;
    });
}

// ---- the DevTools side -----------------------------------------------------

/** Records every page.webmcp event of a run: what was added, removed, invoked and answered. */
export function captureEvents(webmcp, report, startedAt = Date.now()) {
  const at = () => Date.now() - startedAt;
  const record = (type) => (event) =>
    report.events.push({
      at: at(),
      type,
      tools: event.tools?.map((tool) => tool.name),
      tool: event.tool?.name ?? event.call?.tool?.name ?? null,
      status: event.status ?? null,
    });
  webmcp.on("toolsadded", record("toolsadded"));
  webmcp.on("toolsremoved", record("toolsremoved"));
  webmcp.on("toolinvoked", record("toolinvoked"));
  webmcp.on("toolresponded", record("toolresponded"));
}

/** A tool result as data: the JSON string Chrome hands back, or the MCP content block inside it. */
export function unwrap(response) {
  let value = response?.output;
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
}

/** The tool the DevTools side lists under `name`, or undefined. */
export const toolNamed = (webmcp, name) =>
  webmcp.tools().find((tool) => tool.name === name);

/**
 * Calls a tool over the DevTools domain — the machine-agent path — and records
 * the call. A tool the page does not list is recorded as missing and answers null.
 */
export async function invoke(report, webmcp, name, input) {
  const tool = toolNamed(webmcp, name);
  if (tool === undefined) {
    report.calls.push({ tool: name, input, via: "devtools", missing: true });
    return null;
  }
  const started = Date.now();
  const response = await tool.execute(input);
  const result = unwrap(response);
  report.calls.push({
    tool: name,
    input,
    via: "devtools",
    ms: Date.now() - started,
    status: response.status,
    errorText: response.errorText ?? null,
    result,
  });
  return result;
}

// ---- the transcript --------------------------------------------------------

/** The run's transcript, written to scripts/qa/reports/<script>-<version>.json when it ends. */
export function newReport({ script, url, chrome, puppeteer }) {
  return {
    script,
    url,
    chrome:
      chrome === undefined
        ? null
        : {
            version: chrome.version,
            buildId: chrome.buildId,
            source: chrome.source,
          },
    browser: null,
    puppeteer: puppeteer ?? null,
    toolsAtLoad: [],
    tools: [],
    calls: [],
    events: [],
    dom: {},
    checks: {},
    consoleErrors: [],
    hydrationWarnings: 0,
    issues: [],
    ok: false,
  };
}

/** Records a named assertion; a failed one also lands in `issues` so a reader sees what broke. */
export function check(report, name, passed, where = report.script) {
  report.checks[name] = Boolean(passed);
  if (!passed) report.issues.push({ severity: "fail", what: name, where });
  return Boolean(passed);
}

/** Notes something a reader should look at that is not a failed assertion. */
export const note = (report, severity, what, where = report.script) =>
  report.issues.push({ severity, what, where });

/** Console errors and page errors of a run; React's hydration complaints are counted, not collected. */
export function attachConsole(page, report) {
  page.on("console", (message) => {
    const text = message.text();
    // React logs a hydration mismatch at error level; it is counted here and
    // left out of consoleErrors, which is what `finish` fails a run on.
    if (HYDRATION_RE.test(text)) {
      report.hydrationWarnings += 1;
      return;
    }
    if (message.type() === "error")
      report.consoleErrors.push(text.slice(0, 400));
  });
  page.on("pageerror", (error) =>
    report.consoleErrors.push(`pageerror: ${String(error).slice(0, 400)}`),
  );
}

/** Where a screenshot of this run goes, next to its transcript. */
export function shotPath(report, name) {
  mkdirSync(REPORT_DIR, { recursive: true });
  return path.join(
    REPORT_DIR,
    `${report.script}-${report.chrome?.version ?? "na"}-${name}.png`,
  );
}

/** The run passed when it threw nothing, every named check held, and the page logged no error. */
export function finish(report) {
  report.ok =
    report.error === undefined &&
    Object.values(report.checks).every(Boolean) &&
    report.consoleErrors.length === 0;
  if (report.consoleErrors.length > 0)
    note(
      report,
      "fail",
      `the page logged ${report.consoleErrors.length} console error(s)`,
    );
  if (report.hydrationWarnings > 0)
    note(
      report,
      "warn",
      `the page logged ${report.hydrationWarnings} hydration warning(s)`,
    );
  return report.ok;
}

/** Writes the transcript beside the run's screenshots and answers where it went. */
export function writeReport(report) {
  mkdirSync(REPORT_DIR, { recursive: true });
  const file = path.join(
    REPORT_DIR,
    `${report.script}-${report.chrome?.version ?? "na"}.json`,
  );
  writeFileSync(file, JSON.stringify(report, null, 1));
  return file;
}

/**
 * The end of every driver: the transcript to stdout and to its file, and the
 * exit code `bun run qa:all` reads.
 */
export function endRun(report) {
  finish(report);
  const file = writeReport(report);
  console.log(JSON.stringify(report, null, 1));
  console.error(
    `[qa] ${report.script}: ${report.ok ? "ok" : "FAILED"} → ${path.relative(process.cwd(), file)}`,
  );
  process.exit(report.ok ? 0 : 1);
}

// ---- self-test -------------------------------------------------------------

/** `node scripts/qa/lib.mjs --self-test`: resolves and launches a build, and reports what it got. */
async function selfTest(version) {
  const { browser, chrome, puppeteerVersion } = await launchChrome({
    version,
    profile: path.join(process.cwd(), `.cache/qa-self-test-${version}`),
    fresh: true,
  });
  try {
    const page = await browser.newPage();
    await page.goto("about:blank");
    const userAgent = await browser.userAgent();
    console.log(
      JSON.stringify(
        {
          ok: true,
          asked: version,
          browser: await browser.version(),
          buildId: chrome.buildId,
          source: chrome.source,
          puppeteer: puppeteerVersion,
          userAgent,
          url: page.url(),
        },
        null,
        1,
      ),
    );
    await page.close();
  } finally {
    await browser.close().catch(() => {});
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.argv.includes("--self-test")) {
    await selfTest(chromeVersionFrom());
  } else {
    console.error(
      "scripts/qa/lib.mjs is the harness the drivers import; run it with --self-test to check the browser.",
    );
    process.exit(2);
  }
}
