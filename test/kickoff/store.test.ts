// The room store: what a change does to the revision, what the sample launch
// puts in the room, what goes into `kickoff:v1` and comes back out of it, what
// happens to a value written by another version, and which of a stored room's
// fields a page holding one editor writes.
import { describe, expect, it } from "vitest";
import {
  deserialize,
  EMPTY_ROOM,
  isEmptyRoom,
  lastEdit,
  MAX_EDITS,
  reduce,
  SAMPLE_LAUNCH_NAME,
  serialize,
  STORAGE_KEY,
  workersOf,
  type EditRecord,
  type RoomState,
  type SurfaceId,
} from "@/kickoff/lib/room";
import {
  createRoomStore,
  createStoredMark,
  freshenOnReturn,
  persist,
  type RoomStore,
  type StoredMark,
} from "@/kickoff/lib/store";

const NOW = 1_700_000_000_000;

const hydrated = (state: RoomState = EMPTY_ROOM): RoomState => ({
  ...state,
  hydrated: true,
});

const edit = (
  surface: EditRecord["surface"],
  by: string,
  summary: string,
): EditRecord => ({
  at: NOW,
  surface,
  by,
  summary,
});

/** The samples the registered surfaces hand the room when the person loads the sample launch. */
const SAMPLES = {
  brief: { headings: ["Why", "Who", "How", "When"] },
  diagram: { elements: [] },
  page: { blocks: [{ id: "b1", type: "Hero" }] },
};

/** A storage that holds values for the length of a test. */
function memoryStorage(): Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
> & { size(): number } {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
    size: () => entries.size,
  };
}

/** Lets a debounced write with no delay land. */
const settle = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

describe("Requirement: The empty room offers the sample launch", () => {
  it("Scenario: Sample launch — each pane gets its sample and the revision is 1", () => {
    const state = reduce(hydrated(), {
      type: "load-sample",
      samples: SAMPLES,
      now: NOW,
    });

    expect(state.launch).toEqual({ name: SAMPLE_LAUNCH_NAME, createdAt: NOW });
    expect(state.surfaces.brief).toEqual(SAMPLES.brief);
    expect(state.surfaces.page).toEqual(SAMPLES.page);
    expect(state.surfaces.plan).toBeUndefined();
    expect(state.revision).toBe(1);
    expect(isEmptyRoom(state)).toBe(false);
  });

  it("calls the room with nothing in any pane empty", () => {
    expect(isEmptyRoom(hydrated())).toBe(true);
    expect(
      isEmptyRoom(reduce(hydrated(), { type: "focus", surface: "brief" })),
    ).toBe(true);
  });
});

describe("Requirement: The revision moves on every mutation", () => {
  it("Scenario: Human edit bumps the revision — a pane that serialised a change moves it by one", () => {
    let state = reduce(hydrated(), {
      type: "touch",
      surface: "plan",
      state: { events: [{ id: "e1" }] },
    });
    expect(state.revision).toBe(1);

    state = reduce(state, {
      type: "touch",
      surface: "plan",
      state: { events: [{ id: "e1" }, { id: "e2" }] },
    });
    expect(state.revision).toBe(2);
  });

  it("leaves the revision alone when a pane serialises the same state again", () => {
    const first = reduce(hydrated(), {
      type: "touch",
      surface: "brief",
      state: { text: "one" },
    });
    const second = reduce(first, {
      type: "touch",
      surface: "brief",
      state: { text: "one" },
    });

    expect(second).toBe(first);
    expect(second.revision).toBe(1);
  });

  it("moves the revision on a tool's edit and keeps the record for the pane header", () => {
    const state = reduce(hydrated(), {
      type: "edit",
      surface: "page",
      record: edit("page", "Claude Code", "added a hero"),
      state: { blocks: [{ id: "b1" }] },
    });

    expect(state.revision).toBe(1);
    expect(lastEdit(state, "page")).toEqual(
      edit("page", "Claude Code", "added a hero"),
    );
    expect(lastEdit(state, "brief")).toBeNull();
    expect(workersOf(state)).toEqual(["Claude Code"]);
    expect(state.surfaces.page).toEqual({ blocks: [{ id: "b1" }] });
  });

  it("leaves the revision alone when the agent only points at a pane", () => {
    const focused = reduce(hydrated(), {
      type: "focus",
      surface: "diagram",
      pulse: true,
    });

    expect(focused.revision).toBe(0);
    expect(focused.focused).toBe("diagram");
    expect(focused.pulse).toEqual({ at: "diagram", n: 1 });
  });

  it("leaves the pulse on the pane an agent pointed at when the person focuses another", () => {
    const pointed = reduce(hydrated(), {
      type: "focus",
      surface: "page",
      pulse: true,
    });
    const clicked = reduce(pointed, { type: "focus", surface: "brief" });

    expect(clicked.focused).toBe("brief");
    expect(clicked.pulse).toBe(pointed.pulse);
  });

  it("keeps the last 200 edit records", () => {
    let state = hydrated();
    for (let i = 0; i < MAX_EDITS + 5; i += 1) {
      state = reduce(state, {
        type: "edit",
        surface: "brief",
        record: edit("brief", "Chrome", `edit ${i}`),
      });
    }

    expect(state.edits).toHaveLength(MAX_EDITS);
    expect(state.edits[MAX_EDITS - 1].summary).toBe(`edit ${MAX_EDITS + 4}`);
    expect(state.revision).toBe(MAX_EDITS + 5);
  });
});

describe("Requirement: The room persists in the tab", () => {
  it("Scenario: Reload keeps the work — the slots, the layout, the focus and the records come back", () => {
    let state = reduce(hydrated(), {
      type: "load-sample",
      samples: SAMPLES,
      now: NOW,
    });
    state = reduce(state, { type: "focus", surface: "page" });
    state = reduce(state, {
      type: "layout",
      breakpoint: "lg",
      boxes: [{ i: "page", x: 6, y: 0, w: 6, h: 8 }],
    });
    state = reduce(state, {
      type: "edit",
      surface: "page",
      record: edit("page", "Claude Code", "added a hero"),
    });

    const restored = deserialize(serialize(state));

    expect(restored).not.toBeNull();
    expect(restored?.surfaces).toEqual(state.surfaces);
    expect(restored?.layout.lg).toEqual([
      { i: "page", x: 6, y: 0, w: 6, h: 8 },
    ]);
    expect(restored?.focused).toBe("page");
    expect(restored?.edits).toEqual(state.edits);
    expect(restored?.revision).toBe(state.revision);
    expect(restored?.launch?.name).toBe(SAMPLE_LAUNCH_NAME);
    expect(restored?.hydrated).toBe(true);
  });

  it("Scenario: Unknown version is discarded — the empty room is shown", () => {
    expect(
      deserialize(JSON.stringify({ version: 2, launch: { name: "Later" } })),
    ).toBeNull();
    expect(deserialize("not json")).toBeNull();
    expect(deserialize(null)).toBeNull();
    expect(
      reduce(EMPTY_ROOM, {
        type: "hydrate",
        state: deserialize('{"version":2}'),
      }),
    ).toEqual(hydrated());
  });

  it("drops a focus, a box and a record a stored value cannot supply", () => {
    const stored = JSON.stringify({
      version: 1,
      launch: { name: 7 },
      layout: { lg: [{ x: 1 }], sm: "nope" },
      focused: "nowhere",
      surfaces: { brief: { text: "kept" }, nothing: 1 },
      edits: [
        { surface: "brief", by: "Chrome", summary: "kept", at: NOW },
        { surface: "nowhere" },
      ],
      revision: "many",
    });

    const restored = deserialize(stored);

    expect(restored?.launch).toBeNull();
    expect(restored?.layout).toEqual({});
    expect(restored?.focused).toBeNull();
    expect(restored?.surfaces).toEqual({ brief: { text: "kept" } });
    expect(restored?.edits).toHaveLength(1);
    expect(restored?.revision).toBe(0);
  });

  it("writes the room back within the write delay and not before it is hydrated", async () => {
    const storage = memoryStorage();
    const store = createRoomStore();
    const { detach } = persist(store, { delayMs: 0, storage });

    store.dispatch({ type: "hydrate", state: null });
    await settle();
    expect(storage.size()).toBe(0);

    store.dispatch({ type: "load-sample", samples: SAMPLES, now: NOW });
    await settle();

    expect(deserialize(storage.getItem(STORAGE_KEY))?.surfaces).toEqual(
      SAMPLES,
    );
    detach();
  });

  it("Scenario: Start over — the room is empty and kickoff:v1 is removed", async () => {
    const storage = memoryStorage();
    const store = createRoomStore(hydrated());
    const { detach } = persist(store, { delayMs: 0, storage });
    store.dispatch({ type: "load-sample", samples: SAMPLES, now: NOW });
    await settle();
    expect(storage.getItem(STORAGE_KEY)).not.toBeNull();

    store.dispatch({ type: "reset" });
    await settle();

    expect(isEmptyRoom(store.getState())).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    detach();
  });

  it("flushes a pending write when the room comes off the screen", () => {
    const storage = memoryStorage();
    const store = createRoomStore(hydrated());
    const { detach } = persist(store, { delayMs: 5_000, storage });

    store.dispatch({ type: "load-sample", samples: SAMPLES, now: NOW });
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    detach();

    expect(deserialize(storage.getItem(STORAGE_KEY))?.launch?.name).toBe(
      SAMPLE_LAUNCH_NAME,
    );
  });
});

describe("Requirement: A page writes its own slot", () => {
  /** A room as a page holds it: on a launch, with the slots the pages have serialised. */
  const roomWith = (
    surfaces: Partial<Record<SurfaceId, unknown>>,
    edits: readonly EditRecord[] = [],
    revision = 1,
  ): RoomState => ({
    ...EMPTY_ROOM,
    hydrated: true,
    launch: { name: SAMPLE_LAUNCH_NAME, createdAt: NOW },
    surfaces,
    edits,
    revision,
  });

  /**
   * A page that has just read this value from the key: the room it holds, and
   * the mark that read leaves behind — the value, the records it arrived with
   * and the page's own slot.
   */
  function pageOn(
    value: string,
    surface: SurfaceId,
  ): { store: RoomStore; mark: StoredMark } {
    const store = createRoomStore();
    store.dispatch({ type: "hydrate", state: deserialize(value) });
    const state = store.getState();
    return {
      store,
      mark: { value, edits: state.edits, slot: state.surfaces[surface] },
    };
  }

  /** What this page's own editor put in its slot, and the record it left. */
  const MINE = { text: "a line of its own" };
  const myRecord = (): EditRecord =>
    edit("brief", "Coding agent", "added a line");

  /** The slot this page read and has not moved since. */
  const READ = { text: "the copy this page read" };

  it("merges its own slot into the room another page stored", async () => {
    const storage = memoryStorage();
    const theirs = edit("plan", "Chrome", "booked the review");
    const read = serialize(roomWith({ brief: READ }, [], 2));
    const { store, mark } = pageOn(read, "brief");
    const { detach } = persist(store, {
      delayMs: 0,
      storage,
      mark,
      surface: "brief",
    });
    // Another page wrote its own slot and its record while this one was away.
    storage.setItem(
      STORAGE_KEY,
      serialize(
        roomWith({ brief: READ, plan: { events: ["review"] } }, [theirs], 6),
      ),
    );

    store.dispatch({
      type: "edit",
      surface: "brief",
      record: myRecord(),
      state: MINE,
    });
    await settle();

    const stored = deserialize(storage.getItem(STORAGE_KEY));
    expect(stored?.surfaces).toEqual({
      brief: MINE,
      plan: { events: ["review"] },
    });
    expect(stored?.edits).toEqual([theirs, myRecord()]);
    expect(stored?.revision).toBe(7);
    // The page holds the room it wrote, the other page's slot and record in it.
    expect(store.getState().surfaces.plan).toEqual({ events: ["review"] });
    expect(store.getState().edits).toEqual([theirs, myRecord()]);
    expect(store.getState().revision).toBe(7);
    detach();
  });

  it("writes the whole room into a key it has read nothing from", async () => {
    const storage = memoryStorage();
    const store = createRoomStore(hydrated());
    const { detach } = persist(store, {
      delayMs: 0,
      storage,
      mark: createStoredMark(),
      surface: "brief",
    });

    // The sample launch a person loaded on one editor's page fills every slot.
    store.dispatch({ type: "load-sample", samples: SAMPLES, now: NOW });
    await settle();

    expect(deserialize(storage.getItem(STORAGE_KEY))?.surfaces).toEqual(
      SAMPLES,
    );
    expect(deserialize(storage.getItem(STORAGE_KEY))?.revision).toBe(1);
    detach();
  });

  it("writes nothing into a key another page has cleared", async () => {
    const storage = memoryStorage();
    const read = serialize(roomWith({ brief: READ }, [], 2));
    storage.setItem(STORAGE_KEY, read);
    const { store, mark } = pageOn(read, "brief");
    const { detach } = persist(store, {
      delayMs: 0,
      storage,
      mark,
      surface: "brief",
    });
    // Another page pressed "Start over" while this one was away.
    storage.removeItem(STORAGE_KEY);

    store.dispatch({
      type: "edit",
      surface: "brief",
      record: myRecord(),
      state: MINE,
    });
    await settle();

    expect(storage.getItem(STORAGE_KEY)).toBeNull();
    // The page keeps the room it holds, the change included; the freshening
    // rule is what empties it when the person comes back to it.
    expect(store.getState().launch?.name).toBe(SAMPLE_LAUNCH_NAME);
    expect(store.getState().surfaces.brief).toEqual(MINE);
    expect(store.getState().edits).toEqual([myRecord()]);
    detach();
  });

  it("writes nothing when a change moves the room but not its own slot", async () => {
    const storage = memoryStorage();
    const read = serialize(roomWith({ brief: READ }, [], 2));
    storage.setItem(STORAGE_KEY, read);
    const { store, mark } = pageOn(read, "brief");
    const { detach } = persist(store, {
      delayMs: 0,
      storage,
      mark,
      surface: "brief",
    });

    store.dispatch({
      type: "edit",
      surface: "brief",
      record: myRecord(),
      state: MINE,
    });
    await settle();
    const written = storage.getItem(STORAGE_KEY);

    // The write marked the slot it stored, so the focus that follows has
    // nothing of this page's own behind it.
    store.dispatch({ type: "focus", surface: "brief" });
    await settle();

    expect(storage.getItem(STORAGE_KEY)).toBe(written);
    expect(deserialize(written)?.revision).toBe(3);
    detach();
  });

  it("keeps its own newest record when the stored log is already full", async () => {
    const storage = memoryStorage();
    const full = Array.from({ length: MAX_EDITS }, (_, index) =>
      edit("plan", "Chrome", `edit ${index}`),
    );
    const read = serialize(roomWith({ brief: READ }, [], 2));
    const { store, mark } = pageOn(read, "brief");
    const { detach } = persist(store, {
      delayMs: 0,
      storage,
      mark,
      surface: "brief",
    });
    storage.setItem(STORAGE_KEY, serialize(roomWith({ brief: READ }, full, 9)));

    store.dispatch({
      type: "edit",
      surface: "brief",
      record: myRecord(),
      state: MINE,
    });
    await settle();

    // The value itself, not the room a read gives back: `deserialize` cuts the
    // log to the last MAX_EDITS of whatever it finds, so only the raw records
    // show what the merge stored.
    const written = JSON.parse(storage.getItem(STORAGE_KEY) ?? "null") as {
      edits: EditRecord[];
    };
    expect(written.edits).toHaveLength(MAX_EDITS);
    expect(written.edits[MAX_EDITS - 1]).toEqual(myRecord());
    expect(written.edits[0]).toEqual(edit("plan", "Chrome", "edit 1"));
    detach();
  });

  it("Scenario: A focus change writes nothing — the page's own slot has not moved", async () => {
    window.localStorage.clear();
    const read = serialize(
      roomWith({ brief: { text: "the copy this page read" } }, [], 2),
    );
    const theirs = serialize(
      roomWith({ brief: { text: "written since by another page" } }, [], 3),
    );
    const { store, mark } = pageOn(read, "brief");
    const { flush, detach } = persist(store, {
      delayMs: 0,
      storage: window.localStorage,
      mark,
      surface: "brief",
    });
    const unwatch = freshenOnReturn(store, { mark, surface: "brief", flush });
    // Another page on the same editor — a second window, or the room — has
    // written this slot since, and this page has not been back to read it.
    window.localStorage.setItem(STORAGE_KEY, theirs);

    store.dispatch({ type: "focus", surface: "brief" });
    store.dispatch({
      type: "layout",
      breakpoint: "lg",
      boxes: [{ i: "brief", x: 0, y: 0, w: 6, h: 12 }],
    });
    await settle();
    document.dispatchEvent(new Event("visibilitychange"));
    await settle();

    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(theirs);
    expect(store.getState().revision).toBe(3);
    unwatch();
    detach();
    window.localStorage.clear();
  });
});
