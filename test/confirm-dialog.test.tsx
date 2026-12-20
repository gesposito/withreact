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
import {
  AgentProvider,
  ConfirmationHost,
  declined,
  useWebMCPTool,
  type ConfirmationResult,
  type ToolExecuteContext,
} from "react-model-context";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ARM_DELAY_MS, ConfirmDialog } from "@/components/ConfirmDialog";

let fake: FakeModelContext;
let answered: ConfirmationResult | null = null;

/** A tool that asks first and answers the agent with the person's decision. */
function ApproveTool() {
  useWebMCPTool({
    name: "review.approve",
    description: "Approves the release once the person in the page says so.",
    async execute(_args, ctx: ToolExecuteContext) {
      answered = await ctx.confirm({
        title: "Approve the release",
        detail: "+ ships today\n- rollback plan",
      });
      if (!answered.confirmed) return declined(answered.reason);
      return { ok: true, approved: true };
    },
  });
  return null;
}

const LOOKUP = (tool: string) =>
  tool === "review.approve" ? { badges: ["destructive"] as const } : undefined;

function mount(confirmLabels?: Record<string, string>) {
  render(
    <AgentProvider modelContext={fake.modelContext} dev={false}>
      <ApproveTool />
      <ConfirmationHost
        render={(request) => (
          <ConfirmDialog
            request={request}
            lookup={LOOKUP}
            confirmLabels={confirmLabels}
          />
        )}
      />
    </AgentProvider>,
  );
}

/** Calls the tool the way the agent would and opens the dialog, leaving the call pending. */
async function askAndOpen(): Promise<{
  settled: Promise<unknown>;
  result: () => unknown;
}> {
  let value: unknown;
  const settled = fake.executeTool("review.approve", {}).then((r) => {
    value = r;
    return r;
  });
  await act(async () => {
    await fake.settle();
  });
  await screen.findByText("Approve the release");
  return { settled, result: () => value };
}

const confirmButton = (): HTMLButtonElement =>
  screen.getByRole("button", {
    name: /Approve$|^Confirm$/,
  }) as HTMLButtonElement;

beforeEach(() => {
  fake = createFakeModelContext({ preset: "chrome152" });
  answered = null;
});

afterEach(() => {
  cleanup();
});

describe("Requirement: Shared confirmation dialog", () => {
  it("shows the tool's title and detail lines with decline as the first, primary control", async () => {
    mount({ "review.approve": "Approve" });
    const { settled } = await askAndOpen();

    expect(screen.getByText("+ ships today")).toBeDefined();
    expect(screen.getByText("- rollback plan")).toBeDefined();
    const actions = screen
      .getAllByRole("button")
      .map((button) => button.textContent);
    expect(actions[0]).toBe("Decline with reason");
    expect(
      screen.getByRole("button", { name: "Decline with reason" }).className,
    ).toContain("btn-primary");

    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await act(async () => {
      await settled;
      await fake.settle();
    });
  });

  it("answers the tool { confirmed: false, reason } and the agent a DECLINED result with that reason", async () => {
    mount({ "review.approve": "Approve" });
    const { settled, result } = await askAndOpen();

    fireEvent.change(screen.getByLabelText(/Tell the agent why/), {
      target: { value: "not before the release" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await act(async () => {
      await settled;
      await fake.settle();
    });

    expect(answered).toEqual({
      confirmed: false,
      reason: "not before the release",
    });
    expect(result()).toMatchObject({
      ok: false,
      error: { code: "DECLINED", reason: "not before the release" },
    });
  });

  it("arms the confirm control only after the delay", async () => {
    mount({ "review.approve": "Approve" });
    const { settled } = await askAndOpen();

    expect(confirmButton().disabled).toBe(true);
    fireEvent.click(confirmButton());
    expect(answered).toBeNull();

    await waitFor(() => expect(confirmButton().disabled).toBe(false), {
      timeout: ARM_DELAY_MS * 8,
    });
    fireEvent.click(confirmButton());
    await act(async () => {
      await settled;
      await fake.settle();
    });
    expect(answered).toEqual({ confirmed: true });
  });

  it("labels the confirm control per tool and falls back to Confirm", async () => {
    mount({ "review.approve": "Approve" });
    const first = await askAndOpen();
    expect(confirmButton().textContent).toBe("Approve");
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await act(async () => {
      await first.settled;
      await fake.settle();
    });
    cleanup();

    fake = createFakeModelContext({ preset: "chrome152" });
    mount();
    const second = await askAndOpen();
    expect(confirmButton().textContent).toBe("Confirm");
    fireEvent.click(
      screen.getByRole("button", { name: "Decline with reason" }),
    );
    await act(async () => {
      await second.settled;
      await fake.settle();
    });
  });
});
