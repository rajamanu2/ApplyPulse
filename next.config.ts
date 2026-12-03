import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  serverExternalPackages: ["xlsx", "nodemailer", "imapflow"],
  outputFileTracingIncludes: {
    "/api/**/*": ["./seed/**/*"],
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/:path*.map",
          destination: "/api/blocked",
        },
        {
          source: "/.git/:path*",
          destination: "/api/blocked",
        },
        {
          source: "/.env",
          destination: "/api/blocked",
        },
        {
          source: "/.env.:path*",
          destination: "/api/blocked",
        },
        {
          source: "/package.json",
          destination: "/api/blocked",
        },
        {
          source: "/package-lock.json",
          destination: "/api/blocked",
        },
        {
          source: "/tsconfig.json",
          destination: "/api/blocked",
        },
        {
          source: "/:path*",
          has: [
            {
              type: "header",
              key: "user-agent",
              value:
                ".*(HTTrack|httrack|Cyotek|WebCopier|SiteSucker|Teleport|Offline Explorer|WebStripper|WebSucker|wget|Wget|curl/|libwww-perl|python-requests|python-urllib|aiohttp|httpx|Scrapy|scrapy|Go-http-client|axios/|node-fetch|nikto|sqlmap|masscan|dirbuster|gobuster|feroxbuster|wpscan|nuclei|zgrab|ia_archiver|CCBot|GPTBot|Bytespider).*",
            },
          ],
          missing: [
            {
              type: "header",
              key: "x-vercel-cron",
              value: "1",
            },
          ],
          destination: "/api/blocked",
        },
      ],
    };
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Robots-Tag", value: "noarchive, nosnippet" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(self), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
