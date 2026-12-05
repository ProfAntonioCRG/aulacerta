import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "sharp"],
  outputFileTracingIncludes: {
    "/api/brand/logo": ["./public/brand/**/*"],
    "/api/timetables/**": ["./public/brand/**/*"],
    "/api/project/download": [
      "./src/**/*", "./scripts/**/*", "./docs/**/*", "./public/brand/**/*",
      "./.github/workflows/*.yml", "./.gitignore", "./.env.example",
      "./README.md", "./CREDITS.md", "./package.json", "./package-lock.json",
      "./tsconfig.json", "./next.config.ts", "./postcss.config.mjs",
      "./eslint.config.mjs", "./drizzle.config.ts",
    ],
  },
};

export default nextConfig;
