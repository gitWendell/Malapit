import { checkOrigin, requireUser } from '../../../../lib/server';
import { rentalJson } from '../../../../lib/rentals-server';
import { promotionError, savePromotionSettings } from '../../../../lib/promotions-server';
export const dynamic = 'force-dynamic';
export async function PATCH(request: Request) { try { checkOrigin(request); const user = await requireUser(); return Response.json(await savePromotionSettings(await rentalJson(request), user), { headers: { 'Cache-Control': 'private, no-store' } }); } catch (cause) { return promotionError(cause); } }
