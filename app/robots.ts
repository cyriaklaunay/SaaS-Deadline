import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/url";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/login", "/nouveau-mot-de-passe"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
