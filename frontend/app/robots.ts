import type { MetadataRoute } from "next";
import { PARAMETER_EXCEPTIONS, PARAMETER_PATHS, disallowedPaths } from "@/lib/robots";
import { SITE_URL } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", ...PARAMETER_EXCEPTIONS],
        disallow: [...disallowedPaths(), PARAMETER_PATHS],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
