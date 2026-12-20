// The landing page at the root: what it says above the fold, the order it
// explains the library in, the packages it lists, where it sends a reader, and
// that the front door of a library about tools registers none of its own.
import { act, cleanup, render, screen, within } from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
} from "model-context/testing";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "@/app/page";
import { Providers } from "@/app/providers";

const pathname = vi.hoisted(() => ({ value: "/" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

const LIBRARY_REPO = "https://github.com/gesposito/react-model-context";

let fake: FakeModelContext;
let uninstall: (() => void) | undefined;

/** The page as the root layout mounts it: the site's one registry around it. */
const landing = () => (
  <Providers>
    <LandingPage />
  </Providers>
);

const linkTo = (name: string): HTMLAnchorElement =>
  screen.getByRole("link", { name }) as HTMLAnchorElement;

const hrefs = (container: HTMLElement): (string | null)[] =>
  [...container.querySelectorAll("a")].map((anchor) =>
    anchor.getAttribute("href"),
  );

const settle = async (): Promise<void> => {
  await act(async () => {
    await fake.settle();
  });
};

beforeEach(() => {
  pathname.value = "/";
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

describe("Requirement: The root presents the library", () => {
  it("Scenario: Above the fold — the headline and an authored tool as a code block", () => {
    const { container } = render(landing());

    expect(container.querySelector("h1")?.textContent).toBe(
      "WebMCP for React.",
    );
    // The proof cards and the sections carry headings of their own; the
    // document still has exactly one first-level one.
    expect(container.querySelectorAll("h1")).toHaveLength(1);

    const proof = container.querySelector("pre")?.textContent ?? "";
    expect(proof).toContain("useWebMCPTools([");
    expect(proof).toContain('"brief.insert"');
  });

  it("Scenario: The steps are in order — hooks, registry, person, then the page with no tools of its own", () => {
    render(landing());

    const how = screen.getByRole("region", { name: "How it works" });
    const steps = within(how).getAllByRole("listitem");
    expect(steps).toHaveLength(3);
    expect(steps[0]?.textContent).toContain("Hooks register the page’s tools.");
    expect(steps[1]?.textContent).toContain(
      "The registry registers the tools.",
    );
    expect(steps[2]?.textContent).toContain("The person stays in charge.");

    expect(how.textContent).toContain("For a page with no tools of its own:");
    expect(how.textContent).toContain("script tag or a bookmarklet");
    expect(how.textContent).toContain("/auto.js");
  });

  it("states no build count and no bundle size", () => {
    const { container } = render(landing());
    const text = container.textContent ?? "";

    // Every figure the page states is one a reader can check on the page
    // itself; a count of tests, of changes or of kilobytes dates the moment it
    // is typed and answers to nothing the reader can see.
    expect(text).not.toMatch(/\d[\d,]*\s+(?:library|site) tests/);
    expect(text).not.toMatch(/\d[\d,]*\s+spec-first changes/);
    expect(text).not.toMatch(/\d\s*[kK]B\b/);
  });
});

describe("Requirement: The root links to the products and the code", () => {
  it("Scenario: Primary actions — the demo opens Handoff and the second action is the library", () => {
    render(landing());

    expect(linkTo("Open the demo").getAttribute("href")).toBe("/handoff");
    expect(linkTo("Read the code").getAttribute("href")).toBe(LIBRARY_REPO);
  });

  it("Scenario: Every route is reachable — both products and Kickoff's four editors", () => {
    const { container } = render(landing());
    const links = hrefs(container);

    for (const route of [
      "/handoff",
      "/kickoff",
      "/kickoff/brief",
      "/kickoff/plan",
      "/kickoff/diagram",
      "/kickoff/page",
    ]) {
      expect(links).toContain(route);
    }
    expect(links).toContain("https://github.com/gesposito/withreact");
  });

  it("Scenario: Primary actions — every link that opens a new tab severs the opener", () => {
    const { container } = render(landing());

    const external = [
      ...container.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]'),
    ];
    expect(external.length).toBeGreaterThan(0);
    for (const anchor of external) {
      expect(anchor.getAttribute("href")).toMatch(/^https:\/\//);
      expect(anchor.getAttribute("rel")).toBe("noreferrer noopener");
    }
  });
});

describe("Requirement: The root shares the frame and registers nothing", () => {
  it("Scenario: Frame present, registry empty — the nav marks neither product current and no tool is registered", async () => {
    render(landing());
    await settle();

    const nav = screen.getByRole("navigation", { name: "Products" });
    expect(nav.textContent).toBe("Live demosHandoffKickoff");
    expect(linkTo("Handoff").getAttribute("aria-current")).toBeNull();
    expect(linkTo("Kickoff").getAttribute("aria-current")).toBeNull();
    expect(screen.getByLabelText(/^WebMCP client:/)).toBeDefined();

    expect(screen.getByRole("banner")).toBeDefined();
    expect(screen.getByRole("main")).toBeDefined();
    expect(screen.getByRole("contentinfo")).toBeDefined();

    expect(fake.tools()).toEqual([]);
    expect(fake.calls.register).toHaveLength(0);
  });

  it("Scenario: Server render — the markup carries the headline and the demo, and hydrates without a warning", async () => {
    uninstall?.();
    uninstall = undefined;

    const html = renderToString(landing());

    expect(html).toContain("WebMCP for React.");
    expect(html).toContain('href="/handoff"');
    expect(fake.calls.register).toHaveLength(0);

    // The page a person arrives at is served before any context exists and
    // hydrates in a browser that has one, which is where the status pill could
    // differ between the two renders. React 19 reports a server/client
    // difference to `onRecoverableError` rather than the console.
    uninstall = fake.install();
    const recovered: string[] = [];
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      root = hydrateRoot(container, landing(), {
        onRecoverableError: (error) => recovered.push(String(error)),
      });
    });
    await settle();

    expect(recovered).toEqual([]);
    expect(container.querySelector("h1")?.textContent).toBe(
      "WebMCP for React.",
    );
    expect(fake.calls.register).toHaveLength(0);

    await act(async () => {
      root?.unmount();
    });
    container.remove();
  });
});

describe("Requirement: The root lists what the library offers", () => {
  it("Scenario: Four packages — the section names each package and every card links to the library repository", () => {
    render(landing());

    const section = screen.getByRole("region", {
      name: "What the library gives you",
    });
    for (const name of [
      "model-context",
      "react-model-context",
      "model-context-auto",
      "model-context-drive",
    ]) {
      expect(section.textContent).toContain(name);
    }
    expect(hrefs(section).filter((href) => href === LIBRARY_REPO)).toHaveLength(
      4,
    );
  });
});
