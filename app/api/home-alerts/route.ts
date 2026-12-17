import { requireUser, getDb, checkOrigin, routeError, eq, and, HttpError } from "../../../lib/server";
import { homeAlerts } from "../../../db/schema";
import { HOME_ALERT_LIMITS, homeAlertInput } from "../../../lib/home-alerts";
import { sql } from "drizzle-orm";

export async function POST(request: Request) {
  try {
    checkOrigin(request); const user = await requireUser(), { city, enabled } = homeAlertInput.parse(await request.json()), db = getDb();
    const mine = and(eq(homeAlerts.userId, user.userId), eq(homeAlerts.city, city));
    if (!enabled) await db.delete(homeAlerts).where(mine);
    else {
      // Both limits are checked in the insert, so simultaneous requests cannot pass them.
      await db.run(sql`INSERT OR IGNORE INTO home_alerts(user_id,city,created_at) SELECT ${user.userId},${city},${new Date().toISOString()}
        WHERE (SELECT count(*) FROM home_alerts WHERE user_id=${user.userId})<${HOME_ALERT_LIMITS.perUser} AND (SELECT count(*) FROM home_alerts)<${HOME_ALERT_LIMITS.stored}`);
      const [saved] = await db.select().from(homeAlerts).where(mine);
      if (!saved) throw new HttpError(409, `You can have up to ${HOME_ALERT_LIMITS.perUser} home alerts. Turn one off in Saved first.`);
    }
    return Response.json({ ok: true });
  } catch (e) { return routeError(e); }
}
