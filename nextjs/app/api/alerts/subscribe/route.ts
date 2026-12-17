import { NextResponse } from "next/server";
import { Resend } from "resend";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { parseAlertQuery, serializeAlertQuery } from "../../../../lib/categories";
import { isGuestAlertConfirmed, newUnsubToken, normalizeAlertTools, parseAlertPrefs, serializeAlertPrefs, type AlertRegion, type AlertWorkMode } from "../../../../lib/alertPrefs";
import { getPublicSiteUrl } from "../../../../lib/alerts/siteUrl";
import { renderAlertEmail } from "../../../../lib/alerts/emailTemplate";
import { getResendFrom } from "../../../../lib/resendFrom";
import { allowAlertEmail, limitResponse, trustedClientIp } from "../../../../lib/usageLimit";
import { getSupabaseProfile } from "../../../../lib/supabaseServerAuth";

export const runtime = "nodejs";

const isValidEmail = (value: string) => /\S+@\S+\.\S+/.test(value);

export async function POST(request: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    categories?: string[] | string;
    query?: string;
    minSalary?: number | string;
    region?: string;
    workMode?: string;
    tools?: string[] | string;
  };

  const auth = await getSupabaseProfile(request);
  const accountEmail = auth?.profile?.email?.trim().toLowerCase() || "";
  if (!accountEmail) {
    return NextResponse.json({ error: "Create an account to get alerts." }, { status: 401 });
  }

  const email = (body.email || "").trim().toLowerCase();
  if (!email || !isValidEmail(email) || email !== accountEmail) {
    return NextResponse.json({ error: "Use the email on your account." }, { status: 400 });
  }

  const categories = serializeAlertQuery(
    parseAlertQuery(Array.isArray(body.categories) ? body.categories.join(",") : body.categories || body.query || "all"),
  );
  const minSalaryRaw = Number(body.minSalary);
  const minSalary = Number.isFinite(minSalaryRaw) && minSalaryRaw > 0 ? minSalaryRaw : null;
  const region = (body.region || "anywhere").toString() as AlertRegion;
  const workMode = (body.workMode || "any").toString() as AlertWorkMode;

  const { data: existing } = await supabaseAdmin.from("subscribers").select("email,preference").eq("email", email).maybeSingle();
  const current = parseAlertPrefs(existing?.preference || null);
  const alreadyConfirmed = Boolean(existing) && isGuestAlertConfirmed(current);
  const prefs = {
    categories,
    minSalary,
    region,
    workMode,
    tools: normalizeAlertTools(body.tools),
    token: current.token || newUnsubToken(),
    lastSentAt: current.lastSentAt || null,
    confirmed: alreadyConfirmed,
  };

  const pendingConfirm = !prefs.confirmed;
  if (pendingConfirm && process.env.RESEND_API_KEY) {
    const gate = await allowAlertEmail(trustedClientIp(request.headers), email);
    if (!gate.ok) return limitResponse(gate);
  }

  const { error } = await supabaseAdmin.from("subscribers").upsert({ email, preference: serializeAlertPrefs(prefs) }, { onConflict: "email" });
  if (error) {
    return NextResponse.json({ error: "Unable to subscribe." }, { status: 500 });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey && pendingConfirm) {
    try {
      const baseUrl = getPublicSiteUrl();
      const confirm = `${baseUrl}/alerts/confirm?token=${encodeURIComponent(prefs.token)}`;
      const unsub = `${baseUrl}/api/alerts/unsubscribe?token=${encodeURIComponent(prefs.token)}`;
      const resend = new Resend(apiKey);
      await resend.emails.send({
        from: getResendFrom(),
        to: email,
        subject: "Confirm your CareersPal alerts",
        html: renderAlertEmail({
          title: "Confirm your alerts",
          preheader: "Click the link to start your Tuesday job email.",
          introHtml: `<p style="margin:0 0 12px;">We got your request. Alerts stay off until you confirm this email.</p>
            <p style="margin:0;">One email a week, on Tuesday, after a role is public. Premium sends instant matches from saved filters, and those stop when the membership ends.</p>`,
          cta: { label: "Confirm alerts", href: confirm },
          unsubscribeUrl: unsub,
          footerNote: "If you did not request this, ignore the email or unsubscribe.",
        }),
      });
    } catch {
      // Preference is saved even if the confirm email fails.
    }
  }

  return NextResponse.json({ ok: true, existing: Boolean(existing), pendingConfirm });
}
