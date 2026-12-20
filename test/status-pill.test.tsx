import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
  type FakePreset,
} from "model-context/testing";
import {
  ModelContextProvider,
  useWebMCPTool,
  type ModelContextLike,
} from "react-model-context";
import { afterEach, describe, expect, it } from "vitest";
import { StatusPill } from "@/components/StatusPill";

let uninstall: (() => void) | undefined;

/** One tool, so a refusal by the `tools` Permissions-Policy feature has something to refuse, with its error in the DOM. */
function OneTool() {
  const { error } = useWebMCPTool({
    name: "shell.ping",
    description: "Answers with the time, so the page has a tool to register.",
    execute: () => ({ ok: true }),
  });
  return (
    <span data-testid="registration-error">
      {(error as { name?: string } | undefined)?.name ?? ""}
    </span>
  );
}

/** Mounts the pill over a fake with the given preset, or over a document without one. */
async function mount(
  options: { preset?: FakePreset; policy?: "allow" | "deny" } = {},
): Promise<FakeModelContext | null> {
  let fake: FakeModelContext | null = null;
  if (options.preset) {
    fake = createFakeModelContext({
      preset: options.preset,
      policy: options.policy ?? "allow",
    });
    uninstall = fake.install();
  }
  render(
    <ModelContextProvider dev={false}>
      <OneTool />
      <StatusPill policyBlocked={false} />
    </ModelContextProvider>,
  );
  await act(async () => {
    await fake?.settle();
  });
  return fake;
}

afterEach(() => {
  cleanup();
  uninstall?.();
  uninstall = undefined;
});

describe("Requirement: Status pill names the client and the way in", () => {
  it("reads Chrome on the native API", async () => {
    await mount({ preset: "chrome152" });
    expect(screen.getByRole("button").textContent).toBe("Chrome");
  });

  it("reads ChatGPT on the desktop shim", async () => {
    await mount({ preset: "chatgpt" });
    expect(screen.getByRole("button").textContent).toBe("ChatGPT");
  });

  it("reads polyfill when the in-page fake is the model context", async () => {
    const fake = createFakeModelContext({ preset: "chrome152" });
    // Not an EventTarget and not the ChatGPT shim: what `detectClient` calls a polyfill.
    const polyfillLike = {
      registerTool: fake.modelContext.registerTool.bind(fake.modelContext),
      getTools: fake.modelContext.getTools.bind(fake.modelContext),
    } as unknown as ModelContextLike;
    render(
      <ModelContextProvider modelContext={polyfillLike} dev={false}>
        <OneTool />
        <StatusPill policyBlocked={false} />
      </ModelContextProvider>,
    );
    await act(async () => {
      await fake.settle();
    });
    expect(screen.getByRole("button").textContent).toBe("polyfill");
  });

  it("reads none when document.modelContext is missing, and names the flag and the ChatGPT desktop app", async () => {
    await mount();
    const pill = screen.getByRole("button");
    expect(pill.textContent).toBe("none");

    fireEvent.click(pill);
    const popover = screen.getByRole("dialog", { name: "WebMCP status" });
    expect(popover.textContent).toContain(
      "chrome://flags/#enable-webmcp-testing",
    );
    expect(popover.textContent).toContain("ChatGPT desktop app");
    expect(popover.textContent).toContain("in-page polyfill");
  });
});

describe("Requirement: Policy refusal is shown", () => {
  it("reads blocked and names Permissions-Policy when a registration is refused with NotAllowedError", async () => {
    const fake = createFakeModelContext({
      preset: "chrome152",
      policy: "deny",
    });
    uninstall = fake.install();
    const { rerender } = render(
      <ModelContextProvider dev={false}>
        <OneTool />
        <StatusPill policyBlocked={false} />
      </ModelContextProvider>,
    );
    await act(async () => {
      await fake.settle();
    });

    // The registry reports the refusal; the product hands it to the pill.
    expect(screen.getByTestId("registration-error").textContent).toBe(
      "NotAllowedError",
    );

    rerender(
      <ModelContextProvider dev={false}>
        <OneTool />
        <StatusPill policyBlocked />
      </ModelContextProvider>,
    );
    const pill = screen.getByRole("button");
    expect(pill.textContent).toBe("blocked");

    fireEvent.click(pill);
    const popover = screen.getByRole("dialog", { name: "WebMCP status" });
    expect(popover.textContent).toContain("Permissions-Policy");
    expect(popover.textContent).toContain("tools");
  });
});
