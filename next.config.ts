import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: process.env.VERCEL ? undefined : "standalone",
  serverExternalPackages: ["xlsx", "nodemailer", "imapflow"],
  outputFileTracingIncludes: {
    "/api/**/*": ["./seed/**/*"],
  },
};

export default nextConfig;
