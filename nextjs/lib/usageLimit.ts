import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "./supabaseAdmin";

export type RateRule = {
  bucket: string;
  limit: number;
  window_seconds: number;
  cost?: number;
};

export type LimitDecision =
  | { ok: true }
  | { ok: false; status: 429 | 503; retryAfter: number };

export type AiAdmission = "allow" | "limit" | "unavailable";

/**
 * Shared ceiling for every Gemini call.
 * Missing or invalid values use 200. Zero blocks paid AI. The hard ceiling is 10000.
 */
export function aiDailyRequestCap() {
  const raw = process.env.AI_DAILY_REQUEST_CAP;
  if (raw == null || raw.trim() === "") return 200;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) return 200;
  return Math.min(Math.floor(value), 10000);
}

export function aiDailyRule(cost: number): RateRule {
  return {
    bucket: "ai:global:day",
    limit: aiDailyRequestCap(),
    window_seconds: 24 * 60 * 60,
    cost,
  };
}

/**
 * Vercel sets x-real-ip. A client-supplied forwarding chain is not a trusted address.
 */
export function trustedClientIp(headers: Headers) {
  const value = headers.get("x-real-ip")?.trim() || "";
  if (!value || value.length > 64 || value.includes(",")) return null;
  if (!/^[\da-f:.]+$/i.test(value)) return null;
  return value;
}

export function rateLimitIdentity(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

export function limitResponse(decision: Exclude<LimitDecision, { ok: true }>) {
  if (decision.status === 429) {
    return NextResponse.json(
      { error: "Too many requests. Try again later." },
      {
        status: 429,
        headers: {
          "Retry-After": String(decision.retryAfter),
          "Cache-Control": "no-store",
        },
      },
    );
  }
  return NextResponse.json(
    { error: "This is temporarily unavailable. Try again later." },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

export async function consumeRateLimits(rules: RateRule[]): Promise<LimitDecision> {
  if (!supabaseAdmin || rules.length === 0) {
    return { ok: false, status: 503, retryAfter: 60 };
  }
  try {
    const { data, error } = await supabaseAdmin.rpc("consume_rate_limits", { p_rules: rules });
    if (error) return { ok: false, status: 503, retryAfter: 60 };
    const body = data as { allowed?: boolean; retry_after?: number } | null;
    if (!body || body.allowed !== true) {
      return {
        ok: false,
        status: 429,
        retryAfter: Math.max(1, Number(body?.retry_after) || 60),
      };
    }
    return { ok: true };
  } catch {
    return { ok: false, status: 503, retryAfter: 60 };
  }
}

function admission(decision: LimitDecision): AiAdmission {
  if (decision.ok) return "allow";
  return decision.status === 429 ? "limit" : "unavailable";
}

export async function admitResumeAudit(userId: string): Promise<LimitDecision> {
  return consumeRateLimits([
    { bucket: `ai:resume:user:${userId}:hour`, limit: 5, window_seconds: 60 * 60 },
    { bucket: `ai:resume:user:${userId}:day`, limit: 10, window_seconds: 24 * 60 * 60 },
    aiDailyRule(1),
  ]);
}

export async function screenAiGate(ip: string | null, calls: number): Promise<LimitDecision> {
  if (!ip || calls < 1) return { ok: false, status: 503, retryAfter: 60 };
  return consumeRateLimits([
    { bucket: `ai:screen:ip:${rateLimitIdentity(ip)}:hour`, limit: 15, window_seconds: 60 * 60, cost: calls },
    aiDailyRule(calls),
  ]);
}

/** Checkout and submit. A denied call skips Gemini and keeps local rules. */
export async function admitListingAi(userId: string, calls: number): Promise<AiAdmission> {
  if (!userId || calls < 1) return "unavailable";
  const decision = await consumeRateLimits([
    { bucket: `ai:listing:user:${userId}:hour`, limit: 30, window_seconds: 60 * 60, cost: calls },
    aiDailyRule(calls),
  ]);
  return admission(decision);
}

/** One admin batch can review about 40 listings, two model calls each. */
export async function admitAdminListingAi(userId: string, calls: number): Promise<AiAdmission> {
  if (!userId || calls < 1) return "unavailable";
  const decision = await consumeRateLimits([
    { bucket: `ai:admin:user:${userId}:hour`, limit: 80, window_seconds: 60 * 60, cost: calls },
    aiDailyRule(calls),
  ]);
  return admission(decision);
}

export async function allowSupportEmail(ip: string | null): Promise<LimitDecision> {
  if (!ip) return { ok: false, status: 503, retryAfter: 60 };
  return consumeRateLimits([
    { bucket: `email:support:ip:${rateLimitIdentity(ip)}:hour`, limit: 5, window_seconds: 60 * 60 },
  ]);
}

export async function allowAlertEmail(ip: string | null, email: string): Promise<LimitDecision> {
  if (!ip || !email) return { ok: false, status: 503, retryAfter: 60 };
  return consumeRateLimits([
    { bucket: `email:alert:ip:${rateLimitIdentity(ip)}:hour`, limit: 5, window_seconds: 60 * 60 },
    { bucket: `email:alert:addr:${rateLimitIdentity(email)}:hour`, limit: 3, window_seconds: 60 * 60 },
  ]);
}

/** One shared ceiling for payment and listing notices. Cron digests do not use this. */
export async function allowTransactionalEmail(): Promise<LimitDecision> {
  return consumeRateLimits([
    { bucket: "email:transactional:hour", limit: 300, window_seconds: 60 * 60 },
  ]);
}
