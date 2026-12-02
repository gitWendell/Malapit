import { CITIES, type Listing } from "./types.ts";
import { barangayLabel, cityMapView, findLocationCity, normalizePlace, type LocationBarangay, type LocationCity, type LocationIndex, type LocationPoint } from "./philippine-locations.ts";

export type BarangaySearchRow = [cityCode: string, barangay: LocationBarangay];
export type RentalPlace = { id: string; kind: "city" | "barangay"; name: string; label: string; city: LocationCity; barangay?: LocationBarangay; center: LocationPoint; zoom: number; approximate: boolean };
type SearchManifest = { version: string; prefixes: string[] };
type SearchData = { index: LocationIndex; manifest: SearchManifest };
type Lookup = { index: LocationIndex; places: RentalPlace[] };

// These words describe a place type rather than distinguish its name.
const PLACE_WORDS = new Set(["brgy", "barangay", "city", "of", "municipality", "philippines"]);
export function locationSearchWords(value: string): string[] {
  return [...new Set(normalizePlace(value).replace(/[^a-z0-9]+/g, " ").trim().split(/\s+/).filter(word => word && !PLACE_WORDS.has(word)))];
}
export function barangaySearchPrefixes(value: string): string[] {
  return [...new Set(locationSearchWords(value).map(word => word.slice(0, 2)))];
}
const nameKey = (value: string) => locationSearchWords(value).join(" ");

export function citySearchPlace(city: LocationCity, cities: LocationCity[]): RentalPlace {
  const view = cityMapView(city, cities);
  // Older popular-city shortcuts must not move a same-named municipality to a different province.
  if (city.point && (Math.abs(city.point[0] - view.center[0]) > .5 || Math.abs(city.point[1] - view.center[1]) > .5)) {
    view.center = city.point; view.zoom = 13;
  }
  return { id: city.code, kind: "city", name: city.name, label: city.label, city, ...view, approximate: !city.point };
}

export function searchRentalPlaces(index: LocationIndex, rows: BarangaySearchRow[], value: string, preferredCity = ""): RentalPlace[] {
  const words = locationSearchWords(value);
  if (!words.length) return [];
  const cities = new Map(index.cities.map(city => [city.code, city]));
  const preferred = findLocationCity(index.cities, preferredCity);
  const query = nameKey(value);
  const results: { place: RentalPlace; rank: number }[] = [];
  const add = (place: RentalPlace) => {
    const label = nameKey(place.label), name = nameKey(place.name);
    const labelWords = label.split(" ");
    if (!words.every(word => labelWords.some(part => part.startsWith(word)))) return;
    const rank = (label === query ? 1000 : 0) + (name === query ? 500 : name.startsWith(query) ? 200 : 0) + (place.kind === "city" ? 100 : 0) + (place.city.code === preferred?.code ? 20 : 0);
    results.push({ place, rank });
  };
  for (const city of index.cities) add(citySearchPlace(city, index.cities));
  const seen = new Set<string>();
  for (const [cityCode, barangay] of rows) {
    const city = cities.get(cityCode);
    if (!city || seen.has(barangay.code)) continue;
    seen.add(barangay.code);
    const view = citySearchPlace(city, index.cities);
    add({ id: barangay.code, kind: "barangay", name: barangayLabel(barangay), label: `${barangayLabel(barangay)}, ${city.label}`, city, barangay,
      center: barangay.point || view.center, zoom: barangay.point ? 15 : view.zoom, approximate: !barangay.point });
  }
  return results.sort((a, b) => b.rank - a.rank || a.place.label.localeCompare(b.place.label)).map(result => result.place);
}

export function resolveRentalPlace(index: LocationIndex, places: RentalPlace[], value: string): RentalPlace | undefined {
  const city = findLocationCity(index.cities, value);
  if (city) return citySearchPlace(city, index.cities);
  const exactLabel = places.filter(place => nameKey(place.label) === nameKey(value));
  if (exactLabel.length === 1) return exactLabel[0];
  const exactName = places.filter(place => nameKey(place.name) === nameKey(value));
  // Repeated barangay/municipality names need an explicit choice or a city/province.
  return exactName.length === 1 ? exactName[0] : places.length === 1 ? places[0] : undefined;
}

export function listingMatchesRentalPlace(listing: Pick<Listing, "city" | "neighborhood">, place: RentalPlace, cities: LocationCity[]): boolean {
  if (findLocationCity(cities, listing.city)?.code !== place.city.code) return false;
  if (!place.barangay) return true;
  return nameKey(listing.neighborhood) === nameKey(barangayLabel(place.barangay));
}

let dataPromise: Promise<SearchData> | null = null;
const shardPromises = new Map<string, Promise<BarangaySearchRow[]>>();
async function readJson<T>(path: string): Promise<T> {
  const response = await fetch(path);
  if (!response.ok) throw new Error("Place search is unavailable. Please try again.");
  return response.json() as Promise<T>;
}
function loadSearchData(): Promise<SearchData> {
  if (!dataPromise) {
    dataPromise = Promise.all([readJson<LocationIndex>("/locations/index.json"), readJson<SearchManifest>("/locations/search/index.json")])
      .then(([index, manifest]) => ({ index, manifest })).catch(error => { dataPromise = null; throw error; });
  }
  return dataPromise;
}
export async function lookupRentalPlaces(value: string, preferredCity = ""): Promise<Lookup> {
  const { index, manifest } = await loadSearchData();
  const prefixes = barangaySearchPrefixes(value).filter(prefix => manifest.prefixes.includes(prefix));
  const rows = await Promise.all(prefixes.map(prefix => {
    const key = `${manifest.version}/${prefix}`;
    let promise = shardPromises.get(key);
    if (!promise) {
      promise = readJson<BarangaySearchRow[]>(`/locations/search/${manifest.version}/${prefix}.json`).catch(error => { shardPromises.delete(key); throw error; });
      shardPromises.set(key, promise);
    }
    return promise;
  }));
  return { index, places: searchRentalPlaces(index, rows.flat(), value, preferredCity) };
}

export function popularRentalPlaces(value: string) {
  const query = normalizePlace(value);
  return CITIES.filter(city => !query || normalizePlace(city.name).includes(query)).slice(0, 6);
}
