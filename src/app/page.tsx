// The site's front door: what react-model-context is, in the order the page
// says it. The entry's name is the headline; the proof beside it is an authored
// tool of the brief, next to the tool set Handoff's panel shows. Then how hooks
// register a page's tools, how the registry registers them and how the person
// stays in charge, with the deriver's path as the aside; the four packages of
// the library; the two products with their routes; the three callers of a
// page's tools; the repositories. The page holds no state, so it registers no
// tool; only its header is a client component, for the nav and the WebMCP
// status pill every page of the site carries.
import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { LandingHeader } from "@/components/LandingHeader";
import styles from "./landing.module.css";

/** The two repositories behind the site, both MIT. */
const LIBRARY_REPO = "https://github.com/gesposito/react-model-context";
const SITE_REPO = "https://github.com/gesposito/withreact";

/**
 * The subhead, split at the API it names so the page can set that in mono while
 * the document's description reads as the one sentence it is.
 */
const SUBHEAD_LEAD =
  "react-model-context puts a React page’s tools, authored from hooks or derived from what the page renders, under ";
const MODEL_CONTEXT = "document.modelContext";
const SUBHEAD_REST =
  ", as WebMCP tools, shared in the tab by every caller of its tools: the browser’s agent, a coding agent’s terminal through DevTools, and the person at the keyboard.";

/** What a token in the code card is coloured for. */
type Token = readonly [
  kind: "kw" | "api" | "str" | "app" | "plain",
  text: string,
];

/**
 * An excerpt of the brief's tool file, as coloured tokens: the hook call that
 * registers the pane's tools, around one definition with its description
 * shortened, its `title` and its `as` and `ctx` parameters left out, and the
 * body of `execute` elided; the rest is the file's own text.
 */
const PROOF: readonly Token[] = [
  ["kw", "import"],
  ["plain", " { "],
  ["api", "useWebMCPTools"],
  ["plain", " } "],
  ["kw", "from"],
  ["plain", " "],
  ["str", '"react-model-context"'],
  ["plain", ";\n"],
  ["kw", "import"],
  ["plain", " { "],
  ["api", "defineTool"],
  ["plain", " } "],
  ["kw", "from"],
  ["plain", " "],
  ["str", '"@/kickoff/lib/surface"'],
  ["plain", ";\n\n"],
  ["api", "useWebMCPTools"],
  ["plain", "([\n  "],
  ["api", "defineTool"],
  ["plain", "({\n    name: "],
  ["str", '"brief.insert"'],
  ["plain", ",\n    description: "],
  ["str", '"Adds markdown at the end or under a heading."'],
  [
    "plain",
    ",\n    inputSchema: insertSchema,\n    annotations: { readOnlyHint: false },\n    execute: ",
  ],
  ["kw", "async"],
  [
    "plain",
    " ({ content, after_heading }) => { /* … */ },\n  }),\n], { owner: ",
  ],
  ["str", '"BriefTools"'],
  ["plain", " });"],
];

const TOKEN_CLASS: Record<Token[0], string | undefined> = {
  kw: styles.ldTokKw,
  api: styles.ldTokApi,
  str: styles.ldTokStr,
  app: styles.ldTokApp,
  plain: undefined,
};

/**
 * Six of the fourteen tools Handoff registers with the sample, with the marks
 * its own panel gives them: a tool that only reads, one that asks the person
 * before it takes what they hold, and the one that is destructive.
 */
const HANDOFF_TOOLS: readonly { name: string; mark?: string }[] = [
  { name: "tracker.snapshot", mark: "read-only" },
  { name: "item.claim", mark: "asks you" },
  { name: "item.progress" },
  { name: "item.request_review" },
  { name: "review.approve", mark: "asks you" },
  { name: "tracker.archive_done", mark: "asks you · destructive" },
];

/** How the library works, in the order the page explains it. */
const STEPS: readonly { title: string; text: string }[] = [
  {
    title: "Hooks register the page’s tools.",
    text: "useWebMCPTools registers a list of tools, diffed by name; useSnapshotTool registers the read-only “what is on screen” tool. A tool lives as long as its component, and on the ChatGPT desktop shim a scoped tool stays registered and answers SCOPE_INACTIVE.",
  },
  {
    title: "The registry registers the tools.",
    text: "Reference-counted holders, calls in flight drain before a tool is withdrawn, a change budget per page, and an activity feed of every call.",
  },
  {
    title: "The person stays in charge.",
    text: "“What the agent can see” lists every tool in the page; anything destructive asks in the page first, and a decline hands the agent the person’s own words as the tool’s result.",
  },
];

/**
 * The library's four packages: what each one holds and the entry points it
 * publishes, in the words of its README, the core first.
 */
const PACKAGES: readonly {
  name: string;
  text: string;
  entries: readonly { path: string; note?: string }[];
}[] = [
  {
    name: "model-context",
    text: "The framework-free core: a registry that owns every browser registration, the client facts it adapts to, a change budget, an activity feed and a behavioural test double.",
    entries: [{ path: "model-context" }, { path: "model-context/testing" }],
  },
  {
    name: "react-model-context",
    text: "React 19 bindings: the provider, useWebMCPTools and useSnapshotTool, <Tool> and <ToolScope>, the collaboration layer, and every export of the core.",
    entries: [
      { path: "react-model-context" },
      { path: "react-model-context/jsx", note: "declarative forms" },
      { path: "react-model-context/panel", note: "the agent panel" },
      { path: "react-model-context/auto", note: "the wrapper" },
    ],
  },
  {
    name: "model-context-auto",
    text: "The deriver: a WebMCP tool set from what a React page renders, registered through the same registry; the engine, the status HUD and the standalone script-tag bundle.",
    entries: [
      { path: "model-context-auto" },
      { path: "/auto.js", note: "the bundle on this site" },
    ],
  },
  {
    name: "model-context-drive",
    text: "Private, not published: drives a page’s tools from outside the tab through DevTools, for a coding agent in a terminal; the mcd command and its JSON transcript.",
    entries: [{ path: "mcd", note: "the command" }],
  },
];

/** Kickoff's four editors, each on a tab of its own, in the room's order. */
const KICKOFF_TABS = [
  { href: "/kickoff/brief", label: "Brief" },
  { href: "/kickoff/plan", label: "Plan" },
  { href: "/kickoff/diagram", label: "Diagram" },
  { href: "/kickoff/page", label: "Page" },
] as const;

/** Who reaches a page's tools, and how each one gets there. */
const CALLERS: readonly {
  chip: string;
  kind: "agent" | "person";
  text: React.ReactNode;
}[] = [
  {
    chip: "The browser’s agent",
    kind: "agent",
    text: "Chrome 152 or later on this origin (WebMCP origin trial), or the ChatGPT desktop app’s in-app browser with site tools on.",
  },
  {
    chip: "A coding agent",
    kind: "agent",
    text: (
      <>
        From a terminal, through DevTools: <code>chrome-devtools-mcp</code> or
        Puppeteer’s <code>page.webmcp</code>; it signs its calls with a name and
        gets its own chip in the page.
      </>
    ),
  },
  {
    chip: "The person",
    kind: "person",
    text: "The UI; asked in the page before anything destructive; their typed reason goes back to the agent as the tool’s result.",
  },
];

export const metadata: Metadata = {
  title: "withreact · WebMCP for React",
  description: `${SUBHEAD_LEAD}${MODEL_CONTEXT}${SUBHEAD_REST}`,
};

export default function LandingPage() {
  return (
    <div className={styles.ldPage}>
      <LandingHeader />
      <main>
        <section className={styles.ldHero} aria-labelledby="landing-title">
          <p className={styles.ldKicker}>WebMCP · {MODEL_CONTEXT}</p>
          <h1 id="landing-title" className={styles.ldTitle}>
            WebMCP for React.
          </h1>
          <p className={styles.ldSub}>
            {SUBHEAD_LEAD}
            <code>{MODEL_CONTEXT}</code>
            {SUBHEAD_REST}
          </p>
        </section>

        <div className={styles.ldProofGrid}>
          <article className={styles.ldCodeCard}>
            <div className={styles.ldCardBar}>
              <span className={styles.ldFileName}>BriefTools.tsx</span>
              <span className={styles.ldBarNote}>
                one hook · one entry per tool
              </span>
            </div>
            <pre className={styles.ldCode}>
              {PROOF.map(([kind, text], index) => (
                <span key={index} className={TOKEN_CLASS[kind]}>
                  {text}
                </span>
              ))}
            </pre>
            <p className={styles.ldCardFoot}>
              For a page with no tools of its own: one import and one wrapper,
              no other app code; the deriver reads what it renders. Install from
              the repository.
            </p>
          </article>

          <article className={styles.ldPanelCard} aria-labelledby="panel-title">
            <div className={styles.ldCardBar}>
              <h2 id="panel-title" className={styles.ldPanelTitle}>
                Handoff · what the agent can see
              </h2>
              <span className={styles.ldBarNote}>14 tools with the sample</span>
            </div>
            <ul className={styles.ldToolList} role="list">
              {HANDOFF_TOOLS.map(({ name, mark }) => (
                <li key={name} className={styles.ldToolRow}>
                  <span className={styles.ldToolName}>{name}</span>
                  {mark ? (
                    <span className={styles.ldToolMark}>{mark}</span>
                  ) : null}
                </li>
              ))}
            </ul>
            <p className={styles.ldActivity}>
              <span className={`${styles.ldChip} ${styles.ldChipAgent}`}>
                Coding agent
              </span>
              <span className={styles.ldActivityVerb}>called</span>
              <span className={styles.ldActivityTool}>item.claim</span>
              <span className={styles.ldActivityWhen}>just now</span>
            </p>
            <p className={styles.ldYou}>
              <span className={`${styles.ldChip} ${styles.ldChipPerson}`}>
                You
              </span>
              <span className={styles.ldYouText}>
                are asked in the page before anything destructive. A decline
                goes back as the tool’s result.
              </span>
            </p>
            <div className={styles.ldActions}>
              <Link
                href="/handoff"
                className={`${styles.ldBtn} ${styles.ldPrimary}`}
              >
                Open the demo
              </Link>
              <a
                className={styles.ldBtn}
                href={LIBRARY_REPO}
                target="_blank"
                rel="noreferrer noopener"
              >
                Read the code
              </a>
            </div>
          </article>
        </div>

        <section className={styles.ldBand} aria-labelledby="how-it-works">
          <div className={styles.ldBandInner}>
            <h2 id="how-it-works" className={styles.ldLabel}>
              How it works
            </h2>
            <ol className={styles.ldSteps} role="list">
              {STEPS.map(({ title, text }, index) => (
                <li key={title} className={styles.ldStep}>
                  <span className={styles.ldStepNum}>{`0${index + 1}`}</span>
                  <h3 className={styles.ldStepTitle}>{title}</h3>
                  <p className={styles.ldStepText}>{text}</p>
                </li>
              ))}
            </ol>
            <div className={styles.ldAside}>
              <span className={styles.ldStepNum} aria-hidden="true">
                —
              </span>
              <h3 className={styles.ldStepTitle}>
                For a page with no tools of its own:
              </h3>
              <p className={styles.ldStepText}>
                the deriver builds a floor of tools from what the page renders:{" "}
                <code>&lt;AutoTools&gt;</code> in React, or, for a page you
                cannot edit, a script tag or a bookmarklet (
                <code>/auto.js</code>) with a status HUD.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.ldSection} aria-labelledby="the-library">
          <h2 id="the-library" className={styles.ldLabel}>
            What the library gives you
          </h2>
          <div className={styles.ldCards}>
            {PACKAGES.map(({ name, text, entries }) => (
              <article key={name} className={styles.ldCard}>
                <h3 className={styles.ldCardTitle}>
                  <code>{name}</code>
                </h3>
                <p className={styles.ldCardText}>{text}</p>
                <p className={styles.ldCardText}>
                  {entries.map(({ path, note }, index) => (
                    <Fragment key={path}>
                      {index === 0 ? null : " · "}
                      <code>{path}</code>
                      {note === undefined ? null : ` (${note})`}
                    </Fragment>
                  ))}
                </p>
                <div className={styles.ldCardLinks}>
                  <a
                    className={styles.ldOpen}
                    href={LIBRARY_REPO}
                    target="_blank"
                    rel="noreferrer noopener"
                  >
                    In the repository →
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.ldSection} aria-labelledby="the-demo">
          <h2 id="the-demo" className={styles.ldLabel}>
            The demo
          </h2>
          <div className={styles.ldCards}>
            <article className={styles.ldCard}>
              <h3 className={styles.ldCardTitle}>Handoff</h3>
              <p className={styles.ldCardText}>
                A tracker for people and agents, shared in the tab by every
                caller of its tools. 10 tools on an empty queue, 14 with the
                sample; taking an item off the person’s desk, changing a
                priority, approving and archiving ask in the page first.
              </p>
              <div className={styles.ldCardLinks}>
                <Link href="/handoff" className={styles.ldOpen}>
                  Open Handoff →
                </Link>
              </div>
            </article>
            <article className={styles.ldCard}>
              <h3 className={styles.ldCardTitle}>Kickoff</h3>
              <p className={styles.ldCardText}>
                A launch room whose four editors are real open-source apps, each
                on a tab of its own with its own tools: Brief (Tiptap), Plan
                (react-big-calendar), Diagram (Excalidraw), Page (Puck). One
                instruction writes into all four while the person keeps editing.
              </p>
              <div className={styles.ldCardLinks}>
                <Link href="/kickoff" className={styles.ldOpen}>
                  Open Kickoff →
                </Link>
                <span className={styles.ldTabs}>
                  {KICKOFF_TABS.map(({ href, label }) => (
                    <Link key={href} href={href} className={styles.ldTab}>
                      {label}
                    </Link>
                  ))}
                </span>
              </div>
            </article>
          </div>
        </section>

        <section
          className={`${styles.ldSection} ${styles.ldCallers}`}
          aria-labelledby="who-calls"
        >
          <h2 id="who-calls" className={styles.ldLabel}>
            Who calls the tools
          </h2>
          <div className={styles.ldCols}>
            {CALLERS.map(({ chip, kind, text }) => (
              <div
                key={chip}
                className={`${styles.ldCol} ${kind === "person" ? styles.ldColPerson : styles.ldColAgent}`}
              >
                <span
                  className={`${styles.ldChip} ${kind === "person" ? styles.ldChipPerson : styles.ldChipAgent}`}
                >
                  {chip}
                </span>
                <p className={styles.ldColText}>{text}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className={styles.ldFoot}>
        <div className={styles.ldFootInner}>
          <div className={styles.ldFootRow}>
            <span className={styles.ldFootName}>react-model-context</span>
            <span className={styles.ldFootSep}>·</span>
            <span className={styles.ldFootName}>withreact</span>
            <span className={styles.ldFootSep}>·</span>
            <span>MIT</span>
            <span className={styles.ldFootSep}>·</span>
            <a
              className={styles.ldFootLink}
              href={LIBRARY_REPO}
              target="_blank"
              rel="noreferrer noopener"
            >
              library repository
            </a>
            <span className={styles.ldFootSep}>·</span>
            <a
              className={styles.ldFootLink}
              href={SITE_REPO}
              target="_blank"
              rel="noreferrer noopener"
            >
              site repository
            </a>
          </div>
          <div className={styles.ldFootRow}>
            <span>Built for the WebMCP Challenge, 2026.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
