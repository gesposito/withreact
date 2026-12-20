// The label font's load, over a `document.fonts` this test drives: the wait
// for the editor to register the face before the load is asked for, the one
// load shared by every caller, and the timeout that warns once and stays
// settled.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FONT_TIMEOUT_MS,
  LABEL_FONT,
  loadLabelFont,
  resetLabelFontForTests,
} from "@/kickoff/surfaces/diagram/fonts";

/** A face as the editor registers one: the family, quoted the way CSS allows. */
const EXCALIFONT = { family: '"Excalifont"' };

/** The `document.fonts` under test: the faces it holds, and the loads asked of it. */
interface FakeFonts {
  faces: Set<{ family: string }>;
  asked: string[];
  restore: () => void;
}

/**
 * Puts a font set on the document in place of the one jsdom does not have —
 * a set of faces the test may add to, with a `load` the test answers — and
 * hands back the way to take it off again.
 */
function installFonts(
  faces: Array<{ family: string }> = [],
  load: () => Promise<unknown> = async () => [],
): FakeFonts {
  const held = Object.getOwnPropertyDescriptor(document, "fonts");
  const asked: string[] = [];
  const fonts = Object.assign(new Set(faces), {
    load(font: string) {
      asked.push(font);
      return load();
    },
  });
  Object.defineProperty(document, "fonts", {
    value: fonts,
    configurable: true,
  });
  return {
    faces: fonts,
    asked,
    restore() {
      if (held === undefined)
        delete (document as unknown as { fonts?: unknown }).fonts;
      else Object.defineProperty(document, "fonts", held);
    },
  };
}

let fonts: FakeFonts | null = null;

beforeEach(() => {
  resetLabelFontForTests();
});

afterEach(() => {
  fonts?.restore();
  fonts = null;
  resetLabelFontForTests();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Requirement: diagram.add draws shapes and bound arrows in one call — Scenario: Labels are measured with the label font", () => {
  it("waits for the editor to register the face before it asks for the load", async () => {
    vi.useFakeTimers();
    fonts = installFonts();
    const settled = vi.fn();
    const pending = loadLabelFont().then(settled);

    // The editor hands its API over before its faces reach the document; the
    // face arrives 120 ms later, and the next look, 30 ms after that, finds it.
    await vi.advanceTimersByTimeAsync(120);
    expect(fonts.asked).toEqual([]);
    expect(settled).not.toHaveBeenCalled();
    fonts.faces.add(EXCALIFONT);
    await vi.advanceTimersByTimeAsync(30);
    await pending;

    expect(fonts.asked).toEqual([LABEL_FONT]);
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it("shares one load between the pane and every call", async () => {
    fonts = installFonts([EXCALIFONT]);

    const first = loadLabelFont();
    const second = loadLabelFont();
    await Promise.all([first, second]);

    expect(second).toBe(first);
    expect(fonts.asked).toEqual([LABEL_FONT]);
    // A call after the load has settled waits on the same settled promise.
    expect(loadLabelFont()).toBe(first);
    expect(fonts.asked).toEqual([LABEL_FONT]);
  });

  it("gives up at the timeout when no face ever appears, warns once, and stays given up", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fonts = installFonts();
    const settled = vi.fn();
    const pending = loadLabelFont().then(settled);

    await vi.advanceTimersByTimeAsync(FONT_TIMEOUT_MS - 1);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await pending;

    expect(settled).toHaveBeenCalledTimes(1);
    expect(fonts.asked).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain(LABEL_FONT);
    expect(warn.mock.calls[0][0]).toContain(`${FONT_TIMEOUT_MS} ms`);

    // The face arriving later changes nothing: the load timed out once, and
    // every call after it is answered at once without another warning.
    fonts.faces.add(EXCALIFONT);
    const again = loadLabelFont();
    await vi.advanceTimersByTimeAsync(FONT_TIMEOUT_MS);
    await again;
    expect(fonts.asked).toEqual([]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("gives up at the timeout when the face is there but its load never settles", async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    fonts = installFonts([EXCALIFONT], () => new Promise(() => {}));
    const settled = vi.fn();
    const pending = loadLabelFont().then(settled);

    await vi.advanceTimersByTimeAsync(FONT_TIMEOUT_MS);
    await pending;

    expect(fonts.asked).toEqual([LABEL_FONT]);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("asks for the load at once where the font set cannot be walked", async () => {
    const held = Object.getOwnPropertyDescriptor(document, "fonts");
    const asked: string[] = [];
    Object.defineProperty(document, "fonts", {
      value: {
        load(font: string) {
          asked.push(font);
          return Promise.resolve([]);
        },
      },
      configurable: true,
    });

    try {
      await loadLabelFont();
      expect(asked).toEqual([LABEL_FONT]);
    } finally {
      if (held === undefined)
        delete (document as unknown as { fonts?: unknown }).fonts;
      else Object.defineProperty(document, "fonts", held);
    }
  });

  it("resolves at once where the document has no font set", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(document.fonts).toBeUndefined();

    await loadLabelFont();

    expect(warn).not.toHaveBeenCalled();
  });
});
