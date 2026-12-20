import type { NextConfig } from "next";

// Chrome exposes `document.modelContext` only where the `tools`
// Permissions-Policy feature allows it and either the testing flag is on or the
// page is in the WebMCP origin trial (Chrome 149-156). The trial token is per
// origin and comes from the environment, never the repository; the root layout
// renders the same value as an `origin-trial` meta tag, and this header covers
// static files, which no meta tag reaches.
const nextConfig: NextConfig = {
  async headers() {
    const originTrialToken = process.env.NEXT_PUBLIC_WEBMCP_OT_TOKEN;
    return [
      {
        source: "/(.*)",
        headers: [
          // Stated explicitly so a platform default can never silently turn it off.
          { key: "Permissions-Policy", value: "tools=(self)" },
          ...(originTrialToken
            ? [{ key: "Origin-Trial", value: originTrialToken }]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
