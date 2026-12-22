import { supabaseAdmin } from "./supabaseAdmin";

export async function rememberSiteVisitor(input: {
  visitorKey: string;
  source: string;
  country: string;
}) {
  if (!supabaseAdmin || !input.visitorKey) return { stored: false, firstSeenAt: null as string | null };
  const now = new Date().toISOString();
  const existing = await supabaseAdmin
    .from("site_visitors")
    .select("visitor_key,first_seen_at")
    .eq("visitor_key", input.visitorKey)
    .maybeSingle();
  if (existing.error) {
    return { stored: false, firstSeenAt: null };
  }
  if (existing.data?.visitor_key) {
    await supabaseAdmin.from("site_visitors").update({ last_seen_at: now }).eq("visitor_key", input.visitorKey);
    return { stored: true, firstSeenAt: existing.data.first_seen_at || now };
  }
  const inserted = await supabaseAdmin.from("site_visitors").insert({
    visitor_key: input.visitorKey,
    first_seen_at: now,
    last_seen_at: now,
    first_source: input.source,
    first_country: input.country,
  });
  if (inserted.error) {
    await supabaseAdmin.from("site_visitors").update({ last_seen_at: now }).eq("visitor_key", input.visitorKey);
  }
  return { stored: !inserted.error, firstSeenAt: now };
}
