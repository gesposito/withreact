// The other machine path: chrome-devtools-mcp, the MCP server a coding agent's
// terminal talks to, reaching the open tab. A Chrome for Testing is launched
// with a debugging port and Handoff opened in it with the sample loaded; then
// the server is spawned against that port and driven over stdio JSON-RPC by the
// small client below — initialize, tools/list, list_pages, select_page, then its
// WebMCP tools to list the page's own tools and call item.claim. The tracker is
// read back out of the same browser: the claim shows up as the caller's own
// chip in the workers strip, holding the item it took.
//
// The server's tool names are discovered from tools/list rather than hard-coded,
// because they have changed before.
//
//   bun run dev                     # in one terminal
//   bun run qa:mcp
//
// Environment: QA_URL, CHROME_FOR_TESTING_152/153, QA_DEBUG_PORT (a port the
// operating system hands out when it is unset), QA_MCP_PACKAGE (default
// chrome-devtools-mcp@latest), QA_REPORT_DIR. Exits 0 when every check passed,
// 1 otherwise; the transcript goes to stdout and to
// scripts/qa/reports/devtools-mcp-<version>.json.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import {
  attachConsole,
  BASE_URL,
  check,
  chromeVersionFrom,
  endRun,
  launchChrome,
  newReport,
  shotPath,
  sleep,
  waitForServer,
} from "./lib.mjs";

/** The name this caller signs its calls with: the client a coding agent reaches the tab through. */
const MACHINE = "chrome-devtools-mcp";

/** The item the caller takes; the sample leaves t4 in the inbox, held by nobody. */
const ITEM = "t4";

/**
 * The port Chrome listens for DevTools clients on, and the port the MCP server
 * is pointed at. It is one the operating system hands out, so a run reaches the
 * browser it launched rather than whatever else on the machine — the ChatGPT
 * desktop app, another driver — happens to hold a fixed port. A run that has to
 * be reachable at a known port sets QA_DEBUG_PORT.
 */
const DEBUG_PORT = process.env.QA_DEBUG_PORT
  ? Number(process.env.QA_DEBUG_PORT)
  : await freePort();

/** The MCP server, run the way a coding agent's config runs it. */
const MCP_PACKAGE = process.env.QA_MCP_PACKAGE ?? "chrome-devtools-mcp@latest";

const version = chromeVersionFrom();
const URL = `${BASE_URL}/handoff`;

await waitForServer(URL);

const { browser, chrome, puppeteerVersion } = await launchChrome({
  version,
  fresh: true,
  args: [`--remote-debugging-port=${DEBUG_PORT}`],
});
const report = newReport({
  script: "devtools-mcp",
  url: URL,
  chrome,
  puppeteer: puppeteerVersion,
});
report.chrome.debugPort = DEBUG_PORT;
report.browser = await browser.version();
report.mcp = { package: MCP_PACKAGE, server: null, tools: [], webmcpTools: [] };
report.steps = [];

let server = null;
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  attachConsole(page, report);

  // The tracker with the sample on it: an empty stored queue, then the person's click.
  await page.goto(URL, { waitUntil: "networkidle0", timeout: 90_000 });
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
  const sampleButton = await page.evaluateHandle(() =>
    [...document.querySelectorAll(".tk-empty .actions button")].find(
      (button) => button.textContent.trim() === "Load sample",
    ),
  );
  await sampleButton.asElement().click();
  await page.waitForSelector("article.tk-item", { timeout: 15_000 });
  await sleep(500);

  // ---- the MCP server over stdio ----
  server = spawn(
    "bunx",
    [
      MCP_PACKAGE,
      "--browserUrl",
      `http://127.0.0.1:${DEBUG_PORT}`,
      "--categoryExperimentalWebmcp",
    ],
    {
      stdio: ["pipe", "pipe", "pipe"],
      // CI turns the server's usage statistics off; nothing here is reported anywhere.
      env: { ...process.env, CI: "1" },
    },
  );
  server.stderr.on("data", (chunk) => {
    const line = String(chunk).trim();
    if (line !== "") console.error("[mcp]", line.slice(0, 300));
  });

  let buffer = "";
  const pending = new Map();
  server.stdout.on("data", (chunk) => {
    buffer += String(chunk);
    let newline;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (line === "") continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        // Anything the server writes that is not a JSON-RPC frame is its own logging.
        continue;
      }
      if (message.id !== undefined && pending.has(message.id)) {
        pending.get(message.id)(message);
        pending.delete(message.id);
      }
    }
  });

  let nextId = 1;
  const request = (method, params, timeoutMs = 120_000) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(
          new Error(
            `${method} timed out after ${Math.round(timeoutMs / 1000)} s`,
          ),
        );
      }, timeoutMs);
      pending.set(id, (message) => {
        clearTimeout(timer);
        resolve(message);
      });
      server.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
      );
    });
  const notify = (method, params) =>
    server.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", method, params })}\n`,
    );

  /** The text of a tool result, which is how this server answers. */
  const textOf = (message) =>
    (message.result?.content ?? [])
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n");

  /** One call recorded as a step of the run. */
  const step = async (name, args) => {
    const message = await request("tools/call", { name, arguments: args });
    const text = textOf(message);
    report.steps.push({
      name,
      arguments: args,
      error: message.error ?? null,
      isError: message.result?.isError ?? false,
      text: text.slice(0, 1500),
    });
    return { message, text };
  };

  const initialized = await request("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "withreact-qa", version: "0" },
  });
  report.mcp.server =
    initialized.result?.serverInfo ?? initialized.error ?? null;
  notify("notifications/initialized", {});
  check(
    report,
    "the MCP server answered initialize",
    Boolean(initialized.result?.serverInfo),
  );

  const listed = await request("tools/list", {});
  const offered = listed.result?.tools ?? [];
  report.mcp.tools = offered.map((tool) => tool.name);
  report.mcp.webmcpTools = offered
    .filter(
      (tool) =>
        /webmcp/i.test(tool.name) || /webmcp/i.test(tool.description ?? ""),
    )
    .map((tool) => ({
      name: tool.name,
      description: (tool.description ?? "").slice(0, 300),
      inputSchema: tool.inputSchema,
    }));
  check(
    report,
    "tools/list carries the page tools the server drives Chrome with",
    report.mcp.tools.includes("list_pages"),
  );
  check(
    report,
    "the experimental WebMCP category is offered",
    report.mcp.webmcpTools.length >= 2,
  );

  // The page the site is open in, as the server numbers its pages. The URL is
  // compared whole, so another tab of the same origin — a Kickoff room left
  // open in the same browser — cannot stand in for the tracker.
  const wanted = withoutTrailingSlash(URL);
  const pages = await step("list_pages", {});
  const pageLine =
    pages.text.split("\n").find((line) => {
      const found = line.match(/https?:\/\/[^\s"'<>)\]]+/)?.[0];
      return found !== undefined && withoutTrailingSlash(found) === wanted;
    }) ?? "";
  const pageId =
    (pageLine.match(/\b(?:pageId|id)\b\D{0,3}([\w-]+)/i) ??
      pageLine.match(/^\s*(\d+)\b/))?.[1] ?? null;
  report.mcp.pageId = pageId;
  report.mcp.pageLine = pageLine.slice(0, 300);
  check(
    report,
    "list_pages finds the tab the tracker is open in",
    pageLine !== "" && pageId !== null,
  );

  const withPage = (schema, args) =>
    schema?.properties?.pageId && pageId !== null
      ? { ...args, pageId: numeric(pageId) }
      : args;
  if (pageId !== null) {
    const selectSchema = offered.find(
      (tool) => tool.name === "select_page",
    )?.inputSchema;
    const selected = await step(
      "select_page",
      withPage(selectSchema ?? { properties: { pageId: {} } }, {}),
    );
    check(
      report,
      "select_page points the server at that tab",
      selected.message.result?.isError !== true,
    );
  }

  // The server's own names for listing and calling a page's WebMCP tools.
  const lister = report.mcp.webmcpTools.find(
    (tool) =>
      /list|get/i.test(tool.name) && !/call|invoke|execute/i.test(tool.name),
  );
  const caller = report.mcp.webmcpTools.find((tool) =>
    /call|invoke|execute/i.test(tool.name),
  );
  check(
    report,
    "the server offers a tool that lists the page's WebMCP tools",
    lister !== undefined,
  );
  check(
    report,
    "the server offers a tool that calls one of them",
    caller !== undefined,
  );

  if (lister !== undefined) {
    const tools = await step(lister.name, withPage(lister.inputSchema, {}));
    check(
      report,
      "the page's own tools reach the MCP client",
      tools.text.includes("item.claim") &&
        tools.text.includes("tracker.snapshot"),
    );
  }

  if (caller !== undefined) {
    const args = {};
    // The property naming the tool takes "item.claim"; the one carrying the
    // arguments takes the input, as an object or as JSON, whichever it asks for.
    const input = { id: ITEM, as: MACHINE };
    for (const [key, definition] of Object.entries(
      caller.inputSchema?.properties ?? {},
    )) {
      if (/tool|name/i.test(key) && definition.type === "string")
        args[key] = "item.claim";
      else if (/arg|input|param/i.test(key))
        args[key] =
          definition.type === "string" ? JSON.stringify(input) : input;
    }
    const claimed = await step(caller.name, withPage(caller.inputSchema, args));
    check(
      report,
      "the claim went through the MCP client and came back",
      claimed.message.result?.isError !== true &&
        claimed.text.includes(MACHINE),
    );
  }

  await sleep(500);
  report.dom.chip = await page.evaluate((name) => {
    const chip = [...document.querySelectorAll(".tk-worker.is-machine")].find(
      (node) =>
        node.querySelector(".tk-worker-name")?.textContent?.trim() === name,
    );
    return chip === undefined
      ? null
      : {
          name,
          count: Number(
            chip.querySelector(".tk-worker-count")?.textContent?.trim() ?? NaN,
          ),
          title: chip.title,
        };
  }, MACHINE);
  report.dom.card = await page.evaluate((wanted) => {
    const card = [...document.querySelectorAll("article.tk-item")].find(
      (node) =>
        node.querySelector("code.tk-id")?.textContent?.trim() === wanted,
    );
    const actor = card?.querySelector(".tk-actor");
    return card === undefined
      ? null
      : {
          status: card.querySelector(".tk-status")?.textContent?.trim() ?? null,
          assignee: [...(actor?.childNodes ?? [])]
            .filter((node) => node.nodeType === 3)
            .map((node) => node.textContent)
            .join("")
            .trim(),
          assigneeKind:
            [...(actor?.classList ?? [])]
              .find((name) => name.startsWith("is-"))
              ?.slice(3) ?? null,
        };
  }, ITEM);
  check(
    report,
    "the workers strip shows the MCP client holding the one item it claimed",
    report.dom.chip?.count === 1,
  );
  check(
    report,
    "the card names the MCP client as the machine that holds it",
    report.dom.card?.assignee === MACHINE &&
      report.dom.card.assigneeKind === "machine",
  );

  await page.screenshot({ path: shotPath(report, "01-claimed") });
  await page.close();
} catch (error) {
  report.error = error && error.stack ? error.stack : String(error);
} finally {
  if (server !== null) {
    try {
      server.kill("SIGTERM");
    } catch {
      // The server is gone already.
    }
  }
  await browser.close().catch(() => {});
}

endRun(report);

/** A page id the server takes back as it gave it: a number when it numbers its pages, the string otherwise. */
function numeric(value) {
  return /^\d+$/.test(value) ? Number(value) : value;
}

/** A URL with one trailing slash off, so the tracker's two spellings of its own address compare equal. */
function withoutTrailingSlash(value) {
  return value.replace(/\/$/, "");
}

/** A port nothing holds: a server on port 0, the port the operating system assigned read back, then closed. */
function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}
