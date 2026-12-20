// The whole tracker page: the panel's catalog as an agent reads it, the
// activity drawer's rows, the label on the confirm control of the tool that
// asks, and the dialog that guards replacing the queue with the build plan.
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
} from "model-context/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ARM_DELAY_MS } from "@/components/ConfirmDialog";
import { Providers } from "@/app/providers";
import Home from "@/app/handoff/page";
import {
  EMPTY_TRACKER,
  HUMAN,
  reduce,
  sampleTracker,
  serialize,
  STORAGE_KEY,
  type TrackerState,
} from "@/tracker/lib/tracker";

const pathname = vi.hoisted(() => ({ value: "/handoff" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

const NOW = 1_700_000_000_000;

let fake: FakeModelContext;
let uninstall: (() => void) | undefined;
let fetchMock: ReturnType<typeof vi.fn>;

const sample = (): TrackerState => ({
  ...sampleTracker(NOW, "Chrome"),
  hydrated: true,
});

/** The build plan the page fetches: two items, so a replacement is visible. */
function seedFile(): TrackerState {
  let state: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
  state = reduce(state, {
    type: "create",
    title: "packages / core-registry",
    app: "/handoff",
    by: HUMAN,
    now: NOW,
  });
  state = reduce(state, {
    type: "create",
    title: "withreact / kickoff-room",
    app: "/kickoff",
    by: HUMAN,
    now: NOW,
  });
  return state;
}

async function mountPage(tracker: TrackerState): Promise<void> {
  window.localStorage.setItem(STORAGE_KEY, serialize(tracker));
  await act(async () => {
    render(
      <Providers>
        <Home />
      </Providers>,
    );
    await fake.settle();
  });
}

/** What the agent panel is showing, text and all; it renders into its own shadow root. */
const panelText = (): string => {
  const host = document.querySelector("rmc-agent-panel");
  return host?.shadowRoot?.textContent ?? host?.textContent ?? "";
};

beforeEach(() => {
  pathname.value = "/handoff";
  window.localStorage.clear();
  fake = createFakeModelContext({ preset: "chrome152" });
  uninstall = fake.install();
  fetchMock = vi.fn(
    async () => new Response(serialize(seedFile()), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  uninstall?.();
  uninstall = undefined;
  vi.unstubAllGlobals();
  window.localStorage.clear();
  for (const host of [...document.querySelectorAll("rmc-agent-panel")])
    host.remove();
});

describe("Requirement: Panel catalog for the tracker", () => {
  it("Scenario: Scope tag — the review rows are live with their count while blocked shows its reason", async () => {
    await mountPage(sample());
    const text = panelText();

    expect(text).toContain("core");
    expect(text).toContain("review · when something is in review");
    expect(text).toContain("blocked · when something is blocked");
    expect(text).toContain("1 in review");
    expect(text).toContain("1 blocked");
  });

  it("lists the withheld tools with the reason each stays the person's", async () => {
    await mountPage(sample());
    const text = panelText();

    expect(text).toContain("item.close");
    expect(text).toContain("closing stays human");
    expect(text).toContain("tracker.load_seed");
    expect(text).toContain("seeding stays human");
  });

  it("shows a scope's reason while it is off", async () => {
    let quiet: TrackerState = { ...EMPTY_TRACKER, hydrated: true };
    quiet = reduce(quiet, {
      type: "create",
      title: "Nothing in review",
      by: HUMAN,
      now: NOW,
    });
    await mountPage(quiet);
    const text = panelText();

    expect(text).toContain("nothing in review");
    expect(text).toContain("nothing blocked");
  });
});

describe("Requirement: Confirmation labels", () => {
  it("Scenario: Archive dialog — the confirm control reads Archive done items", async () => {
    await mountPage(sample());

    const settled = fake.executeTool("tracker.archive_done", {});
    await act(async () => {
      await fake.settle();
    });
    await screen.findByText(/^Archive 1 done item\?$/);

    const confirm = screen.getByRole("button", {
      name: "Archive done items",
    }) as HTMLButtonElement;
    expect(confirm).toBeDefined();
    await waitFor(() => expect(confirm.disabled).toBe(false), {
      timeout: ARM_DELAY_MS * 8,
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await act(async () => {
      await settled;
      await fake.settle();
    });
  });
});

describe("Requirement: Activity drawer for the tracker", () => {
  it("Scenario: Claim row — the row shows t4 and as Claude Code", async () => {
    await mountPage(sample());
    expect(screen.getByText(/No calls yet\./)).toBeDefined();

    await act(async () => {
      await fake.executeTool("item.claim", { id: "t4", as: "Claude Code" });
      await fake.settle();
    });

    const row = document.querySelector(".call")!;
    expect(row.textContent).toContain("t4");
    expect(row.textContent).toContain("as Claude Code");
    expect(row.textContent).toContain("item.");
    // The drawer names the ids the call touched; the tracker's formatter leaves that to it.
    expect(row.textContent?.match(/touched/g)).toHaveLength(1);
  });
});

describe("Requirement: Load the build plan stays human", () => {
  it("Scenario: Replace with confirmation — the queue shows the seeded items and the revision increased", async () => {
    await mountPage(sample());
    const before = 1;

    fireEvent.click(screen.getByRole("button", { name: "Tracker menu" }));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Load the build plan" }),
    );

    expect(
      screen.getByText(/^Replace 8 items with the build plan\? No undo$/),
    ).toBeDefined();
    expect(
      (document.querySelector("dialog.tk-replace") as HTMLDialogElement).open,
    ).toBe(true);
    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", {
          name: "Load the build plan",
          hidden: false,
        }),
      );
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(screen.getByLabelText(/packages \/ core-registry/)).toBeDefined(),
    );
    expect(screen.queryByText("Fix the flaky checkout e2e test")).toBeNull();
    expect(fetchMock).toHaveBeenCalled();
    expect(
      Number(
        document
          .querySelector(".tk-queue-rev")
          ?.textContent?.replace(/\D/g, ""),
      ),
    ).toBeGreaterThan(before);
  });

  it("keeps the queue when the person declines the replacement", async () => {
    await mountPage(sample());

    fireEvent.click(screen.getByRole("button", { name: "Tracker menu" }));
    fireEvent.click(
      screen.getByRole("menuitem", { name: "Load the build plan" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Keep what is here" }));

    expect(
      (document.querySelector("dialog.tk-replace") as HTMLDialogElement).open,
    ).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByLabelText(/Fix the flaky checkout e2e test/),
    ).toBeDefined();
  });

  it("loads it without asking when the queue is empty", async () => {
    await mountPage({ ...EMPTY_TRACKER, hydrated: true });

    fireEvent.click(
      screen.getByRole("button", { name: "Load the build plan" }),
    );

    await waitFor(() =>
      expect(screen.getByLabelText(/packages \/ core-registry/)).toBeDefined(),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
