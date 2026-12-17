/** Compass Google and email confirmation land here, not on the homepage. */
export const COMPASS_AUTH_LANDING = "/onboard/matches";

const AUTH_GRANT_KEYS = ["code", "token_hash", "type", "error", "error_code", "error_description"] as const;

/** Alerts sign-in should land on the alerts page, including a companies-tab query. */
export function alertsReturnPath(from: string | null | undefined): string {
  if (!from || from.startsWith("//") || from.includes("\\") || from.includes("@")) return "";
  if (from === "/alerts" || from.startsWith("/alerts?") || from.startsWith("/alerts/")) return from;
  return "";
}

/**
 * Compass sign-in uses the matches URL itself.
 * Every other return still opens /auth with its role and from path.
 */
export function authLandingUrl(origin: string, from: string | null | undefined, role?: string | null): string {
  if (from === COMPASS_AUTH_LANDING) return new URL(COMPASS_AUTH_LANDING, origin).toString();
  const url = new URL("/auth", origin);
  if (role === "candidate" || role === "employer") url.searchParams.set("role", role);
  if (from && from.startsWith("/") && !from.startsWith("//")) url.searchParams.set("from", from);
  return url.toString();
}

/**
 * Runs before the page paints. An auth hash often arrives on / or /auth.
 * Compass registration continues on the matches page with that hash intact.
 */
export function authHandoffBootSource(): string {
  const landing = JSON.stringify(COMPASS_AUTH_LANDING);
  const keys = JSON.stringify(AUTH_GRANT_KEYS);
  return `(function(){
  try {
    var loc = window.location;
    var path = loc.pathname || "/";
    if (path.length > 1 && path.charAt(path.length - 1) === "/") path = path.slice(0, -1);
    if (path !== "/" && path !== "/auth") return;
    var search = loc.search || "";
    var hash = loc.hash || "";
    var auth = hash.indexOf("access_token=") !== -1 || hash.indexOf("refresh_token=") !== -1 || hash.indexOf("error=") !== -1 || search.indexOf("code=") !== -1 || search.indexOf("token_hash=") !== -1;
    if (!auth) return;
    var landing = ${landing};
    function alertsPath(value) {
      if (!value || value.indexOf("//") === 0 || value.indexOf("\\\\") !== -1 || value.indexOf("@") !== -1) return "";
      if (value === "/alerts" || value.indexOf("/alerts?") === 0 || value.indexOf("/alerts/") === 0) return value;
      return "";
    }
    var target = "";
    if (path === "/auth") {
      try {
        var from = new URLSearchParams(search).get("from") || "";
        if (from === landing) target = landing;
        if (!target) target = alertsPath(from);
      } catch (e) {}
    }
    if (!target) {
      var stored = "";
      try { stored = sessionStorage.getItem("cp_auth_from") || localStorage.getItem("cp_auth_from") || ""; } catch (e) {}
      if (stored === landing) target = landing;
      if (!target) target = alertsPath(stored);
    }
    if (!target) return;
    try { sessionStorage.removeItem("cp_auth_from"); localStorage.removeItem("cp_auth_from"); } catch (e) {}
    var glue = "";
    if (path === "/") glue = search;
    else {
      var keep = new URLSearchParams();
      var params = new URLSearchParams(search);
      ${keys}.forEach(function (key) { var value = params.get(key); if (value) keep.set(key, value); });
      var rest = keep.toString();
      glue = rest ? "?" + rest : "";
    }
    var next = target;
    if (glue.charAt(0) === "?") {
      next = target + (target.indexOf("?") === -1 ? glue : "&" + glue.slice(1));
    }
    document.documentElement.style.visibility = "hidden";
    loc.replace(next + hash);
  } catch (e) {}
})();`;
}
