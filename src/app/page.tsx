// The site's front door: what react-model-context is, the one import and one
// wrapper that puts a page's own state under `document.modelContext`, how the
// deriver and the registry work, the two products with their routes, the three
// callers of a page's tools, the numbers and the repositories. The page holds no
// state, so it registers no tool; only its header is a client component, for the
// nav and the WebMCP status pill every page of the site carries.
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

/** The whole of the app code a page needs: one import and one wrapper. */
const PROOF = `import { AutoTools } from "react-model-context/auto";

export default function App() {
  return (
    <AutoTools hud>
      <TodoApp />
    </AutoTools>
  );
}`;

/** Kickoff's four editors, each on a tab of its own, in the room's order. */
const KICKOFF_TABS = [
  { href: "/kickoff/brief", label: "Brief" },
  { href: "/kickoff/plan", label: "Plan" },
  { href: "/kickoff/diagram", label: "Diagram" },
  { href: "/kickoff/page", label: "Page" },
] as const;

/** What the two repositories have to show for themselves; the licence closes the strip. */
const NUMBERS: readonly { value: string; label?: string }[] = [
  { value: "1,189", label: "library tests" },
  { value: "644", label: "site tests" },
  { value: "19", label: "spec-first changes on the site" },
  { value: "MIT" },
];

export const metadata: Metadata = {
  title: "withreact · One import and one wrapper",
  description: `${SUBHEAD_LEAD}${MODEL_CONTEXT}${SUBHEAD_REST}`,
};

export default function LandingPage() {
  return (
    <div className={styles.ldPage}>
      <LandingHeader />
      <main className={styles.ldMain}>
        <section className={styles.ldHero} aria-labelledby="landing-title">
          <div>
            <p className={styles.ldKicker}>WebMCP · {MODEL_CONTEXT}</p>
            <h1 id="landing-title" className={styles.ldTitle}>
              One import and one wrapper.
            </h1>
            <p className={styles.ldSub}>
              {SUBHEAD_LEAD}
              <code>{MODEL_CONTEXT}</code>
              {SUBHEAD_REST}
            </p>
            <div className={styles.ldActions}>
              <Link href="/handoff" className={`${styles.ldBtn} ${styles.ldPrimary}`}>
                Open the demo
              </Link>
              <a className={styles.ldBtn} href={LIBRARY_REPO} target="_blank" rel="noreferrer noopener">
                Read the code
              </a>
            </div>
          </div>
          <pre className={styles.ldProof}>
            <code>{PROOF}</code>
          </pre>
        </section>

        <section className={styles.ldSection} aria-labelledby="how-it-works">
          <h2 id="how-it-works" className={styles.ldLabel}>
            How it works
          </h2>
          <ol className={styles.ldSteps} role="list">
            <li className={styles.ldStep}>
              <b>The deriver reads what the page renders.</b> DOM and React fiber, on the live page, and keeps reading as
              the page changes.
            </li>
            <li className={styles.ldStep}>
              <b>The registry registers the tools.</b> Reference-counted holders, calls in flight drain before a tool is
              withdrawn, a change budget per page, and an activity feed of every call.
            </li>
            <li className={styles.ldStep}>
              <b>The person stays in charge.</b> “What the agent can see” lists every tool in the page; anything
              destructive asks in the page first, and a decline hands the agent the person’s own words as the tool’s
              result.
            </li>
          </ol>
          <p className={styles.ldAside}>
            <b>For a page you cannot edit:</b> the same deriver is a script tag or a bookmarklet (<code>/auto.js</code>,
            52 KB), with a status HUD.
          </p>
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
                  Open Handoff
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
                  Open Kickoff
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

        <section className={styles.ldSection} aria-labelledby="who-calls">
          <h2 id="who-calls" className={styles.ldLabel}>
            Who calls the tools
          </h2>
          <div className={styles.ldCols}>
            <div className={styles.ldCol}>
              <span className={`${styles.ldChip} ${styles.ldChipAgent}`}>Agent</span>
              <h3 className={styles.ldColTitle}>The browser’s agent</h3>
              <p className={styles.ldColText}>
                Chrome 152 or later on this origin (WebMCP origin trial), or the ChatGPT desktop app’s in-app browser
                with site tools on.
              </p>
            </div>
            <div className={styles.ldCol}>
              <span className={`${styles.ldChip} ${styles.ldChipAgent}`}>Coding agent</span>
              <h3 className={styles.ldColTitle}>A coding agent</h3>
              <p className={styles.ldColText}>
                From a terminal, through DevTools: <code>chrome-devtools-mcp</code> or Puppeteer’s{" "}
                <code>page.webmcp</code>; it signs its calls with a name and gets its own chip in the page.
              </p>
            </div>
            <div className={styles.ldCol}>
              <span className={`${styles.ldChip} ${styles.ldChipPerson}`}>Person</span>
              <h3 className={styles.ldColTitle}>The person</h3>
              <p className={styles.ldColText}>
                The UI; asked in the page before anything destructive; their typed reason goes back to the agent as the
                tool’s result.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.ldSection} aria-labelledby="built-spec-first">
          <h2 id="built-spec-first" className={styles.ldLabel}>
            Built spec-first
          </h2>
          <ul className={styles.ldNums} role="list">
            {NUMBERS.map(({ value, label }) => (
              <li key={value} className={styles.ldNumItem}>
                <span className={`${styles.ldNumValue} num`}>{value}</span>
                {label ? <span>{label}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      </main>
      <footer className={styles.ldFoot}>
        <div className={styles.ldFootInner}>
          <a className={styles.ldFootLink} href={LIBRARY_REPO} target="_blank" rel="noreferrer noopener">
            react-model-context
          </a>
          <span className={styles.ldFootSep}>·</span>
          <a className={styles.ldFootLink} href={SITE_REPO} target="_blank" rel="noreferrer noopener">
            withreact
          </a>
          <span className={styles.ldFootSep}>·</span>
          <span>MIT</span>
          <span className={styles.ldFootSep}>·</span>
          <span>Built for the WebMCP Challenge, 2026.</span>
        </div>
      </footer>
    </div>
  );
}
