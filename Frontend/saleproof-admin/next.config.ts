import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

function originOf(url: string | undefined): string {
  try {
    return new URL(url ?? "").origin;
  } catch {
    return "";
  }
}

// The backend (same variable src/lib/api.ts uses).
const API = originOf(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000");

// A production admin that talks to its backend over plain http sends the sign-in password in the clear.
if (!isDev && process.env.NEXT_PUBLIC_AUTH_MODE === "api" && /^http:\/\/(?!localhost|127\.0\.0\.1)/.test(process.env.NEXT_PUBLIC_API_URL ?? "")) {
  console.warn("[saleproof-admin] NEXT_PUBLIC_API_URL is plain http. Use https in production.");
}

function policy(parts: string[]): string {
  return parts.join("; ");
}

// Admin pages. Inline scripts and styles stay allowed because Next.js and the app need them.
// Everything else is limited to this site and the backend.
const APP_CSP = policy([
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (isDev ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'" + (API ? " " + API : "") + (isDev ? " ws: wss:" : ""),
  "frame-src 'self'",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
]);

// Only for public/preview-frame.html (the Add Component preview). It runs inside a sandboxed iframe
// that has no access to the admin, and it needs Tailwind, esm.sh packages and eval.
const PREVIEW_CSP = policy([
  "default-src 'self'",
  "script-src 'unsafe-inline' 'unsafe-eval' blob: https://cdn.tailwindcss.com https://esm.sh",
  "style-src 'unsafe-inline' https:",
  "img-src data: blob: https:",
  "font-src data: https:",
  "connect-src https:",
  "worker-src blob:",
  "frame-ancestors 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
]);

const COMMON = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  // Other sites cannot embed this site's files, and old Flash/PDF policy files are ignored.
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
  // Browsers ignore this on plain http, so it only matters once the admin runs on https.
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=15552000" }]),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  productionBrowserSourceMaps: false,
  compiler: {
    // Production build only: removes console.log, keeps error and warn.
    removeConsole: { exclude: ["error", "warn"] },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          ...COMMON,
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: APP_CSP },
        ],
      },
      // Later rule wins for the same header: the preview page may be shown inside this site's own pages.
      {
        source: "/preview-frame.html",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: PREVIEW_CSP },
        ],
      },
    ];
  },
};

export default nextConfig;