import React from "react";
import { formatSourcedDescription } from "../lib/sourcing/normalization/description";
import { parseDescriptionBlocks } from "../lib/formattedDescriptionBlocks";
import FormattedDescriptionBlocks from "./FormattedDescriptionBlocks";

export default function FormattedDescriptionStatic({
  text,
  maxLen,
  className,
}: {
  text: string | null | undefined;
  maxLen?: number;
  className?: string;
}) {
  const formatted = formatSourcedDescription((text || "").toString(), { maxLen });
  const blocks = parseDescriptionBlocks(formatted);
  return <FormattedDescriptionBlocks blocks={blocks} className={className} />;
}
