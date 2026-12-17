import { photoStorageConfigured, signInConfigured, supabaseOrigin, type SupabaseConfig } from "./supabase-config.ts";

// Any answer below 500 proves the project is running. A paused or deleted
// project has no DNS record, which surfaces as a thrown error or a 5xx.
async function responds(url: string, key: string, fetcher: typeof fetch): Promise<boolean> {
  try {
    const response = await fetcher(url, { headers: { apikey: key }, redirect: "manual", signal: AbortSignal.timeout(5_000) });
    await response.body?.cancel();
    return response.status < 500;
  } catch { return false; }
}

export async function signInAvailable(config: SupabaseConfig, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!signInConfigured(config)) return false;
  return responds(`${supabaseOrigin(config)}/auth/v1/health`, config.SUPABASE_PUBLISHABLE_KEY!, fetcher);
}

// Listing buckets reads the project's database, so this also covers photos.
export async function photoStorageAvailable(config: SupabaseConfig, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!photoStorageConfigured(config)) return false;
  return responds(`${supabaseOrigin(config)}/storage/v1/bucket`, config.SUPABASE_SECRET_KEY!, fetcher);
}
