import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App links for the iPhone and Android apps (app/api/app/links/route.ts).
  async rewrites() {
    return [
      { source: "/.well-known/apple-app-site-association", destination: "/api/app/links?file=apple" },
      { source: "/.well-known/assetlinks.json", destination: "/api/app/links?file=android" },
    ];
  },
};

export default nextConfig;
