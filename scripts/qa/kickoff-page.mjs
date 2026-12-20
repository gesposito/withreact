// The machine-agent proof for the Page pane: a process outside the page reaches
// the open tab through DevTools, the way a coding agent in a terminal does, with
// Puppeteer's page.webmcp (Chrome 152+, the domain chrome-devtools-mcp builds
// on). It reads the sample page, adds Features, Pricing and a CTA, rewrites the
// hero, points the person at it, and asks to remove it — where the person
// declines with a reason. Then the person presses Publish, which no tool can,
// and the published copy is read back at /kickoff/published. Every result and the
// page after every step go into the transcript.
//
//   bun run dev                       # in one terminal
//   CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-page.mjs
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
const ROOM_URL = `${BASE_URL}/kickoff`;
const PUBLISHED_URL = `${BASE_URL}/kickoff/published`;
const PROFILE =
  process.env.QA_PROFILE_DIR ??
  path.join(process.cwd(), ".cache/qa-kickoff-profile");
const REPORTS =
  process.env.QA_REPORT_DIR ?? path.join(process.cwd(), "scripts/qa/reports");

/** The three sections the agent drafts under the sample launch's hero. */
const SECTIONS = [
  {
    type: "Features",
    props: {
      items: [
        {
          title: "One tool set",
          text: "Four editors, one page, every caller.",
        },
        {
          title: "Shared in the tab",
          text: "What an agent writes, the person sees.",
        },
      ],
    },
  },
  {
    type: "Pricing",
    props: {
      tiers: [
        { name: "Team", price: "$12", note: "per person, per month" },
        { name: "Company", price: "Talk to us", note: "for larger teams" },
      ],
    },
  },
  {
    type: "CTA",
    props: { label: "Read the brief", href: "#brief", note: "Two minutes." },
  },
];

/** What the agent rewrites the hero to. */
const HERO_TITLE = "Aurora ships on Thursday";
const HERO_LINE =
  "One week from kickoff to launch, drafted by the person and their agent together.";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const out = {
  url: ROOM_URL,
  publishedUrl: PUBLISHED_URL,
  browser: null,
  tools: [],
  events: [],
  calls: [],
  /** The page after every step, so the transcript shows what changed. */
  page: [],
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

  await page.goto(ROOM_URL, { waitUntil: "networkidle0", timeout: 90_000 });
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
  // The page builder arrives as its own chunk, after the room has painted.
  await page.waitForSelector(".pg .pg-publish button", { timeout: 30_000 });
  await page.waitForSelector('.pg [data-block="Hero-1"]', { timeout: 30_000 });
  await sleep(500);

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

  /** What is on the page right now, as the transcript records it. */
  const read = async (step) => {
    const value = await invoke("page.get", {});
    out.page.push({
      step,
      title: value?.title ?? null,
      published: value?.published ?? null,
      blocks: (value?.blocks ?? []).map((held) => ({
        id: held.id,
        index: held.index,
        type: held.type,
        by: held.by ?? null,
      })),
    });
    return value;
  };

  out.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = out.tools.map((tool) => tool.name);
  for (const name of [
    "page.get",
    "page.insert_block",
    "page.update_block",
    "page.focus_block",
    "page.remove_block",
  ]) {
    check(`lists ${name}`, names.includes(name));
  }
  check("withholds page.publish", !names.includes("page.publish"));
  // Chrome 152 hands back the two annotations it knows — `readOnly` and
  // `untrustedContent` — and drops the rest; that the destructive tool asks is
  // proved below by the dialog it opens rather than by a hint in this listing.
  const annotationsOf = (name) =>
    out.tools.find((tool) => tool.name === name)?.annotations ?? {};
  check(
    "marks the read read-only and untrusted, and the writers not",
    annotationsOf("page.get").readOnly === true &&
      annotationsOf("page.get").untrustedContent === true &&
      [
        "page.insert_block",
        "page.update_block",
        "page.focus_block",
        "page.remove_block",
      ].every((name) => annotationsOf(name).readOnly === false),
  );

  // 1. Read the page the sample launch opened on.
  const sample = await read("the sample launch");
  check(
    "the sample launch puts one hero on the page",
    (sample?.blocks ?? []).length === 1 && sample.blocks[0].type === "Hero",
  );
  check("nothing is published yet", sample?.published === null);
  check(
    "the read names the six types with their props",
    (sample?.blockTypes ?? []).map((entry) => entry.type).join(",") ===
      "Hero,Heading,Text,Features,Pricing,CTA",
  );

  // 2. Draft the sections under the hero, one call each.
  const inserted = [];
  for (const section of SECTIONS) {
    inserted.push(
      await invoke("page.insert_block", { ...section, as: "Puppeteer" }),
    );
  }
  check(
    "every insert answered with the id it minted",
    inserted.every(
      (result) => result?.ok === true && typeof result.id === "string",
    ),
  );
  check(
    "the ids carry the block's type and the pane's counter",
    inserted.map((result) => result?.id).join(",") ===
      "Features-2,Pricing-3,CTA-4",
  );
  check(
    "each block landed after the one before it",
    inserted.map((result) => result?.index).join(",") === "1,2,3",
  );

  const drafted = await read("after the three inserts");
  check(
    "the page holds the hero and the three sections",
    (drafted?.blocks ?? []).map((held) => held.type).join(",") ===
      "Hero,Features,Pricing,CTA",
  );
  check(
    "the sections are stamped with the machine agent that added them",
    (drafted?.blocks ?? []).slice(1).every((held) => held.by === "Puppeteer"),
  );
  check(
    "the hero the person started from carries no author",
    drafted?.blocks?.[0]?.by === undefined,
  );

  // 3. Rewrite the hero, keeping what the call does not name.
  const rewritten = await invoke("page.update_block", {
    id: "Hero-1",
    props: { title: HERO_TITLE, description: HERO_LINE },
    as: "Puppeteer",
  });
  check(
    "update answered with the block's id",
    rewritten?.ok === true && rewritten.id === "Hero-1",
  );
  const afterUpdate = await read("after the hero was rewritten");
  check(
    "the hero shows what the call wrote",
    (await page.$eval(".pg-hero-title", (node) => node.textContent)) ===
      HERO_TITLE,
  );
  check(
    "the page still holds four blocks",
    (afterUpdate?.blocks ?? []).length === 4,
  );

  // 4. Point the person at the hero: it is selected, and nothing on the page moves.
  const focused = await invoke("page.focus_block", { id: "Hero-1" });
  check(
    "focus answered with the index the hero sits at",
    focused?.ok === true && focused.index === 0,
  );
  const afterFocus = await read("after the hero was pointed at");
  check(
    "pointing changed nothing on the page",
    JSON.stringify(afterFocus?.blocks) === JSON.stringify(afterUpdate?.blocks),
  );
  check(
    "the hero's fields opened beside the page",
    (await page.$$(".pg [class*='PuckFields']")).length > 0,
  );

  // 5. Ask to remove the hero; the person declines in the page, with a reason.
  const removing = (async () => {
    const tool = toolNamed("page.remove_block");
    if (!tool) return null;
    const response = await tool.execute({ id: "Hero-1", as: "Puppeteer" });
    const value = unwrap(response);
    out.calls.push({
      tool: "page.remove_block",
      input: { id: "Hero-1", as: "Puppeteer" },
      status: response.status,
      result: value,
    });
    return value;
  })();
  await page.waitForSelector("dialog.confirm", { timeout: 15_000 });
  const detail = await page.$eval(
    "dialog.confirm .diff",
    (node) => node.textContent,
  );
  check(
    "the dialog says what the block is and what it holds",
    detail.includes("Hero") && detail.includes(HERO_TITLE),
  );
  await page.type("dialog.confirm #confirm-reason", "keep the hero");
  await page.click("dialog.confirm .dlg-actions .btn-primary");
  const declined = await removing;
  check(
    "the decline reaches the caller with the reason",
    declined?.error?.code === "DECLINED" &&
      declined.error.reason === "keep the hero",
  );
  const afterDecline = await read("after the declined removal");
  check(
    "the hero survived the decline",
    (afterDecline?.blocks ?? []).some((held) => held.id === "Hero-1"),
  );

  // 6. The room's own read carries the pane.
  const snapshot = await invoke("kickoff.snapshot", {});
  check(
    "the room reports the page's blocks",
    (snapshot?.surfaces?.page?.blocks ?? []).length === 4,
  );
  check(
    "the room reports the page as unpublished",
    snapshot?.surfaces?.page?.published === false,
  );
  check(
    "the room names the machine agent that wrote",
    (snapshot?.workers ?? []).includes("Puppeteer"),
  );
  check(
    "the room withholds page.publish",
    (snapshot?.withheld ?? []).includes("page.publish"),
  );

  // 7. Publishing is the person's press: a real click, on a control no tool has.
  check(
    "the pane says the control is withheld",
    (await page.$eval(".pg-lock", (node) => node.textContent)).includes(
      "withheld from agents",
    ),
  );
  await page.click(".pg .pg-publish button");
  await page.waitForSelector(".pg-stamp", { timeout: 15_000 });
  const published = await read("after the person published");
  check(
    "the pane stamps itself published",
    typeof published?.published?.at === "number",
  );
  check(
    "the pane header shows the stamp",
    (await page.$eval(".pg-stamp", (node) => node.textContent)) === "Published",
  );
  await page.screenshot({ path: path.join(REPORTS, "kickoff-page-pane.png") });

  // 8. The published copy, read back on its own route.
  await sleep(1200);
  await page.goto(PUBLISHED_URL, {
    waitUntil: "networkidle0",
    timeout: 90_000,
  });
  await page.waitForSelector(".pg-published .pg-page", { timeout: 30_000 });
  const printed = await page.$eval(".pg-published", (node) => node.textContent);
  check(
    "the published route draws the hero the agent rewrote",
    printed.includes(HERO_TITLE),
  );
  check(
    "the published route draws the sections the agent added",
    printed.includes("One tool set") && printed.includes("Read the brief"),
  );
  check(
    "the published route names the page and its stamp",
    printed.includes("Published"),
  );
  check(
    "the published route carries no editor",
    (await page.$$(".pg-published [class*='PuckHeader']")).length === 0,
  );
  await page.screenshot({ path: path.join(REPORTS, "kickoff-page.png") });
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
  path.join(REPORTS, "kickoff-page.json"),
  JSON.stringify(out, null, 1),
);
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);
