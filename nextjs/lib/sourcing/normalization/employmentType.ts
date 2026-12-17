export type EmploymentType =
  | "Full-time"
  | "Part-time"
  | "Contract"
  | "Freelance"
  | "Internship"
  | "Temporary";

type DetectArgs = {
  title?: string | null;
  description?: string | null;
  locationText?: string | null;
  remotePolicy?: string | null;
  headerText?: string | null;
};

function hasExplicit(needle: RegExp, hay: string) {
  return needle.test(hay);
}

function prose(text: string) {
  return text.replace(/https?:\/\/\S+/gi, " ");
}

/** Commercial contracts and policy URLs are not a contractor engagement. */
function explicitContract(text: string) {
  const body = prose(text);
  return (
    /\b1099\b|\bc2c\b/.test(body) ||
    /\bindependent contractors?\b/.test(body) ||
    /\b(?:work|working|hired|employed|engaged)\s+as\s+an?\s+(?:independent\s+)?contractors?\b/.test(body) ||
    /\bcontractors?\s+(?:role|position|basis)\b/.test(body) ||
    /\bcontract\s+(?:role|position|employment|employee|basis)\b/.test(body) ||
    /\bthis is a contract\b|\bcontract\s+to\s+hire\b|\bfixed-term contract\b/.test(body) ||
    /\b\d+[-\s]month contract\b/.test(body)
  );
}

/** Prior internship experience is not the employment type of this role. */
function explicitInternship(text: string) {
  const body = prose(text);
  return (
    /\binternship\s+(?:role|position|program|opportunity)\b/.test(body) ||
    /\b(?:this is|this role is)\s+an?\s+internship\b/.test(body) ||
    /\b(?:work|working|hired|hiring)\s+as\s+an?\s+intern\b/.test(body) ||
    /\bhiring\s+an?\s+intern\b/.test(body) ||
    /\bintern\s+(?:role|position)\b/.test(body)
  );
}

/** Prior freelance experience is not the employment type of this role. */
function explicitFreelance(text: string) {
  const body = prose(text);
  return (
    /\bfreelance\s+(?:role|position|engagement|basis)\b/.test(body) ||
    /\b(?:work|working|hired)\s+as\s+an?\s+freelancers?\b/.test(body) ||
    /\bthis is a freelance\b/.test(body)
  );
}

export function detectEmploymentType(args: DetectArgs): { type: EmploymentType | null; confidence: "high" | "medium" | "low" } {
  const titleHeader = [args.title, args.headerText, args.locationText, args.remotePolicy]
    .join(" ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
  const description = prose((args.description || "").toLowerCase().replace(/\s+/g, " ").trim());
  const t = `${titleHeader} ${description}`.trim();
  if (!t) return { type: null, confidence: "low" };

  // Order matters: choose the most specific first.
  // A commercial contract, a privacy-policy URL, or accepted past freelance or internship work is not the engagement.
  if (hasExplicit(/\bintern(ship)?\b/, titleHeader) || explicitInternship(description)) {
    return { type: "Internship", confidence: "high" };
  }
  if (hasExplicit(/\btemporary\b|\btemp\b(?!late)\b|\bfixed[-\s]?term\b/, t)) return { type: "Temporary", confidence: "high" };
  if (hasExplicit(/\bfreelance(r)?\b/, titleHeader) || explicitFreelance(description)) return { type: "Freelance", confidence: "high" };
  if (explicitContract(titleHeader) || explicitContract(description)) return { type: "Contract", confidence: "high" };
  if (hasExplicit(/\bpart[-\s]?time\b/, t)) return { type: "Part-time", confidence: "high" };
  if (hasExplicit(/\bfull[-\s]?time\b/, t)) return { type: "Full-time", confidence: "high" };
  if (hasExplicit(/\bcontract\b/, titleHeader) && !hasExplicit(/\bcontracting\b/, titleHeader)) {
    return { type: "Contract", confidence: "high" };
  }

  return { type: null, confidence: "low" };
}

