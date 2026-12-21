import type { NextConfig } from "next";

const config: NextConfig = {
  // Turbopack can reuse a chunk URL across development edits. Change the
  // query string once to bypass previously cached pre-party clients.
  ...(process.env.NODE_ENV === "development" && {
    deploymentId: "dev-party-v2",
    async headers() {
      return [
        {
          source: "/_next/static/:path*",
          headers: [
            { key: "Cache-Control", value: "private, no-store" },
            { key: "Cloudflare-CDN-Cache-Control", value: "no-store" },
          ],
        },
      ];
    },
  }),
  serverExternalPackages: ["@electric-sql/pglite"],
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  allowedDevOrigins: ["macmini.karim.cloud"],
};

export default config;
