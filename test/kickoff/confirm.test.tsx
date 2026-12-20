// The room's confirmation: a destructive tool asks the person in the page, the
// safe answer is the first control, the confirming one cannot be clicked by
// accident, and whatever the person types goes back to the agent as the result.
import {
  act,
  cleanup,
  fireEvent,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DECLINED_BY_USER } from "react-model-context";
import { ARM_DELAY_MS } from "@/components/ConfirmDialog";
import { EMPTY_ROOM, type RoomState } from "@/kickoff/lib/room";
import { mountRoom, type KickoffHarness } from "./harness";
import { stubSurface, type StubSurface } from "./stubs";

let harness: KickoffHarness;
let brief: StubSurface;

const loaded = (): RoomState => ({
  ...EMPTY_ROOM,
  hydrated: true,
  launch: { name: "Aurora launch week", createdAt: 1 },
  surfaces: { brief: { items: [] } },
});

interface PendingCall {
  settled: Promise<unknown>;
  result(): unknown;
}

/** Calls the destructive tool and waits for its dialog, leaving the call pending. */
async function ask(): Promise<PendingCall> {
  let value: unknown;
  const settled = harness.call("brief.clear", {}).then((answer) => {
    value = answer;
    return answer;
  });
  await harness.settle();
  await screen.findByText("Empty the Brief pane?");
  return { settled, result: () => value };
}

async function finish(pending: PendingCall): Promise<void> {
  await act(async () => {
    await pending.settled;
    await harness.fake.settle();
  });
}

beforeEach(async () => {
  window.localStorage.clear();
  brief = stubSurface("brief");
  harness = await mountRoom({ surfaces: [brief], room: loaded() });
  await act(async () => {
    brief.setReady(true);
    await harness.fake.settle();
  });
  await act(async () => {
    brief.adapter.add("Why now");
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: The room's confirm dialog relays the reason", () => {
  it("Scenario: Decline with a reason — the tool receives it and nothing changes", async () => {
    const pending = await ask();

    fireEvent.change(screen.getByLabelText(/Tell the agent why/), {
      target: { value: "keep the hero" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await finish(pending);

    expect(pending.result()).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "keep the hero" },
    });
    expect(brief.items()).toHaveLength(1);
    expect(harness.state().edits).toHaveLength(0);
  });

  it("puts Decline first and leaves the confirming control inert for 400 ms", async () => {
    const pending = await ask();

    const actions = [
      ...(document.querySelector(".dlg-actions")?.querySelectorAll("button") ??
        []),
    ];
    expect(actions[0]?.textContent).toBe("Decline with reason");
    const confirm = screen.getByRole("button", {
      name: "Confirm",
    }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(brief.items()).toHaveLength(1);

    await waitFor(() => expect(confirm.disabled).toBe(false), {
      timeout: ARM_DELAY_MS * 8,
    });
    await act(async () => {
      fireEvent.click(confirm);
      await harness.fake.settle();
    });
    await finish(pending);

    expect(pending.result()).toMatchObject({ ok: true, removed: 1 });
    expect(brief.items()).toHaveLength(0);
  });

  it("tells the agent declined_by_user when the person declines without a reason", async () => {
    const pending = await ask();

    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await finish(pending);

    expect(pending.result()).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: DECLINED_BY_USER },
    });
  });

  it("draws the destructive badge from the pane's own catalog row", async () => {
    const pending = await ask();

    expect(screen.getByText("destructive")).toBeDefined();

    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await finish(pending);
  });
});

describe("Requirement: Annotations state what a tool does", () => {
  it("marks the destructive tool consequential", async () => {
    const listed = harness.fake
      .tools()
      .find((entry) => entry.name === "brief.clear");

    expect(listed?.annotations).toMatchObject({ readOnlyHint: false });
    expect(
      harness.fake.calls.register.find((call) => call.name === "brief.clear")
        ?.tool.annotations,
    ).toMatchObject({
      readOnlyHint: false,
      consequentialHint: true,
    });
  });
});
