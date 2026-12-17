"use client";
import { useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { api } from "../lib/client";
import { findHomeAlert } from "../lib/home-alerts";
import { findLocationCity, normalizePlace } from "../lib/philippine-locations";
import { lookupRentalPlaces } from "../lib/rental-location-search";

type Props = { alerts: string[]; refresh: () => Promise<void>; notify: (message: string, error?: boolean) => void };
const errorText = (error: unknown) => error instanceof Error ? error.message : "Please try again.";

function useAlertChange({ refresh, notify }: Omit<Props, "alerts">) {
  const [busy, setBusy] = useState(false);
  async function change(city: string, enabled: boolean) {
    setBusy(true);
    try {
      const label = enabled ? findLocationCity((await lookupRentalPlaces(city)).index.cities, city)?.label : city;
      if (!label) throw new Error("Search for a city or municipality first.");
      await api("/api/home-alerts", { city: label, enabled });
      await refresh();
      notify(enabled ? `We'll alert you when a home is listed in ${label}. Check the bell for updates.` : `Alerts for ${label} are off.`);
    } catch (error) { notify(errorText(error), true); }
    finally { setBusy(false); }
  }
  return { busy, change };
}

export function CityHomeAlert({ city, signedIn, onSignIn, ...props }: Props & { city: string; signedIn: boolean; onSignIn: () => void }) {
  const { busy, change } = useAlertChange(props), active = findHomeAlert(props.alerts, city);
  if (!city || ["philippines", "metro manila"].includes(normalizePlace(city))) return null;
  return <section className="home-alert" aria-label={`Home alerts for ${city}`}>
    <p>{active ? <>You&rsquo;ll be alerted when a home is listed in <strong>{active}</strong>.</> : <>Get an alert when a new home is listed in <strong>{city}</strong>.</>}</p>
    <button type="button" className="button secondary" disabled={busy} onClick={() => signedIn ? void change(active ?? city, !active) : onSignIn()}>{active ? <BellOff size={15} /> : <Bell size={15} />}{active ? "Turn off alert" : "Alert me"}</button>
  </section>;
}

export function SavedHomeAlerts(props: Props) {
  const { busy, change } = useAlertChange(props);
  if (!props.alerts.length) return null;
  return <section className="home-alert-list" aria-label="Your home alerts"><h3>Home alerts</h3><ul>{props.alerts.map(city => <li key={city}><span>{city}</span><button type="button" className="text-button" disabled={busy} onClick={() => void change(city, false)} aria-label={`Turn off alert for ${city}`}>Turn off</button></li>)}</ul></section>;
}
