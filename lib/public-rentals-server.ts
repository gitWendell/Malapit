import { cache } from "react";
import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "../db";
import { listings } from "../db/schema";
import { AVAILABILITY_WINDOW_MS } from "./availability";
import { publicListing } from "./server";
import { toPublicRental, type PublicRental } from "./public-rentals";

// React cache is scoped to this server render, never a shared listing snapshot.
export const getPublicRentals = cache(async (): Promise<PublicRental[]> => {
  const now = Date.now();
  const rows = await getDb().select().from(listings).where(and(eq(listings.status, "published"), gte(listings.confirmedAt, new Date(now - AVAILABILITY_WINDOW_MS).toISOString()))).orderBy(desc(listings.createdAt)).limit(250);
  return rows.map(row => toPublicRental(publicListing(row), now)).filter((home): home is PublicRental => home !== null);
});

export const getPublicRental = cache(async (id: string): Promise<PublicRental | null> => {
  if (!/^[a-f0-9-]{36}$/.test(id)) return null;
  const [row] = await getDb().select().from(listings).where(and(eq(listings.id, id), eq(listings.status, "published")));
  return row ? toPublicRental(publicListing(row)) : null;
});
