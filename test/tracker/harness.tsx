// The tracker mounted the way the page mounts it — the site's registry and
// agent layer, the tracker's store, its tools and the confirmation host — over
// the library's testing fake, so a test can call a tool the way an agent would
// and read the store back.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  createFakeModelContext,
  type FakeModelContext,
  type FakePreset,
} from "model-context/testing";
import {
  AgentProvider,
  ModelContextProvider,
  ConfirmationHost,
} from "react-model-context";
import type { ReactNode } from "react";
import { expect } from "vitest";
import { ARM_DELAY_MS, ConfirmDialog } from "@/components/ConfirmDialog";
import { TrackerTools } from "@/tracker/components/TrackerTools";
import { catalogEntry, CONFIRM_LABELS } from "@/tracker/lib/catalog";
import { TrackerStoreProvider, useTracker } from "@/tracker/lib/store";
import {
  EMPTY_TRACKER,
  serialize,
  STORAGE_KEY,
  type TrackerState,
} from "@/tracker/lib/tracker";

export interface TrackerHarness {
  fake: FakeModelContext;
  /** The tracker as the store holds it right now. */
  state(): TrackerState;
  /** The tools registered through the registry, sorted. */
  toolNames(): string[];
  /** What the native client lists: the registry's tools plus the declarative forms in the page. */
  pageToolNames(): string[];
  /** Calls a tool the way a page-side caller would; the promise stays pending while a confirmation is open. */
  call(name: string, args?: Record<string, unknown>): Promise<unknown>;
  /** Waits for the fake's acks and toolchange events, inside act(). */
  settle(): Promise<void>;
  dispose(): void;
}

/**
 * Mounts the tracker with `tracker` already stored, so the store hydrates from
 * it instead of fetching the seed. `children` adds a product component the
 * test needs beside the tools (the sprint form, the queue).
 */
export async function mountTracker(
  options: {
    preset?: FakePreset;
    tracker?: TrackerState;
    children?: ReactNode;
  } = {},
): Promise<TrackerHarness> {
  const {
    preset = "chrome152",
    tracker = { ...EMPTY_TRACKER, hydrated: true },
    children,
  } = options;
  window.localStorage.setItem(STORAGE_KEY, serialize(tracker));
  const fake = createFakeModelContext({ preset });
  const uninstall = fake.install();

  // The store belongs to its provider; this reader hands the test what the
  // React tree is seeing after every change.
  let current: TrackerState = EMPTY_TRACKER;
  const Probe = () => {
    current = useTracker();
    return null;
  };

  await act(async () => {
    render(
      <ModelContextProvider>
        <AgentProvider>
          <TrackerStoreProvider>
            <Probe />
            <TrackerTools />
            {children}
            <ConfirmationHost
              render={(request) => (
                <ConfirmDialog
                  key={request.id}
                  request={request}
                  lookup={catalogEntry}
                  confirmLabels={CONFIRM_LABELS}
                />
              )}
            />
          </TrackerStoreProvider>
        </AgentProvider>
      </ModelContextProvider>,
    );
    await fake.settle();
  });

  const settle = async () => {
    await act(async () => {
      await fake.settle();
    });
  };

  return {
    fake,
    state: () => current,
    toolNames: () =>
      fake
        .tools()
        .map((entry) => entry.name)
        .sort(),
    pageToolNames: () => {
      const declarative = [...document.querySelectorAll("form[toolname]")].map(
        (form) => form.getAttribute("toolname") ?? "",
      );
      return [
        ...fake.tools().map((entry) => entry.name),
        ...declarative,
      ].sort();
    },
    call: (name, args = {}) => fake.executeTool(name, args),
    settle,
    dispose: uninstall,
  };
}

/** Runs `work` inside act() so a tool's dispatch and commit land before the assertions. */
export async function run<T>(work: () => Promise<T>): Promise<T> {
  let value!: T;
  await act(async () => {
    value = await work();
  });
  return value;
}

export interface PendingCall {
  /** Resolves once the person has answered and the tool returned. */
  settled: Promise<unknown>;
  /** The tool's result, once `settled` has been awaited. */
  result(): unknown;
}

/** Calls a tool that asks the person and waits for its dialog, leaving the call pending. */
export async function ask(
  harness: TrackerHarness,
  name: string,
  args: Record<string, unknown>,
  title: string | RegExp,
): Promise<PendingCall> {
  let value: unknown;
  const settled = harness.call(name, args).then((answer) => {
    value = answer;
    return answer;
  });
  await harness.settle();
  await screen.findByText(title);
  return { settled, result: () => value };
}

/** Declines the open confirmation with a reason the agent reads back. */
export function decline(reason: string): void {
  fireEvent.change(screen.getByLabelText(/Tell the agent why/), {
    target: { value: reason },
  });
  fireEvent.click(screen.getByRole("button", { name: "Decline with reason" }));
}

/** Waits for the confirm control named `label` to arm, then presses it. */
export async function confirmWith(label: string): Promise<void> {
  const button = () =>
    screen.getByRole("button", { name: label }) as HTMLButtonElement;
  await waitFor(() => expect(button().disabled).toBe(false), {
    timeout: ARM_DELAY_MS * 8,
  });
  fireEvent.click(button());
}

/** Lets the pending call finish after the person answered. */
export async function finish(
  harness: TrackerHarness,
  pending: PendingCall,
): Promise<void> {
  await act(async () => {
    await pending.settled;
    await harness.fake.settle();
  });
}
