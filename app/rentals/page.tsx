import type { Metadata } from "next";
import { getPublicRentals } from "../../lib/public-rentals-server";
import { publicUrl, rentalPlaces } from "../../lib/public-rentals";
import { PublicRentalCards, PublicRentalLayout } from "../public-rental-ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Rentals in the Philippines | Malapit", description: "Browse available rooms, apartments, condos and houses in the Philippines. Compare monthly rent, upfront costs and recently confirmed availability.",
  alternates: { canonical: publicUrl("/rentals") },
  openGraph: { title: "Find your next rental | Malapit", url: publicUrl("/rentals"), description: "Explore real rental listings, clear costs and availability in the Philippines.", type: "website" },
};

export default async function RentalsDirectory() {
  const homes = await getPublicRentals(), cities = rentalPlaces(homes).filter(place => !place.neighborhood);
  return <PublicRentalLayout><div className="public-page-intro"><p className="eyebrow">Find your kind of place</p><h1>Rentals in the Philippines</h1><p>Compare places, check the costs, and ask the lister about your next home.</p><a className="button secondary" href="/">Explore on the map</a></div>
    {cities.length > 0 && <nav className="public-area-links" aria-label="Browse rentals by city">{cities.map(place => <a key={place.path} href={place.path}>{place.city}<span>{place.homes.length} {place.homes.length === 1 ? "rental" : "rentals"}</span></a>)}</nav>}
    <p className="public-results-note">{homes.length} {homes.length === 1 ? "available listing" : "available listings"} · Availability is reported by each lister.</p>
    {homes.length > 0 ? <PublicRentalCards homes={homes} /> : <section className="public-rental-empty"><h2>More places are on their way.</h2><p>No listings currently have confirmed availability. Check the map again soon, or be among the first to list a place.</p><a className="button primary" href="/?new=1">List your place</a></section>}
  </PublicRentalLayout>;
}
