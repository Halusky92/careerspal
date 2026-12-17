/**
 * Incremental ATS discovery. The registry is sourcing_discovery_boards.
 * Import does not mark a row checked. A later run loads the public directories,
 * skips slugs already in the registry or already ingested, and checks the rest
 * through the existing ATS review. Rejects are saved. Failed API checks stay
 * retryable. The delta file contains only slugs new to this run.
 *
 *   npx tsx scripts/sourcing-discover-incremental.ts --import-baseline --dry-run
 *   npx tsx scripts/sourcing-discover-incremental.ts --import-baseline --production
 *   npx tsx scripts/sourcing-discover-incremental.ts --discover --dry-run
 *   npx tsx scripts/sourcing-discover-incremental.ts --discover --production --limit 100
 *
 * --limit 0 checks every unknown slug. A stopped run resumes from
 * output/ats-discovery/ats_discovery_checkpoint.json. This file does not publish
 * jobs or insert sourcing_sources.
 */
import fs from "fs";
import path from "path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { assertProductionDatabaseUrl, seedBoardKeys } from "../lib/sourcing/discovery/jobfirst";
import { reviewDiscoveryLead, type DiscoveryFetcher } from "../lib/sourcing/discovery/review";
import {
  BASELINE_FILES,
  CORE_ATS,
  DERIVERGE_DIRECTORY,
  STORE_SIGNAL_DIRECTORY,
  boardUrlFor,
  buildBaseline,
  eachPage,
  insertPayload,
  loadExternalDirectories,
  mergeDirectoryBoards,
  mergeImport,
  noteSighting,
  openRun,
  parseDerivergeDirectory,
  parseStoreSignalBoards,
  planIncrementalDiscovery,
  probeOutcome,
  probeUrlFor,
  registryFromDb,
  registryKey,
  rememberNewKey,
  renderDeltaCsv,
  rowFromCheck,
  selectDeltaRows,
  sightingPayload,
  summarizeRegistry,
  type DirectoryBoard,
  type DiscoveryCheckpoint,
  type RegistryRow,
} from "../lib/sourcing/discovery/atsRegistry";

const ATS_GAP_MS = 700;
const importBaseline = process.argv.includes("--import-baseline");
const discover = process.argv.includes("--discover");
const dryRun = process.argv.includes("--dry-run");
const production = process.argv.includes("--production");

if ([importBaseline, discover].filter(Boolean).length !== 1) {
  console.error("REFUSED. Pass exactly one of --import-baseline or --discover.");
  process.exit(2);
}
if (!dryRun && !production) {
  console.error("REFUSED. Pass --production to write the registry, or --dry-run.");
  process.exit(2);
}

function argValue(flag: string): string {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] || "" : "";
}

function loadEnv(file: string) {
  const out: Record<string, string> = {};
  if (!fs.existsSync(file)) return out;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!raw || raw.trim().startsWith("#") || !raw.includes("=")) continue;
    const index = raw.indexOf("=");
    out[raw.slice(0, index).trim()] = raw.slice(index + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function productionClient() {
  const file = loadEnv(path.join(process.cwd(), ".env.local"));
  const url = file.SUPABASE_URL || file.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  assertProductionDatabaseUrl(url);
  const key = file.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!key) throw new Error("REFUSED missing production service role");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function readCheckpoint(file: string): DiscoveryCheckpoint | null {
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as DiscoveryCheckpoint;
    if (!parsed || typeof parsed.startedAt !== "string" || !Array.isArray(parsed.newKeys)) return null;
    return { startedAt: parsed.startedAt, newKeys: parsed.newKeys.filter((key) => typeof key === "string"), done: Boolean(parsed.done) };
  } catch {
    return null;
  }
}

function writeCheckpoint(file: string, run: DiscoveryCheckpoint) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(run, null, 2));
}

async function loadRegistry(sb: SupabaseClient): Promise<RegistryRow[]> {
  try {
    const rows = await eachPage(async (from, to) => {
      const { data, error } = await sb
        .from("sourcing_discovery_boards")
        .select("provider,identifier,company_name,api_url,first_seen_at,last_seen_at,last_checked_at,discovery_status,qualification_status,relevant_jobs_count,qualified_jobs_count,decision,qualifying_jobs")
        .order("provider", { ascending: true })
        .order("identifier", { ascending: true })
        .range(from, to);
      return { rows: data || [], error: error?.message || null };
    });
    return rows.flatMap((row) => {
      const mapped = registryFromDb(row);
      return mapped ? [mapped] : [];
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "registry read failed";
    throw new Error(`${message}. Apply nextjs/supabase/migrations/20261217180000_ats_discovery_registry.sql first.`);
  }
}

async function ingestionKeys(sb: SupabaseClient) {
  const keys = seedBoardKeys();
  const sources = await eachPage(async (from, to) => {
    const { data, error } = await sb.from("sourcing_sources").select("source_type,ats_identifier").order("id", { ascending: true }).range(from, to);
    return { rows: data || [], error: error?.message || null };
  });
  for (const row of sources) {
    if (row.ats_identifier) keys.add(registryKey(String(row.source_type || ""), String(row.ats_identifier)));
  }
  return keys;
}

async function upsertRows(sb: SupabaseClient, rows: Array<Record<string, unknown>>) {
  for (let index = 0; index < rows.length; index += 200) {
    const { error } = await sb.from("sourcing_discovery_boards").upsert(rows.slice(index, index + 200), { onConflict: "provider,identifier" });
    if (error) throw new Error(error.message);
  }
}

function baselineRows(dir: string) {
  const missing = BASELINE_FILES.filter((file) => !fs.existsSync(path.join(dir, file.name)));
  if (missing.length > 0) throw new Error(`Missing baseline file ${missing[0].name} in ${dir}`);
  return buildBaseline(
    BASELINE_FILES.map((file) => ({
      text: fs.readFileSync(path.join(dir, file.name), "utf8"),
      defaultAts: file.defaultAts,
    })),
    new Date().toISOString(),
  );
}

async function importRegistry(sb: SupabaseClient | null, dir: string) {
  const incoming = baselineRows(dir);
  const summary = summarizeRegistry(incoming);
  console.log(`BASELINE rows=${summary.rows} imported=${summary.imported} api_error=${summary.apiError} checked=${summary.checked}`);
  if (summary.checked !== 0) throw new Error("REFUSED baseline parser marked a row checked");
  if (!sb) return;
  const existing = new Map(await loadRegistry(sb).then((rows) => rows.map((row) => [registryKey(row.atsProvider, row.boardSlug), row])));
  const inserts: RegistryRow[] = [];
  const updates: RegistryRow[] = [];
  for (const row of incoming) {
    const key = registryKey(row.atsProvider, row.boardSlug);
    const merged = mergeImport(existing.get(key) || null, row);
    if (!merged) continue;
    if (existing.has(key)) updates.push(merged);
    else inserts.push(merged);
    existing.set(key, merged);
  }
  await upsertRows(sb, inserts.map((row) => insertPayload(row, boardUrlFor(row.atsProvider, row.boardSlug))));
  await upsertRows(sb, updates.map((row) => sightingPayload(row)));
  console.log(`IMPORT inserted=${inserts.length} updated=${updates.length}`);
}

async function loadDirectories(localDir: string) {
  if (localDir) {
    const boards: DirectoryBoard[] = [];
    const errors: Array<{ source: string; error: string }> = [];
    for (const provider of CORE_ATS) {
      const file = path.join(localDir, `${provider}.json`);
      if (!fs.existsSync(file)) continue;
      try {
        boards.push(...parseDerivergeDirectory(provider, JSON.parse(fs.readFileSync(file, "utf8")) as unknown, file));
      } catch (error) {
        errors.push({ source: file, error: error instanceof Error ? error.message : "directory failed" });
      }
    }
    const csv = path.join(localDir, "boards.csv");
    if (fs.existsSync(csv)) boards.push(...parseStoreSignalBoards(fs.readFileSync(csv, "utf8")));
    return { boards: mergeDirectoryBoards(boards), errors };
  }
  return loadExternalDirectories(async (url) => {
    const response = await fetch(url, {
      headers: { Accept: "application/json,text/csv,*/*", "User-Agent": "CareersPal-ATS-discovery/2.0" },
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.text();
  });
}

function atsFetcher() {
  let rateLimited = false;
  const fetcher: DiscoveryFetcher = async (url) => {
    if (rateLimited) return { status: 429, body: "" };
    await sleep(ATS_GAP_MS);
    try {
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "CareersPalSourcing/1.0" },
        signal: AbortSignal.timeout(25_000),
      });
      if (response.status === 429 || response.status === 503) {
        await response.body?.cancel();
        rateLimited = true;
        return { status: response.status, body: "" };
      }
      const body = await response.text();
      return { status: response.status, body: body.length > 4_000_000 ? body.slice(0, 4_000_000) : body };
    } catch {
      return { status: 0, body: "" };
    }
  };
  return { fetcher, limited: () => rateLimited, reset: () => { rateLimited = false; } };
}

async function discoverBoards(sb: SupabaseClient | null) {
  const outDir = path.resolve(argValue("--out") || path.join(process.cwd(), "output/ats-discovery"));
  const checkpointFile = path.join(outDir, "ats_discovery_checkpoint.json");
  const deltaFile = path.join(outDir, "ats_discovery_delta.csv");
  const limitArg = argValue("--limit");
  const limit = limitArg === "" ? 100 : Number(limitArg);
  if (!Number.isInteger(limit) || limit < 0) throw new Error("REFUSED --limit must be a whole number, or 0 for every unknown slug");

  const registryRows = sb ? await loadRegistry(sb) : [];
  const registry = new Map(registryRows.map((row) => [registryKey(row.atsProvider, row.boardSlug), row]));
  const knownIngestion = sb ? await ingestionKeys(sb) : seedBoardKeys();
  const loaded = await loadDirectories(argValue("--local-dir"));
  for (const error of loaded.errors) console.log(`SOURCE_ERROR ${error.source} ${error.error}`);
  if (loaded.boards.length === 0) {
    console.error("No directory rows. An empty download is not an empty discovery.");
    process.exit(2);
  }
  const plan = planIncrementalDiscovery({
    directory: loaded.boards,
    registry: registryRows,
    ingestionKeys: knownIngestion,
  });
  const queue = [...plan.toCheck, ...plan.retries];
  console.log(
    `PLAN directory=${loaded.boards.length} known=${plan.alreadyKnown} new=${plan.toCheck.length} retry=${plan.retries.length} source_errors=${loaded.errors.length}`,
  );
  if (dryRun || !sb) {
    console.log(`DRY_RUN would_check=${limit === 0 ? queue.length : Math.min(limit, queue.length)}`);
    return;
  }

  const sightings: RegistryRow[] = [];
  for (const sighting of plan.sightings) {
    const existing = registry.get(sighting.key);
    if (!existing) continue;
    const next = noteSighting(existing, sighting);
    if (!next) continue;
    sightings.push(next);
    registry.set(sighting.key, next);
  }
  await upsertRows(sb, sightings.map((row) => sightingPayload(row)));

  const previous = readCheckpoint(checkpointFile);
  let run = openRun(previous, new Date().toISOString());
  const client = atsFetcher();
  let checked = 0;
  let stop = loaded.errors.length > 0 ? "source_error" : "";
  let strikes = 0;
  const flush = () => {
    writeCheckpoint(checkpointFile, run);
    const delta = selectDeltaRows([...registry.values()], run.newKeys);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(deltaFile, renderDeltaCsv(delta));
  };

  for (const board of queue) {
    if (stop === "rate_limit") break;
    if (limit > 0 && checked >= limit) {
      stop = "limit";
      break;
    }
    const key = registryKey(board.atsProvider, board.boardSlug);
    const existing = registry.get(key) || null;
    client.reset();
    const probe = await client.fetcher(probeUrlFor(board.atsProvider, board.boardSlug, board.apiUrl));
    let review = null;
    if (!client.limited() && probeOutcome(probe.status) === "ok") {
      review = await reviewDiscoveryLead(
        { companyName: board.companyName || board.boardSlug, website: board.boardUrl, atsUrl: board.boardUrl },
        client.fetcher,
        [],
        { greenhouseUseContent: true, apiUrl: board.apiUrl },
      );
    }
    const row = rowFromCheck({
      board,
      existing,
      now: new Date().toISOString(),
      probeStatus: client.limited() ? 429 : probe.status,
      review: client.limited() ? null : review,
    });
    await upsertRows(sb, [insertPayload(row, board.boardUrl)]);
    registry.set(key, row);
    if (!existing) run = rememberNewKey(run, key);
    checked += 1;
    flush();
    console.log(`CHECK ${row.atsProvider}:${row.boardSlug} ${row.discoveryStatus} ${row.qualificationStatus || "-"} qualified=${row.qualifiedJobsCount ?? "-"}`);
    if (client.limited() || probe.status === 429) {
      strikes += 1;
      if (strikes >= 3) stop = "rate_limit";
      else await sleep(1000 * 2 ** (strikes - 1));
    } else {
      strikes = 0;
    }
  }

  if (!stop) {
    run = { ...run, done: true };
    flush();
  }
  console.log(`RESULT checked=${checked} new=${run.newKeys.length} stop=${stop || "done"} delta=${deltaFile}`);
  console.log(`DIRECTORIES ${DERIVERGE_DIRECTORY} ${STORE_SIGNAL_DIRECTORY}`);
}

async function main() {
  const sb = dryRun ? null : productionClient();
  if (importBaseline) {
    await importRegistry(sb, path.resolve(argValue("--baseline-dir") || path.join(process.cwd(), "data/ats-discovery")));
    return;
  }
  await discoverBoards(sb);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "incremental discovery failed");
  process.exit(1);
});
