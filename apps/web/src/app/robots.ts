import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

/** The public pages are for finding; the portals, the live rooms and the personal links are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/host", "/a/", "/r/", "/record/", "/auth/"] },
    sitemap: new URL("/sitemap.xml", publicEnv.appUrl).toString(),
  };
}
