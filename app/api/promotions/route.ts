import { checkOrigin, requireUser } from '../../../lib/server';
import { rentalJson } from '../../../lib/rentals-server';
import { createPromotion, promotionError, promotionPage } from '../../../lib/promotions-server';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) { try { return Response.json(await promotionPage(new URL(request.url), await requireUser()), { headers: { 'Cache-Control': 'private, no-store' } }); } catch (cause) { return promotionError(cause); } }
export async function POST(request: Request) { try { checkOrigin(request); const user = await requireUser(); return Response.json(await createPromotion(await rentalJson(request), user), { status: 201, headers: { 'Cache-Control': 'private, no-store' } }); } catch (cause) { return promotionError(cause); } }
