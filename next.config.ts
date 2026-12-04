import type { NextConfig } from "next";
import legacy from "./src/legacy/manifest.json";

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  outputFileTracingIncludes: {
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
    return Object.entries(legacy.redirects).map(([source, destination]) => ({ source, destination, permanent: true }));
  },
};

export default config;
