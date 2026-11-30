"use client";

import { useState } from "react";

export default function CopyPageLink({ className }: { className: string }) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        const link = `${window.location.origin}${window.location.pathname}`;
        try {
          await navigator.clipboard.writeText(link);
          setCopied(true);
        } catch {
          window.prompt("Copy this link:", link);
        }
      }}
    >
      {copied ? "Link copied" : "Copy / share link"}
    </button>
  );
}
