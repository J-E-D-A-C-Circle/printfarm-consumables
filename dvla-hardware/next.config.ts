import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["node:sqlite", "mysql2"],
  experimental: {
    serverActions: {
      allowedOrigins: [
        "localhost",
        "localhost:80",
        "localhost:3000",
        "localhost:3002",
        "localhost:4002",
        "127.0.0.1",
        "127.0.0.1:80",
        "127.0.0.1:3000",
        "127.0.0.1:3002",
        "127.0.0.1:4002",
        "192.168.*.*:3002",
        "192.168.*.*:4002",
        "10.*.*.*:3002",
        "10.*.*.*:4002",
      ],
    },
  },
};

export default nextConfig;
