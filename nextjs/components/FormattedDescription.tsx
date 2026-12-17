"use client";

import React, { useMemo } from "react";
import { formatSourcedDescription } from "../lib/sourcing/normalization/description";
import DescriptionText from "./DescriptionText";

type Block =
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
    "what we do",
    "what you’ll do",
    "what you'll do",
    "responsibilities",
    "requirements",
    "minimum requirements",
    "qualifications",
    "preferred qualifications",
    "pay and benefits",
    "benefits",
    "compensation",
    "salary",
    "what we offer",
  ].map((s) => s.toLowerCase()),
);

function isHeadingLine(line: string): boolean {
  const t = (line || "").trim();
  if (!t || /^[-*•]/.test(t)) return false;
  const normalized = t.replace(/:$/, "").trim().toLowerCase();
  if (KNOWN_HEADINGS.has(normalized)) return true;
  // Generic: short line ending with ":" (common in job posts) -> treat as heading.
  if (t.endsWith(":") && t.length <= 64 && !t.includes(".")) return true;
  return false;
}

function parseBlocks(text: string): Block[] {
  const lines = (text || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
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

    if (isHeadingLine(line)) {
      flushList();
      flushPara();
      blocks.push({ kind: "heading", text: line.replace(/:$/, "").trim() });
      continue;
    }

    const bullet = line.match(/^-\s+(.*)$/);
    if (bullet) {
      flushPara();
      list.push(bullet[1].trim());
      continue;
    }

    // Normal paragraph line
    flushList();
    para.push(line);
  }

  flushList();
  flushPara();
  return blocks;
}

export default function FormattedDescription({
  text,
  maxLen,
  className,
}: {
  text: string | null | undefined;
  maxLen?: number;
  className?: string;
}) {
  const blocks = useMemo(() => {
    const formatted = formatSourcedDescription((text || "").toString(), { maxLen });
    return parseBlocks(formatted);
  }, [text, maxLen]);

  if (!blocks.length) return null;

  return (
    <div className={className || "space-y-4"}>
      {blocks.map((b, idx) => {
        if (b.kind === "heading") {
          return (
            <div key={`${b.kind}-${idx}`} className={idx === 0 ? "" : "pt-2"}>
              <div className="text-[10px] font-black uppercase tracking-widest text-slate-500">{b.text}</div>
            </div>
          );
        }
        if (b.kind === "list") {
          return (
            <ul key={`${b.kind}-${idx}`} className="list-disc pl-5 space-y-1 text-sm font-medium text-slate-700">
              {b.items.map((it, i) => (
                <li key={`${idx}-${i}`} className="leading-relaxed">
                  <DescriptionText text={it} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={`${b.kind}-${idx}`} className="text-sm font-medium text-slate-700 leading-relaxed">
            <DescriptionText text={b.text} />
          </p>
        );
      })}
    </div>
  );
}

