import { checkOrigin, requireUser } from '../../../../lib/server';
import { rentalJson } from '../../../../lib/rentals-server';
import { changePromotion, promotionDetail, promotionError } from '../../../../lib/promotions-server';
export const dynamic = 'force-dynamic';
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) { try { const user = await requireUser(), { id } = await context.params; return Response.json(await promotionDetail(id, user), { headers: { 'Cache-Control': 'private, no-store' } }); } catch (cause) { return promotionError(cause); } }
export async function PATCH(request: Request, context: Context) { try { checkOrigin(request); const user = await requireUser(), { id } = await context.params; return Response.json(await changePromotion(id, await rentalJson(request), user), { headers: { 'Cache-Control': 'private, no-store' } }); } catch (cause) { return promotionError(cause); } }
