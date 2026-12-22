export const OWNER_WEEK_TZ = "Europe/Bratislava";

export type OwnerMetric = {
  key: string;
  label: string;
  display: string;
  missing: boolean;
  detail: string;
};

type ClockParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function clockParts(date: Date, timeZone: string): ClockParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(
    fmt.formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** UTC instant of local midnight plus a day offset, in the given zone. */
export function zonedDayStart(now: Date, timeZone: string, dayOffset = 0): Date {
  const local = clockParts(now, timeZone);
  const guess = new Date(Date.UTC(local.year, local.month - 1, local.day + dayOffset, 0, 0, 0));
  const shown = clockParts(guess, timeZone);
  const shownUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second);
  return new Date(guess.getTime() - (shownUtc - guess.getTime()));
}

export function ownerWeekWindow(now = new Date(), timeZone = OWNER_WEEK_TZ) {
  const start = zonedDayStart(now, timeZone, -6);
  const startLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(start);
  const endLabel = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(now);
  return {
    start,
    end: now,
    label: `${startLabel} – ${endLabel}, ${timeZone}`,
  };
}

export function formatCount(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString("en-US");
}

export function formatUsdFromCents(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

/** Monthly equivalent of one Stripe price. Unknown intervals stay missing. */
export function monthlyRecurringCents(item: {
  unitAmount: number | null;
  interval: string | null;
  intervalCount?: number | null;
  quantity?: number | null;
}): number | null {
  const amount = item.unitAmount;
  if (amount == null || !Number.isFinite(amount) || amount < 0) return null;
  const quantity = item.quantity && item.quantity > 0 ? item.quantity : 1;
  const count = item.intervalCount && item.intervalCount > 0 ? item.intervalCount : 1;
  const total = amount * quantity;
  if (item.interval === "month") return Math.round(total / count);
  if (item.interval === "year") return Math.round(total / (12 * count));
  return null;
}

function metric(key: string, label: string, display: string, missing: boolean, detail: string): OwnerMetric {
  return { key, label, display, missing, detail };
}

function counted(key: string, label: string, value: number | null, detail: string): OwnerMetric {
  if (value == null || !Number.isFinite(value)) return metric(key, label, "Missing", true, detail);
  return metric(key, label, formatCount(value), false, detail);
}

export function shapeOwnerWeek(input: {
  windowLabel: string;
  visits: number | null;
  visitViews: number | null;
  registrations: number | null;
  confirmedAlerts: number | null;
  newAlerts: number | null;
  paying: number | null;
  churn: number | null;
  mrrCents: number | null;
}): { windowLabel: string; note: string; metrics: OwnerMetric[] } {
  const visitDetail =
    input.visits == null
      ? "No site page log for this window."
      : input.visitViews == null
        ? "Unique visitors in the site page log."
        : `${formatCount(input.visitViews)} page views, ${formatCount(input.visits)} unique visitors, site measurement from 22 Dec 2026. Not Search Console.`;
  const alertDetail =
    input.confirmedAlerts == null
      ? "Confirmed alert accounts could not be read."
      : input.newAlerts == null
        ? "Accounts with an alert. New this week could not be read."
        : `Accounts with an alert. ${formatCount(input.newAlerts)} new this week.`;
  const mrr =
    input.mrrCents == null
      ? metric("mrr", "MRR", "Missing", true, "Stripe did not return subscription prices.")
      : metric("mrr", "MRR", formatUsdFromCents(input.mrrCents), false, "Monthly equivalent of current Premium subscription prices.");
  return {
    windowLabel: input.windowLabel,
    note: "A missing figure was not measured. It is not zero.",
    metrics: [
      counted("visits", "Visits", input.visits, visitDetail),
      counted("registrations", "Registrations", input.registrations, "Accounts created in this window."),
      counted("alerts", "Confirmed alerts", input.confirmedAlerts, alertDetail),
      counted("paying", "Paying subscribers", input.paying, "Profiles with an active or trialing Premium subscription."),
      counted("churn", "Churn", input.churn, "Premium cancellations recorded in this window."),
      mrr,
    ],
  };
}
