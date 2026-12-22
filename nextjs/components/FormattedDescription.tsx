"use client";

import React, { useMemo } from "react";
import { formatSourcedDescription } from "../lib/sourcing/normalization/description";
import { parseDescriptionBlocks } from "../lib/formattedDescriptionBlocks";
import FormattedDescriptionBlocks from "./FormattedDescriptionBlocks";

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
    return parseDescriptionBlocks(formatted);
  }, [text, maxLen]);

  return <FormattedDescriptionBlocks blocks={blocks} className={className} />;
}
