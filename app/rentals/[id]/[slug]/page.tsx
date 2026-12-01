import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { CalendarDays, Check, Clock3, MapPin } from "lucide-react";
import { getPublicRental } from "../../../../lib/public-rentals-server";
import { breadcrumbData, inquiryPath, jsonLd, placePath, publicUrl, rentalDescription, rentalPath } from "../../../../lib/public-rentals";
import { money } from "../../../../lib/types";
import { availabilityDate } from "../../../../lib/availability";
import { PublicRentalLayout, RentalBreadcrumbs, RentalSpecs, PropertyLocationLinks } from "../../../public-rental-ui";
import PublicRentalShare from "../../../public-rental-share";

type Props = { params: Promise<{ id: string; slug: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params, home = await getPublicRental(id);
  if (!home) return { title: "Rental unavailable | Malapit", robots: { index: false, follow: true }, openGraph: { title: "Rental unavailable | Malapit", images: [] } };
  const title = `${home.title} — ${money(home.price)}/month in ${home.city} | Malapit`, description = rentalDescription(home), url = publicUrl(rentalPath(home));
  const images = home.photos[0] ? [{ url: publicUrl(home.photos[0]), alt: `${home.title} in ${home.neighborhood}, ${home.city}` }] : [];
  return { title, description, alternates: { canonical: url }, robots: { index: true, follow: true }, openGraph: { title, description, url, type: "website", images }, twitter: { card: images.length ? "summary_large_image" : "summary", title, description, images: images.map(image => image.url) } };
}

export default async function PublicPropertyPage({ params }: Props) {
  const { id, slug } = await params, home = await getPublicRental(id);
  if (!home) notFound();
  const path = rentalPath(home);
  if (`/rentals/${id}/${slug}` !== path) permanentRedirect(path);
  const available = new Date(`${home.availableFrom}T00:00:00+08:00`).toLocaleDateString("en-PH", { month: "long", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });
  const breadcrumbs = [{ name: "Rentals", path: "/rentals" }, { name: home.city, path: placePath(home.city) }, { name: home.neighborhood, path: placePath(home.city, home.neighborhood) }, { name: home.title, path }];
  return <PublicRentalLayout>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(breadcrumbData(breadcrumbs)) }} />
    <RentalBreadcrumbs items={breadcrumbs.map((item, i) => i === breadcrumbs.length - 1 ? { name: item.name } : item)} />
    <div className="public-property-heading"><div><p className="eyebrow">{home.type} for rent · {home.city}</p><h1>{home.title}</h1><p className="public-heading-location"><MapPin size={18} aria-hidden="true" />{home.address}{!home.exactLocation && <span className="public-location-label">Approximate location</span>}</p><p className="public-heading-price"><strong>{money(home.price)}</strong><span>/ month · {home.priceBasis}</span></p></div><PublicRentalShare url={publicUrl(path)} title={home.title} /></div>
    {home.photos.length > 0 && <div className="public-property-gallery" aria-label="Property photos">{home.photos.map((photo, i) => <a key={photo} href={photo} target="_blank" rel="noreferrer" aria-label={`Open property photo ${i + 1}`}><img src={photo} alt={`${home.title}, property photo ${i + 1}`} width="960" height="640" loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} /></a>)}</div>}
    <div className="public-property-layout"><article className="public-property-details"><RentalSpecs home={home} />
      <div className="public-availability"><Clock3 size={20} aria-hidden="true" /><div><strong>Availability confirmed by the lister</strong><p><time dateTime={home.confirmedAt}>{availabilityDate(Date.parse(home.confirmedAt))}</time></p></div></div>
      <section><h2>About this rental</h2><p className="public-description">{home.description}</p></section>
      <section><h2>Amenities</h2>{home.amenities.length ? <ul className="public-amenities">{home.amenities.map(amenity => <li key={amenity}><Check size={18} aria-hidden="true" />{amenity}</li>)}</ul> : <p>Ask the lister about the amenities you need.</p>}</section>
      <section><h2>Lease details</h2><dl className="public-lease"><div><dt><CalendarDays size={17} aria-hidden="true" />Available from</dt><dd>{available}</dd></div><div><dt>Minimum lease</dt><dd>{home.minLease} {home.minLease === 1 ? "month" : "months"}</dd></div><div><dt>Listed by</dt><dd>{home.role}</dd></div></dl><p>{home.utilities}</p></section>
      <section><h2>{home.exactLocation ? "Location" : "Neighborhood"}</h2><p>{home.exactLocation ? home.address : `The pin shows an approximate location in ${home.neighborhood}, ${home.city}. Ask the lister for the exact address when arranging a viewing.`}</p><a className="button secondary" href={`https://www.google.com/maps/search/?api=1&query=${home.lat},${home.lng}`} target="_blank" rel="noreferrer">{home.exactLocation ? "View location on Google Maps" : "Explore the approximate area"}</a><PropertyLocationLinks home={home} /></section>
    </article><aside className="public-property-costs" aria-label="Rental costs and inquiry"><p className="public-monthly-rent"><strong>{money(home.price)}</strong><span>/ month</span></p><p>{home.priceBasis}</p><dl className="public-cost-list"><div><dt>Monthly rent</dt><dd>{money(home.price)}</dd></div><div><dt>Other monthly fees</dt><dd>{money(home.monthlyFees)}</dd></div><div className="public-cost-total"><dt>Monthly total before utilities</dt><dd>{money(home.price + home.monthlyFees)}</dd></div><div><dt>Deposit</dt><dd>{money(home.deposit)}</dd></div><div><dt>Advance rent</dt><dd>{money(home.advance)}</dd></div></dl><p className="public-cost-note">Amounts are supplied by the lister. Confirm the move-in total, what advance rent covers, and any utilities before agreeing.</p><a className="button primary" href={inquiryPath(home.id)}>Ask about this place</a><p className="public-free-inquiry">Free to inquire. Sign in to message the lister.</p><a className="public-card-link" href={`/?home=${encodeURIComponent(home.id)}`}>Open in the map app</a></aside></div>
  </PublicRentalLayout>;
}
