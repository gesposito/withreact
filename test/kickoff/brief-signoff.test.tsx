// Signing the brief off: the pane's one declarative form, over the real
// editor. An agent may fill the note and hand it back; the signature is the
// person's press, and only that press puts the stamp on the brief.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lastEdit, workersOf } from "@/kickoff/lib/room";
import BriefView from "@/kickoff/surfaces/brief/BriefView";
import { fakeBrief, type FakeBrief } from "./brief-fake";
import { mountSurfaces, run, type KickoffHarness } from "./harness";

let harness: KickoffHarness;
let brief: FakeBrief;

/** Mounts the pane's tools beside the pane itself: the real editor, and the real form under it. */
async function open(): Promise<void> {
  brief = fakeBrief();
  harness = await mountSurfaces({
    surfaces: [{ surface: brief.surface, handle: brief.handle }],
    children: <BriefView handle={brief.handle} />,
  });
}

/** What Chrome dispatches for a `toolname` form an agent filled. */
async function agentSubmit(): Promise<unknown> {
  const form = document.querySelector(
    "form[toolname='brief.sign_off']",
  ) as HTMLFormElement;
  let answered: Promise<unknown> | undefined;
  await act(async () => {
    const event = new Event("submit", { bubbles: true, cancelable: true });
    Object.assign(event, {
      agentInvoked: true,
      respondWith: (result: Promise<unknown>) => {
        answered = result;
      },
    });
    form.dispatchEvent(event);
  });
  return await act(async () => await answered);
}

const fill = (note: string): void => {
  fireEvent.change(screen.getByLabelText("Sign-off note"), {
    target: { value: note },
  });
};

const signedOff = async (): Promise<{ at: number; note: string } | null> =>
  (
    (await run(() => harness.call("brief.get", {}))) as {
      signedOff: { at: number; note: string } | null;
    }
  ).signedOff;

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: Signing off is a form the person submits", () => {
  it("Scenario: Agent fills, person signs — the note is in the field before the press and in brief.get after it", async () => {
    await open();
    fill("Scope agreed with design");

    const filled = await agentSubmit();

    expect(filled).toEqual({ ok: true, filled: true });
    expect(
      (screen.getByLabelText("Sign-off note") as HTMLInputElement).value,
    ).toBe("Scope agreed with design");
    expect(await signedOff()).toBeNull();

    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign off" }));
    });

    expect(await signedOff()).toMatchObject({
      note: "Scope agreed with design",
    });
  });

  it("records the signature as the person's and shows the stamp in the pane", async () => {
    await open();
    fill("Ready for the room");

    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign off" }));
    });
    await harness.settle();

    expect(lastEdit(harness.state(), "brief")).toMatchObject({
      by: "You",
      summary: "signed off: Ready for the room",
    });
    expect(workersOf(harness.state())).toEqual(["You"]);
    expect(screen.getByText("Signed off")).toBeTruthy();
    expect(screen.getByText("Ready for the room")).toBeTruthy();
  });

  it("signs with an empty note when the person presses without writing one", async () => {
    await open();

    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign off" }));
    });

    expect(await signedOff()).toMatchObject({ note: "" });
    expect(lastEdit(harness.state(), "brief")?.summary).toBe(
      "signed the brief off",
    );
  });

  it("carries the form's name, title, description and its one field, and never submits itself", async () => {
    await open();
    const form = document.querySelector(
      "form[toolname='brief.sign_off']",
    ) as HTMLFormElement;

    expect(form).not.toBeNull();
    expect(form.getAttribute("tooltitle")).toBe("Sign the brief off (form)");
    expect(form.getAttribute("tooldescription")).toContain(
      "the person presses Sign off",
    );
    expect(form.hasAttribute("toolautosubmit")).toBe(false);
    expect(
      screen.getByLabelText("Sign-off note").getAttribute("toolparamtitle"),
    ).toBe("Note");
  });

  it("puts the sign-off in the pane's summary for the room", async () => {
    await open();
    expect(brief.handle.summary()).toMatchObject({ signedOff: false });

    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign off" }));
    });

    expect(brief.handle.summary()).toMatchObject({ signedOff: true });
  });
});
