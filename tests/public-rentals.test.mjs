import test from "node:test";
import assert from "node:assert/strict";
import { toPublicRental, rentalPath, placePath, rentalPlaces, rentalSitemap, rentalDescription, jsonLd } from "../lib/public-rentals.ts";
const now = Date.parse("2026-12-01T08:00:00.000Z");
const home = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", ownerId: "private-owner-id", ownerName: "Owner account name", reviewNote: "Private reviewer note",
  title: "1BR in Niño’s Place / Cebu", city: "Cebu City", neighborhood: "Lahug", address: "Private street and unit 901",
  lat: 10.333456, lng: 123.901654, exactLocation: false, type: "Apartment", price: 12000, priceBasis: "entire unit", bedrooms: 1, bathrooms: 1, area: null,
  description: "A real rental description.", photos: ["/api/media/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"], amenities: ["Kitchen"], deposit: 12000, advance: 12000, monthlyFees: 500,
  utilities: "Metered electricity", minLease: 6, availableFrom: "2026-12-01", role: "Direct owner", status: "published", confirmedAt: new Date(now).toISOString(), createdAt: new Date(now).toISOString(),
};

test("public property data redacts an approximate address and excludes account/review fields", () => {
  const rental = toPublicRental(home, now);
  assert.equal(rental.address, "Lahug, Cebu City"); assert.equal(rental.lat, 10.333); assert.equal(rental.lng, 123.902);
  assert.equal(rental.area, null);
  for (const key of ["ownerId", "ownerName", "reviewNote", "status", "sponsoredUntil"]) assert.equal(key in rental, false);
  assert.doesNotMatch(JSON.stringify(rental), /Private street|private-owner-id|Private reviewer/);
});
test("an owner-approved exact location stays public", () => {
  const rental = toPublicRental({ ...home, exactLocation: true }, now);
  assert.equal(rental.address, home.address); assert.equal(rental.lat, home.lat);
});
test("demo, unpublished, stale and invalid listings cannot enter the public pages or sitemap", () => {
  for (const status of ["pending", "paused", "rented", "withdrawn", "changes_requested"]) assert.equal(toPublicRental({ ...home, status }, now), null);
  assert.equal(toPublicRental({ ...home, isDemo: true }, now), null);
  assert.equal(toPublicRental({ ...home, id: "demo-1" }, now), null);
  assert.equal(toPublicRental({ ...home, confirmedAt: "2026-11-17T08:00:00.000Z" }, now), null);
  assert.equal(toPublicRental({ ...home, confirmedAt: "invalid" }, now), null);
  assert.equal(toPublicRental({ ...home, confirmedAt: "2026-12-02T08:00:00.000Z" }, now), null);
});
test("public photo references are limited to the existing media route", () => {
  const rental = toPublicRental({ ...home, photos: [...home.photos, "https://external.test/private.jpg", "/homes/home-1.jpg", "javascript:alert(1)"] }, now);
  assert.deepEqual(rental.photos, home.photos);
});
test("a readable canonical property path preserves its stable id and normalizes punctuation", () => {
  assert.equal(rentalPath(home), "/rentals/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/1br-in-nino-s-place-cebu");
  assert.equal(placePath("Lapu-Lapu City", "Marigondon"), "/places/lapu-lapu-city/marigondon");
  assert.notEqual(rentalPath(home), rentalPath({ ...home, id: "another-id" }));
});
test("location groups exist only for actual inventory and keep same-named neighborhoods in separate cities", () => {
  const first = toPublicRental(home, now), second = toPublicRental({ ...home, id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", city: "Mandaue City" }, now);
  const groups = rentalPlaces([first, second]);
  assert.equal(groups.length, 4); assert.deepEqual(rentalPlaces([]), []);
  assert.equal(groups.find(g => g.path === "/places/cebu-city/lahug").homes.length, 1);
  assert.equal(groups.find(g => g.path === "/places/mandaue-city/lahug").homes[0].id, second.id);
});
test("the sitemap includes only current public property and location URLs, without private query views", () => {
  const sitemap = rentalSitemap([toPublicRental(home, now)]);
  assert(sitemap.some(entry => entry.url.endsWith(rentalPath(home))));
  assert(sitemap.some(entry => entry.url.endsWith("/places/cebu-city/lahug")));
  assert(sitemap.every(entry => entry.url.startsWith("https://malapit.pages.dev/")));
  assert(sitemap.every(entry => !entry.url.includes("?") && !entry.url.includes("/api/")));
  assert.equal(rentalSitemap([]).length, 5);
});
test("sharing descriptions include the actual price basis and location", () => {
  const description = rentalDescription(toPublicRental(home, now));
  assert.match(description, /₱12,000\/month, entire unit/); assert.match(description, /Lahug, Cebu City/);
  assert.doesNotMatch(description, /Private street/);
});
test("structured-data text cannot close its script element", () => {
  const unsafe = { name: "</script><script>alert(1)</script>" };
  assert(!jsonLd(unsafe).includes("<")); assert.deepEqual(JSON.parse(jsonLd(unsafe)), unsafe);
});
