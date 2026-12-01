import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicRentals } from "../../../lib/public-rentals-server";
import { breadcrumbData, jsonLd, placePath, publicUrl, rentalPlaces } from "../../../lib/public-rentals";
import { money } from "../../../lib/types";
import { PublicRentalCards, PublicRentalLayout, RentalBreadcrumbs } from "../../public-rental-ui";

type Props = { params: Promise<{ area: string[] }> };
export const dynamic = "force-dynamic";
async function findPlace(area: string[]) {
  if (area.length < 1 || area.length > 2) return undefined;
  return rentalPlaces(await getPublicRentals()).find(place => place.path === `/places/${area.join("/")}`);
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = await findPlace((await params).area);
  if (!place) return { title: "Location unavailable | Malapit", robots: { index: false, follow: true } };
  const name = place.neighborhood ? `${place.neighborhood}, ${place.city}` : place.city;
  const title = `Rentals in ${name} | Malapit`, description = `Browse ${place.homes.length} ${place.homes.length === 1 ? "available rental" : "available rentals"} in ${name}, from ${money(Math.min(...place.homes.map(home => home.price)))}/month. Compare photos, upfront costs and lister-confirmed availability.`;
  const images = place.homes[0]?.photos[0] ? [{ url: publicUrl(place.homes[0].photos[0]), alt: `Rental in ${name}` }] : [];
  return { title, description, alternates: { canonical: publicUrl(place.path) }, openGraph: { title, description, url: publicUrl(place.path), type: "website", images }, twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images: images.map(image => image.url) } };
}
export default async function LocationRentals({ params }: Props) {
  const place = await findPlace((await params).area);
  if (!place) notFound();
  const name = place.neighborhood ? `${place.neighborhood}, ${place.city}` : place.city;
  const breadcrumbs = [{ name: "Rentals", path: "/rentals" }, ...(place.neighborhood ? [{ name: place.city, path: placePath(place.city) }] : []), { name: place.neighborhood ?? place.city, path: place.path }];
  const neighborhoods = place.neighborhood ? [] : rentalPlaces(place.homes).filter(item => item.neighborhood);
  return <PublicRentalLayout><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbData(breadcrumbs)) }} /><RentalBreadcrumbs items={breadcrumbs.map((item, i) => i === breadcrumbs.length - 1 ? { name: item.name } : item)} />
    <div className="public-page-intro"><p className="eyebrow">A little closer to home</p><h1>Rentals in {name}</h1><p>Compare {place.homes.length} {place.homes.length === 1 ? "available place" : "available places"}, from {money(Math.min(...place.homes.map(home => home.price)))}/month. See each listing’s price basis, fees and last availability confirmation.</p></div>
    {neighborhoods.length > 0 && <nav className="public-area-links" aria-label="Browse by neighborhood">{neighborhoods.map(item => <a key={item.path} href={item.path}>{item.neighborhood}<span>{item.homes.length} {item.homes.length === 1 ? "rental" : "rentals"}</span></a>)}</nav>}
    <PublicRentalCards homes={place.homes} /><p className="public-results-note">Availability is reported by each lister. Ask about current terms and arrange a viewing before deciding.</p><a className="public-card-link" href="/rentals">Browse all locations</a>
  </PublicRentalLayout>;
}
