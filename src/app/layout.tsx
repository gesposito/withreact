import type { Metadata, Viewport } from "next";
import { Albert_Sans, DM_Mono, Shantell_Sans } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

const display = Shantell_Sans({
  variable: "--font-display",
  weight: ["500", "700", "800"],
  subsets: ["latin"],
  display: "swap",
});

const body = Albert_Sans({
  variable: "--font-body",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  display: "swap",
});

const mono = DM_Mono({
  variable: "--font-mono",
  weight: ["400", "500"],
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "withreact",
  description:
    "Handoff tracker and Kickoff room: two products whose state is shared in the tab by every caller of its tools, over WebMCP.",
};

// One light theme on purpose; the theme colour is the site's `--bench` token.
export const viewport: Viewport = {
  colorScheme: "light",
  themeColor: "#ecede5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  // Chrome's WebMCP origin trial (149-156). The token is per origin and comes
  // from the environment; `next.config.ts` sends the same value as a header.
  const originTrialToken = process.env.NEXT_PUBLIC_WEBMCP_OT_TOKEN;
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <head>{originTrialToken ? <meta httpEquiv="origin-trial" content={originTrialToken} /> : null}</head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
