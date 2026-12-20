// The machine-agent proof for the Plan pane: a process outside the page reaches
// the open tab through DevTools, the way a coding agent in a terminal does, with
// Puppeteer's page.webmcp (Chrome 152+, the domain chrome-devtools-mcp builds
// on). It reads the launch week, asks for a free window on Thursday, books the
// launch review in it, is refused a booking on top of another event, moves the
// review to Friday, and then the person drags it back with the mouse — which the
// next read shows. It asks to take the standup off the week, where the person
// declines with a reason; then the review form is filled and the person presses
// Schedule, which no tool can. Every result and the week after every step go
// into the transcript.
//
//   bun run dev                       # in one terminal
//   CHROME_FOR_TESTING_152="/path/to/chrome" node scripts/qa/kickoff-plan.mjs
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
const PROFILE =
  process.env.QA_PROFILE_DIR ??
  path.join(process.cwd(), ".cache/qa-kickoff-profile");
const REPORTS =
  process.env.QA_REPORT_DIR ?? path.join(process.cwd(), "scripts/qa/reports");

/** What the agent books through the tools. */
const REVIEW = "Launch review";

/** What the agent leaves in the review form for the person to press Schedule on. */
const FORM_FILL = { title: "Go / no-go", day: "Wednesday", time: "16:30" };

/** How long a call on the declarative form is given before the run moves on. */
const FORM_WAIT_MS = 8_000;

/** Day offsets from the week's Monday, as the fixtures name them. */
const MONDAY = 0;
const WEDNESDAY = 2;
const THURSDAY = 3;
const FRIDAY = 4;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const pad = (value) => String(value).padStart(2, "0");

/** The Monday 00:00 of the week this run happens in; the pane anchors on the same one. */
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

const out = {
  url: ROOM_URL,
  browser: null,
  tools: [],
  events: [],
  calls: [],
  /** The descriptor this client made of the pane's declarative form, or null when it made none. */
  declarativeForm: null,
  /** Whether the client filled the form's fields itself. */
  formFilledByClient: null,
  /** The week after every step, so the transcript shows what changed. */
  week: [],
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
    "--window-size=1440,1200",
  ],
  userDataDir: PROFILE,
});
out.browser = await browser.version();

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 1200, deviceScaleFactor: 1 });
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
  // The calendar arrives as its own chunk, after the room has painted.
  await page.waitForSelector(".pl .rbc-time-view", { timeout: 30_000 });
  await page.waitForSelector(".pl .pl-event", { timeout: 30_000 });
  await page.waitForSelector("form[toolname='plan.schedule_review']", {
    timeout: 30_000,
  });
  // The Plan is the fourth pane; the drag below needs it on screen.
  await page.$eval('[data-surface="plan"]', (node) =>
    node.scrollIntoView({ block: "center" }),
  );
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

  /** What the calendar draws right now, as the person reads it. */
  const drawn = () =>
    page.$$eval(".pl .pl-event", (nodes) =>
      nodes.map((node) => ({
        text: (node.textContent ?? "").trim(),
        agents: node.classList.contains("is-agents"),
      })),
    );

  /** What is on the week right now, as the transcript records it. */
  const read = async (step) => {
    const value = await invoke("plan.get", {});
    out.week.push({
      step,
      range: value?.range ?? null,
      events: (value?.events ?? []).map((held) => ({
        id: held.id,
        title: held.title,
        start: held.start,
        weekday: held.weekday,
        by: held.by ?? null,
      })),
      drawn: await drawn(),
    });
    return value;
  };

  out.tools = webmcp.tools().map((tool) => ({
    name: tool.name,
    annotations: tool.annotations ?? null,
  }));
  const names = out.tools.map((tool) => tool.name);
  for (const name of [
    "plan.get",
    "plan.find_free_slot",
    "plan.add_event",
    "plan.move_event",
    "plan.delete_event",
  ]) {
    check(`lists ${name}`, names.includes(name));
  }
  check("withholds plan.send_invites", !names.includes("plan.send_invites"));
  check("withholds plan.clear_week", !names.includes("plan.clear_week"));
  // Chrome 152 hands back the two annotations it knows — `readOnly` and
  // `untrustedContent` — and drops the rest; that the destructive tool asks is
  // proved below by the dialog it opens rather than by a hint in this listing.
  const annotationsOf = (name) =>
    out.tools.find((tool) => tool.name === name)?.annotations ?? {};
  check(
    "marks the two reads read-only, the read of the week untrusted, and the writers not",
    annotationsOf("plan.get").readOnly === true &&
      annotationsOf("plan.get").untrustedContent === true &&
      annotationsOf("plan.find_free_slot").readOnly === true &&
      ["plan.add_event", "plan.move_event", "plan.delete_event"].every(
        (name) => annotationsOf(name).readOnly === false,
      ),
  );

  // 1. Read the week the sample launch opened on.
  const sample = await read("the sample launch");
  check(
    "the sample launch puts three events on the week",
    (sample?.events ?? []).map((held) => held.title).join(",") ===
      "Standup,Roadmap planning,Ship review",
  );
  check(
    "the read names the week the person is looking at",
    sample?.range?.start === when(MONDAY, 0),
  );
  check(
    "the read names the working hours and the browser's zone",
    sample?.workingHours?.start === "09:00" &&
      typeof sample?.timezone === "string",
  );
  check(
    "the read says what this page never does",
    (sample?.withheld ?? []).join(",") === "plan.send_invites,plan.clear_week",
  );
  check("the calendar draws all three", (await drawn()).length === 3);

  // 2. Ask for a free window on Thursday: nothing is booked, so the day is open.
  const free = await invoke("plan.find_free_slot", {
    durationMinutes: 45,
    from: when(THURSDAY, 0),
    days: 1,
  });
  check(
    "find_free_slot answers with windows in working hours",
    free?.ok === true && free.count >= 1,
  );
  check(
    "the first window opens the working day",
    free?.slots?.[0]?.start === when(THURSDAY, 9) &&
      free.slots[0].weekday === "Thursday",
  );

  // 3. Book the review in that window, as the machine agent.
  const added = await invoke("plan.add_event", {
    title: REVIEW,
    start: when(THURSDAY, 15),
    durationMinutes: 45,
    as: "Puppeteer",
  });
  check(
    "add_event answered with the event it minted",
    added?.ok === true && typeof added.event?.id === "string",
  );
  check(
    "the review runs Thursday 15:00 to 15:45",
    added?.event?.start === when(THURSDAY, 15) &&
      added.event.end === when(THURSDAY, 15, 45) &&
      added.event.weekday === "Thursday",
  );
  check(
    "the review is stamped with the machine agent that booked it",
    added?.event?.by === "Puppeteer",
  );
  check(
    "nothing was already in that window",
    (added?.overlapping ?? []).length === 0,
  );
  const afterAdd = await read("after the review was booked");
  check(
    "the calendar draws the review",
    (await drawn()).some((event) => event.text.includes(REVIEW)),
  );
  check(
    "the review is drawn as the agent's",
    (await drawn()).some(
      (event) => event.text.includes(REVIEW) && event.agents,
    ),
  );
  check(
    "the week now holds four events",
    (afterAdd?.events ?? []).length === 4,
  );

  // 4. A booking on top of another event is refused, with what it collided with.
  const clash = await invoke("plan.add_event", {
    title: "Second review",
    start: when(WEDNESDAY, 12),
    durationMinutes: 60,
    as: "Puppeteer",
  });
  check(
    "the clash was refused as a conflict",
    clash?.ok === false && clash.error?.code === "CONFLICT",
  );
  check(
    "the refusal lists what the time is already taken by",
    (clash?.conflicts ?? []).map((held) => held.title).join(",") ===
      "Roadmap planning",
  );
  const afterClash = await read("after the refused booking");
  check(
    "nothing was added by the refused call",
    (afterClash?.events ?? []).length === 4,
  );

  // 5. Move the review to Friday; it keeps the length it had.
  const reviewId = added?.event?.id;
  const moved = await invoke("plan.move_event", {
    id: reviewId,
    start: when(FRIDAY, 11),
    as: "Puppeteer",
  });
  check(
    "move_event kept the review's length",
    moved?.ok === true && moved.event?.durationMinutes === 45,
  );
  check(
    "the review is on Friday at 11:00",
    moved?.event?.start === when(FRIDAY, 11) &&
      moved.event.weekday === "Friday",
  );
  check(
    "the result carries where it stood before",
    moved?.previous?.start === when(THURSDAY, 15),
  );
  await read("after the agent moved it to Friday");

  // 6. The person drags it back with the mouse: a real gesture in the page.
  await page.$eval('[data-surface="plan"]', (node) =>
    node.scrollIntoView({ block: "center" }),
  );
  await page.evaluate((title) => {
    const held = [...document.querySelectorAll(".pl .pl-event")].find((node) =>
      (node.textContent ?? "").includes(title),
    );
    held?.scrollIntoView({ block: "center" });
  }, REVIEW);
  await sleep(300);
  const geometry = await page.evaluate((title) => {
    const held = [...document.querySelectorAll(".pl .pl-event")].find((node) =>
      (node.textContent ?? "").includes(title),
    );
    const columns = [
      ...document.querySelectorAll(".pl .rbc-time-content .rbc-day-slot"),
    ];
    if (!held || columns.length < 5) return null;
    const event = held.getBoundingClientRect();
    const target = columns[3].getBoundingClientRect();
    return {
      from: {
        x: event.left + event.width / 2,
        y: event.top + Math.min(12, event.height / 2),
      },
      to: {
        x: target.left + target.width / 2,
        y: event.top + Math.min(12, event.height / 2),
      },
    };
  }, REVIEW);
  check("the review is on screen to drag", geometry !== null);

  if (geometry) {
    await page.mouse.move(geometry.from.x, geometry.from.y);
    await page.mouse.down();
    // Past the click tolerance first, then across to Thursday's column.
    await page.mouse.move(geometry.from.x + 12, geometry.from.y, { steps: 4 });
    await page.mouse.move(geometry.to.x, geometry.to.y, { steps: 20 });
    await page.mouse.up();
    await sleep(600);
  }
  const afterDrag = await read("after the person dragged it");
  const dragged = (afterDrag?.events ?? []).find(
    (held) => held.id === reviewId,
  );
  check(
    "the drag put the review back on Thursday",
    dragged?.weekday === "Thursday",
  );
  check("the drag kept it the agent's", dragged?.by === "Puppeteer");
  check(
    "the drag changed no other event",
    (afterDrag?.events ?? []).length === 4,
  );

  // 7. Ask to take the standup off the week; the person declines in the page, with a reason.
  const standup = (afterDrag?.events ?? []).find(
    (held) => held.title === "Standup",
  );
  const deleting = (async () => {
    const tool = toolNamed("plan.delete_event");
    if (!tool) return null;
    const input = { id: standup?.id, as: "Puppeteer" };
    const response = await tool.execute(input);
    const value = unwrap(response);
    out.calls.push({
      tool: "plan.delete_event",
      input,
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
    "the dialog says what the event is and when it runs",
    detail.includes("Standup") && detail.includes("Monday"),
  );
  await page.type(
    "dialog.confirm #confirm-reason",
    "we still need the standup",
  );
  await page.click("dialog.confirm .dlg-actions .btn-primary");
  const declined = await deleting;
  check(
    "the decline reaches the caller with the reason",
    declined?.error?.code === "DECLINED" &&
      declined.error.reason === "we still need the standup",
  );
  const afterDecline = await read("after the declined removal");
  check(
    "the standup survived the decline",
    (afterDecline?.events ?? []).some((held) => held.title === "Standup"),
  );

  // 8. The review form: an agent fills it, the person presses Schedule.
  //
  // Chrome 152 registers a `toolname` form as a tool of the page. A call on it
  // fills the fields and then stays open until a submit reaches the form, and
  // Chrome marks that submit as the agent's — so the first press answers the
  // agent's call with { filled: true } and books nothing, and the person's own
  // press, with no call open, is the one that books. A client that registers no
  // such tool is filled the way a person would fill it, and one press books.
  const formTool = toolNamed("plan.schedule_review");
  out.declarativeForm =
    formTool === undefined
      ? null
      : {
          inputSchema: formTool.inputSchema ?? null,
          annotations: formTool.annotations ?? null,
        };

  const fieldsOf = () =>
    page.$eval("form[toolname='plan.schedule_review']", (form) => ({
      title: form.querySelector(".pl-title").value,
      day: form.querySelector(".pl-day").value,
      time: form.querySelector(".pl-time").value,
    }));

  const press = async () => {
    await page.click("form[toolname='plan.schedule_review'] .pl-book");
    await sleep(600);
  };

  /** The call the client left open on the form, if it made one. */
  let filling = null;
  if (formTool) {
    filling = formTool.execute(FORM_FILL).then((response) => unwrap(response));
    // The fields are filled before the call settles; the press below settles it.
    await page
      .waitForFunction(
        (want) => {
          const form = document.querySelector(
            "form[toolname='plan.schedule_review']",
          );
          return (
            form?.querySelector(".pl-title")?.value === want.title &&
            form?.querySelector(".pl-day")?.value === want.day
          );
        },
        { timeout: FORM_WAIT_MS },
        FORM_FILL,
      )
      .catch(() => {
        // A client that lists the form but fills nothing is filled by hand below.
      });
  }

  let filled = await fieldsOf();
  out.formFilledByClient =
    filled.title === FORM_FILL.title &&
    filled.day === FORM_FILL.day &&
    filled.time === FORM_FILL.time;
  if (!out.formFilledByClient) {
    // The fallback an agent takes on a client that registers no declarative form.
    await page.$eval(
      "form[toolname='plan.schedule_review'] .pl-title",
      (node) => {
        node.value = "";
      },
    );
    await page.type(
      "form[toolname='plan.schedule_review'] .pl-title",
      FORM_FILL.title,
    );
    await page.select(
      "form[toolname='plan.schedule_review'] .pl-day",
      FORM_FILL.day,
    );
    await page.$eval(
      "form[toolname='plan.schedule_review'] .pl-time",
      (node, value) => {
        node.value = value;
        node.dispatchEvent(new Event("input", { bubbles: true }));
        node.dispatchEvent(new Event("change", { bubbles: true }));
      },
      FORM_FILL.time,
    );
    filled = await fieldsOf();
  }
  check(
    "the fields hold what the agent filled in before the press",
    filled.title === FORM_FILL.title &&
      filled.day === FORM_FILL.day &&
      filled.time === FORM_FILL.time,
  );
  const beforePress = await read("with the form filled, before the press");
  check(
    "nothing was booked by the fill alone",
    (beforePress?.events ?? []).length === 4,
  );

  // The press that answers the agent's own call books nothing.
  if (filling) {
    await press();
    const answer = await Promise.race([
      filling,
      sleep(FORM_WAIT_MS).then(() => ({ timedOut: true })),
    ]);
    out.calls.push({
      tool: "plan.schedule_review",
      input: FORM_FILL,
      result: answer,
    });
    check(
      "the agent's own submit answered that it only filled",
      answer?.ok === true && answer.filled === true,
    );
    const afterAgentSubmit = await read("after the agent's own submit");
    check(
      "the agent's submit booked nothing",
      (afterAgentSubmit?.events ?? []).length === 4,
    );
  }

  // The person's press, with no call open: this is the one that books.
  await press();
  const afterPress = await read("after the person pressed Schedule");
  const booked = (afterPress?.events ?? []).find(
    (held) => held.title === FORM_FILL.title,
  );
  check("the press booked the review", booked !== undefined);
  // The read leaves `by` off an event the person made themselves.
  check(
    "the person's booking carries no agent's name",
    booked !== undefined && booked.by === undefined,
  );
  check(
    "the press booked it on the day the form held",
    booked?.start === when(WEDNESDAY, 16, 30),
  );

  // 9. The room's own read carries the pane.
  const snapshot = await invoke("kickoff.snapshot", {});
  check(
    "the room reports the week's events",
    (snapshot?.surfaces?.plan?.events ?? []).length === 5,
  );
  check(
    "the room names the machine agent that wrote",
    (snapshot?.workers ?? []).includes("Puppeteer"),
  );
  check(
    "the room names the person that pressed Schedule",
    (snapshot?.workers ?? []).includes("You"),
  );
  check(
    "the room withholds inviting and clearing",
    (snapshot?.withheld ?? []).includes("plan.send_invites") &&
      (snapshot?.withheld ?? []).includes("plan.clear_week"),
  );

  await page.$eval('[data-surface="plan"]', (node) =>
    node.scrollIntoView({ block: "center" }),
  );
  await sleep(200);
  await page.screenshot({ path: path.join(REPORTS, "kickoff-plan.png") });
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
  path.join(REPORTS, "kickoff-plan.json"),
  JSON.stringify(out, null, 1),
);
console.log(JSON.stringify(out, null, 1));
process.exit(out.ok ? 0 : 1);
