import { act, cleanup, render, screen } from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
} from "model-context/testing";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { useWebMCPTool, type AgentActivityEntry } from "react-model-context";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/handoff/page";
import { Providers } from "@/app/providers";
import { ActivityDrawer } from "@/components/ActivityDrawer";

const pathname = vi.hoisted(() => ({ value: "/handoff" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

const EMPTY_TEXT = "No calls yet.";
const describeArgs = (entry: AgentActivityEntry): string => entry.args;

let fake: FakeModelContext;
let uninstall: (() => void) | undefined;

/**
 * One product's page subtree: its own tool and its own activity drawer, the
 * way each product mounts them under the root layout's providers.
 */
function Product({ tool, label }: { tool: string; label: string }) {
  useWebMCPTool({
    name: tool,
    description: `Reads ${label}.`,
    execute: async () => ({ ok: true }),
  });
  return (
    <>
      <h1>{label}</h1>
      <ActivityDrawer emptyText={EMPTY_TEXT} describeArgs={describeArgs} />
    </>
  );
}

/** The root layout's providers with one product's page under them; `route` swaps the page the way a client-side navigation does. */
function Site({ route }: { route: string }) {
  return (
    <Providers>
      {route === "/handoff" ? (
        <Product tool="handoff.list" label="Handoff" />
      ) : (
        <Product tool="kickoff.open" label="Kickoff" />
      )}
    </Providers>
  );
}

const registeredNames = (): string[] => fake.tools().map((tool) => tool.name);

const settle = async (): Promise<void> => {
  await act(async () => {
    await fake.settle();
  });
};

beforeEach(() => {
  pathname.value = "/handoff";
  fake = createFakeModelContext({ preset: "chrome152" });
  uninstall = fake.install();
});

afterEach(() => {
  cleanup();
  uninstall?.();
  uninstall = undefined;
  for (const host of [...document.querySelectorAll("rmc-agent-panel")])
    host.remove();
});

describe("Requirement: One registry for the whole site", () => {
  it("moves the tool set to the next product on a client-side route change and keeps the feed", async () => {
    const { container, rerender } = render(<Site route="/handoff" />);
    await settle();
    expect(registeredNames()).toEqual(["handoff.list"]);

    await act(async () => {
      await fake.executeTool("handoff.list", {});
      await fake.settle();
    });
    expect(container.querySelectorAll(".call")).toHaveLength(1);

    rerender(<Site route="/kickoff" />);
    await settle();

    // Handoff's tools are gone and Kickoff's are on the same registry.
    expect(registeredNames()).toEqual(["kickoff.open"]);
    expect(screen.getByRole("heading", { name: "Kickoff" })).toBeDefined();

    // The drawer under the new page reads the same feed, so the call made on
    // Handoff is still listed after the navigation.
    const rows = [...container.querySelectorAll(".call")];
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain("handoff.");
    expect(screen.queryByText(EMPTY_TEXT)).toBeNull();
  });

  it("registers nothing during a server render and hydrates the home page without a warning", async () => {
    uninstall?.();
    uninstall = undefined;

    const html = renderToString(
      <Providers>
        <Home />
      </Providers>,
    );
    expect(fake.calls.register).toHaveLength(0);
    expect(html).toContain("shared in the tab by every caller of its tools");

    // React 19 reports a server/client difference to `onRecoverableError`
    // rather than the console, so that is where a mismatch would show up.
    const recovered: string[] = [];
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(
        container,
        <Providers>
          <Home />
        </Providers>,
        { onRecoverableError: (error) => recovered.push(String(error)) },
      );
    });
    expect(recovered).toEqual([]);
    expect(container.querySelector(".app")).not.toBeNull();

    await act(async () => {
      root?.unmount();
    });
    container.remove();
  });
});

describe("Requirement: Site nav between products", () => {
  it("makes /handoff the Handoff page with the nav, the status pill and the panel", async () => {
    render(
      <Providers>
        <Home />
      </Providers>,
    );
    await settle();

    expect(screen.getByRole("region", { name: "Workers" })).toBeDefined();
    expect(
      (
        screen.getByRole("link", { name: "Handoff" }) as HTMLAnchorElement
      ).getAttribute("aria-current"),
    ).toBe("page");
    expect(
      (
        screen.getByRole("link", { name: "Kickoff" }) as HTMLAnchorElement
      ).getAttribute("aria-current"),
    ).toBeNull();
    expect(screen.getByLabelText(/^WebMCP client:/)).toBeDefined();
    expect(document.querySelector("rmc-agent-panel")).not.toBeNull();
  });
});
