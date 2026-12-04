import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

function policy(parts: string[]): string {
  return parts.join("; ");
}

// The shop pages load nothing from other sites except pictures (shop photos and ad banners can be any https address).
// Inline scripts and styles stay allowed because Next.js and the theme colors need them.
const CSP = policy([
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (isDev ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:" + (isDev ? " http:" : ""),
  "font-src 'self' data:",
  "connect-src 'self'" + (isDev ? " ws: wss:" : ""),
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
]);

const SECURITY_HEADERS = [
  { key: "Content-Security-Policy", value: CSP },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // When online payment is added later, remove payment=() here.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  // Browsers ignore this on plain http, so it only matters once the site runs on https.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=15552000" }]),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
};

export default nextConfig;