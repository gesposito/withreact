"use client";

// WebMCP's status in every product header: which client registered this page's
// tools, or, when there is none, the ways in. The pill opens a popover because
// the answer is never one word: a person on the wrong Chrome, or on a page the
// `tools` Permissions-Policy feature refused, needs to be told what to do next.
import { useCallback, useState, useSyncExternalStore } from "react";
import {
  useModelContextSupport,
  useRegistry,
  type ClientKind,
} from "react-model-context";

export interface StatusPillProps {
  /** True when a registration was refused with `NotAllowedError`. */
  policyBlocked?: boolean;
}

type PillState = "unknown" | "on" | "polyfill" | "none" | "blocked";

/** What the pill reads for each client the registry can be on. */
const CLIENT_LABEL: Record<ClientKind | "unknown", string> = {
  "chrome-native": "Chrome",
  "chatgpt-shim": "ChatGPT",
  polyfill: "polyfill",
  none: "none",
  unknown: "checking…",
};

const STATE_OF: Record<ClientKind | "unknown", PillState> = {
  "chrome-native": "on",
  "chatgpt-shim": "on",
  polyfill: "polyfill",
  none: "none",
  unknown: "unknown",
};

export function StatusPill({ policyBlocked = false }: StatusPillProps) {
  const registry = useRegistry();
  const [open, setOpen] = useState(false);
  // Runs detection and its poll for a context that arrives late.
  useModelContextSupport();

  // The registry answers which client it is on right now, and every detection
  // snapshot re-reads it, so a context installed late or the panel's polyfill
  // reaches the pill. The server and the hydrating render both say `unknown`.
  const subscribe = useCallback(
    (listener: () => void) => registry.support.subscribe(listener),
    [registry],
  );
  const client = useSyncExternalStore<ClientKind | "unknown">(
    subscribe,
    () => registry.client,
    () => "unknown",
  );

  const state: PillState = policyBlocked ? "blocked" : STATE_OF[client];
  const label = policyBlocked ? "blocked" : CLIENT_LABEL[client];

  return (
    <div className={`pill-wrap is-${state}`}>
      <button
        type="button"
        className={`pill is-${state}`}
        aria-expanded={open}
        aria-label={`WebMCP client: ${label}`}
        onClick={() => setOpen((was) => !was)}
      >
        <i className="pill-dot" aria-hidden="true" />
        <span className="pill-label">{label}</span>
      </button>
      {open ? (
        <div className="pill-pop" role="dialog" aria-label="WebMCP status">
          <PopoverBody state={state} />
        </div>
      ) : null}
    </div>
  );
}

function PopoverBody({ state }: { state: PillState }) {
  if (state === "blocked") {
    return (
      <p>
        A tool registration was refused with <code>NotAllowedError</code>: the{" "}
        <code>tools</code> Permissions-Policy feature does not allow this
        document. The site sends <code>Permissions-Policy: tools=(self)</code>;
        an embedding frame has to allow it too.
      </p>
    );
  }
  if (state === "none") {
    return (
      <>
        <p>
          <code>document.modelContext</code> is missing, so nothing can register
          tools yet. Two ways in:
        </p>
        <ol>
          <li>
            Chrome 152+: open <code>chrome://flags/#enable-webmcp-testing</code>
            , enable it and relaunch.
          </li>
          <li>
            Open this page in the ChatGPT desktop app and use its Site tools
            popover.
          </li>
        </ol>
        <p>
          In any other browser, the panel&rsquo;s in-page polyfill installs the
          library&rsquo;s testing fake as <code>document.modelContext</code>, so
          the tool list, the console and the activity feed still work.
        </p>
      </>
    );
  }
  if (state === "polyfill") {
    return (
      <p>
        The in-page polyfill is installed as <code>document.modelContext</code>:
        the library&rsquo;s testing fake. Tools register and run, and no browser
        agent sees them.
      </p>
    );
  }
  if (state === "on") {
    return (
      <p>
        This page&rsquo;s tools are registered on the browser&rsquo;s WebMCP
        client and are callable by its agent.
      </p>
    );
  }
  return (
    <p>
      Looking for <code>document.modelContext</code>…
    </p>
  );
}
