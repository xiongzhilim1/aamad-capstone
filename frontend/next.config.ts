import type { NextConfig } from "next";

// SEC-005: browser hardening headers on every response (pages, assets and the /api/* proxy).
// The CSP follows the Next.js "without nonces" guide: nonces would force dynamic rendering of
// every page, which conflicts with cacheComponents/partial prerendering. So inline scripts and
// styles stay allowed ('unsafe-inline'); everything else is same-origin only. React needs
// 'unsafe-eval' in development only. HSTS and upgrade-insecure-requests are left to the
// HTTPS host (@devops.eng): the local dev and `next start` servers are plain http.
const isDev = process.env.NODE_ENV === "development";

const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // The dev badge covers the rail and lands in visual baselines.
  devIndicators: false,
  partialPrefetching: true,
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // QA-011: the default is max-age=0, so WebKit asked again for a picture when its card appeared.
      { source: "/avatars/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=86400" }] },
    ];
  },
  // SAD §3/§6: the browser only calls /api/* on this origin; Next.js proxies to
  // the FastAPI backend so the session cookie stays first-party.
  async rewrites() {
    const backend = process.env.BACKEND_URL ?? "http://localhost:8000";
    return [{ source: "/api/:path*", destination: `${backend}/:path*` }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
