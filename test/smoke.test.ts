import { createFakeModelContext } from "model-context/testing";
import { afterEach, describe, expect, it } from "vitest";

/** `document.modelContext` is not in lib.dom yet; read it through one narrowing. */
const modelContextOf = (doc: Document): unknown =>
  (doc as Document & { modelContext?: unknown }).modelContext;

let uninstall: (() => void) | undefined;

afterEach(() => {
  uninstall?.();
  uninstall = undefined;
});

describe("Requirement: Test, typecheck and build scripts", () => {
  it("runs unit tests in a DOM environment with the library's testing fake available", () => {
    expect(typeof document).toBe("object");
    expect(modelContextOf(document)).toBeUndefined();

    const fake = createFakeModelContext({ preset: "chrome152" });
    uninstall = fake.install();

    expect(modelContextOf(document)).toBe(fake.modelContext);
  });
});
