import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["node:sqlite", "mysql2"],
  typescript: {
    ignoreBuildErrors: true,
  },
  experimental: {
    serverActions: {
      allowedOrigins: [
        "localhost",
        "localhost:80",
        "localhost:3000",
        "localhost:4003",
        "127.0.0.1",
        "127.0.0.1:80",
        "127.0.0.1:3000",
        "127.0.0.1:4003",
        "192.168.*.*:4003",
        "10.*.*.*:4003",
      ],
    },
  },
};

export default nextConfig;
