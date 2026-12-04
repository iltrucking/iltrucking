import type { NextConfig } from "next";
import legacy from "./src/legacy/manifest.json";

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  async rewrites() {
    return {
      beforeFiles: Object.entries(legacy.routes).map(([source, destination]) => ({ source, destination })),
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return Object.entries(legacy.redirects).map(([source, destination]) => ({ source, destination, permanent: true }));
  },
};

export default config;
