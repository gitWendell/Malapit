import type { Metadata } from "next";
import { PUBLIC_SITE_URL } from "../lib/release";
import RentalApp from "./rental-app";

export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const privateOrFilteredView = Object.keys(await searchParams).length > 0;
  return { alternates: { canonical: PUBLIC_SITE_URL + "/" }, robots: { index: !privateOrFilteredView, follow: true } };
}
export default function Home() { return <RentalApp />; }
