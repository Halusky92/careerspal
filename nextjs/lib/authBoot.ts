/** How long the auth page may wait on a session check before it must stop and show an error. */
export const AUTH_SESSION_TIMEOUT_MS = 8000;

export const AUTH_SESSION_TIMEOUT_MESSAGE =
  "Sign-in could not be checked. The account service did not respond.";

export function isAuthTimeoutError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  const message = "message" in error ? String(error.message) : "";
  return name === "TimeoutError" || name === "AbortError" || message === "auth_timeout";
}

/** A failed profile read signs the visitor out only when no access token was restored. */
export function shouldSignOutAfterProfileFailure(accessToken: string | null | undefined) {
  return !accessToken;
}

/** Resolve or reject with the original promise, unless it is still pending after `ms`. */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(Object.assign(new Error("auth_timeout"), { name: "TimeoutError" }));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}
