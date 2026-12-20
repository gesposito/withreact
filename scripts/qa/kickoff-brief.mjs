// The machine-agent proof for the Brief pane: a process outside the page reaches
// the open tab through DevTools, the way a coding agent in a terminal does, with
// Puppeteer's page.webmcp (Chrome 152+, the domain chrome-devtools-mcp builds
// on). It reads the brief, adds bullets under Risks, promotes a paragraph to a
// heading, selects a sentence in the page and rewrites just that, and asks to
// empty the document — where the person declines with a reason. Every result and
// the document's text after every step go into the transcript.
//
//   bun run dev                       # in one terminal
//   CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-brief.mjs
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

/** The sentence the person selects before asking for a rewrite. */
const SENTENCE = "Ship the new pricing page";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const out = {
  url: URL,
  browser: null,
  tools: [],
  events: [],
  calls: [],
  /** The document's text after every step, so the transcript shows what moved. */
  document: [],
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
  // The editor arrives as its own chunk, after the room has painted.
  await page.waitForSelector(".bf-doc", { timeout: 20_000 });
  await sleep(500);

  /** What the pane shows right now, as the person reads it. */
  const document = async (step) => {
    const text = await page.$eval(".bf-doc", (node) =>
      node.innerText.replace(/\n{2,}/g, "\n").trim(),
    );
    out.document.push({ step, text });
    return text;
  };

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

  out.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = out.tools.map((tool) => tool.name);
  for (const name of [
    "brief.get",
    "brief.insert",
    "brief.set_heading",
    "brief.clear",
  ]) {
    check(`lists ${name}`, names.includes(name));
  }
  check(
    "withholds brief.replace_selection until there is a selection",
    !names.includes("brief.replace_selection"),
  );

  await document("the sample launch");

  // 1. Read the brief.
  const first = await invoke("brief.get", {});
  check(
    "get reads the sample's four sections",
    ["Goal", "Audience", "Scope", "Risks"].every((heading) =>
      (first?.headings ?? []).some((entry) => entry.text === heading),
    ),
  );
  check(
    "get answers with a word count and no sign-off",
    typeof first?.words === "number" && first.signedOff === null,
  );

  // 2. Add the risks, under the heading that names them.
  const inserted = await invoke("brief.insert", {
    content:
      "- The pricing page slips past Thursday\n- Fonts blocked by the content policy",
    after_heading: "risks",
    as: "Puppeteer",
  });
  check(
    "insert reports one block after Risks",
    inserted?.ok === true &&
      inserted.blocks === 1 &&
      inserted.where === 'after "Risks"',
  );
  const afterInsert = await document("after brief.insert");
  check(
    "the bullets are under Risks",
    /Risks\n.*pricing page slips/s.test(afterInsert),
  );

  // 3. Add a line, then give it a section of its own.
  await invoke("brief.insert", { content: "Open questions", as: "Puppeteer" });
  const promoted = await invoke("brief.set_heading", {
    match: "Open questions",
    level: 2,
    as: "Puppeteer",
  });
  check(
    "set_heading promotes the paragraph",
    promoted?.ok === true &&
      promoted.block === "Open questions" &&
      promoted.level === 2,
  );
  const afterHeading = await document("after brief.set_heading");
  check(
    "the promoted block is in the document",
    afterHeading.includes("Open questions"),
  );

  // 4. The person selects a sentence; the scope follows their hand.
  await page.click(".bf-doc");
  await page.evaluate((sentence) => {
    const root = window.document.querySelector(".bf-doc");
    const target = [...root.querySelectorAll("p")].find((node) =>
      node.textContent.startsWith(sentence),
    );
    if (!target) return;
    const range = window.document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }, SENTENCE);
  await sleep(600);
  check(
    "replace_selection is offered while the selection is held",
    Boolean(toolNamed("brief.replace_selection")),
  );

  const rewritten = await invoke("brief.replace_selection", {
    text: "Ship the pricing page and its story by **Thursday**.",
    as: "Puppeteer",
  });
  check(
    "replace_selection reports what it replaced",
    rewritten?.ok === true && rewritten.replaced.startsWith(SENTENCE),
  );
  const afterRewrite = await document("after brief.replace_selection");
  check(
    "only the selected sentence changed",
    afterRewrite.includes("by Thursday.") &&
      afterRewrite.includes("Teams of five"),
  );

  // 5. Ask to empty the brief; the person declines in the page, with a reason.
  const clearing = (async () => {
    const tool = toolNamed("brief.clear");
    if (!tool) return null;
    const response = await tool.execute({ as: "Puppeteer" });
    const value = unwrap(response);
    out.calls.push({
      tool: "brief.clear",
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
    ).includes("words"),
  );
  await page.type("dialog.confirm #confirm-reason", "I'm mid-sentence");
  await page.click("dialog.confirm .dlg-actions .btn-primary");
  const declined = await clearing;
  check(
    "the decline reaches the caller with the reason",
    declined?.error?.code === "DECLINED" &&
      declined.error.reason === "I'm mid-sentence",
  );
  const afterDecline = await document("after the declined brief.clear");
  check("the document survived the decline", afterDecline === afterRewrite);

  // 6. Everything the tools wrote is in the room's own read.
  const snapshot = await invoke("kickoff.snapshot", {});
  check(
    "the room reports the pane's headings",
    (snapshot?.surfaces?.brief?.headings ?? []).some(
      (entry) => entry.text === "Open questions",
    ),
  );
  check(
    "the room names the machine agent that wrote",
    (snapshot?.workers ?? []).includes("Puppeteer"),
  );
  check(
    "the room withholds brief.export",
    (snapshot?.withheld ?? []).includes("brief.export"),
  );

  await page.screenshot({ path: path.join(REPORTS, "kickoff-brief.png") });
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
  path.join(REPORTS, "kickoff-brief.json"),
  JSON.stringify(out, null, 1),
);
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);
