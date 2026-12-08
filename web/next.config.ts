import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2678400,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "crm.themanson.vn",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "cdn.themanson.vn",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
