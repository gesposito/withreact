// The queue and its cards: the lanes, the folded done lane, the composer, the
// buttons a card offers, the glow after a call, the link to an app and the
// per-app chips in the head.
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Queue } from "@/tracker/components/Queue";
import {
  EMPTY_TRACKER,
  findItem,
  HUMAN,
  reduce,
  type Actor,
  type TrackerState,
} from "@/tracker/lib/tracker";
import { mountTracker, run, type TrackerHarness } from "./harness";

const NOW = 1_700_000_000_000;
const agent: Actor = { kind: "agent", name: "ChatGPT" };

/** One item per lane, so the queue shows all six. */
function lanes(): TrackerState {
  let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
  const add = (title: string) => {
    state = reduce(state, { type: "create", title, by: HUMAN, now: NOW });
  };
  add("Yours in progress"); // t1
  add("In review"); // t2
  add("Blocked on the DBA"); // t3
  add("Waiting in the inbox"); // t4
  add("Approved and ready"); // t5
  add("Finished last week"); // t6
  state = reduce(state, { type: "claim", id: "t1", by: HUMAN, now: NOW });
  state = reduce(state, { type: "claim", id: "t2", by: agent, now: NOW });
  state = reduce(state, {
    type: "request-review",
    id: "t2",
    summary: "ready",
    by: agent,
    now: NOW,
  });
  state = reduce(state, {
    type: "block",
    id: "t3",
    reason: "Waiting on the DBA",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, { type: "claim", id: "t5", by: agent, now: NOW });
  state = reduce(state, {
    type: "request-review",
    id: "t5",
    summary: "done",
    by: agent,
    now: NOW,
  });
  state = reduce(state, { type: "approve", id: "t5", by: HUMAN, now: NOW });
  state = reduce(state, { type: "close", id: "t6", by: HUMAN, now: NOW });
  return state;
}

/** Four items linked to /kickoff, three of them open, plus one linked elsewhere. */
function linked(): TrackerState {
  let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
  const add = (title: string, app: string) => {
    state = reduce(state, { type: "create", title, app, by: HUMAN, now: NOW });
  };
  add("Lay out the room", "/kickoff"); // t1
  add("Wire the panes", "/kickoff"); // t2
  add("Attribution list", "/kickoff"); // t3
  add("First pass at the room", "/kickoff"); // t4
  add("Seed the tracker", "/handoff"); // t5
  state = reduce(state, { type: "close", id: "t4", by: HUMAN, now: NOW });
  return state;
}

const cards = (): HTMLElement[] => screen.queryAllByRole("article");
const cardTitles = (): string[] =>
  cards().map(
    (card) => card.querySelector(".tk-item-title")?.textContent ?? "",
  );
const laneNames = (): string[] =>
  [...document.querySelectorAll(".tk-lane")].map(
    (lane) => lane.getAttribute("aria-label") ?? "",
  );
const buttonsOn = (label: string): string[] => {
  const card = screen.getByLabelText(label);
  return [...card.querySelectorAll(".tk-actions button")].map(
    (button) => button.textContent ?? "",
  );
};

let harness: TrackerHarness;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: Queue in lanes", () => {
  it("lists the lanes in display order with a count each and the open/done/rev summary", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });

    expect(laneNames()).toEqual([
      "In progress",
      "In review",
      "Blocked",
      "Inbox",
      "Approved",
      "Done",
    ]);
    expect(screen.getByText(/5 open · 1 done/)).toBeDefined();
    expect(screen.getByText(/rev \d+/)).toBeDefined();
  });

  it("Scenario: Done lane folded — the count shows and the cards only after the person unfolds it", async () => {
    let tracker = lanes();
    tracker = reduce(tracker, {
      type: "create",
      title: "Also finished",
      by: HUMAN,
      now: NOW,
    });
    tracker = reduce(tracker, { type: "close", id: "t7", by: HUMAN, now: NOW });
    harness = await mountTracker({ tracker, children: <Queue /> });

    const doneLane = document.querySelector(".tk-lane.is-done")!;
    expect(doneLane.querySelector(".tk-lane-count")?.textContent).toBe("2");
    expect(cardTitles()).not.toContain("Finished last week");

    fireEvent.click(
      screen.getByRole("button", { expanded: false, name: /Done/ }),
    );
    expect(cardTitles()).toContain("Finished last week");
    expect(cardTitles()).toContain("Also finished");
  });

  it("Scenario: Nothing open — the done lane draws its cards without being asked", async () => {
    let tracker: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
    tracker = reduce(tracker, {
      type: "create",
      title: "Finished last week",
      by: HUMAN,
      now: NOW,
    });
    tracker = reduce(tracker, { type: "close", id: "t1", by: HUMAN, now: NOW });
    harness = await mountTracker({ tracker, children: <Queue /> });

    expect(screen.getByText(/0 open · 1 done/)).toBeDefined();
    expect(cardTitles()).toContain("Finished last week");

    fireEvent.click(
      screen.getByRole("button", { expanded: true, name: /Done/ }),
    );
    expect(cardTitles()).not.toContain("Finished last week");
  });

  it("Scenario: Open work folds the lane again — filing an item folds a lane unfolded on its own", async () => {
    let tracker: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
    tracker = reduce(tracker, {
      type: "create",
      title: "Finished last week",
      by: HUMAN,
      now: NOW,
    });
    tracker = reduce(tracker, { type: "close", id: "t1", by: HUMAN, now: NOW });
    harness = await mountTracker({ tracker, children: <Queue /> });
    expect(cardTitles()).toContain("Finished last week");

    fireEvent.click(screen.getByRole("button", { name: "+ New item" }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Fix the build" },
    });
    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add to inbox" }));
    });

    expect(cardTitles()).toContain("Fix the build");
    expect(cardTitles()).not.toContain("Finished last week");
    expect(
      screen.getByRole("button", { expanded: false, name: /Done/ }),
    ).toBeDefined();
  });

  it("Scenario: Composer files as the human — a P1 inbox item created by You", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });

    fireEvent.click(screen.getByRole("button", { name: "+ New item" }));
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Fix the build" },
    });
    fireEvent.change(screen.getByLabelText("Priority"), {
      target: { value: "1" },
    });
    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Add to inbox" }));
    });

    const filed = harness
      .state()
      .items.find((item) => item.title === "Fix the build")!;
    expect(filed.status).toBe("inbox");
    expect(filed.priority).toBe(1);
    expect(filed.createdBy).toEqual(HUMAN);
  });
});

describe("Requirement: Card buttons are the allowed transitions", () => {
  it("Scenario: Buttons on a blocked item — Note and Unblock, and not Claim, Request review or Close", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });

    const buttons = buttonsOn("t3 · Blocked on the DBA");
    expect(buttons).toContain("Note");
    expect(buttons).toContain("Unblock");
    expect(buttons).not.toContain("Claim");
    expect(buttons).not.toContain("Request review");
    // Close needs an item that is inbox, in progress, in review or approved, so
    // a blocked card is unblocked first.
    expect(buttons).not.toContain("Close");
  });

  it("offers release and request review only on the person's own item", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });

    expect(buttonsOn("t1 · Yours in progress")).toEqual(
      expect.arrayContaining(["Release", "Request review"]),
    );
    expect(buttonsOn("t2 · In review")).not.toContain("Request review");
  });

  it("Scenario: Close only on the card — the item is done with a Closed note by You and no tool ran", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });

    const card = screen.getByLabelText("t5 · Approved and ready");
    await run(async () => {
      fireEvent.click(
        [...card.querySelectorAll("button")].find(
          (button) => button.textContent === "Close",
        )!,
      );
    });

    const closed = findItem(harness.state(), "t5")!;
    expect(closed.status).toBe("done");
    expect(closed.notes.at(-1)?.text).toBe("Closed");
    expect(closed.notes.at(-1)?.by).toEqual(HUMAN);
    expect(harness.fake.calls.execute.map((call) => call.name)).not.toContain(
      "item.close",
    );
    expect(harness.pageToolNames()).not.toContain("item.close");
  });

  it("opens an inline field for an action that needs a text, and Escape closes it", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });
    const card = screen.getByLabelText("t1 · Yours in progress");

    fireEvent.click(
      [...card.querySelectorAll("button")].find(
        (button) => button.textContent === "Note",
      )!,
    );
    const field = screen.getByLabelText("Note");
    await run(async () => {
      fireEvent.change(field, { target: { value: "Reproduced on CI" } });
      fireEvent.submit(field.closest("form")!);
    });
    expect(findItem(harness.state(), "t1")?.notes.at(-1)?.text).toBe(
      "Reproduced on CI",
    );

    fireEvent.click(
      [...card.querySelectorAll("button")].find(
        (button) => button.textContent === "Note",
      )!,
    );
    fireEvent.keyDown(screen.getByLabelText("Note"), { key: "Escape" });
    expect(screen.queryByLabelText("Note")).toBeNull();
  });
});

describe("Requirement: Touched items glow", () => {
  it("Scenario: Glow after a call — the card carries the marker and loses it after the glow time", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });

    await run(() =>
      harness.call("item.progress", { id: "t4", text: "Looked at it" }),
    );

    const card = screen.getByLabelText("t4 · Waiting in the inbox");
    expect(card.querySelector("[data-touched]")).not.toBeNull();

    await waitFor(
      () =>
        expect(
          screen
            .getByLabelText("t4 · Waiting in the inbox")
            .querySelector("[data-touched]"),
        ).toBeNull(),
      {
        timeout: 5000,
      },
    );
  });
});

describe("Requirement: Card renders the link", () => {
  it("Scenario: Link label — Kickoff · Page with the route as its href", async () => {
    let tracker = linked();
    tracker = reduce(tracker, {
      type: "link",
      id: "t2",
      app: "/kickoff#page",
      by: HUMAN,
      now: NOW,
    });
    harness = await mountTracker({ tracker, children: <Queue /> });

    const link = screen.getByRole("link", {
      name: "Kickoff · Page",
    }) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/kickoff#page");
    expect(link.getAttribute("target")).toBeNull();
    expect(
      screen.getAllByRole("link", { name: "Kickoff" }).length,
    ).toBeGreaterThan(0);
  });

  it("Scenario: The tracker's own route — an item linked to /handoff reads Handoff", async () => {
    harness = await mountTracker({ tracker: linked(), children: <Queue /> });

    const link = screen.getByRole("link", {
      name: "Handoff",
    }) as HTMLAnchorElement;
    expect(link.getAttribute("href")).toBe("/handoff");
    expect(link.getAttribute("target")).toBeNull();
  });

  it("shows nothing on an item without a link", async () => {
    harness = await mountTracker({ tracker: lanes(), children: <Queue /> });

    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});

describe("Requirement: Progress by app", () => {
  it("Scenario: App chip — Kickoff 3 open · 1 done, and pressing it lists only those four", async () => {
    harness = await mountTracker({ tracker: linked(), children: <Queue /> });

    const chip = screen.getByRole("button", {
      name: /^Kickoff 3 open · 1 done$/,
    });
    expect(chip).toBeDefined();
    expect(cardTitles()).toContain("Seed the tracker");

    fireEvent.click(chip);

    expect(cardTitles()).not.toContain("Seed the tracker");
    expect(cardTitles()).toHaveLength(3);
    fireEvent.click(
      screen.getByRole("button", { expanded: false, name: /Done/ }),
    );
    expect(cardTitles()).toHaveLength(4);
    expect(cardTitles()).toContain("First pass at the room");
  });

  it("presses again to leave the filter", async () => {
    harness = await mountTracker({ tracker: linked(), children: <Queue /> });
    const chip = screen.getByRole("button", {
      name: /^Kickoff 3 open · 1 done$/,
    });

    fireEvent.click(chip);
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(chip);

    expect(chip.getAttribute("aria-pressed")).toBe("false");
    expect(cardTitles()).toContain("Seed the tracker");
  });
});
