import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { EMPTY_BOARD_FILTERS, matchPublicBoard } from "./boardListQuery";
import { publicBoardHeaderStats } from "./boardStrip";
import { loadBoardIndex } from "./publicBoardCatalog";
import { jobsForPublicSitemap } from "./sitemapJobs";

const PAGE = 200;
const TIE_TIMESTAMP = 1797522163000;
const PRODUCT_OPS_II = "6a87d5a7-a038-496b-914b-25cfeaf04616";
const MISSING_PRODUCT_OPS = "df980176-40ca-4794-b392-f293908b4a0b";
const UNITY_DEVELOPER = "f165601f-2287-4c6a-8c3b-0cd60c97f863";

type JobRow = {
  id: string;
  title: string;
  location: string;
  remote_policy: string;
  type: string;
  salary: string;
  salary_min: number;
  salary_max: number;
  salary_currency: string;
  posted_at_text: string;
  timestamp: number;
  published_at: string;
  created_at: string;
  updated_at: string;
  category: string;
  apply_url: string;
  company_website: string;
  logo_url: string;
  tags: string[];
  tools: string[];
  keywords: string;
  match_score: number;
  is_featured: boolean;
  status: string;
  plan_type: string;
  plan_price: number | null;
  plan_currency: string | null;
  origin: string;
  company_id: string;
  companies: { name: string; slug: string; logo_url: string; website: string; description: string; verified: boolean; location: string };
  description: string;
};

type Order = { column: string; ascending: boolean };

function jobRow(id: string, title: string, timestamp: number): JobRow {
  const iso = new Date(timestamp).toISOString();
  return {
    id,
    title,
    location: "Remote • United States",
    remote_policy: "Remote",
    type: "Full-time",
    salary: "USD 120000–150000 a year",
    salary_min: 120000,
    salary_max: 150000,
    salary_currency: "USD",
    posted_at_text: "2 days ago",
    timestamp,
    published_at: iso,
    created_at: iso,
    updated_at: iso,
    category: "Operations",
    apply_url: `https://boards.greenhouse.io/example/jobs/${id}`,
    company_website: "https://example.com",
    logo_url: "",
    tags: [],
    tools: [],
    keywords: "",
    match_score: 0,
    is_featured: false,
    status: "published",
    plan_type: "Standard",
    plan_price: null,
    plan_currency: null,
    origin: "greenhouse",
    company_id: "company-1",
    companies: {
      name: "Northwind",
      slug: "northwind",
      logo_url: "",
      website: "https://example.com",
      description: "Operations software.",
      verified: false,
      location: "United States",
    },
    description: "Own internal processes, reporting, and coordination across the operations team.",
  };
}

/** 203 published roles. Three share one timestamp and sit on the first 200-row page boundary. */
function boundaryBoard(): JobRow[] {
  const newer = Array.from({ length: 198 }, (_, index) =>
    jobRow(`newer-${String(index).padStart(3, "0")}`, "Business Operations Manager", TIE_TIMESTAMP + 10_000 + index),
  );
  const ties = [
    jobRow(PRODUCT_OPS_II, "Product Operations Manager II, GTM Strategy", TIE_TIMESTAMP),
    jobRow(MISSING_PRODUCT_OPS, "Sr. Product Operations Manager I - VR International", TIE_TIMESTAMP),
    jobRow(UNITY_DEVELOPER, "Unity Developer - Internal Tools", TIE_TIMESTAMP),
  ];
  const older = [
    jobRow("older-000", "Revenue Operations Manager", TIE_TIMESTAMP - 10_000),
    jobRow("older-001", "Sales Operations Manager", TIE_TIMESTAMP - 20_000),
  ];
  return [...newer, ...ties, ...older];
}

function compareRows(a: JobRow, b: JobRow, orders: Order[], offset: number) {
  for (const order of orders) {
    const left = a[order.column as keyof JobRow];
    const right = b[order.column as keyof JobRow];
    if (left === right) continue;
    const direction = order.ascending ? 1 : -1;
    if (typeof left === "number" && typeof right === "number") return (left - right) * direction;
    return String(left).localeCompare(String(right)) * direction;
  }
  // Timestamp-only paging is unstable across offset pages. Ties reverse on later pages.
  if (!orders.some((order) => order.column === "id") && a.timestamp === b.timestamp) {
    const page = Math.floor(offset / PAGE);
    return page % 2 === 0 ? a.id.localeCompare(b.id) : b.id.localeCompare(a.id);
  }
  return 0;
}

function fakeBoardAdmin(rows: JobRow[]) {
  return {
    from(table: string) {
      if (table !== "jobs") throw new Error(`unexpected table ${table}`);
      const orders: Order[] = [];
      let ids: string[] | null = null;
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        order(column: string, options?: { ascending?: boolean }) {
          orders.push({ column, ascending: options?.ascending !== false });
          return query;
        },
        or() {
          return query;
        },
        in(_column: string, values: string[]) {
          ids = values;
          return query;
        },
        async range(from: number, to: number) {
          const sorted = [...rows].sort((a, b) => compareRows(a, b, orders, from));
          return { data: sorted.slice(from, to + 1), error: null };
        },
        then(resolve: (value: { data: Array<{ id: string; description: string }>; error: null }) => unknown, reject?: (reason: unknown) => unknown) {
          const selected = (ids || [])
            .map((id) => rows.find((row) => row.id === id))
            .filter((row): row is JobRow => Boolean(row))
            .map((row) => ({ id: row.id, description: row.description }));
          return Promise.resolve({ data: selected, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

test("catalog paging keeps every role once when identical timestamps sit on a page boundary", async () => {
  const rows = boundaryBoard();
  assert.equal(rows.length, 203);
  const cards = await loadBoardIndex(fakeBoardAdmin(rows) as never);
  const ids = cards.map((job) => job.id);
  assert.equal(cards.length, 203);
  assert.equal(new Set(ids).size, 203);
  assert.equal(ids.includes(MISSING_PRODUCT_OPS), true);
  assert.equal(ids.filter((id) => id === UNITY_DEVELOPER).length, 1);
  assert.equal(ids.includes(PRODUCT_OPS_II), true);

  const matched = matchPublicBoard(cards, EMPTY_BOARD_FILTERS);
  const sitemap = jobsForPublicSitemap(cards);
  const header = publicBoardHeaderStats(cards);
  assert.equal(matched.length, 203);
  assert.equal(sitemap.length, 203);
  assert.equal(header.active, 203);
  assert.equal(new Set(matched.map((job) => job.id)).size, 203);
  assert.equal(matched.some((job) => job.id === MISSING_PRODUCT_OPS), true);
});

test("published board pages keep timestamp order and a unique id tie-breaker", () => {
  const catalog = fs.readFileSync(new URL("./publicBoardCatalog.ts", import.meta.url), "utf8");
  const salary = fs.readFileSync(new URL("./salaryBoardCache.ts", import.meta.url), "utf8");
  const home = fs.readFileSync(new URL("./homePreview.ts", import.meta.url), "utf8");
  const sweep = fs.readFileSync(new URL("./jobs/sweepDeadApplyLinks.ts", import.meta.url), "utf8");
  for (const source of [catalog, salary, home]) {
    assert.match(source, /\.order\("timestamp", \{ ascending: false \}\)\s*\.order\("id", \{ ascending: true \}\)/);
  }
  assert.match(sweep, /\.order\("timestamp", \{ ascending: true \}\)\s*\.order\("id", \{ ascending: true \}\)/);
  assert.equal(catalog.includes('.order("timestamp", { ascending: false }),'), false);
});
