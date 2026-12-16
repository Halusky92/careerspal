import { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";

type Prefetcher = {
  prefetch: (href: string, options?: { kind: PrefetchKind }) => void;
};

/** Load the full next page now, so a registration handoff does not stop on a shell. */
export function warmPage(router: Prefetcher, href: string) {
  if (!href.startsWith("/")) return;
  router.prefetch(href, { kind: PrefetchKind.FULL });
}
