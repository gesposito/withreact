// The room at /kickoff: what a person sees on a first visit — the header with
// the launch and the focused pane, the panel at the edge, and the attribution
// footer naming every editor the room ships.
import { act, cleanup, render, screen } from "@testing-library/react";
import { createFakeModelContext, type FakeModelContext } from "model-context/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/app/providers";
import KickoffPage from "@/app/kickoff/page";
import { ROOM_CREDITS } from "@/kickoff/components/RoomFooter";

const pathname = vi.hoisted(() => ({ value: "/kickoff" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

let fake: FakeModelContext;
let uninstall: (() => void) | undefined;

async function mountRoom(): Promise<void> {
  await act(async () => {
    render(
      <Providers>
        <KickoffPage />
      </Providers>,
    );
    await fake.settle();
  });
}

beforeEach(() => {
  pathname.value = "/kickoff";
  window.localStorage.clear();
  fake = createFakeModelContext({ preset: "chrome152" });
  uninstall = fake.install();
});

afterEach(() => {
  cleanup();
  uninstall?.();
  uninstall = undefined;
  window.localStorage.clear();
  for (const host of [...document.querySelectorAll("rmc-agent-panel")]) host.remove();
});

describe("Requirement: The room renders at /kickoff", () => {
  it("Scenario: First render — the header, the panel tab and the attribution footer are visible", async () => {
    await mountRoom();

    expect(screen.getByRole("banner").textContent).toContain("Kickoff");
    expect(screen.getByRole("link", { current: "page" }).textContent).toBe("Kickoff");
    expect(screen.getByRole("main", { name: "Kickoff room" })).toBeDefined();
    expect(document.querySelector("rmc-agent-panel")).not.toBeNull();
    expect(screen.getByLabelText("Attribution")).toBeDefined();
  });

  it("names the launch and the focused pane in the header", async () => {
    await mountRoom();
    const header = screen.getByRole("banner");

    expect(header.textContent).toContain("New launch");
    expect(header.textContent).toContain("no pane focused");
  });

  it("carries the WebMCP status pill", async () => {
    await mountRoom();

    expect(screen.getByRole("button", { name: /WebMCP client/ })).toBeDefined();
  });
});

describe("Requirement: Attribution is visible", () => {
  it("Scenario: Footer — every library the room ships is named with its license", async () => {
    await mountRoom();
    const footer = screen.getByLabelText("Attribution");

    for (const credit of ROOM_CREDITS) {
      expect(footer.textContent, credit.name).toContain(credit.name);
    }
    expect(footer.textContent).toContain("MIT");
  });
});
