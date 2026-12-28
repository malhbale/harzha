import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Catalogue photos have revocable visibility. Only static demo assets
  // belong in the built-in optimizer's shared cache.
  images: { localPatterns: [{ pathname: "/demo/**", search: "" }] },
  async rewrites() {
    return [{
      source: "/api/v1/:path*",
      destination: `${process.env.API_BASE_URL ?? "http://127.0.0.1:8080"}/api/v1/:path*`,
    }];
  },
};

export default nextConfig;
