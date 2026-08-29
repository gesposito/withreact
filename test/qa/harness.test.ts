// The part of the QA harness that needs no browser: how a run's console is
// read. The drivers themselves are walked against a real Chrome; this is where
// a wrong answer would be silent — a hydration warning failing a run under a
// message that never says "hydration".
import { describe, expect, it } from "vitest";
import { attachConsole, check, finish, newReport } from "../../scripts/qa/lib.mjs";

/** A hydration mismatch as React words it, at the error level it logs it on. */
const HYDRATION = "Hydration failed because the server rendered HTML didn't match the client.";

/** Stands in for a Puppeteer page: it keeps the handlers `attachConsole` installs so a test can fire them. */
function stubPage() {
  const handlers = new Map<string, (payload: unknown) => void>();
  return {
    page: { on: (event: string, handler: (payload: unknown) => void) => handlers.set(event, handler) },
    log: (text: string, type = "error") => handlers.get("console")?.({ text: () => text, type: () => type }),
    throw: (error: string) => handlers.get("pageerror")?.(error),
  };
}

const report = () => newReport({ script: "test", url: "http://localhost:3000", chrome: { version: 152, buildId: "152.0.0.0", source: "cache" } });

describe("what a run's console does to its verdict", () => {
  it("counts a hydration warning and passes the run", () => {
    const run = report();
    const stub = stubPage();
    attachConsole(stub.page, run);
    stub.log(HYDRATION);
    check(run, "a check that holds", true);

    expect(finish(run)).toBe(true);
    expect(run.hydrationWarnings).toBe(1);
    expect(run.consoleErrors).toEqual([]);
    expect(run.issues).toEqual([{ severity: "warn", what: "the page logged 1 hydration warning(s)", where: "test" }]);
  });

  it("collects any other console error and fails the run on it", () => {
    const run = report();
    const stub = stubPage();
    attachConsole(stub.page, run);
    stub.log("TypeError: cannot read properties of undefined");
    stub.log("a warning nobody fails on", "warning");
    stub.throw("Error: the page threw");
    check(run, "a check that holds", true);

    expect(finish(run)).toBe(false);
    expect(run.hydrationWarnings).toBe(0);
    expect(run.consoleErrors).toEqual(["TypeError: cannot read properties of undefined", "pageerror: Error: the page threw"]);
    expect(run.issues.map((issue) => issue.severity)).toEqual(["fail"]);
  });

  it("fails a run whose named check did not hold", () => {
    const run = report();
    check(run, "a check that broke", false);

    expect(finish(run)).toBe(false);
    expect(run.issues).toEqual([{ severity: "fail", what: "a check that broke", where: "test" }]);
  });
});
