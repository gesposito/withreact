import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readme = readFileSync(join(ROOT, "README.md"), "utf8");
const app = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
  dependencies: Record<string, string>;
  scripts: Record<string, string>;
};

const dependencies = Object.keys(app.dependencies);

// The rows of the attribution section alone: the products table earlier in the
// README names the library too, and a prose row carries no license column.
const attributionStart = readme.indexOf("## Attribution");
const attributionRows = readme
  .slice(attributionStart < 0 ? readme.length : attributionStart)
  .split("\n")
  .filter((line) => line.startsWith("|"));

describe("Requirement: README with products, flag and attribution", () => {
  it.each(dependencies)(
    "names %s in the attribution list with a license",
    (name) => {
      const row = attributionRows.find((line) => line.includes(name));
      expect(
        row,
        `${name} is missing from the README's attribution table`,
      ).toBeDefined();
      expect(row).toMatch(
        /\|\s*(MIT|Apache-2\.0|OFL 1\.1|BSD-[23]-Clause|ISC)\s*\|/,
      );
    },
  );

  it("lists both products with their routes", () => {
    expect(readme).toContain("`/kickoff`");
    expect(readme).toMatch(/\|\s*`\/handoff`\s*\|\s*\*\*Handoff\*\*/);
    expect(readme).toMatch(/\|\s*`\/kickoff`\s*\|\s*\*\*Kickoff\*\*/);
  });

  it("says how to turn WebMCP on and where the token is set", () => {
    expect(readme).toContain("chrome://flags/#enable-webmcp-testing");
    expect(readme).toContain("ChatGPT desktop app");
    expect(readme).toContain("in-page polyfill");
    expect(readme).toContain("NEXT_PUBLIC_WEBMCP_OT_TOKEN");
    expect(readme).toContain("Vercel project's environment");
  });

  it("documents every script the repository defines", () => {
    for (const script of Object.keys(app.scripts))
      expect(readme).toContain(`bun run ${script}`);
  });
});
