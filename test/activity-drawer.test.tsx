import { act, cleanup, render, screen } from "@testing-library/react";
import { createFakeModelContext, type FakeModelContext } from "model-context/testing";
import { AgentProvider, useWebMCPTool, type AgentActivityEntry, type ToolExecuteContext } from "react-model-context";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ActivityDrawer } from "@/components/ActivityDrawer";

const EMPTY_TEXT = "No calls yet. Ask the agent to look at the queue.";

let fake: FakeModelContext;

/** A tool that marks the item it changed, the way a product's mutation does. */
function ClaimTool() {
  useWebMCPTool({
    name: "item.claim",
    description: "Claims one item for the caller.",
    async execute(_args, ctx: ToolExecuteContext) {
      ctx.touched(["t4"]);
      await ctx.commit();
      return { ok: true, id: "t4" };
    },
  });
  return null;
}

const describeArgs = (entry: AgentActivityEntry) => (entry.args === "{}" ? "no arguments" : entry.args);

function mount() {
  return render(
    <AgentProvider modelContext={fake.modelContext} dev={false}>
      <ClaimTool />
      <ActivityDrawer emptyText={EMPTY_TEXT} describeArgs={describeArgs} />
    </AgentProvider>,
  );
}

async function claim(as?: string): Promise<void> {
  await act(async () => {
    await fake.executeTool("item.claim", as === undefined ? {} : { as });
    await fake.settle();
  });
}

beforeEach(() => {
  fake = createFakeModelContext({ preset: "chrome152" });
});

afterEach(() => {
  cleanup();
});

describe("Requirement: Shared activity drawer", () => {
  it("shows the product's empty text before the first call", async () => {
    mount();
    await act(async () => {
      await fake.settle();
    });
    expect(screen.getByText(EMPTY_TEXT)).toBeDefined();
    expect(screen.getByText("0 calls")).toBeDefined();
  });

  it("lists a call with its tool, the ids it touched and a success state", async () => {
    const { container } = mount();
    await act(async () => {
      await fake.settle();
    });
    await claim();

    const rows = container.querySelectorAll(".call");
    expect(rows).toHaveLength(1);
    const row = rows[0] as HTMLElement;
    expect(row.textContent).toContain("item.");
    expect(row.textContent).toContain("claim");
    expect(row.textContent).toContain("touched t4");
    expect(row.textContent).toContain("ok");
    expect(row.className).toContain("ok");
    expect(screen.queryByText(EMPTY_TEXT)).toBeNull();
  });

  it("names the caller of a mutation and lists calls newest first", async () => {
    const { container } = mount();
    await act(async () => {
      await fake.settle();
    });
    await claim("puppeteer");
    await claim();

    const rows = [...container.querySelectorAll(".call")] as HTMLElement[];
    expect(rows).toHaveLength(2);
    // The newest call is the one without an `as`, and it is the first row.
    expect(rows[0]?.querySelector(".call-w")?.textContent).toBe("agent");
    expect(rows[1]?.querySelector(".call-w")?.textContent).toBe("puppeteer");
    expect(screen.getByText("2 calls")).toBeDefined();
  });
});
