import type { NextConfig } from "next";
import legacy from "./src/legacy/manifest.json";

const config: NextConfig = {
  agentRules: false,
  devIndicators: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  experimental: { agentUpgrade: false },
  outputFileTracingIncludes: {
    "/events{,/**}": ["./public" + legacy.routes["/"]],
    "/site-content/*": ["./public/legacy-pages/**/*.html"],
    "/staff/content": ["./public/legacy-pages/**/*.html"],
    "/staff/content/preview/*": ["./public/legacy-pages/**/*.html"],
  },
  async rewrites() {
    return {
      beforeFiles: Object.entries(legacy.routes).map(([source, file]) => ({
        source, destination: file.replace("/legacy-pages/", "/site-content/").replace(/\.html$/, ""),
      })),
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      { source: "/staff/registrations", destination: "/staff/events", permanent: false },
      { source: "/staff/registrations/:eventId", destination: "/staff/events/:eventId/registrations", permanent: false },
      { source: "/staff/registrations/:eventId/export", destination: "/staff/events/:eventId/registrations/export", permanent: false },
      ...Object.entries(legacy.redirects).map(([source, destination]) => ({ source, destination, permanent: true })),
    ];
  },
};

export default config;
