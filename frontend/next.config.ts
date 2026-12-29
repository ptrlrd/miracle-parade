import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { guessedRules } from "./lib/guessed-routes";
import { HOYOLAB_PATH } from "./lib/private-paths";
import { movedRules } from "./lib/moved-routes";
import { retiredRules } from "./lib/retired-rules";

const backend = (process.env.MP_API_URL ?? "").replace(/\/+$/, "");
const assets = "https://cdn.miracleparade.com/icons";

const nextConfig: NextConfig = {
  async rewrites() {
    const models = { source: "/models/:path*", destination: `${assets}/models/:path*` };
    const icons = { source: "/card-icons/:file", destination: `${assets}/:file` };
    const backgrounds = { source: "/studio-backgrounds/:path*", destination: `${assets}/studio/:path*` };
    if (!backend) return [models, icons, backgrounds];
    return [
      models,
      icons,
      backgrounds,
      { source: "/api/auth/:path*", destination: `${backend}/api/auth/:path*` },
      { source: "/api/me", destination: `${backend}/api/me` },
      { source: "/api/editor/:path*", destination: `${backend}/api/editor/:path*` },
    ];
  },
  async headers() {
    const keptPrivate = [
      { key: "Cache-Control", value: "private, no-store" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    return [HOYOLAB_PATH, `/:locale([a-z]{3})${HOYOLAB_PATH}`].map((source) => ({ source, headers: keptPrivate }));
  },
  async redirects() {
    return [
      ...movedRules(),
      ...retiredRules(),
      ...guessedRules(),
      { source: "/tools/recipe-finder", destination: "/recipes#cook", permanent: true },
      { source: "/:locale([a-z]{3})/tools/recipe-finder", destination: "/:locale/recipes#cook", permanent: true },
      { source: "/tools/events", destination: "/calendar", permanent: true },
      {
        source: "/:locale([a-z]{3})/tools/events",
        destination: "/:locale/calendar",
        permanent: true,
      },
    ];
  },
  output: "standalone",
  cacheHandlers: { default: require.resolve("./cache-handlers/use-cache.cjs") },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { instantInsights: { validationLevel: "manual-warning" } },
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

export default withNextIntl(nextConfig);
