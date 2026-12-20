import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, render, screen } from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
} from "model-context/testing";
import {
  AgentProvider,
  declined,
  useWebMCPTool,
  type AgentActivityEntry,
  type ToolExecuteContext,
} from "react-model-context";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ActivityDrawer } from "@/components/ActivityDrawer";

const EMPTY_TEXT = "No calls yet. Ask the agent to look at the queue.";

// jsdom replaces the global URL, which node:url's fileURLToPath rejects; the module's own
// url is a string, so it converts cleanly.
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** The item the person is holding: a claim on it comes back declined, with their reason. */
const HELD = "t7";

/** What the person answers the agent that reaches for the item they hold. */
const REASON = "I am mid-way through this one";

let fake: FakeModelContext;

/** A tool that marks the item it changed, the way a product's mutation does. */
function ClaimTool() {
  useWebMCPTool({
    name: "item.claim",
    description: "Claims one item for the caller.",
    async execute(args, ctx: ToolExecuteContext) {
      if ((args as { id?: string }).id === HELD) return declined(REASON);
      ctx.touched(["t4"]);
      await ctx.commit();
      return { ok: true, id: "t4" };
    },
  });
  return null;
}

/** Splits a track list on the spaces between tracks, keeping a `minmax(0, 1fr)` whole. */
function tracks(template: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of template.trim()) {
    if (char === "(") depth += 1;
    if (char === ")") depth -= 1;
    if (depth === 0 && /\s/.test(char)) {
      if (current !== "") out.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  if (current !== "") out.push(current);
  return out;
}

/** A track that takes the leftover width, however it is spelled: `1fr`, `minmax(0, 1fr)`. */
const isFlexible = (track: string): boolean =>
  /(?:^|[\s(,])\d*\.?\d*fr(?:$|[\s),])/.test(track);

/**
 * The columns the `.call` rule lays its cells on, read out of the stylesheet:
 * jsdom has no layout, so the template itself is what the test can check. The
 * media-query overrides are indented inside their block, so only the rules at
 * the top level match, and the last of those is the one that wins the cascade.
 */
function callColumns(): string[] {
  const css = readFileSync(join(ROOT, "src", "app", "globals.css"), "utf8");
  const rules = [...css.matchAll(/^\.call\s*\{([^}]*)\}/gm)];
  if (rules.length === 0)
    throw new Error("globals.css has no top-level `.call` rule");
  const templates = rules.flatMap((rule) => [
    ...(rule[1] ?? "").matchAll(/grid-template-columns:\s*([^;]+);/g),
  ]);
  const winner = templates.at(-1);
  if (winner === undefined)
    throw new Error("no top-level `.call` rule declares grid-template-columns");
  return tracks(winner[1]!);
}

const describeArgs = (entry: AgentActivityEntry) =>
  entry.args === "{}" ? "no arguments" : entry.args;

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

/** The agent reaches for the item the person holds and is declined. */
async function claimHeld(): Promise<void> {
  await act(async () => {
    await fake.executeTool("item.claim", { id: HELD });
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
  it("Scenario: Empty text is the product's", async () => {
    mount();
    await act(async () => {
      await fake.settle();
    });
    expect(screen.getByText(EMPTY_TEXT)).toBeDefined();
    expect(screen.getByText("0 calls")).toBeDefined();
  });

  it("Scenario: A call appears with its outcome", async () => {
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

  it("Scenario: A declined call's reason is readable", async () => {
    const { container } = mount();
    await act(async () => {
      await fake.settle();
    });
    await claimHeld();

    const row = container.querySelector(".call") as HTMLElement;
    const message = row.querySelector(".call-a") as HTMLElement;
    expect(row.className).toContain("declined");
    expect(message.textContent).toContain(REASON);

    // One column per cell, the message on the flexible one, so the sentence has the room to show.
    const cells = [...row.children] as HTMLElement[];
    const columns = callColumns();
    expect(columns).toHaveLength(cells.length);
    expect(isFlexible(columns[cells.indexOf(message)]!)).toBe(true);
    expect(columns.filter(isFlexible)).toHaveLength(1);
  });
});
