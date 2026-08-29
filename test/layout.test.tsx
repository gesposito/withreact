import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import RootLayout from "@/app/layout";

const TOKEN_VAR = "NEXT_PUBLIC_WEBMCP_OT_TOKEN";
const original = process.env[TOKEN_VAR];

const markup = (): string =>
  renderToStaticMarkup(<RootLayout params={Promise.resolve({})}>{<main id="content" />}</RootLayout>);

afterEach(() => {
  if (original === undefined) delete process.env[TOKEN_VAR];
  else process.env[TOKEN_VAR] = original;
});

describe("Requirement: Origin trial token from the environment", () => {
  it("renders the origin-trial meta tag when the token is set", () => {
    process.env[TOKEN_VAR] = "layout-origin-trial-token";
    expect(markup()).toContain('<meta http-equiv="origin-trial" content="layout-origin-trial-token"/>');
  });

  it("renders no origin-trial meta tag when the token is unset", () => {
    delete process.env[TOKEN_VAR];
    expect(markup()).not.toContain("origin-trial");
  });
});

describe("Requirement: One registry for the whole site", () => {
  it("wraps the page in the providers once and registers nothing on the server", () => {
    delete process.env[TOKEN_VAR];
    const html = markup();
    expect(html).toContain('<main id="content"');
    // The providers render no markup of their own and no hook reaches
    // document.modelContext during a server render.
    expect((document as Document & { modelContext?: unknown }).modelContext).toBeUndefined();
    expect(html).toMatch(/<html lang="en" class="[^"]*--font-display[^"]*--font-body[^"]*--font-mono[^"]*">/);
  });
});
