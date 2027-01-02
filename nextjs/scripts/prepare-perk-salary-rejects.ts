/**
 * Prepare-only dry run for the four confirmed perk-as-salary listings.
 * This script never writes. Production removal happens only after the reject gate is deployed.
 *
 * Usage: npx tsx scripts/prepare-perk-salary-rejects.ts
 */
import { perkSalaryRejectReason } from "../lib/sourcing/normalization/salary";

export const C3_CONFIRMED_PERK_LISTINGS = [
  {
    jobId: "31573afd-fdd0-4a68-9950-cb46e1ffb4bf",
    company: "Upvest",
    title: "Senior RevOps Manager (f/m/d)",
    expectedReason: "salary_ai_budget",
  },
  {
    jobId: "fe8409cd-5cbb-4caf-94e7-50ba25502b75",
    company: "Upvest",
    title: "(Associate) RevOps Manager (f/m/d)",
    expectedReason: "salary_ai_budget",
  },
  {
    jobId: "866f0f80-674c-4172-8505-e4e0ef01b3f4",
    company: "Sprinto",
    title: "Senior Marketing Operations Specialist",
    expectedReason: "salary_stipend",
  },
  {
    jobId: "e3e95e04-8127-4623-993c-53e6ee555c7a",
    company: "DoorLoop",
    title: "GTM Engineer",
    expectedReason: "salary_insurance",
  },
] as const;

export function planPerkSalaryReject(row: {
  jobId: string;
  status?: string | null;
  description?: string | null;
  salary_amount_min?: number | null;
  salary_amount_max?: number | null;
  salary_text_raw?: string | null;
  salary_detected_from?: string | null;
  salary_present?: boolean | null;
}) {
  const reason = perkSalaryRejectReason(row);
  return {
    jobId: row.jobId,
    currentStatus: row.status || null,
    action: reason ? ("reject" as const) : ("leave" as const),
    reason,
    write: false,
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("prepare-perk-salary-rejects.ts")) {
  if (process.argv.includes("--apply") || process.env.APPLY === "1") {
    console.error("This prepare script does not write. Deploy the reject gate first, then remove the four listings in a later approved step.");
    process.exit(1);
  }
  console.log(
    JSON.stringify(
      {
        write: false,
        productionUnchanged: true,
        listings: C3_CONFIRMED_PERK_LISTINGS,
        note: "Evaluate each live row from current posting data. Do not reject by company name.",
      },
      null,
      2,
    ),
  );
}
