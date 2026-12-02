import { getPublicRentals } from "../../lib/public-rentals-server";
import { rentalSitemap } from "../../lib/public-rentals";

export const dynamic = "force-dynamic";
// Google's supported text format provides the same public URLs without XML
// parsing. Generate it from live inventory rather than a stale build snapshot.
export async function GET() {
  const urls = rentalSitemap(await getPublicRentals()).map(entry => entry.url);
  return new Response(urls.join("\n") + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
