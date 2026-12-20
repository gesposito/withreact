// The sprint form: the tracker's one declarative tool. An agent's submit
// answers with the sprint that started; the person's Start begins the clock.
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SprintForm } from "@/tracker/components/SprintForm";
import { mountTracker, run, type TrackerHarness } from "./harness";

let harness: TrackerHarness;

/** Submits the form the way Chrome does for an agent's `sprint.start` call. */
async function agentSubmit(): Promise<unknown> {
  const form = document.querySelector(
    "form[toolname='sprint.start']",
  ) as HTMLFormElement;
  let answered: Promise<unknown> | undefined;
  await act(async () => {
    // What Chrome dispatches for a `toolname` form the agent filled: a submit
    // event marked `agentInvoked` that takes the tool's result during dispatch.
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

const fill = (name: string, minutes: string): void => {
  fireEvent.change(screen.getByLabelText("Sprint name"), {
    target: { value: name },
  });
  fireEvent.change(screen.getByLabelText("Minutes"), {
    target: { value: minutes },
  });
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  harness?.dispose();
  window.localStorage.clear();
});

describe("Requirement: sprint.start is a declarative form", () => {
  it("Scenario: Agent fills, person starts — the call answers with the name, the minutes and an end", async () => {
    harness = await mountTracker({ children: <SprintForm /> });
    fill("Sprint 43", "45");

    const result = (await agentSubmit()) as {
      ok: boolean;
      name: string;
      minutes: number;
      endsAt: number;
    };

    expect(result.ok).toBe(true);
    expect(result.name).toBe("Sprint 43");
    expect(result.minutes).toBe(45);
    expect(typeof result.endsAt).toBe("number");
    expect(harness.state().sprint).toMatchObject({
      name: "Sprint 43",
      minutes: 45,
    });
  });

  it("answers INVALID_INPUT for a blank name or minutes out of range, and starts nothing", async () => {
    harness = await mountTracker({ children: <SprintForm /> });

    fill("   ", "45");
    expect(await agentSubmit()).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });

    fill("Sprint 43", "900");
    expect(await agentSubmit()).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });

    expect(harness.state().sprint).toBeNull();
  });

  it("starts the clock at once on a human submit", async () => {
    harness = await mountTracker({ children: <SprintForm /> });
    fill("Sprint 44", "30");

    await run(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Start" }));
    });

    expect(harness.state().sprint).toMatchObject({
      name: "Sprint 44",
      minutes: 30,
    });
  });

  it("is the page's declarative tool, carrying its name, title and description", async () => {
    harness = await mountTracker({ children: <SprintForm /> });
    const form = document.querySelector(
      "form[toolname='sprint.start']",
    ) as HTMLFormElement;

    expect(form).not.toBeNull();
    expect(form.getAttribute("tooltitle")).toBe("Start a sprint (form)");
    expect(form.getAttribute("tooldescription")).toContain(
      "the human presses Start",
    );
    expect(
      screen.getByLabelText("Sprint name").getAttribute("toolparamtitle"),
    ).toBe("Name");
    expect(
      screen.getByLabelText("Minutes").getAttribute("toolparamtitle"),
    ).toBe("Minutes");
  });
});
