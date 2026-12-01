import type { ReactNode } from "react";
import { Bath, BedDouble, Clock3, MapPin } from "lucide-react";
import { money } from "../lib/types";
import { availabilityDate } from "../lib/availability";
import { placePath, rentalPath, type PublicRental } from "../lib/public-rentals";
import "./public-rentals.css";

export function PublicRentalLayout({ children }: { children: ReactNode }) {
  return <div className="public-rentals-shell">
    <a className="public-skip" href="#rental-content">Skip to rentals</a>
    <header className="public-rentals-header"><a className="public-brand" href="/" aria-label="Malapit home"><img src="/favicon.svg" width="38" height="38" alt="" /><span>malapit</span></a><nav aria-label="Main navigation"><a href="/">Explore the map</a><a href="/rentals">Browse rentals</a><a className="button secondary" href="/?new=1">List your place</a></nav></header>
    <main id="rental-content" className="public-rentals-main">{children}</main>
    <footer className="public-rentals-footer"><span>Malapit · Find a place near you.</span><nav aria-label="Website information"><a href="/guide">How to use</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></footer>
  </div>;
}

export function RentalBreadcrumbs({ items }: { items: { name: string; path?: string }[] }) {
  return <nav className="rental-breadcrumbs" aria-label="Breadcrumb"><ol>{items.map((item, i) => <li key={i}>{item.path ? <a href={item.path}>{item.name}</a> : <span aria-current="page">{item.name}</span>}</li>)}</ol></nav>;
}

export function PublicRentalCards({ homes }: { homes: PublicRental[] }) {
  return <div className="public-rental-grid">{homes.map((home, i) => <article className="public-rental-card" key={home.id}>
    <a href={rentalPath(home)} className="public-card-photo" tabIndex={-1} aria-hidden="true">{home.photos[0] ? <img src={home.photos[0]} alt="" loading={i === 0 ? "eager" : "lazy"} fetchPriority={i === 0 ? "high" : "auto"} width="640" height="420" /> : <span>Property photos</span>}</a>
    <div className="public-card-copy"><p className="public-card-price"><strong>{money(home.price)}</strong><span>/ month · {home.priceBasis}</span></p><p className="public-card-type">{home.type}</p><h2><a href={rentalPath(home)}>{home.title}</a></h2><p className="public-card-location"><MapPin size={16} aria-hidden="true" />{home.neighborhood}, {home.city}</p><RentalSpecs home={home} /><p className="public-confirmation"><Clock3 size={16} aria-hidden="true" /><span>Lister confirmed <time dateTime={home.confirmedAt}>{availabilityDate(Date.parse(home.confirmedAt))}</time></span></p><a className="public-card-link" href={rentalPath(home)}>View property</a></div>
  </article>)}</div>;
}

export function RentalSpecs({ home }: { home: PublicRental }) {
  return <ul className="public-rental-specs" aria-label="Property details"><li><BedDouble size={17} aria-hidden="true" />{home.bedrooms === 0 ? "Studio" : `${home.bedrooms} ${home.bedrooms === 1 ? "bedroom" : "bedrooms"}`}</li><li><Bath size={17} aria-hidden="true" />{home.bathrooms} {home.bathrooms === 1 ? "bathroom" : "bathrooms"}</li>{home.area != null && home.area > 0 && <li>{home.area} m²</li>}</ul>;
}

export function PropertyLocationLinks({ home }: { home: PublicRental }) {
  return <p className="public-location-links">Explore more in <a href={placePath(home.city)}>{home.city}</a> or <a href={placePath(home.city, home.neighborhood)}>{home.neighborhood}</a>.</p>;
}
