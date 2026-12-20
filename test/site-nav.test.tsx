import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteNav } from "@/components/SiteNav";

const pathname = vi.hoisted(() => ({ value: "/" }));

// `usePathname` needs an App Router around it; the tests supply the route instead.
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

const linkTo = (name: string): HTMLAnchorElement =>
  screen.getByRole("link", { name }) as HTMLAnchorElement;

afterEach(() => {
  cleanup();
});

describe("Requirement: Site nav between products", () => {
  it("links to Handoff and Kickoff from any page", () => {
    pathname.value = "/kickoff";
    render(<SiteNav />);
    expect(linkTo("Handoff").getAttribute("href")).toBe("/handoff");
    expect(linkTo("Kickoff").getAttribute("href")).toBe("/kickoff");
  });

  it("marks Kickoff as current on /kickoff and not Handoff", () => {
    pathname.value = "/kickoff";
    render(<SiteNav />);
    expect(linkTo("Kickoff").getAttribute("aria-current")).toBe("page");
    expect(linkTo("Handoff").getAttribute("aria-current")).toBeNull();
  });

  it("marks Handoff as current on /handoff and not Kickoff", () => {
    pathname.value = "/handoff";
    render(<SiteNav />);
    expect(linkTo("Handoff").getAttribute("aria-current")).toBe("page");
    expect(linkTo("Kickoff").getAttribute("aria-current")).toBeNull();
  });

  it("marks neither product current on the landing page", () => {
    pathname.value = "/";
    render(<SiteNav />);
    expect(linkTo("Handoff").getAttribute("aria-current")).toBeNull();
    expect(linkTo("Kickoff").getAttribute("aria-current")).toBeNull();
  });

  it("keeps Kickoff current below its route", () => {
    pathname.value = "/kickoff/brief";
    render(<SiteNav />);
    expect(linkTo("Kickoff").getAttribute("aria-current")).toBe("page");
    expect(linkTo("Handoff").getAttribute("aria-current")).toBeNull();
  });

  it("renders a leading slot inside the nav, before the links", () => {
    pathname.value = "/";
    render(<SiteNav leading={<span>Live demos</span>} />);

    const nav = screen.getByRole("navigation", { name: "Products" });
    expect(nav.textContent).toBe("Live demosHandoffKickoff");
    expect(nav.firstElementChild?.textContent).toBe("Live demos");
    expect(linkTo("Handoff").getAttribute("href")).toBe("/handoff");
    expect(linkTo("Handoff").getAttribute("aria-current")).toBeNull();
  });

  it("holds the links alone when a product passes no leading slot", () => {
    pathname.value = "/handoff";
    render(<SiteNav />);

    const nav = screen.getByRole("navigation", { name: "Products" });
    expect(nav.textContent).toBe("HandoffKickoff");
    expect(nav.children).toHaveLength(2);
    expect(linkTo("Handoff").getAttribute("aria-current")).toBe("page");
  });
});
