import { isListingVisible } from "./availability.ts";
import { PUBLIC_SITE_URL } from "./release.ts";
import { money, type Listing } from "./types.ts";

// A separate allowlist keeps private account/review fields out of public pages,
// metadata, structured data and client-component props.
export type PublicRental = Pick<Listing, "id" | "title" | "city" | "neighborhood" | "address" | "lat" | "lng" | "type" | "price" | "priceBasis" | "bedrooms" | "bathrooms" | "area" | "description" | "photos" | "amenities" | "deposit" | "advance" | "monthlyFees" | "utilities" | "minLease" | "availableFrom" | "role" | "exactLocation" | "confirmedAt" | "createdAt">;

export function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "place";
}
export const rentalPath = (home: Pick<Listing, "id" | "title">) => `/rentals/${encodeURIComponent(home.id)}/${slugify(home.title)}`;
export const placePath = (city: string, neighborhood?: string) => `/places/${slugify(city)}${neighborhood ? `/${slugify(neighborhood)}` : ""}`;
export const publicUrl = (path: string) => new URL(path, PUBLIC_SITE_URL).href;
export const inquiryPath = (id: string) => `/?home=${encodeURIComponent(id)}&inquire=1`;

export function toPublicRental(home: Listing, now = Date.now()): PublicRental | null {
  if (home.isDemo || home.id.startsWith("demo-") || !isListingVisible(home, now)) return null;
  return {
    id: home.id, title: home.title, city: home.city, neighborhood: home.neighborhood,
    address: home.exactLocation ? home.address : `${home.neighborhood}, ${home.city}`,
    lat: home.exactLocation ? home.lat : Math.round(home.lat * 1000) / 1000,
    lng: home.exactLocation ? home.lng : Math.round(home.lng * 1000) / 1000,
    type: home.type, price: home.price, priceBasis: home.priceBasis,
    bedrooms: home.bedrooms, bathrooms: home.bathrooms, area: home.area,
    description: home.description, photos: home.photos.filter(photo => /^\/api\/media\/[a-f0-9-]{36}$/.test(photo)),
    amenities: home.amenities, deposit: home.deposit, advance: home.advance, monthlyFees: home.monthlyFees,
    utilities: home.utilities, minLease: home.minLease, availableFrom: home.availableFrom,
    role: home.role, exactLocation: home.exactLocation, confirmedAt: home.confirmedAt, createdAt: home.createdAt,
  };
}

export function rentalDescription(home: PublicRental) {
  return `${home.type} for rent in ${home.neighborhood}, ${home.city}. ${money(home.price)}/month, ${home.priceBasis}. View photos, upfront costs, lease terms and availability. Inquire free on Malapit.`;
}

export type RentalPlace = { city: string; neighborhood?: string; path: string; homes: PublicRental[] };
export function rentalPlaces(homes: PublicRental[]): RentalPlace[] {
  const groups = new Map<string, RentalPlace>();
  for (const home of homes) {
    for (const neighborhood of [undefined, home.neighborhood]) {
      const path = placePath(home.city, neighborhood);
      const group = groups.get(path) ?? { city: home.city, neighborhood, path, homes: [] };
      group.homes.push(home); groups.set(path, group);
    }
  }
  return [...groups.values()].sort((a, b) => a.city.localeCompare(b.city) || (a.neighborhood ?? "").localeCompare(b.neighborhood ?? ""));
}

export function rentalSitemap(homes: PublicRental[]) {
  const staticPaths = ["/", "/rentals", "/guide", "/privacy", "/terms"];
  return [
    ...staticPaths.map(path => ({ url: publicUrl(path) })),
    ...homes.map(home => ({ url: publicUrl(rentalPath(home)), lastModified: home.confirmedAt })),
    ...rentalPlaces(homes).map(place => ({ url: publicUrl(place.path) })),
  ];
}

export function breadcrumbData(items: { name: string; path: string }[]) {
  return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, name: item.name, item: publicUrl(item.path) })) };
}
export const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
