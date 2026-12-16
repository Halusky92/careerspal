import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { parseAlertPrefs } from "../../../../lib/alertPrefs";
import { getPublicSiteUrl } from "../../../../lib/alerts/siteUrl";
import { relationMissing } from "../../../../lib/companyAccessDb";

export const runtime = "nodejs";

function unsubscribeToken(value: string | null | undefined) {
  return (value || "").trim().replace(/[^a-f0-9]/gi, "");
}

function unsubscribeScope(value: string | null | undefined) {
  if (value === "companies" || value === "all") return value;
  return "alerts";
}

async function profileIdForEmail(email: string) {
  if (!supabaseAdmin) return null;
  const { data } = await supabaseAdmin.from("profiles").select("id,email").ilike("email", email);
  const profile = (data || []).find((row) => String(row.email || "").toLowerCase() === email.toLowerCase());
  return profile?.id || null;
}

async function removeSubscriber(tokenValue: string | null | undefined, scope: "alerts" | "companies" | "all") {
  if (!supabaseAdmin) return { ok: false as const, error: "Supabase not configured." };
  const token = unsubscribeToken(tokenValue);
  if (!token) return { ok: false as const, error: "Missing unsubscribe token." };

  const { data } = await supabaseAdmin.from("subscribers").select("email,preference").ilike("preference", `%${token}%`);
  const match = (data || []).find((row) => parseAlertPrefs(row.preference).token === token);
  if (!match?.email) return { ok: false as const, error: "Missing unsubscribe token." };
  const profileId = await profileIdForEmail(match.email);
  if (scope !== "companies") {
    await supabaseAdmin.from("subscribers").delete().eq("email", match.email);
    if (profileId) await supabaseAdmin.from("alerts").delete().eq("user_id", profileId);
  }
  if ((scope === "companies" || scope === "all") && profileId) {
    const removed = await supabaseAdmin.from("saved_companies").delete().eq("user_id", profileId);
    if (removed.error && !relationMissing(removed.error)) {
      return { ok: false as const, error: "Could not stop company alerts." };
    }
  }
  return { ok: true as const };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await removeSubscriber(url.searchParams.get("token"), unsubscribeScope(url.searchParams.get("scope")));
  const site = getPublicSiteUrl();
  if (!result.ok) {
    return NextResponse.redirect(`${site}/alerts/unsubscribe?error=1`);
  }
  return NextResponse.redirect(`${site}/alerts/unsubscribe?done=1`);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as { token?: string; scope?: string };
  const result = await removeSubscriber(body.token || url.searchParams.get("token"), unsubscribeScope(body.scope || url.searchParams.get("scope")));
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
