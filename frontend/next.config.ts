import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const backend = (process.env.MP_API_URL ?? "").replace(/\/+$/, "");
const assets = "https://cdn.miracleparade.com/icons";

const nextConfig: NextConfig = {
  async rewrites() {
    const models = { source: "/models/:path*", destination: `${assets}/models/:path*` };
    const icons = { source: "/card-icons/:file", destination: `${assets}/:file` };
    if (!backend) return [models, icons];
    return [
      models,
      icons,
      { source: "/api/auth/:path*", destination: `${backend}/api/auth/:path*` },
      { source: "/api/me", destination: `${backend}/api/me` },
      { source: "/api/editor/:path*", destination: `${backend}/api/editor/:path*` },
    ];
  },
  async redirects() {
    return [
      { source: "/tools/market-board", destination: "/market", permanent: true },
      {
        source: "/:locale([a-z]{3})/tools/market-board",
        destination: "/:locale/market",
        permanent: true,
      },
      { source: "/tools/events", destination: "/calendar", permanent: true },
      { source: "/blueprints", destination: "/minicorner", permanent: true },
      { source: "/blueprints/:path*", destination: "/minicorner/:path*", permanent: true },
      { source: "/:locale([a-z]{3})/blueprints", destination: "/:locale/minicorner", permanent: true },
      {
        source: "/:locale([a-z]{3})/blueprints/:path*",
        destination: "/:locale/minicorner/:path*",
        permanent: true,
      },
      {
        source: "/:locale([a-z]{3})/tools/events",
        destination: "/:locale/calendar",
        permanent: true,
      },
    ];
  },
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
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
