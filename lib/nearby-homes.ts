import type { Listing } from "./types.ts";

export const NEARBY_RADIUS_KM = 50;
export const NEARBY_LIMIT = 6;

export function distanceKm([latA, lngA]: [number, number], [latB, lngB]: [number, number]): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const a = Math.sin(radians(latB - latA) / 2) ** 2 + Math.cos(radians(latA)) * Math.cos(radians(latB)) * Math.sin(radians(lngB - lngA) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Nearest first. Callers pass homes that already satisfy the renter's filters.
export function nearbyHomes<T extends Pick<Listing, "lat" | "lng">>(homes: T[], from: [number, number]): T[] {
  return homes.map(home => ({ home, km: distanceKm(from, [home.lat, home.lng]) }))
    .filter(item => item.km <= NEARBY_RADIUS_KM).sort((a, b) => a.km - b.km).slice(0, NEARBY_LIMIT).map(item => item.home);
}
