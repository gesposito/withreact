"use client";

// The nav in every product header, so a person can move across apps from any
// page. Client-side navigation keeps the one registry and its activity feed.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

interface Product {
  href: string;
  label: string;
}

export interface SiteNavProps {
  /**
   * Rendered inside the nav, before the product links. The landing page labels
   * the pill with it; a product passes nothing and the pill holds its links
   * alone.
   */
  leading?: ReactNode;
}

/** The site's products, in the order the README lists them. */
export const PRODUCTS: readonly Product[] = [
  { href: "/handoff", label: "Handoff" },
  { href: "/kickoff", label: "Kickoff" },
];

/** A product is current on its route and anything under it; on the landing page at `/` neither is. */
export function isCurrent(href: string, pathname: string | null): boolean {
  if (pathname === null) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteNav({ leading }: SiteNavProps = {}) {
  const pathname = usePathname();
  return (
    <nav className="site-nav" aria-label="Products">
      {leading}
      {PRODUCTS.map(({ href, label }) => {
        const current = isCurrent(href, pathname);
        return (
          <Link
            key={href}
            href={href}
            className={`site-nav-link ${current ? "is-current" : ""}`}
            aria-current={current ? "page" : undefined}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
