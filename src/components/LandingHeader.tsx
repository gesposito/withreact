"use client";

// The landing page's header on the site's frame: the site mark, a two-line
// brand whose second line names the API the page is about, the nav between the
// products under a "Live demos" label, and the WebMCP status pill. The root is
// not a product, so the nav marks neither link current and the header carries
// none of a product's own controls — no how-to, no menu, nothing a tool could
// reach.
import Link from "next/link";
import styles from "@/app/landing.module.css";
import { SiteNav } from "@/components/SiteNav";
import { StatusPill } from "@/components/StatusPill";

export function LandingHeader() {
  return (
    <header className={`top ${styles.ldTop}`}>
      <Link href="/" className={styles.ldBrand}>
        <span className={styles.ldMark} aria-hidden="true">
          w
        </span>
        <span className={styles.ldBrandText}>
          <span className={styles.ldWordmark}>withreact</span>
          <span className={styles.ldEyebrow}>
            WebMCP · document.modelContext
          </span>
        </span>
      </Link>
      <div className={styles.ldTopGap} />
      <SiteNav
        leading={<span className={styles.ldNavLabel}>Live demos</span>}
      />
      <StatusPill />
    </header>
  );
}
