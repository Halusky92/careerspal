import React from "react";

/** Visible https URLs stay clickable. Paired **emphasis** stays bold. The text itself never carries HTML. */
export default function DescriptionText({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|https:\/\/[^\s)]+)/g);
  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
          return (
            <strong key={index} className="cp-job-desc-em">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (!part.startsWith("https://")) return <React.Fragment key={index}>{part}</React.Fragment>;
        const url = part.replace(/[.,;:]+$/, "");
        return (
          <React.Fragment key={index}>
            <a href={url} target="_blank" rel="noopener noreferrer" className="underline">
              {url}
            </a>
            {part.slice(url.length)}
          </React.Fragment>
        );
      })}
    </>
  );
}
