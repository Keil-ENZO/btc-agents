import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Hosts allowed to open the dev server besides localhost, e.g. a Tailscale IP.
  allowedDevOrigins: (process.env.DEV_ORIGINS ?? "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean),
  transpilePackages: ["@workspace/ui"],
}

export default nextConfig
