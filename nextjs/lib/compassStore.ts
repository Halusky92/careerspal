/**
 * Anonymous Career Compass persistence.
 * Answers stay in the existing localStorage key. Step, name, completion, and
 * whether the Premium offer was shown live beside them. Premium entitlement is
 * never stored here.
 */

import {
  COMPASS_FLOW,
  COMPASS_STORAGE_KEY,
  compassStep,
  emptyCompassAnswers,
  parseCompassAnswers,
  serializeCompassAnswers,
  type CompassAnswers,
  type CompassStepId,
} from "./compass";

export const COMPASS_PROGRESS_KEY = "cp_compass_progress";
export const COMPASS_PROGRESS_COOKIE = "cp_compass_progress";
export const COMPASS_ANSWERS_COOKIE = "cp_career_compass";
export const COMPASS_INTRO_KEY = "cp_compass_intro";
/** About 90 days. Each save refreshes the window. */
export const COMPASS_ANON_TTL_MS = 90 * 24 * 60 * 60 * 1000;
export const COMPASS_ANON_TTL_SEC = 90 * 24 * 60 * 60;

const COMPLETE_STEPS = new Set<CompassStepId>(["account", "name", "matches", "benefits", "premium", "welcome"]);
const QUESTION_STEPS = new Set<CompassStepId>([
  "start",
  "work",
  "seniority",
  "salary",
  "pay",
  "location",
  "role",
  "ready",
  "looking",
  "applied",
  "board",
  "value",
  "finding",
]);

export type CompassProgress = {
  v: 1;
  step: CompassStepId;
  complete: boolean;
  premiumSeen: boolean;
  name: string;
  savedAt: number;
};

type StoreLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

type CookieJar = {
  read(name: string): string;
  write(name: string, value: string, maxAgeSec: number): void;
  clear(name: string): void;
};

const STEP_IDS = new Set<string>(COMPASS_FLOW.map((step) => step.id));

function memoryStore(): StoreLike {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
  };
}

function browserStore(): StoreLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function browserSession(): StoreLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readDocumentCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const raw = document.cookie || "";
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      try {
        return decodeURIComponent(rest.join("=") || "");
      } catch {
        return rest.join("=") || "";
      }
    }
  }
  return "";
}

function writeDocumentCookie(name: string, value: string, maxAgeSec: number) {
  if (typeof document === "undefined") return;
  const secure = typeof location !== "undefined" && location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSec}; SameSite=Lax${secure}`;
}

function clearDocumentCookie(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax`;
}

const documentCookies: CookieJar = {
  read: readDocumentCookie,
  write: writeDocumentCookie,
  clear: clearDocumentCookie,
};

let testStore: StoreLike | null = null;
let testCookies: CookieJar | null = null;
let testSession: StoreLike | null = null;

/** Test isolation only. */
export function setCompassStoreForTests(store: StoreLike | null, cookies?: CookieJar | null, session?: StoreLike | null) {
  testStore = store;
  testCookies = cookies ?? null;
  testSession = session ?? null;
}

export function memoryCompassStore() {
  return memoryStore();
}

function local(): StoreLike | null {
  return testStore ?? browserStore();
}

function session(): StoreLike | null {
  return testSession ?? browserSession();
}

function cookies(): CookieJar | null {
  if (testCookies) return testCookies;
  if (typeof document === "undefined") return null;
  return documentCookies;
}

function readLocal(key: string): string {
  try {
    return local()?.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeLocal(key: string, value: string) {
  try {
    local()?.setItem(key, value);
  } catch {
    // The visit still works when storage is blocked.
  }
}

function removeLocal(key: string) {
  try {
    local()?.removeItem(key);
  } catch {
    // Ignore a blocked store.
  }
}

export function compassProgressExpired(savedAt: number, now = Date.now()): boolean {
  return !Number.isFinite(savedAt) || savedAt <= 0 || now - savedAt > COMPASS_ANON_TTL_MS;
}

function asStep(value: unknown): CompassStepId | null {
  return typeof value === "string" && STEP_IDS.has(value) ? (value as CompassStepId) : null;
}

export function parseCompassProgress(raw: unknown, now = Date.now(), expire = true): CompassProgress | null {
  let record: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    const text = raw.trim();
    if (!text) return null;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === "object") record = parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  } else if (raw && typeof raw === "object") {
    record = raw as Record<string, unknown>;
  }
  if (!record) return null;
  const savedAt = typeof record.savedAt === "number" ? record.savedAt : Number(record.savedAt);
  if (expire && compassProgressExpired(savedAt, now)) return null;
  const stamped = Number.isFinite(savedAt) && savedAt > 0 ? savedAt : now;
  const step = asStep(record.step) || "open";
  const name = typeof record.name === "string" ? record.name.trim().slice(0, 80) : "";
  return {
    v: 1,
    step,
    complete: record.complete === true,
    premiumSeen: record.premiumSeen === true,
    name: name.includes("@") ? "" : name,
    savedAt: expire ? savedAt : stamped,
  };
}

function readProgressRaw(): string {
  const stored = readLocal(COMPASS_PROGRESS_KEY);
  if (stored) return stored;
  return cookies()?.read(COMPASS_PROGRESS_COOKIE) || "";
}

function writeProgressRaw(progress: CompassProgress) {
  const raw = JSON.stringify(progress);
  writeLocal(COMPASS_PROGRESS_KEY, raw);
  cookies()?.write(COMPASS_PROGRESS_COOKIE, raw, COMPASS_ANON_TTL_SEC);
}

export function clearExpiredCompassStore(now = Date.now()) {
  const progress = parseCompassProgress(readProgressRaw(), now);
  if (progress) return false;
  const hadProgress = Boolean(readLocal(COMPASS_PROGRESS_KEY) || cookies()?.read(COMPASS_PROGRESS_COOKIE));
  const answers = readLocal(COMPASS_STORAGE_KEY) || cookies()?.read(COMPASS_ANSWERS_COOKIE) || "";
  if (!hadProgress) {
    // Legacy answers without a timestamp stay until a later save stamps them.
    return false;
  }
  if (hadProgress || answers) {
    removeLocal(COMPASS_PROGRESS_KEY);
    removeLocal(COMPASS_STORAGE_KEY);
    cookies()?.clear(COMPASS_PROGRESS_COOKIE);
    cookies()?.clear(COMPASS_ANSWERS_COOKIE);
  }
  return hadProgress;
}

export function readCompassProgress(now = Date.now()): CompassProgress | null {
  clearExpiredCompassStore(now);
  return parseCompassProgress(readProgressRaw(), now);
}

export function readStoredCompassAnswers(now = Date.now()): string {
  clearExpiredCompassStore(now);
  const stored = readLocal(COMPASS_STORAGE_KEY);
  if (stored) return stored;
  return cookies()?.read(COMPASS_ANSWERS_COOKIE) || "";
}

export function writeStoredCompassAnswers(serialized: string, now = Date.now()) {
  const answers = serializeCompassAnswers(serialized);
  writeLocal(COMPASS_STORAGE_KEY, answers);
  if (answers.length <= 3500) cookies()?.write(COMPASS_ANSWERS_COOKIE, answers, COMPASS_ANON_TTL_SEC);
  const current = readCompassProgress(now);
  writeProgressRaw({
    v: 1,
    step: current?.step || "open",
    complete: current?.complete === true,
    premiumSeen: current?.premiumSeen === true,
    name: current?.name || "",
    savedAt: now,
  });
}

function answersLookStarted(answers: CompassAnswers): boolean {
  return Boolean(
    answers.work.length ||
      answers.seniority ||
      answers.salaryMin ||
      answers.locations.length ||
      answers.roles.length ||
      answers.looking ||
      answers.applied ||
      answers.blockers.length ||
      answers.tools.length ||
      answers.employment.length,
  );
}

export function rememberCompassProgress(
  patch: Partial<Pick<CompassProgress, "step" | "complete" | "premiumSeen" | "name">>,
  now = Date.now(),
): CompassProgress {
  const current = readCompassProgress(now);
  const step = patch.step || current?.step || "open";
  let complete = patch.complete ?? current?.complete ?? false;
  if (COMPLETE_STEPS.has(step)) complete = true;
  if (QUESTION_STEPS.has(step) && patch.complete !== true) complete = false;
  const progress: CompassProgress = {
    v: 1,
    step,
    complete,
    premiumSeen: patch.premiumSeen ?? (current?.premiumSeen === true || step === "premium"),
    name: patch.name != null ? patch.name.trim().slice(0, 80) : current?.name || "",
    savedAt: now,
  };
  if (progress.name.includes("@")) progress.name = "";
  writeProgressRaw(progress);
  return progress;
}

export function rememberCompassStep(step: CompassStepId, now = Date.now()): CompassProgress {
  return rememberCompassProgress({ step, premiumSeen: step === "premium" ? true : undefined }, now);
}

export function rememberCompassName(name: string, now = Date.now()): CompassProgress {
  return rememberCompassProgress({ name }, now);
}

export function allowCompassIntro() {
  try {
    session()?.setItem(COMPASS_INTRO_KEY, "1");
  } catch {
    // Back can still open the intro for this click.
  }
}

export function consumeCompassIntroAllow(): boolean {
  try {
    const allowed = session()?.getItem(COMPASS_INTRO_KEY) === "1";
    if (allowed) session()?.removeItem(COMPASS_INTRO_KEY);
    return allowed;
  } catch {
    return false;
  }
}

export function compassOnboardResumePath(input: {
  progress: CompassProgress | null;
  paid: boolean;
  answersRaw?: string | null;
  allowIntro?: boolean;
}): string {
  if (input.allowIntro) return "/onboard";
  if (input.paid) return "/onboard/matches";
  const progress = input.progress;
  if (progress?.complete) return "/onboard/premium";
  if (progress && progress.step !== "open") {
    return compassStep(progress.step)?.path || "/onboard";
  }
  const answers = parseCompassAnswers(input.answersRaw ?? readStoredCompassAnswers());
  if (answersLookStarted(answers)) return "/onboard/work";
  return "/onboard";
}

export function storedCompassName(now = Date.now()): string {
  return readCompassProgress(now)?.name || "";
}

export function serializeCompassAccount(answers: unknown, progress: CompassProgress | null): string {
  const parsed = JSON.parse(serializeCompassAnswers(answers)) as Record<string, unknown>;
  if (progress) parsed.progress = progress;
  return JSON.stringify(parsed);
}

export function parseCompassAccount(raw: unknown): { answers: CompassAnswers; progress: CompassProgress | null } {
  const answers = parseCompassAnswers(raw);
  let record: Record<string, unknown> | null = null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === "object") record = parsed as Record<string, unknown>;
    } catch {
      record = null;
    }
  } else if (raw && typeof raw === "object") {
    record = raw as Record<string, unknown>;
  }
  const progress = parseCompassProgress(record?.progress ?? null, Date.now(), false);
  if (progress) return { answers, progress };
  if (answersLookStarted(answers)) {
    return {
      answers,
      progress: {
        v: 1,
        step: "premium",
        complete: true,
        premiumSeen: true,
        name: "",
        savedAt: Date.now(),
      },
    };
  }
  return { answers, progress: null };
}

export function applyCompassAccountState(raw: unknown, now = Date.now()) {
  const parsed = parseCompassAccount(raw);
  writeStoredCompassAnswers(serializeCompassAnswers(parsed.answers), now);
  if (parsed.progress) {
    rememberCompassProgress(
      {
        step: parsed.progress.step,
        complete: parsed.progress.complete,
        premiumSeen: parsed.progress.premiumSeen,
        name: parsed.progress.name,
      },
      now,
    );
  }
  return parsed;
}

export function readCompassAccountPayload(now = Date.now()): string {
  const answers = readStoredCompassAnswers(now);
  const progress = readCompassProgress(now);
  return serializeCompassAccount(answers || emptyCompassAnswers(), progress);
}

export function compassAccountHasState(raw: unknown): boolean {
  const parsed = parseCompassAccount(raw);
  return Boolean(parsed.progress || answersLookStarted(parsed.answers));
}

export function compassAnswersOrEmpty(raw: string | null | undefined): CompassAnswers {
  return raw ? parseCompassAnswers(raw) : emptyCompassAnswers();
}
