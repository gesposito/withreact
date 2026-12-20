// The store's mount behaviour: the first client render matches the server,
// the stored tracker arrives after mount, changes are written back, and a
// visitor with nothing stored gets the build plan from the seed file.
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TrackerStoreProvider,
  useTracker,
  useTrackerDispatch,
} from "@/tracker/lib/store";
import {
  HUMAN,
  sampleTracker,
  serialize,
  STORAGE_KEY,
  type TrackerState,
} from "@/tracker/lib/tracker";

/** Every render of the tracker, so the first one can be told from what follows. */
let seen: Array<{ hydrated: boolean; count: number }> = [];

function Probe() {
  const state = useTracker();
  const dispatch = useTrackerDispatch();
  seen.push({ hydrated: state.hydrated, count: state.items.length });
  return (
    <div>
      <span data-testid="count">{state.items.length}</span>
      <span data-testid="titles">
        {state.items.map((item) => item.title).join(" | ")}
      </span>
      <button
        type="button"
        onClick={() =>
          dispatch({
            type: "create",
            title: "Filed by the person",
            by: HUMAN,
            now: 5,
          })
        }
      >
        File
      </button>
    </div>
  );
}

const mount = () =>
  render(
    <TrackerStoreProvider>
      <Probe />
    </TrackerStoreProvider>,
  );

/** Lets the seed's fetch and the hydrate it dispatches land. */
const settle = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

const seedTracker = (): TrackerState => {
  const seed = sampleTracker(1_700_000_000_000, "Chrome");
  return {
    ...seed,
    items: seed.items
      .slice(0, 2)
      .map((item, i) => ({ ...item, title: `Seed item ${i + 1}` })),
  };
};

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  seen = [];
  window.localStorage.clear();
  fetchMock = vi.fn(
    async () => new Response(serialize(seedTracker()), { status: 200 }),
  );
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("Requirement: Hydration after mount", () => {
  it("Scenario: Stored tracker appears after mount — the first render shows no queue and the next shows two items", async () => {
    const stored = seedTracker();
    window.localStorage.setItem(STORAGE_KEY, serialize(stored));
    mount();
    await settle();

    expect(seen[0]).toEqual({ hydrated: false, count: 0 });
    expect(seen.at(-1)).toEqual({ hydrated: true, count: 2 });
    expect(screen.getByTestId("count").textContent).toBe("2");
  });

  it("writes every later change back under the tracker's key", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      serialize({ ...seedTracker(), items: [] }),
    );
    mount();
    await settle();

    await act(async () => {
      screen.getByRole("button", { name: "File" }).click();
    });

    const written = window.localStorage.getItem(STORAGE_KEY);
    expect(written).not.toBeNull();
    expect(JSON.parse(written!).items).toHaveLength(1);
    expect(JSON.parse(written!).items[0].title).toBe("Filed by the person");
  });
});

describe("Requirement: Persistence is tolerant", () => {
  it("keeps working when localStorage refuses the write", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      serialize({ ...seedTracker(), items: [] }),
    );
    mount();
    await settle();
    const setItem = vi
      .spyOn(window.localStorage, "setItem")
      .mockImplementation(() => {
        throw new Error("quota");
      });

    await act(async () => {
      screen.getByRole("button", { name: "File" }).click();
    });

    expect(setItem).toHaveBeenCalled();
    expect(screen.getByTestId("count").textContent).toBe("1");
  });
});

describe("Requirement: First load imports the seed", () => {
  it("Scenario: Fresh visitor — the seed is fetched and the key is stored", async () => {
    mount();
    await settle();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/seed/handoff.json");
    expect(screen.getByTestId("titles").textContent).toBe(
      "Seed item 1 | Seed item 2",
    );
    expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it("Scenario: Returning visitor — a stored tracker is shown and the seed is not fetched", async () => {
    const stored = {
      ...seedTracker(),
      items: seedTracker().items.map((item) => ({ ...item, title: "Mine" })),
    };
    window.localStorage.setItem(STORAGE_KEY, serialize(stored));
    mount();
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("titles").textContent).toBe("Mine | Mine");
  });

  it("does not fetch the seed for an empty tracker the person left behind after a reset", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      serialize({ ...seedTracker(), items: [] }),
    );
    mount();
    await settle();

    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("count").textContent).toBe("0");
  });

  it("starts empty when the seed file is missing", async () => {
    fetchMock.mockResolvedValue(new Response("not found", { status: 404 }));
    mount();
    await settle();

    expect(seen.at(-1)).toEqual({ hydrated: true, count: 0 });
  });
});
