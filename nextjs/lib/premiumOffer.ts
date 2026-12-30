import { createHmac, timingSafeEqual } from "crypto";
import { premiumSalesPreviewEnabled } from "./premiumCatalog";

export const PREMIUM_OFFER_COOKIE = "cp_premium_offer";
export const PREMIUM_OFFER_MS = 10 * 60 * 1000;
export const PREMIUM_OFFER_COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

type OfferEnv = {
  PREMIUM_OFFER_SECRET?: string;
  CRON_SECRET?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  PREMIUM_SALES_PREVIEW?: string;
  VERCEL_ENV?: string;
  STAGING?: string;
  PREMIUM_LIVE?: string;
  NODE_ENV?: string;
};

function offerEnv(env?: OfferEnv): OfferEnv {
  if (env) return env;
  return {
    PREMIUM_OFFER_SECRET: process.env.PREMIUM_OFFER_SECRET,
    CRON_SECRET: process.env.CRON_SECRET,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    PREMIUM_SALES_PREVIEW: process.env.PREMIUM_SALES_PREVIEW,
    VERCEL_ENV: process.env.VERCEL_ENV,
    STAGING: process.env.STAGING,
    PREMIUM_LIVE: process.env.PREMIUM_LIVE,
    NODE_ENV: process.env.NODE_ENV,
  };
}

function offerSecret(env?: OfferEnv) {
  env = offerEnv(env);
  const dedicated = (env.PREMIUM_OFFER_SECRET || "").trim();
  if (dedicated) return dedicated;
  const cron = (env.CRON_SECRET || "").trim();
  if (cron) return cron;
  const service = (env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (service) return service;
  if (env.VERCEL_ENV === "production" || env.PREMIUM_LIVE === "1") return "";
  return "careerspal-preview-offer";
}

function sign(value: string, env?: OfferEnv) {
  const secret = offerSecret(env);
  if (!secret) return "";
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function signPremiumOffer(startedAt: number, env?: OfferEnv) {
  const payload = String(Math.floor(startedAt));
  const mac = sign(payload, env);
  if (!mac) return "";
  return `${payload}.${mac}`;
}

export function readPremiumOfferCookie(raw: string | null | undefined, env?: OfferEnv) {
  const value = (raw || "").trim();
  const parts = value.split(".");
  if (parts.length !== 2) return null;
  const [startedRaw, mac] = parts;
  if (!/^\d{10,16}$/.test(startedRaw) || !/^[a-f0-9]{64}$/.test(mac)) return null;
  const expected = sign(startedRaw, env);
  if (!expected || expected.length !== mac.length) return null;
  try {
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(mac))) return null;
  } catch {
    return null;
  }
  const startedAt = Number(startedRaw);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;
  return { startedAt };
}

export function premiumOfferState(
  cookie: string | null | undefined,
  now = Date.now(),
  env?: OfferEnv,
) {
  const preview = premiumSalesPreviewEnabled(env);
  if (!preview) {
    return { preview: false, active: false, startedAt: null as number | null, expiresAt: null as number | null, remainingMs: 0 };
  }
  const parsed = readPremiumOfferCookie(cookie, env);
  if (!parsed) {
    return { preview: true, active: false, startedAt: null, expiresAt: null, remainingMs: 0 };
  }
  const expiresAt = parsed.startedAt + PREMIUM_OFFER_MS;
  const remainingMs = Math.max(0, expiresAt - now);
  return {
    preview: true,
    active: remainingMs > 0 && parsed.startedAt <= now + 5_000,
    startedAt: parsed.startedAt,
    expiresAt,
    remainingMs,
  };
}

export function startPremiumOffer(now = Date.now(), env?: OfferEnv) {
  const startedAt = Math.floor(now);
  return {
    cookie: signPremiumOffer(startedAt, env),
    startedAt,
    expiresAt: startedAt + PREMIUM_OFFER_MS,
  };
}

export function premiumOfferCookieFromHeader(header: string | null | undefined) {
  const raw = header || "";
  for (const part of raw.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === PREMIUM_OFFER_COOKIE) return decodeURIComponent(rest.join("=") || "");
  }
  return "";
}
