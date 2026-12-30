import path from "node:path";
import type { NextConfig } from "next";

// En un workspace pnpm, Next y el resto de dependencias viven en la raíz del
// monorepo. Turbopack necesita ese directorio para resolverlas.
const workspaceRoot = path.resolve(process.cwd(), "..");

const nextConfig: NextConfig = {
  // Producción usa `next start`. No hace falta una imagen standalone.
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  turbopack: {
    root: workspaceRoot,
  },
  allowedDevOrigins: ["localhost", "127.0.0.1"],
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.pexels.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Nextjs-Cache", value: "" },
          { key: "X-Nextjs-Prerender", value: "" },
          { key: "X-Nextjs-Stale-Time", value: "" },
        ],
      },
    ];
  },
};

export default nextConfig;