import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { parseAlertPrefs } from "../../../../lib/alertPrefs";
import { getPublicSiteUrl } from "../../../../lib/alerts/siteUrl";

export const runtime = "nodejs";

function unsubscribeToken(value: string | null | undefined) {
  return (value || "").trim().replace(/[^a-f0-9]/gi, "");
}

async function removeSubscriber(tokenValue: string | null | undefined) {
  if (!supabaseAdmin) return { ok: false as const, error: "Supabase not configured." };
  const token = unsubscribeToken(tokenValue);
  if (!token) return { ok: false as const, error: "Missing unsubscribe token." };

  const { data } = await supabaseAdmin.from("subscribers").select("email,preference").ilike("preference", `%${token}%`);
  const match = (data || []).find((row) => parseAlertPrefs(row.preference).token === token);
  if (!match?.email) return { ok: false as const, error: "Missing unsubscribe token." };
  await supabaseAdmin.from("subscribers").delete().eq("email", match.email);
  return { ok: true as const };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const result = await removeSubscriber(url.searchParams.get("token"));
  const site = getPublicSiteUrl();
  if (!result.ok) {
    return NextResponse.redirect(`${site}/alerts/unsubscribe?error=1`);
  }
  return NextResponse.redirect(`${site}/alerts/unsubscribe?done=1`);
}

export async function POST(request: Request) {
  const url = new URL(request.url);
  const body = (await request.json().catch(() => ({}))) as { token?: string };
  const result = await removeSubscriber(body.token || url.searchParams.get("token"));
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
