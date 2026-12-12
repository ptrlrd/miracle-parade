import type { MetadataRoute } from "next";
import { ASSETS_URL } from "@/lib/site";
import { BAR_COLOR } from "@/lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Miracle Parade",
    short_name: "Miracle Parade",
    description: "Wiki and community database for Petit Planet.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: BAR_COLOR,
    theme_color: BAR_COLOR,
    icons: [
      { src: `${ASSETS_URL}/app-logo-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${ASSETS_URL}/app-logo-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${ASSETS_URL}/app-logo-512-maskable.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
