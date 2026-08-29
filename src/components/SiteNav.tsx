"use client";

// The nav in every product header, so a person can move across apps from any
// page. Client-side navigation keeps the one registry and its activity feed.
import Link from "next/link";
import { usePathname } from "next/navigation";

interface Product {
  href: string;
  label: string;
}

/** The site's products, in the order the README lists them. */
export const PRODUCTS: readonly Product[] = [
  { href: "/", label: "Handoff" },
  { href: "/kickoff", label: "Kickoff" },
];

/** `/kickoff` is current on `/kickoff` and anything under it; `/` only on itself. */
export function isCurrent(href: string, pathname: string | null): boolean {
  if (pathname === null) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteNav() {
  const pathname = usePathname();
  return (
    <nav className="site-nav" aria-label="Products">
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
