import type { NextConfig } from "next";
const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false, agentFeedback: false },
  devIndicators: false,
  images: { unoptimized: true },
  async redirects() {
    return [
      { source: "/home", destination: "/", permanent: true },
      { source: "/articles", destination: "/", permanent: true },
      { source: "/users/index", destination: "/users", permanent: true },
      { source: "/users/sign_in", destination: "/login", permanent: true },
      { source: "/users/edit", destination: "/profile", permanent: true },
    ];
  },
};
export default config;
