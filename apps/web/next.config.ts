import type { NextConfig } from "next";

// Browser requests stay same-origin, preserving first-party session cookies.
// Vercel routes /api to the backend service at deployment ingress; keep this
// rewrite only for local Next.js development.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:4001";

const nextConfig: NextConfig = {
  experimental: {
    agentUpgrade: "security",
  },
  output: "standalone",
  async rewrites() {
    if (process.env.VERCEL) return [];

    return [
      { source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` },
    ];
  },
};

export default nextConfig;
