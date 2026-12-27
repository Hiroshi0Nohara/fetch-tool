import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * The hosted preview in this workspace is served from a proxied host, so the
   * development server must be told that those origins are legitimate. Without
   * this, Next blocks `/_next/*` dev resources from the preview origin and the
   * page loads without its client bundle.
   */
  allowedDevOrigins: ["*.e2b.app", "*.arena.ai"],
};

export default nextConfig;
