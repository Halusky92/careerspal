import Stripe from "stripe";
import { supabaseAdmin } from "./supabaseAdmin";

export const PREMIUM_KEEP_STATUSES = new Set(["active", "trialing", "past_due"]);
export const PREMIUM_CHECKOUT_GRANT_STATUSES = new Set(["active", "trialing"]);

/** Checkout `status=complete` is not a payment. Only Stripe `payment_status=paid` is. */
export function boardCheckoutPaymentPaid(paymentStatus?: string | null) {
  return (paymentStatus || "") === "paid";
}

/**
 * First Premium grant from Checkout. Unpaid, processing, and failed sessions stay closed.
 * A retrieved subscription must already be active or trialing after that paid session.
 */
export function boardCheckoutMayGrantPremium(input: {
  paymentStatus?: string | null;
  subscriptionStatus?: string | null;
}) {
  if (!boardCheckoutPaymentPaid(input.paymentStatus)) return false;
  return PREMIUM_CHECKOUT_GRANT_STATUSES.has((input.subscriptionStatus || "").trim());
}

/** Welcome can wait on a completed but still unpaid async Checkout. */
export function boardCheckoutWelcomePayment(input: {
  paymentStatus?: string | null;
  sessionStatus?: string | null;
}) {
  const paid = boardCheckoutPaymentPaid(input.paymentStatus);
  return {
    paid,
    processing: !paid && (input.sessionStatus || "") === "complete",
  };
}

type PeriodSource = {
  id: string;
  status: string;
  customer?: string | { id?: string } | null;
  current_period_end?: number;
  cancel_at_period_end?: boolean;
  cancellation_details?: { reason?: string | null } | null;
  items?: { data: Array<{ current_period_end?: number }> };
};

function customerIdOf(raw: PeriodSource, fallback?: string | null) {
  return (
    fallback ||
    (typeof raw.customer === "string" ? raw.customer : raw.customer?.id || null)
  );
}

function periodEndIso(raw: PeriodSource): string | null {
  const periodEnd =
    typeof raw.current_period_end === "number"
      ? raw.current_period_end
      : raw.items?.data[0]?.current_period_end;
  return typeof periodEnd === "number" ? new Date(periodEnd * 1000).toISOString() : null;
}

export function premiumProfilePatch(args: {
  subscription: PeriodSource;
  customerId?: string | null;
  refunded?: boolean;
  currentUntil?: string | null;
  allowExtend?: boolean;
}) {
  const raw = args.subscription;
  const until = periodEndIso(raw);
  const untilMs = until ? Date.parse(until) : 0;
  const paidWindowOpen = Number.isFinite(untilMs) && untilMs > Date.now();
  const keepActive = PREMIUM_KEEP_STATUSES.has(raw.status);
  const keepCanceledPaidPeriod = raw.status === "canceled" && paidWindowOpen && !args.refunded;
  const keep = !args.refunded && (keepActive || keepCanceledPaidPeriod);
  let boardUntil = keep ? until : null;
  const currentMs = args.currentUntil ? Date.parse(args.currentUntil) : 0;
  if (!args.refunded && Number.isFinite(currentMs) && currentMs > 0 && untilMs > 0 && untilMs < currentMs) {
    boardUntil = args.currentUntil || null;
  }
  const paidExtension = args.allowExtend === true && (raw.status === "active" || raw.status === "trialing");
  if (!args.refunded && Number.isFinite(currentMs) && currentMs > 0 && untilMs > currentMs && !paidExtension) {
    boardUntil = args.currentUntil || null;
  }
  return {
    stripe_customer_id: customerIdOf(raw, args.customerId),
    stripe_subscription_id: raw.id,
    stripe_subscription_status: args.refunded ? "canceled" : raw.status,
    board_premium_until: boardUntil,
  };
}

/** A customer id alone never grants Premium. The subscription must be ours, or already stored. */
export function subscriptionGrantsPremium(input: {
  purpose?: string | null;
  subscriptionId?: string | null;
  storedSubscriptionId?: string | null;
}) {
  if ((input.purpose || "").trim() === "board_access") return true;
  const stored = (input.storedSubscriptionId || "").trim();
  const incoming = (input.subscriptionId || "").trim();
  return Boolean(stored && incoming && stored === incoming);
}

export async function profileIdForSubscription(subscription: Stripe.Subscription): Promise<string | null> {
  const fromMeta = (subscription.metadata?.profileId || "").trim();
  if (fromMeta) return fromMeta;
  if (!supabaseAdmin) return null;
  const { data: bySub } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("stripe_subscription_id", subscription.id)
    .maybeSingle();
  if ((bySub as { id?: string } | null)?.id) return (bySub as { id: string }).id;
  const customerId = customerIdOf(subscription as PeriodSource);
  if (!customerId) return null;
  return profileIdForStripeCustomer(customerId);
}

export async function profileIdForStripeCustomer(customerId: string): Promise<string | null> {
  if (!supabaseAdmin || !customerId) return null;
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();
  return (data as { id?: string } | null)?.id || null;
}

export async function applyBoardSubscription(
  args: {
    profileId: string;
    subscription: Stripe.Subscription;
    customerId?: string | null;
    refunded?: boolean;
    allowExtend?: boolean;
  },
  client: typeof supabaseAdmin = supabaseAdmin,
) {
  if (!client) throw new Error("Supabase admin not configured.");
  const existing = await client
    .from("profiles")
    .select("board_premium_until")
    .eq("id", args.profileId)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message || "Premium profile read failed.");
  const currentUntil = (existing.data as { board_premium_until?: string | null } | null)?.board_premium_until;
  const patch = premiumProfilePatch({
    subscription: args.subscription as Stripe.Subscription & {
      current_period_end?: number;
    },
    customerId: args.customerId,
    refunded: args.refunded,
    currentUntil,
    allowExtend: args.allowExtend,
  });
  const updated = await client.from("profiles").update(patch).eq("id", args.profileId).select("id");
  if (updated.error) throw new Error(updated.error.message || "Premium profile update failed.");
  if (!updated.data?.length) throw new Error("Premium profile update did not apply.");
}
