import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  // The Paseo plugin runs on another origin and loads these public assets directly.
  async headers() {
    const cors = [{ key: "Access-Control-Allow-Origin", value: "*" }];
    return [
      { source: "/_next/static/media/:path*", headers: cors },
      { source: "/fonts/:path*", headers: cors },
      { source: "/bg/:path*", headers: cors },
      { source: "/me/:file(hao-[a-z]+\\.png)", headers: cors },
    ];
  },
};

export default nextConfig;
