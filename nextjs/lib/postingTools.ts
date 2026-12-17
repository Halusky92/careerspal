export const POSTING_TOOLS = [
  "Notion",
  "Zapier",
  "Make",
  "Airtable",
  "Slack",
  "HubSpot",
  "Salesforce",
  "Asana",
  "ClickUp",
  "n8n",
  "Linear",
  "Jira",
  "Monday.com",
  "Excel",
  "Google Sheets",
  "Looker",
];

const EXTRA_BY_CATEGORY: Record<string, string[]> = {
  Automation: ["Make", "Zapier", "n8n", "Webhooks"],
  "Systems Design": ["Notion", "Airtable", "Salesforce", "Workday"],
  "Marketing & Growth Ops": ["HubSpot", "Salesforce", "Marketo"],
  "Product Management": ["Linear", "Jira", "Notion", "Productboard"],
  Operations: ["Notion", "Asana", "ClickUp", "Slack"],
  "Executive & Staff": ["Notion", "Slack", "Google Workspace"],
};

export function toolsForCategory(category?: string | null) {
  const extra = category ? EXTRA_BY_CATEGORY[category] || [] : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of [...extra, ...POSTING_TOOLS]) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

export function toggleTool(selected: string[], raw: string) {
  const name = raw.trim();
  if (!name) return selected;
  const key = name.toLowerCase();
  if (selected.some((item) => item.toLowerCase() === key)) {
    return selected.filter((item) => item.toLowerCase() !== key);
  }
  return [...selected, name];
}

export function toolsToKeywords(selected: string[]) {
  return selected.join(", ");
}

const MENTION_TOOLS = [
  "Notion",
  "Airtable",
  "Zapier",
  "Make",
  "n8n",
  "Salesforce",
  "HubSpot",
  "NetSuite",
  "Workday",
  "Slack",
  "Jira",
  "Asana",
  "Linear",
  "SQL",
  "Looker",
  "Tableau",
  "Google Sheets",
  "Excel",
  "Snowflake",
  "Segment",
];

function escaped(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const BOARD_TOOL_GROUPS: { label: string; tools: string[] }[] = [
  { label: "CRM", tools: ["Salesforce", "HubSpot", "Dynamics 365"] },
  { label: "Sales Engagement", tools: ["Outreach", "SalesLoft", "Gong", "Clari"] },
  { label: "Marketing Automation", tools: ["Marketo", "Pardot"] },
  { label: "Customer Success", tools: ["Gainsight"] },
  { label: "Billing and CPQ", tools: ["DealHub", "CPQ", "Stripe"] },
  { label: "BI and Analytics", tools: ["Tableau", "Looker", "Power BI", "Excel"] },
  { label: "Data Infrastructure", tools: ["Snowflake", "Fivetran"] },
  { label: "Automation and Integration", tools: ["Workato", "Zapier", "n8n"] },
  { label: "Enrichment and Prospecting", tools: ["LeanData", "Clay", "Apollo", "ZoomInfo"] },
  { label: "ERP and Finance", tools: ["NetSuite"] },
  { label: "Document and Enablement", tools: ["DocuSign", "Highspot", "Seismic"] },
  { label: "Project Management", tools: ["Jira", "Asana"] },
  { label: "Developer Tools", tools: ["SQL", "Python"] },
  { label: "Collaboration", tools: ["Slack", "Notion"] },
];

export const BOARD_TOOL_NAMES = BOARD_TOOL_GROUPS.flatMap((group) => group.tools);

export const KNOWN_TOOL_LABELS = Array.from(new Set([...POSTING_TOOLS, ...MENTION_TOOLS, ...BOARD_TOOL_NAMES]));

const BOARD_TOOL_ALIAS: Record<string, string[]> = {
  "dynamics 365": ["dynamics365", "dynamics 365"],
  "power bi": ["powerbi", "power bi"],
  salesloft: ["salesloft"],
  docusign: ["docusign"],
  zoominfo: ["zoominfo"],
  leandata: ["leandata", "lean data"],
  hubspot: ["hubspot"],
};

export function boardToolPattern(name: string): RegExp {
  const parts = name.trim().split(/\s+/).map(escaped);
  return new RegExp(`\\b${parts.join("\\s*")}\\b`, "i");
}

export function canonicalBoardTool(raw: string): string {
  const key = raw.trim().toLowerCase();
  if (!key) return "";
  return (
    BOARD_TOOL_NAMES.find((name) => name.toLowerCase() === key || (BOARD_TOOL_ALIAS[name.toLowerCase()] || []).includes(key)) ||
    raw.trim()
  );
}

export function roleMentionsBoardTool(
  tool: string,
  role: { title?: string; tools?: string[] | null; tags?: string[] | null; keywords?: string | null; description?: string | null },
): boolean {
  const name = canonicalBoardTool(tool) || tool.trim();
  const key = name.toLowerCase();
  if (!key) return false;
  if (ORDINARY_TOOL.has(key)) {
    const text = [role.title, role.keywords, role.description].filter(Boolean).join("\n");
    if (toolIsMentioned(name, text)) return true;
    // The posting is still here and does not name the product, so a stored chip does not count.
    if ((role.description || "").trim()) return false;
    const tokens = new Set((role.tools || []).map((value) => value.trim().toLowerCase()).filter(Boolean));
    return tokens.has(key);
  }
  const tokens = new Set([...(role.tools || []), ...(role.tags || [])].map((value) => value.trim().toLowerCase()).filter(Boolean));
  if (key === "google sheets") return tokens.has("google sheets") || tokens.has("sheets");
  if (tokens.has(key)) return true;
  for (const alias of BOARD_TOOL_ALIAS[key] || []) {
    if (tokens.has(alias)) return true;
  }
  const text = [role.title || "", role.keywords || "", role.description || "", ...(role.tools || []), ...(role.tags || [])].join("\n");
  return boardToolPattern(name).test(text);
}

export function boardToolsMentioned(role: {
  title?: string;
  tools?: string[] | null;
  tags?: string[] | null;
  keywords?: string | null;
  description?: string | null;
}): string[] {
  return BOARD_TOOL_NAMES.filter((tool) => roleMentionsBoardTool(tool, role));
}

/** Groups that have a live role, in menu order. A selected tool stays so it can be cleared. */
export function visibleBoardToolGroups(counts: Record<string, number>, selected: string[] = []) {
  const selectedKeys = new Set(selected.map((tool) => tool.toLowerCase()));
  return BOARD_TOOL_GROUPS.map((group) => ({
    label: group.label,
    tools: group.tools.filter((tool) => (counts[canonicalBoardTool(tool)] || counts[tool] || 0) > 0 || selectedKeys.has(tool.toLowerCase())),
  })).filter((group) => group.tools.length > 0);
}

/** These names are also ordinary words. A posting counts only when it names the product. */
const ORDINARY_TOOL = new Set(["segment", "make", "linear", "slack", "excel", "teams", "monday", "monday.com", "notion"]);

export function isOrdinaryToolName(name: string) {
  return ORDINARY_TOOL.has(name.trim().toLowerCase());
}

function mentionsProduct(name: string, body: string): boolean {
  const key = name.toLowerCase();
  if (key === "make") return /\bmake\.com\b/i.test(body);
  if (key === "segment") {
    return /\b(?:twilio\s+segment|segment\.com|segment\.io)\b|\b(?:use|using|in|with|via|through|to)\s+segment\b|\bsegment\s*[,/&]/i.test(body);
  }
  if (key === "linear") return /\blinear\.app\b|\b(?:use|using|in|with|via)\s+linear\b/i.test(body);
  if (key === "slack") {
    return /\bslack\.com\b|\b(?:on|in|via|using|through)\s+slack\b|\bslack\s+(?:channel|workspace|connect|app|integration)\b/i.test(body);
  }
  if (key === "excel") {
    return /\bmicrosoft excel\b|\bexcel\.com\b|\b(?:use|using|in|with|via|through)\s+excel\b|\bexcel\s*[,/&]/i.test(body);
  }
  if (key === "teams") return /\bmicrosoft teams\b|\bms teams\b|\bteams\s+(?:chat|channel|meeting)\b/i.test(body);
  if (key === "monday" || key === "monday.com") return /\bmonday\.com\b/i.test(body);
  if (key === "notion") {
    return /\bnotion\.so\b|\b(?:use|using|in|with|via)\s+notion\b|\bnotion\s+(?:wiki|database|workspace|docs?|page)\b/i.test(body);
  }
  return false;
}

export function toolIsMentioned(tool: string, text: string): boolean {
  const name = tool.trim();
  const body = text || "";
  if (!name) return false;
  if (ORDINARY_TOOL.has(name.toLowerCase())) return mentionsProduct(name, body);
  if (/^google sheets$/i.test(name) || /^sheets$/i.test(name)) return /\bgoogle sheets\b/i.test(body);
  return new RegExp(`\\b${escaped(name)}\\b`, "i").test(body);
}

export function toolChipHolds(tool: string, text: string): boolean {
  const name = tool.trim();
  const body = text || "";
  if (!name) return false;
  if (toolIsMentioned(name, body)) return true;
  if (new RegExp(escaped(name), "i").test(body)) return false;
  return true;
}

export function mentionedPostingTools(text: string): string[] {
  return MENTION_TOOLS.filter((tool) => toolIsMentioned(tool, text)).slice(0, 12);
}

export function visiblePostingTools(tools: string[] | null | undefined, text: string): string[] {
  return (tools || []).map((tool) => tool.trim()).filter((tool) => tool && toolIsMentioned(tool, text)).slice(0, 12);
}
