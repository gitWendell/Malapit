import { PublicRentalLayout } from "../../public-rental-ui";
export default function LocationNotFound() {
  return <PublicRentalLayout><section className="public-rental-empty"><h1>No available listings in this location.</h1><p>We show locations when they have published listings with confirmed availability.</p><a className="button primary" href="/rentals">Browse available rentals</a></section></PublicRentalLayout>;
}
