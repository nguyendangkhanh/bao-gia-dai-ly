import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400,
    // crm.themanson.vn resolves to 127.0.0.1 on the production host (same server).
    // Allow the image optimizer to fetch from it; URLs are still limited by remotePatterns.
    dangerouslyAllowLocalIP: true,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.themanson.vn",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "themanson.b-cdn.net",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
