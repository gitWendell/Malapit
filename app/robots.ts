import type { MetadataRoute } from "next";
import { publicUrl } from "../lib/public-rentals";
export default function robots(): MetadataRoute.Robots {
  // Let crawlers fetch account query URLs so the noindex header is visible.
  return { rules: { userAgent: "*", allow: "/", disallow: ["/auth/", "/api/rentals", "/api/inquiries", "/api/notifications", "/api/promotions", "/api/data", "/api/owner-payment-methods"] }, sitemap: publicUrl("/sitemap.xml") };
}
