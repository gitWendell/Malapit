import { PublicRentalLayout } from "../../../public-rental-ui";
export default function RentalNotFound() {
  return <PublicRentalLayout><section className="public-rental-empty"><h1>This rental is unavailable.</h1><p>It may have been rented, paused, removed, or may need a fresh availability check.</p><a className="button primary" href="/rentals">Browse available rentals</a></section></PublicRentalLayout>;
}
