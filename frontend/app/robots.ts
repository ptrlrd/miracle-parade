import type { MetadataRoute } from "next";
import { robotsRules } from "@/lib/robots";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: robotsRules(),
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
