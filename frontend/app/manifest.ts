import type { MetadataRoute } from "next";
import { ASSETS_URL } from "@/lib/site";
import { DEFAULT_THEME, THEME_COLOR } from "@/lib/theme";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Miracle Parade",
    short_name: "Miracle Parade",
    description: "Wiki and community database for Petit Planet.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: THEME_COLOR[DEFAULT_THEME],
    theme_color: THEME_COLOR[DEFAULT_THEME],
    icons: [
      { src: `${ASSETS_URL}/app-icon-192.png`, sizes: "192x192", type: "image/png" },
      { src: `${ASSETS_URL}/app-icon-512.png`, sizes: "512x512", type: "image/png" },
      { src: `${ASSETS_URL}/app-icon-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
