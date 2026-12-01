import { env } from 'cloudflare:workers';
import { and, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { listings, sponsorshipEvents, sponsorshipOrders, sponsorshipSettings } from '../db/schema';
import type { AuthIdentity } from './auth';
import { isListingVisible } from './availability';
import { getDb, HttpError, listingRecord, routeError } from './server';
import { philippinesDay } from './rentals';
import { PROMOTION_LIMITS, PROMOTION_OFFER, promotionActionInput, promotionDestination, promotionOrderInput, promotionReferenceKey, promotionSettingsInput, promotionStatus, type PromotionEvent, type PromotionOrder, type PromotionSettings } from './promotions';

export const sponsoredUntil = sql<string | null>`(SELECT p.ends_at FROM sponsorship_orders p WHERE p.listing_id=listings.id AND p.owner_id=listings.owner_id AND p.status='active' AND p.received_at IS NOT NULL AND p.refunded_at IS NULL AND p.starts_at<=strftime('%Y-%m-%dT%H:%M:%fZ','now') AND p.ends_at>strftime('%Y-%m-%dT%H:%M:%fZ','now') AND listings.status='published' AND julianday(listings.confirmed_at)>julianday('now','-14 days') ORDER BY p.ends_at DESC LIMIT 1)`;
async function settings() { const [row] = await getDb().select().from(sponsorshipSettings).limit(1); if (!row) throw new HttpError(503, 'Promotions are temporarily unavailable.'); return row; }
type SettingsRow = Awaited<ReturnType<typeof settings>>;
function manages(user: AuthIdentity, row: SettingsRow) { return user.isAdmin && (!row.operatorId || row.operatorId === user.userId); }
function operator(user: AuthIdentity, row: SettingsRow) { if (!manages(user, row)) throw new HttpError(403, 'Only the configured Malapit promotion operator can manage these payments.'); }
function config(user: AuthIdentity, row: SettingsRow, admin: boolean): PromotionSettings {
  return { version: row.version, enabled: row.enabled, configured: !!row.operatorId && !!row.destination, canManage: manages(user, row), operatorId: row.operatorId, ...(admin ? { destination: row.destination ? promotionDestination.parse(JSON.parse(row.destination)) : null } : {}) };
}
const fields = { ...getTableColumns(sponsorshipOrders), listingStatus: listings.status, confirmedAt: listings.confirmedAt, isDemo: sql<number>`coalesce(json_extract(listings.data,'$.isDemo'),0)`, periodInquiries: sql<number>`(SELECT count(*) FROM inquiries i WHERE i.listing_id=sponsorship_orders.listing_id AND i.is_demo=0 AND sponsorship_orders.starts_at IS NOT NULL AND i.created_at>=sponsorship_orders.starts_at AND i.created_at<sponsorship_orders.ends_at)` };
type OrderRow = typeof sponsorshipOrders.$inferSelect & { listingStatus: string; confirmedAt: string; isDemo: number; periodInquiries: number };
function serialize(row: OrderRow): PromotionOrder {
  const { referenceKey: _key, listingStatus, confirmedAt, isDemo, ...order } = row;
  return { ...order, status: order.status as PromotionOrder['status'], destination: promotionDestination.parse(JSON.parse(row.destination)), listingVisible: isListingVisible({ status: listingStatus, confirmedAt, isDemo: !!isDemo }) };
}
async function orderFor(id: string, user: AuthIdentity, cfg: SettingsRow) {
  const [row] = await getDb().select(fields).from(sponsorshipOrders).innerJoin(listings, eq(sponsorshipOrders.listingId, listings.id)).where(and(eq(sponsorshipOrders.id, id), manages(user, cfg) && cfg.operatorId === user.userId ? undefined : eq(sponsorshipOrders.ownerId, user.userId))).limit(1);
  if (!row) throw new HttpError(404, 'This promotion is not available to this account.');
  return row;
}
export async function promotionPage(url: URL, user: AuthIdentity) {
  const cfg = await settings(), admin = url.searchParams.get('admin') === '1';
  if (admin) operator(user, cfg);
  const page = Number(url.searchParams.get('page') || 0), filter = url.searchParams.get('status') || 'all';
  if (!Number.isInteger(page) || page < 0 || page > 40 || !['all', 'attention', 'live', 'history'].includes(filter)) throw new HttpError(400, 'Choose a valid promotion page.');
  const now = new Date().toISOString();
  const selection = filter === 'attention' ? eq(sponsorshipOrders.status, 'payment_review') : filter === 'live' ? sql`${sponsorshipOrders.status}='active' AND ${sponsorshipOrders.endsAt}>${now}` : filter === 'history' ? sql`(${sponsorshipOrders.status} IN('stopped','expired','cancelled','refunded') OR (${sponsorshipOrders.status}='active' AND ${sponsorshipOrders.endsAt}<=${now}))` : undefined;
  const rows = await getDb().select(fields).from(sponsorshipOrders).innerJoin(listings, eq(sponsorshipOrders.listingId, listings.id)).where(and(admin ? eq(sponsorshipOrders.operatorId, user.userId) : eq(sponsorshipOrders.ownerId, user.userId), selection)).orderBy(desc(sponsorshipOrders.createdAt), desc(sponsorshipOrders.id)).limit(PROMOTION_LIMITS.page + 1).offset(page * PROMOTION_LIMITS.page);
  const totals = admin ? await env.DB!.prepare("SELECT coalesce(sum(CASE WHEN received_at IS NOT NULL THEN price_cents ELSE 0 END),0) receivedCents,coalesce(sum(CASE WHEN refunded_at IS NOT NULL THEN price_cents ELSE 0 END),0) refundedCents,sum(CASE WHEN status='payment_review' THEN 1 ELSE 0 END) waitingReview FROM sponsorship_orders WHERE operator_id=?").bind(user.userId).first<{ receivedCents: number; refundedCents: number; waitingReview: number }>() : null;
  return { orders: rows.slice(0, PROMOTION_LIMITS.page).map(serialize), hasMore: rows.length > PROMOTION_LIMITS.page, page, settings: config(user, cfg, admin), ...(totals ? { stats: { ...totals, waitingReview: totals.waitingReview || 0, netReceiptsCents: totals.receivedCents - totals.refundedCents } } : {}) };
}
export async function promotionDetail(id: string, user: AuthIdentity) {
  const cfg = await settings(), row = await orderFor(id, user, cfg);
  const events = await getDb().select().from(sponsorshipEvents).where(eq(sponsorshipEvents.orderId, id)).orderBy(desc(sponsorshipEvents.seq)).limit(25);
  return { order: serialize(row), instructionsCurrent: cfg.operatorId === row.operatorId && cfg.destination === row.destination, events: events.map(({ seq: _seq, orderId: _id, details, ...event }) => ({ ...event, details: JSON.parse(details) })) as PromotionEvent[] };
}
export async function savePromotionSettings(input: unknown, user: AuthIdentity) {
  const data = promotionSettingsInput.parse(input), cfg = await settings(); operator(user, cfg);
  const destination = JSON.stringify(data.destination), timestamp = new Date().toISOString();
  const saved = await env.DB!.prepare('UPDATE sponsorship_settings SET operator_id=coalesce(operator_id,?),enabled=?,destination=?,version=version+1,updated_at=? WHERE id=1 AND version=? AND (operator_id IS NULL OR operator_id=?) RETURNING id')
    .bind(user.userId, Number(data.enabled), destination, timestamp, data.version, user.userId).first();
  if (!saved) throw new HttpError(409, 'Promotion settings changed. Reload them before saving.');
  return { ok: true };
}
export async function createPromotion(input: unknown, user: AuthIdentity) {
  const data = promotionOrderInput.parse(input), cfg = await settings(), db = getDb();
  const [existing] = await db.select().from(sponsorshipOrders).where(and(eq(sponsorshipOrders.id, data.requestId), eq(sponsorshipOrders.ownerId, user.userId))).limit(1);
  if (existing) { if (existing.listingId !== data.listingId) throw new HttpError(409, 'This request already belongs to another listing.'); return { id: existing.id }; }
  if (!cfg.enabled || !cfg.operatorId || !cfg.destination) throw new HttpError(409, 'Paid promotions are not open yet. Your basic listing stays free.');
  if (cfg.operatorId === user.userId) throw new HttpError(400, 'The promotion operator cannot pay themselves for a sponsored listing.');
  const [home] = await db.select().from(listings).where(and(eq(listings.id, data.listingId), eq(listings.ownerId, user.userId))).limit(1);
  if (!home || !isListingVisible(listingRecord(home)) || listingRecord(home).isDemo) throw new HttpError(409, 'Publish your own real listing and confirm it is still available before promoting it.');
  const timestamp = new Date().toISOString();
  try {
    await env.DB!.batch([
      env.DB!.prepare("UPDATE sponsorship_orders SET status='expired',version=version+1,updated_by=?,updated_at=?,reason='Seven-day period ended.' WHERE listing_id=? AND owner_id=? AND status='active' AND ends_at<=?").bind(user.userId, timestamp, home.id, user.userId, timestamp),
      env.DB!.prepare('INSERT INTO sponsorship_orders(id,listing_id,owner_id,owner_name,operator_id,listing_title,city,price_cents,days,terms_version,destination,updated_by,updated_at,created_at,created_day) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        .bind(data.requestId, home.id, user.userId, user.displayName.slice(0,100), cfg.operatorId, home.title, home.city, PROMOTION_OFFER.priceCents, PROMOTION_OFFER.days, PROMOTION_OFFER.termsVersion, cfg.destination, user.userId, timestamp, timestamp, philippinesDay()),
    ]);
  } catch (cause) {
    const [saved] = await db.select().from(sponsorshipOrders).where(and(eq(sponsorshipOrders.id, data.requestId), eq(sponsorshipOrders.ownerId, user.userId), eq(sponsorshipOrders.listingId, home.id))).limit(1);
    if (saved) return { id: saved.id }; throw cause;
  }
  return { id: data.requestId };
}
export async function changePromotion(id: string, input: unknown, user: AuthIdentity) {
  const data = promotionActionInput.parse(input), cfg = await settings(), row = await orderFor(id, user, cfg), timestamp = new Date().toISOString();
  const admin = user.isAdmin && user.userId === cfg.operatorId && row.operatorId === user.userId, owner = row.ownerId === user.userId;
  if (!['report', 'cancel', 'stop'].includes(data.action) && !admin) throw new HttpError(403, 'Only the promotion operator can check payments and refunds.');
  if (['report', 'cancel'].includes(data.action) && !owner) throw new HttpError(403, 'Only the original listing owner can do this.');
  if (data.action !== 'activate' && data.action !== 'report' && row.version === data.version + 1 && row.updatedBy === user.userId) {
    const target = { correction: 'correction_needed', cancel: 'cancelled', cancel_unpaid: 'cancelled', stop: 'stopped', refund: 'refunded' }[data.action];
    const reason = data.action === 'cancel' ? 'Owner cancelled and confirmed no payment was sent.' : data.reason;
    if (row.status === target && row.reason === reason && (data.action !== 'refund' || row.refundReference === data.reference)) return { id };
  }
  const update: Partial<typeof sponsorshipOrders.$inferInsert> = { updatedBy: user.userId, updatedAt: timestamp, version: row.version + 1 };
  if (data.action === 'report') {
    if (row.reportCount > 0 && row.reference === data.reference && row.paidOn === data.paidOn && row.reportNote === data.note && row.version > data.version) return { id };
    if (!['awaiting_payment','correction_needed'].includes(row.status) || row.reportCount >= PROMOTION_LIMITS.reports) throw new HttpError(409, 'This payment is already being checked, or the five-report limit was reached. Contact Malapit if you need help.');
    if (data.paidOn > philippinesDay() || data.paidOn < row.createdDay) throw new HttpError(400, 'Use the actual payment date, between this order’s creation and today.');
    const destination = promotionDestination.parse(JSON.parse(row.destination));
    Object.assign(update, { status: 'payment_review', reportCount: row.reportCount + 1, reference: data.reference, referenceKey: destination.kind + ':' + promotionReferenceKey(destination.bankName + destination.accountNumber) + ':' + promotionReferenceKey(data.reference), paidOn: data.paidOn, reportNote: data.note, reason: '' });
  } else if (data.action === 'activate') {
    if (row.startsAt && row.receivedAt) return { id };
    if (row.status !== 'payment_review' || !serialize(row).listingVisible) throw new HttpError(409, 'Activation needs a payment report and a published listing with current availability. Ask the owner to confirm availability, or arrange a refund if payment was received.');
    Object.assign(update, { status: 'active', startsAt: timestamp, endsAt: new Date(Date.parse(timestamp) + PROMOTION_OFFER.days * 86400000).toISOString(), receivedAt: timestamp, reason: 'Malapit confirmed receipt and started the seven-day promotion.' });
  } else if (data.action === 'correction') {
    if (row.status !== 'payment_review' || row.reportCount >= PROMOTION_LIMITS.reports) throw new HttpError(409, 'A correction is not available for this report. Check the original records before choosing another action.');
    Object.assign(update, { status: 'correction_needed', reason: data.reason });
  } else if (data.action === 'cancel') {
    if (row.status !== 'awaiting_payment') throw new HttpError(409, 'Only an unpaid order can be cancelled here. Contact Malapit about money already sent.');
    Object.assign(update, { status: 'cancelled', reason: 'Owner cancelled and confirmed no payment was sent.' });
  } else if (data.action === 'cancel_unpaid') {
    if (!['awaiting_payment','payment_review','correction_needed'].includes(row.status)) throw new HttpError(409, 'This order already has a receipt record. Stop it or record an actual refund instead.');
    Object.assign(update, { status: 'cancelled', reason: data.reason });
  } else if (data.action === 'stop') {
    if (promotionStatus(serialize(row)) !== 'active') throw new HttpError(409, 'Only an active promotion can be stopped.');
    Object.assign(update, { status: 'stopped', reason: data.reason });
  } else if (data.action === 'refund') {
    if (!['payment_review','correction_needed','active','stopped','expired'].includes(row.status)) throw new HttpError(409, 'A refund record is not available for this order.');
    if (promotionReferenceKey(data.reference) === promotionReferenceKey(row.reference)) throw new HttpError(400, 'Use the new refund transfer’s reference, not the original payment reference.');
    Object.assign(update, { status: 'refunded', receivedAt: row.receivedAt || timestamp, refundedAt: timestamp, refundReference: data.reference, reason: data.reason });
  }
  if (row.version !== data.version) {
    if (row.version === data.version + 1 && row.status === update.status && row.updatedBy === user.userId && row.reason === update.reason && (data.action !== 'refund' || row.refundReference === data.reference)) return { id };
    throw new HttpError(409, 'This promotion changed. Refresh before trying again.');
  }
  const saved = await getDb().update(sponsorshipOrders).set(update).where(and(eq(sponsorshipOrders.id, id), eq(sponsorshipOrders.version, data.version), eq(sponsorshipOrders.status, row.status))).returning({ id: sponsorshipOrders.id });
  if (!saved.length) {
    const current = await orderFor(id, user, cfg);
    if (data.action === 'activate' && current.startsAt && current.receivedAt) return { id };
    if (data.action === 'report' && current.reportCount > 0 && current.reference === data.reference && current.paidOn === data.paidOn && current.reportNote === data.note) return { id };
    if (current.version === data.version + 1 && current.status === update.status && current.updatedBy === user.userId && current.reason === update.reason && (data.action !== 'refund' || current.refundReference === data.reference)) return { id };
    throw new HttpError(409, 'This promotion changed. Refresh before trying again.');
  }
  return { id };
}
export function promotionError(cause: unknown) {
  const parts: string[] = []; for (let error = cause, depth = 0; error instanceof Error && depth < 5; error = error.cause, depth++) parts.push(error.message);
  const details = parts.join(' '), known: [string,string][] = [
    ['SPONSOR_CLOSED','Paid promotions are closed or the receiving details changed. Refresh before starting an order.'], ['SPONSOR_LISTING','Only your published, available listing can be promoted. The operator cannot sponsor their own listing.'],
    ['SPONSOR_LIMIT','The promotion limit was reached: five requests per owner per Philippine day and 1,000 stored orders.'], ['SPONSOR_REFERENCE','That transfer reference already belongs to another promotion. Check it before reporting.'],
    ['SPONSOR_ACTIVATE','Check the listing’s publication and availability before starting this promotion.'], ['SPONSOR_SETTINGS','Check the receiving account details and reload the settings.'], ['SPONSOR_STATE','This promotion changed. Refresh before trying again.'],
    ['SPONSOR_IMMUTABLE','This promotion changed. Refresh before trying again.'], ['SPONSOR_REFUND','Check the refund reference and receipt confirmation.'], ['SPONSOR_REASON','Enter a reason with at least five characters.'], ['SPONSOR_REPORT','Check the payment date and reference. Up to five reports are allowed for an order.'], ['UNIQUE constraint failed: sponsorship_orders.listing_id','This listing already has an open promotion. Open that order first.'],
  ];
  const match = known.find(([key]) => details.includes(key));
  let response: Response;
  if (match) response = Response.json({ error: match[1] }, { status: 409 });
  else if (cause instanceof HttpError || cause instanceof SyntaxError || (cause && typeof cause === 'object' && 'issues' in cause)) response = routeError(cause);
  else { console.error('Promotion request failed', { type: cause instanceof Error ? cause.name : 'Unknown' }); response = Response.json({ error: 'Promotions are temporarily unavailable. Please try again.' }, { status: 503 }); }
  response.headers.set('Cache-Control', 'private, no-store'); return response;
}
