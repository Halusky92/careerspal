export type DescriptionBlock =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; items: string[] };

const KNOWN_HEADINGS = new Set(
  [
    "who we are",
    "who you are",
    "who we're looking for",
    "summary",
    "full description",
    "about this job",
    "the role",
    "about the role",
    "about the team",
    "about you",
    "about us",
    "what we do",
    "what you’ll do",
    "what you'll do",
    "what you will do",
    "what we're looking for",
    "what you bring",
    "what you'll bring",
    "what you'll need",
    "what you’ll need",
    "responsibilities",
    "requirements",
    "minimum requirements",
    "qualifications",
    "preferred qualifications",
    "nice to have",
    "preferred",
    "pay and benefits",
    "benefits",
    "compensation",
    "salary",
    "what we offer",
  ].map((s) => s.toLowerCase()),
);

export function isDescriptionHeadingLine(line: string): boolean {
  const t = (line || "").trim();
  if (!t || /^[-*•]/.test(t)) return false;
  const normalized = t.replace(/:$/, "").trim().toLowerCase();
  if (KNOWN_HEADINGS.has(normalized)) return true;
  if (t.endsWith(":") && t.length <= 64 && !t.includes(".")) return true;
  return false;
}

export function parseDescriptionBlocks(text: string): DescriptionBlock[] {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: DescriptionBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];

  const flushPara = () => {
    const joined = para.join(" ").replace(/\s+/g, " ").trim();
    if (joined) blocks.push({ kind: "paragraph", text: joined });
    para = [];
  };
  const flushList = () => {
    const items = list.map((x) => x.trim()).filter(Boolean);
    if (items.length) blocks.push({ kind: "list", items });
    list = [];
  };

  for (const raw of lines) {
    const line = (raw || "").trim();
    if (!line) {
      flushList();
      flushPara();
      continue;
    }

    if (isDescriptionHeadingLine(line)) {
      flushList();
      flushPara();
      blocks.push({ kind: "heading", text: line.replace(/:$/, "").trim() });
      continue;
    }

    const bullet = line.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      flushPara();
      list.push(bullet[1].trim());
      continue;
    }

    flushList();
    para.push(line);
  }

  flushList();
  flushPara();
  return blocks;
}
