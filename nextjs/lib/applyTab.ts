export const APPLY_POPUP_NOTICE = "Allow pop-ups to open Apply in a new tab.";

export function applyDestinationUrl(href: string, origin: string) {
  const raw = String(href || "").trim();
  if (!raw) return "";
  if (raw.startsWith("mailto:")) return raw;
  if (raw.startsWith("/")) return `${origin}${raw}`;
  return raw;
}

export type ApplyTab = {
  closed?: boolean;
  opener?: unknown;
  location: { href: string };
  focus?: () => void;
  close?: () => void;
  document?: {
    open: () => void;
    write: (html: string) => void;
    close: () => void;
  };
};

function paintApplyTab(tab: ApplyTab) {
  try {
    tab.document?.open();
    tab.document?.write(
      "<!doctype html><title>Apply</title><p style=\"font-family:system-ui,sans-serif;padding:24px;color:#64748b\">Opening Apply…</p>",
    );
    tab.document?.close();
  } catch {
    // ignore
  }
}

function releaseApplyTab(tab: ApplyTab) {
  try {
    tab.opener = null;
  } catch {
    // ignore
  }
  try {
    tab.focus?.();
  } catch {
    // ignore
  }
}

/** Open a blank tab during the click so the later destination is not blocked. */
export function armApplyTab(
  open: typeof window.open = typeof window === "undefined" ? () => null : window.open.bind(window),
): ApplyTab | null {
  // Do not pass noopener here: browsers then return null even when the tab opened.
  const tab = open("about:blank", "_blank") as ApplyTab | null;
  if (!tab) return null;
  paintApplyTab(tab);
  try {
    if (typeof window !== "undefined") window.focus();
  } catch {
    // ignore
  }
  return tab;
}

export function closeApplyTab(tab: ApplyTab | null | undefined) {
  if (!tab || tab.closed) return;
  try {
    tab.close?.();
  } catch {
    // ignore
  }
}

/** Send a destination to a new tab. The CareersPal page stays open. */
export function openApplyInNewTab(
  href: string,
  tab?: ApplyTab | null,
  origin = typeof window === "undefined" ? "" : window.location.origin,
  open: typeof window.open = typeof window === "undefined" ? () => null : window.open.bind(window),
) {
  const url = applyDestinationUrl(href, origin);
  if (!url) return false;
  if (url.startsWith("mailto:")) {
    if (typeof window !== "undefined") window.location.href = url;
    closeApplyTab(tab);
    return true;
  }
  if (tab && !tab.closed) {
    try {
      tab.location.href = url;
      releaseApplyTab(tab);
      return true;
    } catch {
      // fall through to a fresh tab
    }
  }
  const opened = open(url, "_blank") as ApplyTab | null;
  if (!opened) return false;
  releaseApplyTab(opened);
  return true;
}
