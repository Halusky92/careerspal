import { NextResponse } from "next/server";
import { publicListTierFromRequest } from "../../../lib/boardAccessServer";
import {
  addExtraTab,
  saveSearchTab,
  searchTabsFromRow,
  writeCompassTab,
  type SearchTabId,
  type SearchTabsRecord,
} from "../../../lib/searchTabs";
import { getSupabaseProfile } from "../../../lib/supabaseServerAuth";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";

const noStore = { "Cache-Control": "private, no-store", Vary: "Cookie, Authorization" };

async function loadRow(userId: string): Promise<SearchTabsRecord | null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from("search_tabs")
    .select("blank, compass, extra")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return null;
  return searchTabsFromRow(data);
}

async function storeRow(userId: string, record: SearchTabsRecord): Promise<SearchTabsRecord | null> {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from("search_tabs")
    .upsert(
      {
        user_id: userId,
        blank: record.blank,
        compass: record.compass,
        extra: record.extra,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    )
    .select("blank, compass, extra")
    .single();
  if (error) return null;
  return searchTabsFromRow(data);
}

export async function GET(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });
  const tabs = await loadRow(auth.profile.id);
  if (!tabs) return NextResponse.json({ error: "Search tabs are unavailable." }, { status: 503 });
  return NextResponse.json({ tabs }, { headers: noStore });
}

export async function PATCH(request: Request) {
  const auth = await getSupabaseProfile(request);
  if (!auth?.profile) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!supabaseAdmin) return NextResponse.json({ error: "Supabase not configured." }, { status: 500 });

  const body = (await request.json().catch(() => null)) as {
    op?: string;
    tab?: string;
    filters?: unknown;
    answers?: unknown;
  } | null;
  const loaded = await loadRow(auth.profile.id);
  if (!loaded) return NextResponse.json({ error: "Search tabs are unavailable." }, { status: 503 });
  const record = loaded;
  const tier = await publicListTierFromRequest(request);
  let next: SearchTabsRecord | null = null;

  if (body?.op === "compass") {
    next = writeCompassTab(record, body.answers);
  } else if (body?.op === "add") {
    next = addExtraTab(record, tier);
    if (!next) return NextResponse.json({ error: "Premium adds one more search." }, { status: 403 });
  } else if (body?.op === "save") {
    const tab = body.tab === "blank" || body.tab === "compass" || body.tab === "extra" ? body.tab : null;
    if (!tab) return NextResponse.json({ error: "Missing search." }, { status: 400 });
    next = saveSearchTab(record, tab as SearchTabId, body.filters as SearchTabsRecord["blank"], tier);
    if (!next) return NextResponse.json({ error: "That search cannot be saved." }, { status: 403 });
  } else {
    return NextResponse.json({ error: "Missing search." }, { status: 400 });
  }

  const saved = await storeRow(auth.profile.id, next);
  if (!saved) return NextResponse.json({ error: "Search tabs are unavailable." }, { status: 503 });
  return NextResponse.json({ tabs: saved }, { headers: noStore });
}
