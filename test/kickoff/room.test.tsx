// The room at /kickoff: what a person sees on a first visit — the header with
// the launch and the focused pane, the panel at the edge, and the attribution
// footer naming every editor the room ships.
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
} from "model-context/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/app/providers";
import KickoffPage from "@/app/kickoff/page";
import { ROOM_CREDITS, RoomFooter } from "@/kickoff/components/RoomFooter";
import { SURFACES } from "@/kickoff/surfaces";
import {
  deserialize,
  EMPTY_ROOM,
  SAMPLE_LAUNCH_NAME,
  serialize,
  STORAGE_KEY,
} from "@/kickoff/lib/room";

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
  for (const host of [...document.querySelectorAll("rmc-agent-panel")])
    host.remove();
});

describe("Requirement: The room renders at /kickoff", () => {
  it("Scenario: First render — the header, the panel tab and the attribution footer are visible", async () => {
    await mountRoom();

    expect(screen.getByRole("banner").textContent).toContain("Kickoff");
    const products = screen.getByRole("navigation", { name: "Products" });
    expect(
      within(products).getByRole("link", { current: "page" }).textContent,
    ).toBe("Kickoff");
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
  it("Scenario: Footer — every editor the room ships is named with its license", async () => {
    await mountRoom();
    const footer = screen.getByLabelText("Attribution");

    for (const credit of [
      ...SURFACES.map((surface) => surface.credit),
      ...ROOM_CREDITS,
    ]) {
      expect(footer.textContent, credit.name).toContain(credit.name);
      expect(credit.license, credit.name).toBe("MIT");
    }
    expect(footer.textContent).toContain("MIT");
    expect(footer.textContent).toContain("react-grid-layout");
  });

  it("names every editor a pane draws with, and its license, beside the panes", () => {
    render(
      <RoomFooter
        credits={[{ pane: "Brief", name: "Tiptap", license: "MIT" }]}
      />,
    );
    const footer = screen.getByLabelText("Attribution");

    expect(footer.textContent).toContain("Brief");
    expect(footer.textContent).toContain("Tiptap");
    expect(footer.textContent).toContain("MIT");
  });

  it("carries the same list in the README, with each editor's copyright line", () => {
    const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
    const readme = readFileSync(join(root, "README.md"), "utf8");

    expect(readme).toContain("### The panes and their editors");
    for (const credit of [
      ...SURFACES.map((surface) => surface.credit),
      ...ROOM_CREDITS,
    ]) {
      if (credit.name === "react-model-context") continue;
      const row = readme
        .split("\n")
        .find((line) => line.startsWith("|") && line.includes(credit.name));
      expect(row, `${credit.name} is missing from the README`).toBeDefined();
      expect(row).toContain(credit.license);
    }
    expect(readme).toMatch(/\| Copyright \(c\) \d{4}/);
  });
});

describe("Requirement: The empty room offers the sample launch", () => {
  it("Scenario: Sample launch — the control fills the room and the header names the launch", async () => {
    await mountRoom();

    expect(screen.getByLabelText("Empty room")).toBeDefined();
    fireEvent.click(
      screen.getByRole("button", { name: "Load the sample launch" }),
    );

    expect(screen.queryByLabelText("Empty room")).toBeNull();
    expect(screen.getByRole("banner").textContent).toContain(
      SAMPLE_LAUNCH_NAME,
    );
    await waitFor(() =>
      expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull(),
    );
    expect(
      deserialize(window.localStorage.getItem(STORAGE_KEY))?.revision,
    ).toBe(1);
  });

  it("keeps the room empty until the stored room has been read", async () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      serialize({ ...EMPTY_ROOM, launch: { name: "Kept", createdAt: 1 } }),
    );
    await mountRoom();

    expect(screen.queryByLabelText("Empty room")).toBeNull();
    expect(screen.getByRole("banner").textContent).toContain("Kept");
  });
});

describe("Requirement: Starting over stays human", () => {
  it("Scenario: Start over — the room is empty and kickoff:v1 is removed after the person confirms", async () => {
    await mountRoom();
    fireEvent.click(
      screen.getByRole("button", { name: "Load the sample launch" }),
    );
    await waitFor(() =>
      expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull(),
    );

    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(
      screen.getByText(new RegExp(`Start over on ${SAMPLE_LAUNCH_NAME}`)),
    ).toBeDefined();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Empty the room" }));
      await Promise.resolve();
    });

    expect(screen.getByLabelText("Empty room")).toBeDefined();
    await waitFor(() =>
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull(),
    );
  });

  it("keeps the launch when the person declines", async () => {
    await mountRoom();
    fireEvent.click(
      screen.getByRole("button", { name: "Load the sample launch" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    fireEvent.click(screen.getByRole("button", { name: "Keep this launch" }));

    expect(screen.queryByLabelText("Empty room")).toBeNull();
    expect(screen.getByRole("banner").textContent).toContain(
      SAMPLE_LAUNCH_NAME,
    );
  });
});
