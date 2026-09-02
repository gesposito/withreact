"use client";

// The landing page's header on the site's frame: the site mark, the wordmark
// back to the root, the eyebrow naming what the site is about, the nav between
// the products and the WebMCP status pill. The root is not a product, so the
// nav marks neither link current and the header carries none of a product's own
// controls — no how-to, no menu, nothing a tool could reach.
import Link from "next/link";
import styles from "@/app/landing.module.css";
import { SiteNav } from "@/components/SiteNav";
import { StatusPill } from "@/components/StatusPill";

/** The handoff the site is about: the person's arrow out, the agent's back. */
const SiteMark = () => (
  <svg className="brand-mark" viewBox="0 0 34 34" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="32" height="32" rx="8" fill="var(--paper)" stroke="var(--line)" />
    <path d="M8 12.5h14l-4-4" stroke="var(--human)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M26 21.5H12l4 4" stroke="var(--agent)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export function LandingHeader() {
  return (
    <header className={`top ${styles.ldTop}`}>
      <div className="brand">
        <SiteMark />
        <Link href="/" className="brand-name">
          withreact
        </Link>
        <span className="eyebrow">WebMCP</span>
      </div>
      <SiteNav />
      <div className="top-right">
        <StatusPill />
      </div>
    </header>
  );
}
