import { mergeBellSeen, normalizeSeenIds } from "./headerBell";
import { supabaseAdmin } from "./supabaseAdmin";

/** Not a business audit event. One row remembers which bell items this account opened. */
export const HEADER_BELL_SEEN_ACTION = "header_bell_seen";

export type BellSeenStore = {
  readProfile: () => Promise<{ missing: boolean; ids: string[]; error: string | null }>;
  writeProfile: (ids: string[]) => Promise<{ missing: boolean; error: string | null }>;
  readAudit: () => Promise<{ ids: string[]; error: string | null }>;
  writeAudit: (ids: string[]) => Promise<string | null>;
};

let profileColumn: "unknown" | "ready" | "missing" = "unknown";

function columnMissing(error: { code?: string; message?: string } | null | undefined) {
  const code = error?.code || "";
  const message = (error?.message || "").toLowerCase();
  return (
    code === "42703" ||
    code === "PGRST204" ||
    (message.includes("bell_seen") && (message.includes("column") || message.includes("schema cache") || message.includes("does not exist")))
  );
}

function parseStored(value: unknown) {
  if (Array.isArray(value)) return normalizeSeenIds(value);
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    return normalizeSeenIds(JSON.parse(value) as unknown);
  } catch {
    return [];
  }
}

export async function loadBellSeen(store: BellSeenStore) {
  const profile = await store.readProfile();
  if (!profile.missing && !profile.error && profile.ids.length) return profile.ids;
  if (profile.missing || (!profile.error && profile.ids.length === 0)) {
    const audit = await store.readAudit();
    if (!audit.error && audit.ids.length) return audit.ids;
  }
  return profile.error ? [] : profile.ids;
}

export async function saveBellSeen(store: BellSeenStore, incoming: string[]) {
  const seenIds = mergeBellSeen(await loadBellSeen(store), incoming);
  const profile = await store.writeProfile(seenIds);
  if (!profile.missing && !profile.error) return { seenIds, error: null as string | null };
  if (profile.missing) return { seenIds, error: await store.writeAudit(seenIds) };
  return { seenIds, error: profile.error };
}

export function accountBellStore(profileId: string): BellSeenStore {
  const db = supabaseAdmin;
  return {
    async readProfile() {
      if (!db) return { missing: false, ids: [], error: "Supabase not configured." };
      if (profileColumn === "missing") return { missing: true, ids: [], error: null };
      const { data, error } = await db.from("profiles").select("bell_seen").eq("id", profileId).maybeSingle();
      if (error && columnMissing(error)) {
        profileColumn = "missing";
        return { missing: true, ids: [], error: null };
      }
      if (error) return { missing: false, ids: [], error: error.message };
      profileColumn = "ready";
      return { missing: false, ids: parseStored((data as { bell_seen?: unknown } | null)?.bell_seen), error: null };
    },
    async writeProfile(ids) {
      if (!db) return { missing: false, error: "Supabase not configured." };
      if (profileColumn === "missing") return { missing: true, error: null };
      const { error } = await db.from("profiles").update({ bell_seen: JSON.stringify(ids) }).eq("id", profileId);
      if (error && columnMissing(error)) {
        profileColumn = "missing";
        return { missing: true, error: null };
      }
      if (!error) profileColumn = "ready";
      return { missing: false, error: error?.message || null };
    },
    async readAudit() {
      if (!db) return { ids: [], error: "Supabase not configured." };
      const { data, error } = await db
        .from("audit_logs")
        .select("metadata")
        .eq("actor_id", profileId)
        .eq("action", HEADER_BELL_SEEN_ACTION)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return { ids: [], error: error.message };
      const metadata = (data as { metadata?: { ids?: unknown } | null } | null)?.metadata;
      return { ids: normalizeSeenIds(metadata?.ids), error: null };
    },
    async writeAudit(ids) {
      if (!db) return "Supabase not configured.";
      const existing = await db
        .from("audit_logs")
        .select("id")
        .eq("actor_id", profileId)
        .eq("action", HEADER_BELL_SEEN_ACTION)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (existing.error) return existing.error.message;
      const row = existing.data as { id?: string } | null;
      if (row?.id) {
        const updated = await db.from("audit_logs").update({ metadata: { ids } }).eq("id", row.id);
        return updated.error?.message || null;
      }
      const inserted = await db.from("audit_logs").insert({
        actor_id: profileId,
        action: HEADER_BELL_SEEN_ACTION,
        metadata: { ids },
      });
      return inserted.error?.message || null;
    },
  };
}
