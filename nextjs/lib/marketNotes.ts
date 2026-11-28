import type { SupabaseClient } from "@supabase/supabase-js";
import { publicCategoryLabel } from "./categories";
import { inferWorkMode } from "./workMode";

export type MarketJobRow = {
  id: string;
  title?: string | null;
  category?: string | null;
  location?: string | null;
  remote_policy?: string | null;
  salary?: string | null;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string | null;
  tools?: unknown;
  origin?: string | null;
  status?: string | null;
  published_at?: string | null;
  unpublished_at?: string | null;
  last_seen_at?: string | null;
  timestamp?: number | null;
  created_at?: string | null;
  company_description?: string | null;
  companies?: { name?: string | null } | Array<{ name?: string | null }> | null;
};

export type MarketNote = {
  job_id: string;
  company_name: string;
  title: string;
  category: string;
  location: string;
  work_mode: string;
  salary_text: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string;
  salary_min_first: number | null;
  salary_max_first: number | null;
  tools: string[];
  origin: string;
  opened_at: string;
  last_seen_at: string;
  closed_at: string | null;
};

const OPEN = new Set(["published"]);
const CLOSED = new Set(["closed", "paused", "archived"]);

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const amount = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null);

export function toolNames(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => text(item)).filter(Boolean).slice(0, 12);
}

function companyName(row: MarketJobRow) {
  const joined = Array.isArray(row.companies) ? row.companies[0]?.name : row.companies?.name;
  return text(joined) || text(row.company_description);
}

function openedAt(row: MarketJobRow, now: string) {
  if (text(row.published_at)) return text(row.published_at);
  if (typeof row.timestamp === "number" && row.timestamp > 0) {
    const ms = row.timestamp < 1e12 ? row.timestamp * 1000 : row.timestamp;
    return new Date(ms).toISOString();
  }
  return text(row.created_at) || now;
}

/** Keep the first salary and the first open date. A later change updates only the latest salary. */
export function mergeMarketNote(existing: MarketNote | null, row: MarketJobRow, now: string): MarketNote | null {
  const status = text(row.status);
  if (!OPEN.has(status) && !CLOSED.has(status)) return existing;
  const salaryMin = amount(row.salary_min);
  const salaryMax = amount(row.salary_max);
  const tools = toolNames(row.tools);
  const open = OPEN.has(status);
  const seen = text(row.last_seen_at) || text(row.unpublished_at) || now;
  return {
    job_id: row.id,
    company_name: companyName(row) || existing?.company_name || "",
    title: text(row.title) || existing?.title || "",
    category: publicCategoryLabel(row) || text(row.category) || existing?.category || "",
    location: text(row.location) || existing?.location || "",
    work_mode:
      inferWorkMode({ title: row.title, remotePolicy: row.remote_policy, location: row.location }) ||
      existing?.work_mode ||
      "",
    salary_text: text(row.salary) || existing?.salary_text || "",
    salary_min: salaryMin ?? existing?.salary_min ?? null,
    salary_max: salaryMax ?? existing?.salary_max ?? null,
    salary_currency: text(row.salary_currency) || existing?.salary_currency || "",
    salary_min_first: existing?.salary_min_first ?? salaryMin,
    salary_max_first: existing?.salary_max_first ?? salaryMax,
    tools: tools.length > 0 ? tools : existing?.tools || [],
    origin: text(row.origin) || existing?.origin || "",
    opened_at: existing?.opened_at || openedAt(row, now),
    last_seen_at: open ? seen : existing?.last_seen_at || seen,
    closed_at: open ? null : existing?.closed_at || text(row.unpublished_at) || now,
  };
}

const SELECT_WITH_COMPANY =
  "id,title,category,location,remote_policy,salary,salary_min,salary_max,salary_currency,tools,origin,status,published_at,unpublished_at,last_seen_at,timestamp,created_at,company_description,companies(name)";
const SELECT_WITHOUT_EXTRAS =
  "id,title,category,location,remote_policy,salary,status,timestamp,created_at,company_description";

function missingTable(message: string) {
  return /market_role_notes|schema cache|could not find the table/i.test(message);
}

export async function syncMarketNotes(sb: SupabaseClient<any, "public", any>, now = new Date().toISOString()) {
  const rows: MarketJobRow[] = [];
  let select = SELECT_WITH_COMPANY;
  let offset = 0;
  const pageSize = 200;
  while (true) {
    const page = await sb.from("jobs").select(select).range(offset, offset + pageSize - 1);
    if (page.error && select !== SELECT_WITHOUT_EXTRAS && /column|relationship|companies/i.test(page.error.message || "")) {
      select = SELECT_WITHOUT_EXTRAS;
      offset = 0;
      rows.length = 0;
      continue;
    }
    if (page.error) throw new Error(page.error.message);
    const batch = (page.data || []) as unknown as MarketJobRow[];
    rows.push(...batch);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }

  const interesting = rows.filter((row) => OPEN.has(text(row.status)) || CLOSED.has(text(row.status)));
  if (interesting.length === 0) return { saved: 0, open: 0, closed: 0, skipped: false as const };

  const existing = new Map<string, MarketNote>();
  for (let i = 0; i < interesting.length; i += 200) {
    const ids = interesting.slice(i, i + 200).map((row) => row.id);
    const found = await sb
      .from("market_role_notes")
      .select("job_id,company_name,title,category,location,work_mode,salary_text,salary_min,salary_max,salary_currency,salary_min_first,salary_max_first,tools,origin,opened_at,last_seen_at,closed_at")
      .in("job_id", ids);
    if (found.error) {
      if (missingTable(found.error.message || "")) return { saved: 0, open: 0, closed: 0, skipped: true as const, reason: "table_missing" };
      throw new Error(found.error.message);
    }
    for (const note of (found.data || []) as unknown as MarketNote[]) existing.set(note.job_id, { ...note, tools: toolNames(note.tools) });
  }

  const notes = interesting
    .map((row) => mergeMarketNote(existing.get(row.id) || null, row, now))
    .filter((note): note is MarketNote => Boolean(note && note.job_id && note.title));
  for (let i = 0; i < notes.length; i += 100) {
    const chunk = notes.slice(i, i + 100).map((note) => ({ ...note, tools: note.tools, updated_at: now }));
    const saved = await sb.from("market_role_notes").upsert(chunk, { onConflict: "job_id" });
    if (saved.error) {
      if (missingTable(saved.error.message || "")) return { saved: 0, open: 0, closed: 0, skipped: true as const, reason: "table_missing" };
      throw new Error(saved.error.message);
    }
  }
  return {
    saved: notes.length,
    open: notes.filter((note) => !note.closed_at).length,
    closed: notes.filter((note) => note.closed_at).length,
    skipped: false as const,
  };
}
