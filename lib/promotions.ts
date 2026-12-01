import { z } from 'zod';
import type { Listing } from './types';
import { isListingVisible } from './availability.ts';

export const PROMOTION_OFFER = { priceCents: 19900, days: 7, termsVersion: '2026-12-01', slots: 2 } as const;
export const PROMOTION_LIMITS = { stored: 1000, perDay: 5, reports: 5, page: 25 } as const;
export const promotionDestination = z.object({
  kind: z.enum(['gcash', 'maya', 'bank']), accountName: z.string().trim().min(2).max(100),
  accountNumber: z.string().trim().max(50).transform(value => value.replace(/[\s-]/g, '')),
  bankName: z.string().trim().max(80).default(''), instructions: z.string().trim().max(300).default(''),
}).superRefine((value, ctx) => {
  if (!(value.kind === 'bank' ? /^\d{5,30}$/ : /^09\d{9}$/).test(value.accountNumber)) ctx.addIssue({ code: 'custom', path: ['accountNumber'], message: value.kind === 'bank' ? 'Enter the receiving bank account number.' : 'Enter an 11-digit Philippine mobile number starting with 09.' });
  if (value.kind === 'bank' && value.bankName.length < 2) ctx.addIssue({ code: 'custom', path: ['bankName'], message: 'Enter the bank name.' });
});
export type PromotionDestination = z.infer<typeof promotionDestination>;
export const promotionSettingsInput = z.object({ version: z.number().int().positive(), enabled: z.boolean(), destination: promotionDestination, detailsConfirmed: z.literal(true) });
export const promotionOrderInput = z.object({ requestId: z.string().uuid(), listingId: z.string().uuid(), termsVersion: z.literal(PROMOTION_OFFER.termsVersion), termsAccepted: z.literal(true) });
export const promotionReferenceKey = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '');
const reference = z.string().trim().min(4).max(100).refine(value => promotionReferenceKey(value).length >= 4, 'Enter the transaction reference from this transfer.');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => { const parsed = new Date(value + 'T00:00:00Z'); return Number.isFinite(+parsed) && parsed.toISOString().slice(0, 10) === value; }, 'Enter a valid payment date.');
const version = z.number().int().positive();
export const promotionActionInput = z.discriminatedUnion('action', [
  z.object({ action: z.literal('report'), version, reference, paidOn: date, note: z.string().trim().max(300).default(''), paidConfirmed: z.literal(true) }),
  z.object({ action: z.literal('activate'), version, receiptConfirmed: z.literal(true) }),
  z.object({ action: z.literal('correction'), version, reason: z.string().trim().min(5).max(300) }),
  z.object({ action: z.literal('cancel'), version, notPaidConfirmed: z.literal(true) }),
  z.object({ action: z.literal('cancel_unpaid'), version, reason: z.string().trim().min(5).max(300), receiptNotReceived: z.literal(true) }),
  z.object({ action: z.literal('stop'), version, reason: z.string().trim().min(5).max(300) }),
  z.object({ action: z.literal('refund'), version, reason: z.string().trim().min(5).max(300), reference, receiptConfirmed: z.literal(true), refundSentConfirmed: z.literal(true) }),
]);
export type PromotionStatus = 'awaiting_payment' | 'payment_review' | 'correction_needed' | 'active' | 'stopped' | 'expired' | 'cancelled' | 'refunded';
export type PromotionOrder = {
  id: string; listingId: string; ownerId: string; ownerName: string; operatorId: string; listingTitle: string; city: string;
  priceCents: number; days: number; termsVersion: string; destination: PromotionDestination;
  status: PromotionStatus; version: number; reportCount: number; reference: string; paidOn: string | null; reportNote: string;
  startsAt: string | null; endsAt: string | null; receivedAt: string | null; refundedAt: string | null; refundReference: string;
  reason: string; updatedBy: string; updatedAt: string; createdAt: string; createdDay: string;
  listingVisible: boolean; periodInquiries: number;
};
export type PromotionSettings = { version: number; enabled: boolean; configured: boolean; canManage: boolean; operatorId: string | null; destination?: PromotionDestination | null };
export type PromotionStats = { receivedCents: number; refundedCents: number; netReceiptsCents: number; waitingReview: number };
export type PromotionPage = { orders: PromotionOrder[]; hasMore: boolean; page: number; settings: PromotionSettings; stats?: PromotionStats };
export type PromotionEvent = { version: number; action: string; actorId: string; reason: string; details: { reference: string; paidOn: string | null; note: string; refundReference: string }; createdAt: string };
export function promotionStatus(order: Pick<PromotionOrder, 'status' | 'endsAt'>, now = Date.now()): PromotionStatus {
  return order.status === 'active' && order.endsAt && Date.parse(order.endsAt) <= now ? 'expired' : order.status;
}
export const promotionLabels: Record<PromotionStatus, string> = { awaiting_payment: 'Ready to pay', payment_review: 'Payment being checked', correction_needed: 'Payment details need a correction', active: 'Active', stopped: 'Stopped', expired: 'Finished', cancelled: 'Cancelled', refunded: 'Refund recorded' };
export function isSponsored(home: Listing, now = Date.now()) { return !home.isDemo && isListingVisible(home, now) && !!home.sponsoredUntil && Date.parse(home.sponsoredUntil) > now; }
// Rotate matching paid listings every 15 minutes. Organic price/date order is retained.
export function splitSponsored(matches: Listing[], enabled = true, now = Date.now()) {
  if (!enabled) return { sponsored: [] as Listing[], organic: matches };
  const bucket = Math.floor(now / 900000);
  const pool = matches.filter(home => isSponsored(home, now)).sort((a,b)=>a.id.localeCompare(b.id));
  const sponsored = Array.from({length:Math.min(PROMOTION_OFFER.slots,pool.length)},(_,index)=>pool[(bucket+index)%pool.length]);
  const ids = new Set(sponsored.map(home => home.id));
  return { sponsored, organic: matches.filter(home => !ids.has(home.id)) };
}
