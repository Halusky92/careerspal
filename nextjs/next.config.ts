import type { NextConfig } from "next";

// Report-only does not block anything. 'unsafe-inline' stays because the apex
// host redirect and Next hydration use inline script, and a nonce would make
// every page dynamic and drop the existing cache. This header does not stop
// script from reading the Supabase session in localStorage.
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self' https://*.supabase.co https://va.vercel-scripts.com https://vitals.vercel-insights.com",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  ...(process.env.STAGING === "1" || process.env.VERCEL_ENV === "preview"
    ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Dynamic pages only prefetch a loading shell, so a click paints that shell
  // and then waits for the real page. Keep a finished navigation for 30s, and
  // prefetch the full page on hover so the next click can swap immediately.
  experimental: {
    dynamicOnHover: true,
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
  },
  async redirects() {
    return [
      { source: "/compass", destination: "/onboard", permanent: true },
      { source: "/compass/:step", destination: "/onboard/:step", permanent: true },
      { source: "/jobs/notion", destination: "/companies/notion", permanent: true },
      { source: "/salaries", destination: "/salary-insights", permanent: false },
      { source: "/salaries/united-states", destination: "/salary-insights/united-states", permanent: false },
      { source: "/salaries/united-states/:slug", destination: "/salary-insights/united-states/:slug", permanent: false },
      { source: "/salaries/:slug", destination: "/salary-insights/:slug", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
