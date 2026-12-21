import type { NextConfig } from "next";

const config: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: false,
  allowedDevOrigins: ["macmini.karim.cloud"],
};

export default config;
