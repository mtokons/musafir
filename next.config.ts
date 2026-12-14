import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export for Firebase Hosting on the free Spark plan (no server runtime).
  output: "export",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;