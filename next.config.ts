import type { NextConfig } from "next";

const config: NextConfig = {
  distDir: process.env.NEXT_DIST ?? ".next",
  serverExternalPackages: ["@electric-sql/pglite", "exceljs", "nodemailer", "pg"],
  outputFileTracingIncludes: { "/api/**": ["./templates/**"] },
  devIndicators: false,
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: [
    { key: "X-Frame-Options", value: "DENY" }, { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "same-origin" }, { key: "X-Robots-Tag", value: "noindex, nofollow" },
  ] }],
  agentRules: false,
};
export default config;
