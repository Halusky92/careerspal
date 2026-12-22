import React from "react";
import DescriptionText from "./DescriptionText";
import type { DescriptionBlock } from "../lib/formattedDescriptionBlocks";

export default function FormattedDescriptionBlocks({
  blocks,
  className,
}: {
  blocks: DescriptionBlock[];
  className?: string;
}) {
  if (!blocks.length) return null;

  return (
    <div className={["cp-job-desc", className].filter(Boolean).join(" ")}>
      {blocks.map((block, idx) => {
        if (block.kind === "heading") {
          return (
            <h3 key={`${block.kind}-${idx}`} className="cp-job-desc-heading">
              {block.text}
            </h3>
          );
        }
        if (block.kind === "list") {
          return (
            <ul key={`${block.kind}-${idx}`} className="cp-job-desc-list">
              {block.items.map((item, i) => (
                <li key={`${idx}-${i}`}>
                  <DescriptionText text={item} />
                </li>
              ))}
            </ul>
          );
        }
        return (
          <p key={`${block.kind}-${idx}`}>
            <DescriptionText text={block.text} />
          </p>
        );
      })}
    </div>
  );
}
