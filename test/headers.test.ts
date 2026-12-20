import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import nextConfig from "../next.config";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TOKEN_VAR = "NEXT_PUBLIC_WEBMCP_OT_TOKEN";
const original = process.env[TOKEN_VAR];

/** Header rules for one path, flattened to `key: value` pairs. */
async function headersFor(source: string): Promise<Record<string, string>> {
  const rules = (await nextConfig.headers?.()) ?? [];
  const pairs = rules
    .filter((rule) => rule.source === source)
    .flatMap((rule) => rule.headers);
  return Object.fromEntries(pairs.map(({ key, value }) => [key, value]));
}

afterEach(() => {
  if (original === undefined) delete process.env[TOKEN_VAR];
  else process.env[TOKEN_VAR] = original;
});

describe("Requirement: Permissions-Policy allows tools for the site", () => {
  it("sends tools=(self) on every route and static asset", async () => {
    delete process.env[TOKEN_VAR];
    expect(await headersFor("/(.*)")).toMatchObject({
      "Permissions-Policy": "tools=(self)",
    });
  });
});

describe("Requirement: Origin trial token from the environment", () => {
  it("sends the Origin-Trial header when the token is set", async () => {
    process.env[TOKEN_VAR] = "test-origin-trial-token";
    expect(await headersFor("/(.*)")).toMatchObject({
      "Permissions-Policy": "tools=(self)",
      "Origin-Trial": "test-origin-trial-token",
    });
  });

  it("sends no Origin-Trial header when the token is unset", async () => {
    delete process.env[TOKEN_VAR];
    expect(await headersFor("/(.*)")).not.toHaveProperty("Origin-Trial");
  });

  it("keeps the token's value out of the repository", () => {
    expect(readFileSync(join(ROOT, ".gitignore"), "utf8")).toMatch(
      /^\.env\*$/m,
    );
    const sources = [
      "next.config.ts",
      "package.json",
      "scripts/sync-packages.ts",
    ];
    for (const file of sources) {
      const text = readFileSync(join(ROOT, file), "utf8");
      expect(text).not.toContain(`${TOKEN_VAR}=`);
      if (original) expect(text).not.toContain(original);
    }
  });
});
