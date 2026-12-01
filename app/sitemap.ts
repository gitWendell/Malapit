import type { MetadataRoute } from "next";
import { getPublicRentals } from "../lib/public-rentals-server";
import { rentalSitemap } from "../lib/public-rentals";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return rentalSitemap(await getPublicRentals());
}
