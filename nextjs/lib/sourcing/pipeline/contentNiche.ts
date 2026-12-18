import type { CategorySlug } from "../../categories";
import { enterpriseApplicationsPostingIsClear, isOnNicheJob } from "../../nicheScope";

export type ContentNicheResult = "pass" | "fail" | "uncertain";

export type ContentNicheAssessment = {
  result: ContentNicheResult;
  reason: string;
  category: CategorySlug | null;
};

const IT_ADMIN =
  /\b((?:systems?|system)\s+administrat|it\s+administrat|help\s*desk|application support|erp\s+administrat|administer access|keep production systems healthy)\b/i;

const TITLE_OFF: Array<[RegExp, string]> = [
  [/\bfraud\b/i, "fraud_function"],
  [/\b(financial crime|anti-money laundering)\b/i, "financial_crime"],
  [/\b(trust\s*(?:&|and)\s*safety|user safety|content moderation|device safety|critical harm|harm operations|safety response)\b/i, "safety_function"],
  [/\b(clinical(?:\/operations|\s+operations)?|aba operations|pharmacist)\b/i, "clinical"],
  [/\b(talent acquisition|\bta operations\b|people operations|people ai operations|recruiting operations|people systems)\b/i, "people_ops"],
  [/\b(fleet operations|facility operations|critical facility)\b/i, "physical_ops"],
  [/\b(cybersecurity operations|security operations)\b/i, "security_ops"],
  [/\bcustomer service\b/i, "customer_service"],
  [/\b(data annotation|grant operations|event operations)\b/i, "other_ops"],
  [/\bpayment operations\b/i, "payment_ops"],
  [/\brisk ops\b|\brisk operations\b/i, "risk_ops"],
];

const FAMILY: Array<[RegExp, CategorySlug]> = [
  [/\b(revops|revenue operations|sales operations|sales ops|marketing operations|marketing ops|gtm operations|gtm ops|go-to-market operations|customer operations|customer success operations|\bcs ops\b|deal desk)\b/i, "revops"],
  [/\b(product ops|product operations)\b/i, "product-ops"],
  [/\bchief of staff\b/i, "chief-of-staff"],
  [/\bfounder'?s associate\b/i, "chief-of-staff"],
  [/\bceo office\b/i, "chief-of-staff"],
  [/\b(workflow automation|process automation|marketing automation|internal tools)\b/i, "automation"],
  [/\bautomation\s+(engineer|specialist|manager|lead|ops)\b/i, "automation"],
  [/\b(business systems|gtm systems|systems analyst|systems architect)\b/i, "systems"],
  [/\bsalesforce\s+(?:admin(?:istrat(?:or|ion))?|developer)s?\b/i, "systems"],
  [/\b(integrations?|integration)\s+(engineer|specialist|manager|lead)\b/i, "systems"],
  [/\b(business operations|biz\s?ops|strategy\s*(?:&|and|,)\s*(?:ops|operations)|enablement operations)\b/i, "operations"],
];

const CASEWORK =
  /\b(underwriting|chargebacks?|fraud analysts?|fraud associates?|merchant onboarding|transaction monitoring|investigate fraud|cardholders?|content moderation|policy enforcement|material harm|frontier risk|utilization management|anti-money laundering|suspicious activity|\bkyc\b|know your customer|merchant risk|payments? risk|risk relationships|evaluate merchants|partner risk)\b/i;

const NICHE_DUTY =
  /\b(revenue operations|sales operations|sales ops|marketing operations|product operations|business operations(?!\s+(?:team|organization|organisation|org|department|group|function)\b)|go-to-market|\bgtm\b|deal desk|salesforce|forecasting|\bpipeline\b|quota|territory planning|sales compensation|business systems|internal tools|workflow automation|process automation|chief of staff|revops|integrations)\b/i;

function plain(value: string) {
  return (value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function dutyWindow(description: string) {
  const text = plain(description);
  const marker = text.search(/about the role|what you(?:'|’)ll do|in this role|responsibilities|the role:|position summary|you will:/i);
  const start = marker >= 0 ? marker : 0;
  return text.slice(start, start + 1400);
}

function familyCategory(title: string): CategorySlug | null {
  if (/\bgtm\b/i.test(title) && /\b(operations|ops|strategy)\b/i.test(title)) return "revops";
  for (const [pattern, category] of FAMILY) {
    if (pattern.test(title)) return category;
  }
  return null;
}

function dutyCategory(duty: string): CategorySlug | null {
  if (/\b(revenue operations|sales operations|sales ops|deal desk|salesforce|forecasting|\bpipeline\b|quota|go-to-market|\bgtm\b|revops)\b/i.test(duty)) return "revops";
  if (/\bproduct operations\b/i.test(duty)) return "product-ops";
  if (/\bchief of staff\b/i.test(duty)) return "chief-of-staff";
  if (/\b(workflow automation|process automation|internal tools)\b/i.test(duty)) return "automation";
  if (/\b(business systems|integrations)\b/i.test(duty)) return "systems";
  if (/\bbusiness operations\b/i.test(duty)) return "operations";
  return null;
}

/** Title and the main duties decide niche. A high score cannot supply this result. */
export function assessContentNiche(title: string | null | undefined, description: string | null | undefined): ContentNicheAssessment {
  const name = (title || "").trim();
  const duty = dutyWindow(description || "");
  const casework = CASEWORK.test(duty);
  const nicheDuty = NICHE_DUTY.test(duty);
  if (IT_ADMIN.test(name) || (/\b(systems?|system)\s+administrat/i.test(name) && IT_ADMIN.test(duty))) {
    return { result: "fail", reason: "it_administration", category: null };
  }
  if (enterpriseApplicationsPostingIsClear(name, description || "")) {
    return { result: "pass", reason: "enterprise_applications", category: "systems" };
  }
  const family = familyCategory(name);
  const off = TITLE_OFF.find(([pattern]) => pattern.test(name));
  if (family && (!off || off[1] === "risk_ops") && !(casework && !nicheDuty)) {
    return { result: "pass", reason: "family_title", category: family };
  }
  if (family && casework && !nicheDuty) return { result: "fail", reason: "family_title_casework", category: null };
  if (off && off[1] === "risk_ops") {
    if (nicheDuty && !casework) return { result: "pass", reason: "risk_title_niche_duties", category: dutyCategory(duty) };
    if (casework || !nicheDuty) return { result: "fail", reason: "risk_function", category: null };
  }
  if (off) return { result: "fail", reason: off[1], category: null };
  if (!isOnNicheJob({ title: name, description })) return { result: "fail", reason: "off_title", category: null };
  if (casework && !nicheDuty) return { result: "fail", reason: "duty_casework", category: null };
  if (nicheDuty && !IT_ADMIN.test(duty)) {
    return { result: "pass", reason: "niche_duties", category: dutyCategory(duty) || "operations" };
  }
  if (IT_ADMIN.test(duty)) return { result: "fail", reason: "it_administration", category: null };
  return { result: "uncertain", reason: "generic_operations_unconfirmed", category: null };
}

export function contentNicheBlocker(title: string | null | undefined, description: string | null | undefined): string | null {
  const assessment = assessContentNiche(title, description);
  if (assessment.result === "pass") return null;
  if (assessment.result === "uncertain") return "content_unconfirmed";
  return "content_off_niche";
}
