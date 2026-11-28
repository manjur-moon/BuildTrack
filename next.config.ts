import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    const noStore = { key: "Cache-Control", value: "private, no-store, max-age=0" };
    return [
      { source: "/:path*", headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
      ] },
      ...["/register", "/accept-invitation", "/reset-password", "/forgot-password", "/login", "/account", "/dashboard/:path*"].map(source => ({ source, headers: [noStore] })),
    ];
  },
};

export default nextConfig;
