import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

type Props = ComponentProps<typeof Link>;

/**
 * Same as Link, and a hover loads the full page.
 * Next's public Link types omit `unstable_dynamicOnHover`, which the
 * production typecheck rejects, while the app-router runtime still reads it.
 */
export default function HoverLink({ children, ...props }: Props & { children?: ReactNode }) {
  const next = { ...props, unstable_dynamicOnHover: true };
  return <Link {...(next as Props)}>{children}</Link>;
}
