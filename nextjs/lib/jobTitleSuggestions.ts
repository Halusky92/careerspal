/** Titles the posting form may suggest. Each one passes the public title gate. */
export const JOB_TITLE_SUGGESTIONS = [
  "Chief of Staff",
  "Revenue Operations Manager",
  "RevOps Manager",
  "Sales Operations Manager",
  "Sales Ops Analyst",
  "Product Operations Manager",
  "Product Ops Lead",
  "Business Operations Manager",
  "BizOps Analyst",
  "GTM Operations Manager",
  "Business Systems Analyst",
];

export const TITLES_BY_CATEGORY: Record<string, string[]> = {
  Operations: ["Business Operations Manager", "BizOps Analyst"],
  "Systems Design": ["Business Systems Analyst"],
  Automation: ["Business Systems Analyst"],
  "Marketing & Growth Ops": [
    "Revenue Operations Manager",
    "RevOps Manager",
    "Sales Operations Manager",
    "Sales Ops Analyst",
    "GTM Operations Manager",
  ],
  "Product Management": ["Product Operations Manager", "Product Ops Lead", "Business Operations Manager"],
  "Executive & Staff": ["Chief of Staff"],
};

export function filterJobTitleSuggestions(
  query: string,
  extra: string[] = [],
  limit = 8,
  category?: string | null,
) {
  const categoryPool = category ? TITLES_BY_CATEGORY[category] || [] : [];
  const seen = new Set<string>();
  const pool: string[] = [];
  for (const title of [...categoryPool, ...extra, ...JOB_TITLE_SUGGESTIONS]) {
    const trimmed = (title || "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    pool.push(trimmed);
  }
  const q = query.trim().toLowerCase();
  const ranked = pool
    .map((title, index) => {
      const t = title.toLowerCase();
      let score = 0;
      const categoryIndex = categoryPool.findIndex((item) => item.toLowerCase() === t);
      if (categoryIndex >= 0) score += 20 - Math.min(categoryIndex, 9);
      if (!q) return { title, score: score + 1, index };
      if (t === q) return { title, score: score + 12, index };
      if (t.startsWith(q)) score += 8;
      else if (t.includes(q)) score += 4;
      else return { title, score: -1, index };
      return { title, score, index };
    })
    .filter((row) => row.score >= 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return ranked.slice(0, limit).map((row) => row.title);
}
