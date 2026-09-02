// The site's front door: what react-model-context is, the one import and one
// wrapper that puts a page's own state under `document.modelContext`, the tool
// set that comes out of it, how the deriver and the registry work, the two
// products with their routes, the three callers of a page's tools and the
// repositories. The page holds no state, so it registers no tool; only its
// header is a client component, for the nav and the WebMCP status pill every
// page of the site carries.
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
const SUBHEAD_LEAD = "react-model-context puts what a React page renders under ";
const MODEL_CONTEXT = "document.modelContext";
const SUBHEAD_REST =
  ", as WebMCP tools, shared in the tab by every caller of its tools: the browser’s agent, a coding agent’s terminal through DevTools, and the person at the keyboard.";

/** What a token in the code card is coloured for. */
type Token = readonly [kind: "kw" | "api" | "str" | "app" | "plain", text: string];

/**
 * The whole of the app code a page needs, as coloured tokens. The text is the
 * source and nothing else, so the block still reads as the file it quotes.
 */
const PROOF: readonly Token[] = [
  ["kw", "import"],
  ["plain", " { "],
  ["api", "AutoTools"],
  ["plain", " } "],
  ["kw", "from"],
  ["plain", " "],
  ["str", '"react-model-context/auto"'],
  ["plain", ";\n\n"],
  ["kw", "export default function"],
  ["plain", " App() {\n  "],
  ["kw", "return"],
  ["plain", " (\n    <"],
  ["api", "AutoTools"],
  ["plain", " hud>\n      <"],
  ["app", "TodoApp"],
  ["plain", " />\n    </"],
  ["api", "AutoTools"],
  ["plain", ">\n  );\n}"],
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
    title: "The deriver reads what the page renders.",
    text: "DOM and React fiber, on the live page, and keeps reading as the page changes.",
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

/** Kickoff's four editors, each on a tab of its own, in the room's order. */
const KICKOFF_TABS = [
  { href: "/kickoff/brief", label: "Brief" },
  { href: "/kickoff/plan", label: "Plan" },
  { href: "/kickoff/diagram", label: "Diagram" },
  { href: "/kickoff/page", label: "Page" },
] as const;

/** Who reaches a page's tools, and how each one gets there. */
const CALLERS: readonly { chip: string; kind: "agent" | "person"; text: React.ReactNode }[] = [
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
        From a terminal, through DevTools: <code>chrome-devtools-mcp</code> or Puppeteer’s <code>page.webmcp</code>; it
        signs its calls with a name and gets its own chip in the page.
      </>
    ),
  },
  {
    chip: "The person",
    kind: "person",
    text: "The UI; asked in the page before anything destructive; their typed reason goes back to the agent as the tool’s result.",
  },
];

/** What the two repositories have to show for themselves. */
const NUMBERS = "1,189 library tests · 647 site tests · 20 spec-first changes";

export const metadata: Metadata = {
  title: "withreact · One import and one wrapper",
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
            One import and one wrapper.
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
              <span className={styles.ldFileName}>app.tsx</span>
              <span className={styles.ldBarNote}>one import · one wrapper</span>
            </div>
            <pre className={styles.ldCode}>
              {PROOF.map(([kind, text], index) => (
                <span key={index} className={TOKEN_CLASS[kind]}>
                  {text}
                </span>
              ))}
            </pre>
            <p className={styles.ldCardFoot}>No other app code. Install from the repository.</p>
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
                  {mark ? <span className={styles.ldToolMark}>{mark}</span> : null}
                </li>
              ))}
            </ul>
            <p className={styles.ldActivity}>
              <span className={`${styles.ldChip} ${styles.ldChipAgent}`}>Coding agent</span>
              <span className={styles.ldActivityVerb}>called</span>
              <span className={styles.ldActivityTool}>item.claim</span>
              <span className={styles.ldActivityWhen}>just now</span>
            </p>
            <p className={styles.ldYou}>
              <span className={`${styles.ldChip} ${styles.ldChipPerson}`}>You</span>
              <span className={styles.ldYouText}>
                are asked in the page before anything destructive. A decline goes back as the tool’s result.
              </span>
            </p>
            <div className={styles.ldActions}>
              <Link href="/handoff" className={`${styles.ldBtn} ${styles.ldPrimary}`}>
                Open the demo
              </Link>
              <a className={styles.ldBtn} href={LIBRARY_REPO} target="_blank" rel="noreferrer noopener">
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
              <h3 className={styles.ldStepTitle}>For a page you cannot edit:</h3>
              <p className={styles.ldStepText}>
                the same deriver is a script tag or a bookmarklet (<code>/auto.js</code>, 52 KB), with a status HUD.
              </p>
            </div>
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
                A tracker for people and agents, shared in the tab by every caller of its tools. 10 tools on an empty
                queue, 14 with the sample; taking an item off the person’s desk, changing a priority, approving and
                archiving ask in the page first.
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
                A launch room whose four editors are real open-source apps, each on a tab of its own with its own tools:
                Brief (Tiptap), Plan (react-big-calendar), Diagram (Excalidraw), Page (Puck). One instruction writes into
                all four while the person keeps editing.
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

        <section className={`${styles.ldSection} ${styles.ldCallers}`} aria-labelledby="who-calls">
          <h2 id="who-calls" className={styles.ldLabel}>
            Who calls the tools
          </h2>
          <div className={styles.ldCols}>
            {CALLERS.map(({ chip, kind, text }) => (
              <div key={chip} className={`${styles.ldCol} ${kind === "person" ? styles.ldColPerson : styles.ldColAgent}`}>
                <span className={`${styles.ldChip} ${kind === "person" ? styles.ldChipPerson : styles.ldChipAgent}`}>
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
            <a className={styles.ldFootLink} href={LIBRARY_REPO} target="_blank" rel="noreferrer noopener">
              library repository
            </a>
            <span className={styles.ldFootSep}>·</span>
            <a className={styles.ldFootLink} href={SITE_REPO} target="_blank" rel="noreferrer noopener">
              site repository
            </a>
          </div>
          <div className={styles.ldFootRow}>
            <span className={`${styles.ldFootNums} num`}>{NUMBERS}</span>
            <div className={styles.ldFootGap} />
            <span>Built for the WebMCP Challenge, 2026.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
