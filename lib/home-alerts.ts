import { z } from "zod";

export const HOME_ALERT_LIMITS = { perUser: 5, stored: 1000 };
// Cities use the full label from the place list, such as "Cebu City, Cebu".
export const homeAlertInput = z.object({
  city: z.string().trim().min(4).max(120).regex(/^[^,]+, .+$/, "Choose a city from the place list."),
  enabled: z.boolean(),
});

// A listing or search may hold only the city name, without its province. The
// notify_home_alert database trigger applies the same rule.
export function findHomeAlert(alerts: string[], city: string): string | undefined {
  const name = city.trim().toLowerCase();
  if (!name) return undefined;
  return alerts.find(alert => alert.toLowerCase() === name || alert.toLowerCase().startsWith(name + ", "));
}
