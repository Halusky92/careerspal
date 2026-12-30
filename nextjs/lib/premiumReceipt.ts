import { Resend } from "resend";
import { formatPremiumUsd, premiumCheckoutAmount, type PremiumInterval } from "./boardAccess";
import { getResendFrom } from "./resendFrom";
import { allowTransactionalEmail } from "./usageLimit";

export function premiumReceiptText(until?: string | null, interval: PremiumInterval = "month") {
  const through = until ? ` Current period through ${until}.` : "";
  const price = premiumCheckoutAmount(interval);
  const period = interval === "year" ? "year" : interval === "quarter" ? "3 months" : "month";
  return `CareersPal Premium is ${formatPremiumUsd(price.unitAmount / 100)} per ${period}. It renews automatically until you cancel. Canceling keeps Premium until the end of the paid period. A refund ends it immediately.${through} This is a payment confirmation, not a tax invoice.`;
}

export async function sendPremiumReceipt(args: { to?: string | null; until?: string | null; interval?: PremiumInterval }) {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const to = (args.to || "").trim();
  if (!apiKey || !to) return "skipped" as const;
  if (!(await allowTransactionalEmail()).ok) return "failed" as const;
  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: getResendFrom(),
      to,
      subject: "CareersPal Premium payment received",
      text: premiumReceiptText(args.until, args.interval),
    });
    return error ? "failed" as const : "sent" as const;
  } catch {
    return "failed" as const;
  }
}
